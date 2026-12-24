// A bounded history of preset interactions. No free-text health notes or contact information.
export type Role = "client" | "caregiver";
export type RoleMode = Role | "demo";
export type Kind = "call" | "help";
export type Stage = "waiting" | "promised" | "retry" | "confirm" | "again";
export type RequestItem = {id:string; kind:Kind; stage:Stage; seenAt?:number; at:number; updated:number; due:number};
export type Task = {id:string; title:string; due:number; done:number};
export type Log = {seq:number; from:Role; at:number; text:string; note?:string; topic:string};
export type Family = {
  start:number; checkTime:number; checked:number; asked:number; acknowledged:number;
  requests:RequestItem[]; tasks:Task[]; logs:Log[]; seq:number; read:Record<Role,number>;
};
export type View = {signed?:boolean; id:string; version:number; mode:RoleMode; data:Family; now:number; invite?:string; expires?:number};
export type Action = {type:string; id?:string; value?:string; minutes?:number; day?:number};
export const titles = ["Eat breakfast","Take a walk","Water the plants","Have lunch","Call a friend","Read for a while","Drink water","Have dinner","Feed the cat","Get the mail","Time for tea","Stretch"];
export const notes = ["Thinking of you! Hope you have a lovely day.","I’m home. Let me know if you need anything.","I’m on my way over.","I love you!","I’ll be away from my phone for a little while."];
export const zone = "America/New_York";
const clock = new Intl.DateTimeFormat("en-US",{timeZone:zone,year:"numeric",month:"numeric",day:"numeric",hour:"numeric",minute:"numeric",hourCycle:"h23"});
// Minutes on the shared Eastern wall clock for dates and recurring reminders only.
// Response deadlines and log entries always use real elapsed milliseconds.
export function wall(time:number) {
  const p=Object.fromEntries(clock.formatToParts(time).map(i=>[i.type,Number(i.value)]));
  return Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute)/60000;
}
export const dayAt = (t:number)=>Math.floor(wall(t)/1440)*1440;
export const minuteLabel = (n:number)=> {
  const hour = Math.floor(n/60)%24;
  return (hour%12||12)+":"+String(n%60).padStart(2,"0")+(hour>=12?" PM":" AM");
};
export function when(t:number,now:number) {
  const a=dayAt(t), b=dayAt(now);
  return (a===b?"":a===b-1440?"Yesterday, ":a===b+1440?"Tomorrow, ":new Date(t).toLocaleDateString("en-US",{timeZone:zone,month:"short",day:"numeric"})+", ")+minuteLabel(wall(t));
}
export function dueLabel(due:number,now:number) {
  const d = due-dayAt(now);
  return (d<0?new Date(due*60000).toLocaleDateString("en-US",{timeZone:"UTC",month:"short",day:"numeric"})+", ":d>=1440?"Tomorrow, ":"")+minuteLabel(due);
}
export function daily(s:Family,now:number) {
  const today=dayAt(now), has=!!s.checked && dayAt(s.checked)===today;
  const first=dayAt(s.start)+s.checkTime;
  const due=s.checked?dayAt(s.checked)+1440+s.checkTime:first+(wall(s.start)>first?1440:0);
  return {has,due,late:!has && wall(now)>=due+30,ready:!has && wall(now)>=due};
}
export function fresh(now:number,demo:boolean):Family {
  const d=dayAt(now);
  const s:Family={start:demo?now-Math.min(12*60,wall(now)%1440)*60000:now,checkTime:600,checked:0,asked:0,acknowledged:0,requests:[],tasks:[],logs:[],seq:0,read:{client:0,caregiver:0}};
  if(demo){
    s.tasks=[{id:"plants",title:"Water the plants",due:d+10*60,done:0},{id:"walk",title:"Take a walk",due:d+14*60,done:0},{id:"tea",title:"Time for tea",due:d+16*60,done:0}];
    log(s,"caregiver","Anna sent a note",now-12*60000,"note",notes[0]);
  }
  return s;
}
function log(s:Family,from:Role,text:string,at:number,topic:string,note?:string) {
  s.logs.unshift({seq:++s.seq,from,text,at,topic,...(note?{note}:{})});
  s.logs=s.logs.slice(0,100);
}
export function unread(s:Family,r:Role) {
  return s.logs.filter(l=>l.from!==r && l.seq>s.read[r]);
}
export class Invalid extends Error {}
function check(valid:unknown,message="That action is no longer available."):asserts valid {
  if(!valid) throw new Invalid(message);
}
export function apply(old:Family,role:Role,a:Action,now:number):Family{
  const s=structuredClone(old);
  const byClient=role==="client";
  const write=(text:string,topic:string,note?:string)=>log(s,role,text,now,topic,note);
  const r=s.requests.find(x=>x.id===a.id);
  const m=Number(a.minutes);
  const subject=r?.kind==="call"?"call":"help";
  const task=s.tasks.find(x=>x.id===a.id);
  switch(a.type){
    case "read":
      s.read[role]=s.seq;
      if(!byClient)for(const item of s.requests){
        if(!item.seenAt && (item.stage==="waiting"||item.stage==="again")){
          item.seenAt=now;
          write(item.stage==="again"?"Anna saw that Rose is still waiting":item.kind==="call"?"Anna saw the call request":"Anna saw the request for help",item.kind);
        }
      }
      break;
    case "ok":
      check(byClient);
      s.checked=now; s.asked=0; s.acknowledged=0;
      write("Rose checked in. “I’m okay.”","ok"); break;
    case "ack":
      check(!byClient && s.checked && !s.acknowledged);
      s.acknowledged=now;
      write("Anna saw your check-in","ack"); break;
    case "ask":
      check(!byClient && !s.asked);
      s.asked=now;
      write("Anna asked Rose to check in","ask"); break;
    case "call": case "help":
      check(byClient && !s.requests.some(req=>req.kind===a.type));
      s.requests.push({id:crypto.randomUUID(),kind:a.type,stage:"waiting",at:now,updated:now,due:now+15*60000});
      write(a.type==="call"?"Rose asked for a call":"Rose asked for a hand",a.type); break;
    case "promise":
      check(!byClient && r && r.stage!=="confirm" && [5,15,30,60].includes(m));
      r.stage="promised"; r.updated=now; r.due=now+m*60000;
      write((subject==="call"?"Anna will call by ":"Anna will help by ")+when(r.due,now),subject); break;
    case "try":
      check(!byClient && r && r.stage!=="confirm");
      r.stage="retry"; r.updated=now; r.due=now+15*60000;
      write("Anna tried to reach Rose. Next try by "+when(r.due,now),subject);break;
    case "report":
      check(!byClient && r && r.stage!=="confirm");
      r.stage="confirm"; r.updated=now; r.due=now+30*60000;
      write(subject==="call"?"Anna says you spoke. Please confirm.":"Anna says she helped. Please confirm.",subject);break;
    case "again":
      check(byClient && r);
      r.stage="again";delete r.seenAt;r.updated=now; r.due=now+15*60000;
      write("Rose is still waiting for "+(subject==="call"?"a call":"help"),subject);break;
    case "close": case "cancel":
      check(byClient && r && (a.type==="cancel"||r.stage==="confirm"));
      s.requests=s.requests.filter(x=>x.id!==r.id);
      write(a.type==="close"?(subject==="call"?"Rose confirmed you spoke":"Rose confirmed she got help"):"Rose canceled the request for "+(subject==="call"?"a call":"help"),subject);break;
    case "note":
      check(!byClient && a.value && notes.includes(a.value));
      write("Anna sent a note","note",a.value);break;
    case "heart":
      check(byClient);
      write("Rose sent a heart","heart"); break;
    case "set":
      check(!byClient && Number.isInteger(m) && m>=0 && m<1440);
      s.checkTime=m; write("Anna set daily check-in for "+minuteLabel(m),"schedule"); break;
    case "add":{
      check(!byClient && a.value && titles.includes(a.value) && Number.isInteger(m) && m>=0 && m<1440 && (a.day===0||a.day===1));
      const due=dayAt(now)+m+1440*a.day;
      check(due>=wall(now),"Choose a time that hasn’t passed, or select tomorrow.");
      check(!s.tasks.some(t=>t.title===a.value && t.due===due),"This reminder is already on the list.");
      s.tasks=s.tasks.filter(t=>!t.done || t.due>=dayAt(now));
      check(s.tasks.length<30,"There’s room for 30 reminders. Remove one before adding another.");
      s.tasks.push({id:crypto.randomUUID(),title:a.value,done:0,due});
      s.tasks.sort((a,b)=>a.due-b.due);
      write("Anna added “"+a.value+"” for "+dueLabel(due,now),"task");break;
    }
    case "remove":
      check(!byClient && task && !task.done);s.tasks=s.tasks.filter(t=>t.id!==a.id);
      write("Anna removed “"+task.title+"”","task");break;
    case "done": case "undo":
      check(byClient && task && (a.type==="done"?!task.done:task.done));
      task.done=a.type==="done"?now:0;
      write("Rose "+(task.done?"finished":"reopened")+" “"+task.title+"”","task");break;
    default: throw new Invalid("Unknown action.");
  }
  return s;
}
