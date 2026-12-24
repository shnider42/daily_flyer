import {createClient} from '@supabase/supabase-js';
import {base,publishable} from './config';
import {apply,fresh,Invalid,type Action,type Role,type View} from './family';
import {clearThisDevice} from './push';

const key="herewith-v1-demo",authKey="herewith-v1-auth";
let memory:View|undefined;
const tab=(()=>{try{return window.sessionStorage}catch{return undefined}})();
const personal=(()=>{try{return window.localStorage}catch{return undefined}})();
export const canRemember=!!personal;
let store=tab;
try{if(!tab?.getItem(authKey)&&personal?.getItem(authKey))store=personal}catch{}
// Sign-in defaults to this tab. Only a specific opt-in saves the DFE session
// for future launches from the Home Screen. Never persist a password.
const storage={
  getItem:(key:string)=>store?.getItem(key)??null,
  setItem:(key:string,value:string)=>store?.setItem(key,value),
  removeItem:(key:string)=>store?.removeItem(key)
};
const account=createClient(base,publishable,{auth:{storageKey:authKey,storage,persistSession:!!store,detectSessionInUrl:false,autoRefreshToken:true}});
export async function login(email:string,password:string,remember=false){
  store=remember&&personal?personal:tab;
  const {data,error}=await account.auth.signInWithPassword({email:email.trim(),password});
  return !error && !!data.user?.email_confirmed_at && !!data.session;
}
let pairId="";
export async function logout(){
  const id=pairId;
  await Promise.race([
    clearThisDevice(id?endpoint=>alertRequest(id,{op:"unsubscribe",endpoint}):undefined),
    new Promise(resolve=>setTimeout(resolve,3000))
  ]);
  try{await account.auth.signOut({scope:"local"})}catch{}
  finally{try{storage.removeItem(authKey)}catch{}location.reload()}
}
export type AlertStatus={
  pushReady:boolean;publicKey:string;subscribed:boolean;
  emailReady:boolean;emailEnabled:boolean;emailHint:string;message?:string;
};
type AlertInput={op:"status"|"subscribe"|"unsubscribe"|"email"|"test-push"|"test-email";endpoint?:string;subscription?:PushSubscriptionJSON;enabled?:boolean};
export class AlertError extends Error{}
export async function alertRequest(id:string,request:AlertInput):Promise<AlertStatus>{
  if(!id||id==="demo"||id!==pairId)throw new AlertError("Sign in with a paired DFE account to set up alerts.");
  const {data:{session}}=await account.auth.getSession();
  if(!session)throw new AlertError("Please sign back in to DFE.");
  const response=await fetch(base+"/functions/v1/herewith-alerts",{
    method:"POST",headers:{Authorization:"Bearer "+session.access_token,apikey:publishable,"Content-Type":"application/json"},
    cache:"no-store",body:JSON.stringify({id,...request}),signal:AbortSignal.timeout(18000)
  });
  const result=await response.json();
  if(!response.ok){
    throw new AlertError(response.status===401?"Please sign back in to DFE.":result.message||"Please try again.");
  }
  if(typeof result?.subscribed!=="boolean"||typeof result?.emailEnabled!=="boolean")throw Error("Invalid alert status.");
  return result;
}
function stored(){
  try{const value=localStorage.getItem(key); if(value){const v=JSON.parse(value); if(v.id==="demo"&&v.mode==="demo"&&v.data?.logs)return v as View}}catch{}
  return memory;
}
function save(v:View){memory=v;try{localStorage.setItem(key,JSON.stringify(v))}catch{}}
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status});
function local(a?:Action,role?:Role,prev?:View,remote?:Partial<View>,signed=false){
  const now=Date.now();
  let v=stored();
  if(!v){v={id:"demo",mode:"demo",version:0,now,data:fresh(now,true)};save(v)}
  if(a && role){
    if(prev?.id!=="demo"||prev.version!==v.version)return reply({message:"The demo changed in another tab. Try again."},409);
    try{
      v={...v,data:a.type==="reset"?fresh(now,true):apply(v.data,role,a,now),version:v.version+1};
      save(v);
    }catch(e){if(e instanceof Invalid)return reply({message:e.message},400);throw e}
  }
  return reply({...v,now,signed,invite:remote?.invite,expires:remote?.expires});
}
// Practice actions stay in this browser. Only a paired member sends shared actions.
export async function familyRequest(action?:Action,role?:Role,expected?:View){
  const {data:{session}}=await account.auth.getSession();
  const pairing=!!action && ["join","invite","revoke","unlink"].includes(action.type);
  if(!session){
    if(pairing||expected?.mode==="client"||expected?.mode==="caregiver")return reply({message:"Session expired."},401);
    return local(action,role,expected);
  }
  if(action && !pairing && expected?.mode==="demo")return local(action,role,expected,expected,true);
  const body=action?{id:expected?.id,version:expected?.version,invite:expected?.invite,action,role}:{};
  const r=await fetch(base+"/functions/v1/herewith-pair",{
    method:"POST",headers:{Authorization:"Bearer "+session.access_token,apikey:publishable,"Content-Type":"application/json"},
    cache:"no-store",body:JSON.stringify(body),signal:AbortSignal.timeout(18000)
  });
  if(!r.ok)return r;
  const v=await r.json();
  if(v.mode==="demo"){
    if(pairId)void clearThisDevice();
    pairId="";
    return local(undefined,undefined,undefined,v,true);
  }
  if(!["client","caregiver"].includes(v.mode)||!v.data)throw new Error("Invalid session");
  pairId=v.id;
  return reply({...v,signed:true});
}
