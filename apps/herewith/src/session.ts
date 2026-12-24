import {createClient} from '@supabase/supabase-js';
import {base,publishable} from './config';
import {apply,fresh,Invalid,type Action,type Role,type View} from './family';

const key="herewith-v1-demo",authKey="herewith-v1-auth";
let memory:View|undefined;
const storage=(()=>{try{return window.sessionStorage}catch{return undefined}})();
const account=createClient(base,publishable,{auth:{storageKey:authKey,storage,persistSession:!!storage,detectSessionInUrl:false,autoRefreshToken:true}});
export async function login(email:string,password:string){
  const {data,error}=await account.auth.signInWithPassword({email:email.trim(),password});
  return !error && !!data.user?.email_confirmed_at && !!data.session;
}
export async function logout(){
  try{await account.auth.signOut({scope:"local"})}catch{}
  finally{storage?.removeItem(authKey);location.reload()}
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
  if(v.mode==="demo")return local(undefined,undefined,undefined,v,true);
  if(!["client","caregiver"].includes(v.mode)||!v.data)throw new Error("Invalid session");
  return reply({...v,signed:true});
}
