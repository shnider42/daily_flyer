import {candidates} from "./rules.ts";
import {AlertError,deliver,parseSubscription,pushUrl,type Config,type Target,type Channel} from "./delivery.ts";

type Job={id:string;route:string;target:Target;test:boolean};
type User={id:string;email:string};
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const missing=()=>new AlertError("Sign in with a paired, verified DFE account.",403);
const limit=()=>new AlertError("Please wait before sending another alert. Test messages and daily sends are limited.",429);
const sender=()=>new AlertError("Email is waiting for sender setup.",503);
const operations=["status","subscribe","unsubscribe","email","test-email","test-push"];

// Charge attempts, including failures and manual tests, before any provider call.
// Global 90 per UTC day limits Herewith to at most 2,790 emails in a month.
async function reserve(tx:any,account:string,ch:Channel,test:boolean){
  const max=ch==="email"?20:90;
  const [allowed]=await tx`
    insert into herewith.alert_limits as a(account,channel,utc_day,attempts,last_test)
    values(${account},${ch},(now() at time zone 'UTC')::date,1,case when ${test} then now() end)
    on conflict(account,channel) do update set
      attempts=case when a.utc_day=excluded.utc_day then a.attempts+1 else 1 end,
      utc_day=excluded.utc_day,last_test=coalesce(excluded.last_test,a.last_test)
    where (a.utc_day<>excluded.utc_day or a.attempts<${max})
      and (not ${test} or a.last_test is null or a.last_test<now()-interval '60 seconds')
    returning 1`;
  if(!allowed)throw limit();
  const [total]=await tx`
    insert into herewith.alert_totals as t(utc_day,emails,pushes)
    values((now() at time zone 'UTC')::date,${ch==="email"?1:0},${ch==="push"?1:0})
    on conflict(utc_day) do update set emails=t.emails+excluded.emails,pushes=t.pushes+excluded.pushes
    where t.emails+excluded.emails<=90 and t.pushes+excluded.pushes<=1800 returning 1`;
  if(!total)throw limit();
}

// Never take an address or account ID from a browser. The selected DFE email
// must still be verified and match the address when the person opted in.
export async function preferences(db:any,user:User,input:any,config:Config,send=deliver){
  const {op,id}=input;
  if(!operations.includes(op)||typeof id!=="string"||!uuid.test(id))throw missing();
  const sub=op==="subscribe"?await parseSubscription(input.subscription):undefined;
  const endpoint=sub?.endpoint??(input.endpoint?pushUrl(input.endpoint):"");
  if(["test-push","unsubscribe"].includes(op)&&!endpoint)throw new AlertError("Select your device first.");
  if(op==="email"&&typeof input.enabled!=="boolean")throw new AlertError("Choose an email preference.");
  const uid=user.id;
  const result=await db.begin(async(tx:any)=>{
    const [member]=await tx`
      select m.account, u.email from herewith.members m join auth.users u on u.id=m.account
      where m.account=${uid} and m.pair_id=${id} and u.deleted_at is null and u.email_confirmed_at is not null
        and lower(u.email)=lower(${user.email}) and (u.banned_until is null or u.banned_until<=now())
      for update of m`;
    if(!member)throw missing();
    const address=member.email;
    await tx`delete from herewith.alert_routes where account=${uid} and channel='email'
      and email_tag<>sha256(convert_to(lower(${address}),'UTF8'))`;
    if(op==="email"){
      if(input.enabled){
        if(!config.mail)throw sender();
        await tx`insert into herewith.alert_routes(account,channel,email_tag)
          values(${uid},'email',sha256(convert_to(lower(${address}),'UTF8'))) on conflict do nothing`;
      }else await tx`delete from herewith.alert_routes where account=${uid} and channel='email'`;
    }
    if(op==="subscribe"){
      const [others]=await tx`select count(*)::int as count from herewith.alert_routes where account=${uid} and channel='push' and endpoint<>${endpoint}`;
      if(others.count>=4)throw new AlertError("Four devices are already connected. Turn off push on another device first.");
      // Do not transfer ownership of another person's push subscription.
      const [saved]=await tx`insert into herewith.alert_routes as r(account,channel,endpoint,subscription)
        values(${uid},'push',${endpoint},${tx.json(sub)})
        on conflict(endpoint) where channel='push' do update set subscription=excluded.subscription
        where r.account=excluded.account returning id`;
      if(!saved)throw new AlertError("This device is already linked. Turn off its previous notifications first.",409);
    }
    if(op==="unsubscribe"){
      await tx`delete from herewith.alert_routes where account=${uid} and channel='push' and endpoint=${endpoint}`;
    }
    const routes=await tx`select id,channel,subscription from herewith.alert_routes
      where account=${uid} and (channel='email' or endpoint=${endpoint})`;
    const email=routes.find((r:any)=>r.channel==="email");
    const push=routes.find((r:any)=>r.channel==="push");
    const status={pushReady:!!config.vapid.publicKey,publicKey:config.vapid.publicKey,subscribed:!!push,
      emailEnabled:!!email,emailReady:!!config.mail,emailHint:address[0]+"•••@"+address.split("@").pop()};
    let job:Job|undefined;
    if(op==="test-email"||op==="test-push"){
      const useMail=op==="test-email";
      const route=useMail?email:push;
      if(!route)throw new AlertError("Turn on this alert first.");
      if(useMail&&!config.mail)throw sender();
      await reserve(tx,uid,route.channel,true);
      job={id:crypto.randomUUID(),route:route.id,test:true,target:useMail?{channel:"email",email:address}:{channel:"push",subscription:push.subscription}};
    }
    return {status,job};
  });
  if(result.job){
    const {target,id,route}=result.job;
    const outcome=await send(config,target,id,true);
    if(outcome==="expired")await db`delete from herewith.alert_routes where id=${route} and account=${uid}`;
    if(outcome!=="sent")throw new AlertError(outcome==="expired"?"This subscription expired. Refresh your settings and turn push on again.":"The service didn’t confirm your test. Check the channel and try again later.",502);
  }
  return result.status;
}

// Lock a destination for the short claim only. Re-evaluate current state before
// any retry. A new deadline, confirmation, cancellation or opt-out supersedes it.
async function claim(db:any,id:string,config:Config):Promise<Job|undefined>{
  return await db.begin(async(tx:any)=>{
    const [r]=await tx`select r.id,r.account,r.channel,r.subscription,r.enrolled,
        p.state,m.member_role,u.email,
        exists(select from herewith.alert_routes x where x.account=r.account and x.channel='push') as has_push
      from herewith.alert_routes r join herewith.members m on m.account=r.account
      join herewith.pairs p on p.id=m.pair_id join auth.users u on u.id=m.account
      where r.id=${id} and u.deleted_at is null and u.email_confirmed_at is not null
        and (u.banned_until is null or u.banned_until<=now())
        and (r.channel='push' or r.email_tag=sha256(convert_to(lower(u.email),'UTF8')))
      for update of r skip locked`;
    if(!r||(!config.mail&&r.channel==="email"))return;
    const keys=candidates(r.state,r.member_role,Date.now(),new Date(r.enrolled).getTime(),r.channel,r.has_push);
    if(!keys.length)return;
    const existing=await tx`select event,delivery,result,attempts,retry_at<=now() as due from herewith.alert_events
      where route=${id} and event=any(${tx.array(keys)}::text[])`;
    const known=new Set(existing.map((e:any)=>e.event));
    let pending=keys.filter(k=>!known.has(k));
    let delivery=crypto.randomUUID() as string;
    if(!pending.length){
      const retry=existing.filter((e:any)=>e.due&&e.attempts<3&&["sending","retry"].includes(e.result));
      if(!retry.length)return;
      delivery=retry[0].delivery;
      pending=retry.filter((e:any)=>e.delivery===delivery).map((e:any)=>e.event);
    }
    await reserve(tx,r.account,r.channel,false);
    await tx`insert into herewith.alert_events as a(route,event,delivery)
      select ${id}::uuid,k,${delivery}::uuid from unnest(${tx.array(pending)}::text[]) as k
      on conflict(route,event) do update set result='sending', updated=now(), attempts=a.attempts+1, retry_at=now()+interval '90 seconds'`;
    return {id:delivery,route:id,test:false,target:r.channel==="email"?
      {channel:"email",email:r.email}:{channel:"push",subscription:r.subscription}};
  });
}
export async function dispatch(db:any,config:Config,send=deliver){
  // Rotate through active participants. No personal details are returned to cron.
  const routes=await db`update herewith.alert_routes set checked=now() where id in (
      select id from herewith.alert_routes order by checked,id limit 24 for update skip locked
    ) returning id`;
  const counts={checked:routes.length,sent:0,skipped:0,errors:0};
  const worker=async()=>{
    while(routes.length){
      const {id}=routes.pop();
      try{
        const job=await claim(db,id,config);
        if(!job){counts.skipped++;continue}
        const outcome=await send(config,job.target,job.id,false);
        if(outcome==="expired")await db`delete from herewith.alert_routes where id=${id}`;
        else await db`update herewith.alert_events set result=case when ${outcome}='retry' and attempts>=3 then 'failed' else ${outcome} end,
            updated=now(),retry_at=now()+interval '60 seconds'*attempts
          where route=${id} and delivery=${job.id} and result='sending'`;
        if(outcome==="sent")counts.sent++;else counts.errors++;
      }catch{counts.errors++}
    }
  };
  await Promise.all(Array.from({length:Math.min(6,routes.length)},worker));
  return counts;
}
