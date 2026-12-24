import {buildPushPayload, type PushSubscription, type VapidKeys} from "npm:@block65/webcrypto-web-push@2.0.0";

export class AlertError extends Error {
  readonly status:number;
  constructor(message:string,status=400){super(message);this.status=status}
}
export type Channel="push"|"email";
export type Config={vapid:VapidKeys, mail?:{from:string,key:string,provider:"resend"|"brevo"}};
export type Target={channel:Channel, subscription?:PushSubscription,email?:string};
export type Outcome="sent"|"retry"|"failed"|"expired";
const origin="https://dfe-herewith.onrender.com";
const b64=(data:ArrayBuffer)=>btoa(String.fromCharCode(...new Uint8Array(data))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const validAddress=(s:string)=>/^[^\s<>,;@]+@[^\s<>,;@]+\.[^\s<>,;@]+$/.test(s)&&s.length<=254;
export function mailConfig(get:(key:string)=>string|undefined):Config["mail"] {
  const from=get("HEREWITH_EMAIL_FROM")?.trim(),resend=get("HEREWITH_RESEND_API_KEY")?.trim(),brevo=get("HEREWITH_BREVO_API_KEY")?.trim();
  if(!from||!validAddress(from)||from.toLowerCase().endsWith("@resend.dev"))return;
  if(resend)return {from,key:resend,provider:"resend"};
  if(brevo)return {from,key:brevo,provider:"brevo"};
}
export async function generateKeys():Promise<VapidKeys>{
  const key=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
  const publicKey=b64(await crypto.subtle.exportKey("raw",key.publicKey));
  const privateKey=(await crypto.subtle.exportKey("jwk",key.privateKey)).d!;
  return {subject:origin,publicKey,privateKey};
}
export async function configuration(db:any):Promise<Config>{
  const vapid=await db.begin(async(tx:any)=>{
    await tx`select pg_advisory_xact_lock(41712,41719)`;
    const [existing]=await tx`select decrypted_secret from vault.decrypted_secrets where name='herewith_vapid_v1'`;
    if(existing)return JSON.parse(existing.decrypted_secret);
    const keys=await generateKeys();
    await tx`select vault.create_secret(${JSON.stringify(keys)},'herewith_vapid_v1','Herewith push signing key')`;
    return keys;
  });
  return {vapid,mail:mailConfig((name)=>Deno.env.get(name))};
}

// Endpoints are supplied by the browser. Only send to known push services,
// with HTTPS, a valid push path and no URL credentials or redirects.
export function pushUrl(raw:unknown):string{
  const bad=new AlertError("This push service isn’t supported. Try another browser.");
  if(typeof raw!=="string"||raw.length>1800||!raw.startsWith("https://")||/[\s\\#]/.test(raw))throw bad;
  let url:URL;
  try{url=new URL(raw)}catch{throw bad}
  if(url.port||url.username||url.password||url.href!==raw)throw bad;
  const h=url.hostname,p=url.pathname;
  if(h==="fcm.googleapis.com"&&/^\/(fcm\/send|wp)\/.+/.test(p))return raw;
  if(h==="updates.push.services.mozilla.com"&&/^\/wpush\/.+/.test(p))return raw;
  if(/^(?:[a-z0-9-]+\.)*push\.apple\.com$/.test(h)&&p.length>1)return raw;
  if(/^(?:[a-z0-9-]+\.)+notify\.windows\.com$/.test(h)&&p.startsWith("/w/"))return raw;
  throw bad;
}
export async function parseSubscription(value:any):Promise<PushSubscription>{
  const endpoint=pushUrl(value?.endpoint);
  const a=value?.keys?.auth,k=value?.keys?.p256dh;
  const bad=new AlertError("Invalid push subscription. Allow notifications on this device again.");
  if(typeof a!=="string"||typeof k!=="string"||!/^[-_a-zA-Z0-9]{22}$/.test(a)||!/^[-_a-zA-Z0-9]{87}$/.test(k))throw bad;
  try{
    const raw=Uint8Array.from(atob(k.replace(/-/g,"+").replace(/_/g,"/")+"="),s=>s.charCodeAt(0));
    await crypto.subtle.importKey("raw",raw,{name:"ECDH",namedCurve:"P-256"},false,[]);
  }catch{throw bad}
  return {endpoint,expirationTime:null,keys:{auth:a,p256dh:k}};
}
export async function makePush(config:Config,sub:PushSubscription,test:boolean) {
  const body=test?"Test notification. Push is working on this device.":"You have an update or reminder. Open Herewith to review it.";
  return await buildPushPayload({data:{title:"Herewith",body},options:{ttl:900,urgency:"normal"}},sub,config.vapid);
}
// Exercise the very same Web Push library in the deployed runtime without
// sending a message to any person or device.
export async function dryPush(config:Config){
  const pair=await crypto.subtle.generateKey({name:"ECDH",namedCurve:"P-256"},true,["deriveBits"]);
  const p256dh=b64(await crypto.subtle.exportKey("raw",pair.publicKey));
  const auth=b64(crypto.getRandomValues(new Uint8Array(16)).buffer);
  const sub=await parseSubscription({endpoint:"https://fcm.googleapis.com/fcm/send/example",keys:{auth,p256dh}});
  const req=await makePush(config,sub,true);
  return !!req.body&&!!new Headers(req.headers).get("authorization");
}
export async function deliver(config:Config,target:Target,id:string,test=false,transport=fetch):Promise<Outcome>{
  let url:string, init:RequestInit;
  if(target.channel==="push"){
    if(!target.subscription)return "expired";
    try{
      url=pushUrl(target.subscription.endpoint);
      init=await makePush(config,target.subscription,test) as RequestInit;
    }catch{return "failed"}
  }else{
    const {mail}=config;
    if(!mail||!target.email||!validAddress(target.email))return "failed";
    const subject=test?"Herewith test email":"A Herewith update is waiting";
    const text=(test?"This is the test you requested.":"You have an update or reminder.")+
      "\n\nOpen Herewith to review it.\n"+origin+"/#alerts"+
      "\n\nYou enabled email for your DFE account. Turn it off in Herewith under Settings → Push & email.\nFor urgent help, call directly.";
    const resend=mail.provider==="resend";
    url=resend?"https://api.resend.com/emails":"https://api.brevo.com/v3/smtp/email";
    const headers=new Headers({"content-type":"application/json","accept":"application/json"});
    if(resend){headers.set("authorization","Bearer "+mail.key);headers.set("idempotency-key","herewith/"+id)}
    else headers.set("api-key",mail.key);
    const body=resend?
      {from:"Herewith <"+mail.from+">",to:[target.email],subject,text}:
      {sender:{name:"Herewith",email:mail.from},to:[{email:target.email}],subject,textContent:text,headers:{idempotencyKey:id}};
    init={method:"POST",headers,body:JSON.stringify(body)};
  }
  try{
    const res=await transport(url,{...init,redirect:"error",signal:AbortSignal.timeout(6500)});
    await res.body?.cancel().catch(()=>{});
    if(res.ok)return "sent";
    if(target.channel==="push"&&[404,410].includes(res.status))return "expired";
    if([408,429].includes(res.status)||res.status>=500)return "retry";
    return "failed";
  }catch{return "retry"}
}
