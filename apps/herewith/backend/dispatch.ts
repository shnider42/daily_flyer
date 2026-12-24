import postgres from "npm:postgres@3.4.7";
import {configuration,dryPush} from "./delivery.ts";
import {dispatch} from "./notifications.ts";

const db=postgres(Deno.env.get("SUPABASE_DB_URL")!,{prepare:false,max:2,idle_timeout:8,connect_timeout:7});
const reply=(status:number)=>new Response(null,{status,headers:{"cache-control":"no-store"}});

// No end-user route. Only a recent, unused, server-created ticket can start work.
Deno.serve(async(req:Request)=>{
  const token=req.headers.get("x-herewith-job");
  if(req.method!=="POST"||!token||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(token))return reply(403);
  let stage="auth";
  try{
    const [tick]=await db`update herewith.alert_ticks set result='{"running":true}'::jsonb
      where token=${token} and result is null and created>clock_timestamp()-interval '90 seconds' returning request_id`;
    if(!tick)return reply(403);
    stage="config";
    const config=await configuration(db);
    const probe=(await req.json())?.probe===true;
    stage=probe?"probe":"dispatch";
    const result=probe?{push:await dryPush(config),email:!!config.mail}:await dispatch(db,config);
    stage="complete";
    await db`update herewith.alert_ticks set result=${db.json(result)},finished=clock_timestamp() where token=${token}`;
    return reply(204);
  }catch{
    if(stage!=="auth"){
      try{await db`update herewith.alert_ticks set result=${db.json({error:stage})},finished=clock_timestamp() where token=${token}`}catch{}
    }
    return reply(503);
  }
});
