import {createClient} from "npm:@supabase/supabase-js@2.121.0";
import postgres from "npm:postgres@3.4.7";
import {AlertError,configuration} from "./delivery.ts";
import {preferences} from "./notifications.ts";

const db=postgres(Deno.env.get("SUPABASE_DB_URL")!,{prepare:false,max:1,idle_timeout:10,connect_timeout:7});
const auth=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{
  auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}
});
const headers={"access-control-allow-origin":"https://dfe-herewith.onrender.com",
  "access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"authorization, apikey, content-type, x-client-info",
  "cache-control":"private,no-store","content-type":"application/json"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
const problem=(message:string,status:number)=>reply({message},status);

Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST")return problem("Use POST.",405);
  try{
    const token=req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
    if(!token)return problem("Sign in with a DFE account.",401);
    const {data:{user},error}=await auth.auth.getUser(token);
    if(error||!user||user.is_anonymous||!user.email_confirmed_at||!user.email)return problem("Sign in with a verified account.",401);
    const text=await req.text();
    if(text.length>5500)return problem("Request too large.",413);
    const input=JSON.parse(text);
    if(!input||typeof input!=="object"||Array.isArray(input))return problem("Invalid request.",400);
    const result=await preferences(db,{id:user.id,email:user.email},input,await configuration(db));
    return reply(result);
  }catch(e){
    if(e instanceof AlertError)return problem(e.message,e.status);
    if(e instanceof SyntaxError)return problem("Invalid request.",400);
    return problem("Couldn’t update your alerts. Try again shortly.",503);
  }
});
