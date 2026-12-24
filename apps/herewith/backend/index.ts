import {createClient} from "npm:@supabase/supabase-js@2.121.0";
import postgres from "npm:postgres@3.4.7";
import {Invalid} from "./family.ts";
import {sync,Conflict} from "./connection.ts";

const db=postgres(Deno.env.get("SUPABASE_DB_URL")!,{prepare:false,max:1,idle_timeout:15,connect_timeout:8});
const auth=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{
  auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}
});
const headers={
  "access-control-allow-origin":"https://dfe-herewith.onrender.com",
  "access-control-allow-methods":"POST, OPTIONS",
  "access-control-allow-headers":"authorization, apikey, content-type, x-client-info",
  "cache-control":"private,no-store","content-type":"application/json",
};
const respond=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
const problem=(message:string,status:number)=>respond({message},status);

Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST")return problem("Use POST.",405);
  try{
    const token=req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
    if(!token)return problem("Sign in with a DFE account.",401);
    const {data:{user},error}=await auth.auth.getUser(token);
    if(error||!user||user.is_anonymous||!user.email_confirmed_at)return problem("Sign in with a verified DFE account.",401);
    const content=await req.text();
    if(content.length>1400)return problem("Request too large.",413);
    const body=JSON.parse(content);
    if(!body || typeof body!=="object" || Array.isArray(body))return problem("Invalid request.",400);
    return respond(await sync(db,user.id,body));
  }catch(e){
    if(e instanceof Invalid)return problem(e.message,400);
    if(e instanceof Conflict||["23505","40P01","40001"].includes(e?.code))return problem("Pairing or activity changed. Refresh and try again.",409);
    if(e instanceof SyntaxError)return problem("Invalid request.",400);
    return problem("Connection unavailable. Please try again.",503);
  }
});
