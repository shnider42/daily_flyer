"use client";
import React, {useState} from "react";
import {
  Check, CircleCheck, Phone, Heart, HandHeart, Clock3, Plus, Flower2, Footprints, CupSoda, Bell, MessageCircleHeart, Coffee,
  Sunrise, AlarmClock, Trash2, Undo2, Mail, Utensils, HeartHandshake, BookOpen, Cat, Timer, Hand, CheckCheck, X, Hourglass
} from 'lucide-react';
import {daily, dueLabel, minuteLabel, wall, when, dayAt, unread, type RequestItem, type Action, type Role, type Family, type Task, type Log} from "./family";

export type Panel = "activity"|"alerts"|"settings"|"schedule"|"add"|"pair"|"reset"|"unlink"|"note"|"cancel"|"remove";
export type Controls = {s:Family;role:Role;now:number;act:(a:Action)=>Promise<boolean>;open:(name:Panel,id?:string)=>void};
export function Portrait(){return <img src="/anna.webp" className="portrait" width="58" height="58" alt=""/>}
export function RequestRow({c,r}:{c:Controls;r:RequestItem}){
  const [minutes,setMinutes]=useState(15);
  const {role,now,act,open}=c, client=role==="client", call=r.kind==="call", late=now>=r.due;
  const detail=client&&r.seenAt&&(r.stage==="waiting"||r.stage==="again")?"Anna saw your request at "+when(r.seenAt,now)+". She hasn’t set a time yet.":{
    waiting:client?"Waiting for Anna to reply.":"Choose a time to let Rose know when to expect you.",
    promised:(client?"Anna will ":"You agreed to ")+(call?"call":"help")+" by "+when(r.due,now)+".",
    retry:client?"Anna tried to reach you. She’ll try again by "+when(r.due,now)+".":"No answer. Try again by "+when(r.due,now)+".",
    confirm:client?(call?"Anna says you spoke. Did you?":"Anna says she helped. Did you get what you needed?"):"Waiting for Rose to confirm.",
    again:client?"You reminded Anna. Waiting for her reply.":"Rose is still waiting."
  }[r.stage];
  const send=(type:string)=>act({type,id:r.id,minutes});
  const past=r.stage==="confirm"?"Confirmation overdue":r.stage==="waiting" || r.stage==="again"?"Reply overdue":"Follow-up overdue";
  return <article id={"request-"+r.id} tabIndex={-1} className={'request '+(late?'late':'')}>
    <div className="request-top">
      <span className={'symbol '+(call?'blue':'orange')}>{call?<Phone/>:<HandHeart/>}</span>
      <div className="grow"><h3>{client?(call?"Your call request":"Your request for help"):(call?"Rose asked for a call":"Rose asked for a hand")}</h3>
        <p className="meta">Requested at {when(r.at,now)}</p></div>
      {late&&<b className="flag">{past}</b>}
    </div>
    <p className="detail">{detail} {late&&client&&r.stage!=="confirm"?"If you can’t wait, call someone directly.":""}</p>
    {client?<div className="row">
      {r.stage==="confirm"&&<button className="solid" onClick={()=>send("close")}><Check/>{call?"Yes, we spoke":"Yes, I got help"}</button>}
      {((r.stage!=="waiting"&&r.stage!=="again")||late)&&<button className="outline" onClick={()=>send("again")}><Hourglass/>Still waiting</button>}
      <button className="quiet" onClick={()=>open("cancel",r.id)}><X/>Cancel request</button>
    </div>:<>
      {r.stage!=="confirm"&&<div className="row">
        <select aria-label="Response time" value={minutes} onChange={e=>setMinutes(+e.target.value)}>{[5,15,30,60].map(t=><option key={t} value={t}>In {t} min</option>)}</select>
        <button className="solid" onClick={()=>send("promise")}>{r.stage==="promised"?"Change time":call?"I’ll call":"I’ll help"}</button>
        <button className="outline" onClick={()=>send("try")}>No answer</button>
        <button className="outline" onClick={()=>send("report")}><CheckCheck/>{call?"We spoke":"I helped"}</button>
      </div>}
      {r.stage==="confirm"&&late&&<p className="meta">Follow up with Rose directly. This stays open until she replies.</p>}
    </>}
  </article>
}
function TaskSymbol({title}:{title:string}){
  const Icon=title==="Water the plants"?Flower2:title==="Take a walk"?Footprints:title==="Time for tea"?Coffee:title==="Drink water"?CupSoda:title==="Call a friend"?Phone:title==="Feed the cat"?Cat:title==="Stretch"?Hand:title==="Read for a while"?BookOpen:title==="Get the mail"?Mail:Utensils;
  return <span className="symbol task-icon"><Icon/></span>
}
export function TaskRow({t,c,holdTask}:{t:Task;c:Controls;holdTask?:(id:string)=>void}){
  const {now,role,act,open}=c;
  const tappedAt=React.useRef(-Infinity);
  const toggleDone=async()=>{
    if(performance.now()-tappedAt.current<750)return;
    tappedAt.current=performance.now();
    holdTask?.(t.id);
    if(!await act({type:t.done?"undo":"done",id:t.id}))holdTask?.("");
  };
  const due=!t.done && t.due<=wall(now);
  return <div className={"task "+(t.done?"finished":"")}>
    <TaskSymbol title={t.title}/>
    <div className="grow"><h3>{t.title}</h3>
      <p className={'meta '+(due?'due':'')}>{t.done?"Done at "+when(t.done,now):dueLabel(t.due,now)+(due?(t.due+30<=wall(now)?" · Overdue":" · Due now"):"")}</p></div>
    {role==="client"?<button className={t.done?"quiet":"outline done"} aria-label={(t.done?"Undo ":"Done with ")+t.title} onClick={toggleDone}>{t.done?<><Undo2/>Undo</>:<><Check/>Done</>}</button>
    :!t.done?<button className="icon" aria-label={"Remove "+t.title} onClick={()=>open("remove",t.id)}><Trash2 size={19}/></button>:<CircleCheck className="green-text"/>}
  </div>
}
export function Reminders({c}:{c:Controls}){
  const {s,now,role,open}=c;
  const tasks=s.tasks.filter(t=>!t.done||t.due>=dayAt(now));
  const today=tasks.filter(t=>t.due<dayAt(now)+1440), tomorrow=tasks.filter(t=>t.due>=dayAt(now)+1440), done=today.filter(t=>t.done).length;
  return <section className="box reminders"><div className="section-heading"><h2><Bell/> {role==="client"?"Today’s reminders":"Shared reminders"}</h2>
    {role==="caregiver"?<button className="textBtn" onClick={()=>open("add")}><Plus/>Add</button>:!!today.length&&<span className="count">{done} of {today.length} done</span>}</div>
    {!today.length && <p className="empty">No reminders for today.</p>}
    {today.map(t=><TaskRow key={t.id} t={t} c={c}/>)}
    {!!tomorrow.length&&<><h3 className="tomorrow">Tomorrow</h3>{tomorrow.map(t=><TaskRow key={t.id} t={t} c={c}/>)}</>}
  </section>
}
export function Connection({c}:{c:Controls}){
  const {s,act,open,now}=c;
  const latest=s.logs.find(l=>l.from==="caregiver" && l.note);
  const heart=s.logs.find(l=>l.topic==="heart");
  const sent=!!heart && heart.seq>(latest?.seq||0) && dayAt(heart.at)===dayAt(now);
  return <section className="box connection"><div className="section-heading"><h2><MessageCircleHeart/> From Anna</h2>
    <button className="textBtn" onClick={()=>open("activity")}>History</button></div>
    <div className="note"><Portrait/><div>
      <div className="from"><b>Anna</b><span>{latest?when(latest.at,now):"Your caregiver"}</span></div>
      <p>{latest?.note||"You’ll see Anna’s notes here."}</p></div></div>
    <button className={"heart "+(sent?"sent":"")} disabled={sent} onClick={()=>act({type:"heart"})}><Heart fill={sent?"currentColor":"none"}/>{sent?"Heart sent":"Send a heart"}</button>
  </section>
}
export function CheckStatus({c}:{c:Controls}){
  const {s,now,act,open}=c;
  const {has,late,due}=daily(s,now);
  return <section className="box check-status">
    <div className="section-heading"><h2><Sunrise/> Daily check-in</h2><button className="textBtn" onClick={()=>open("schedule")}>Edit time</button></div>
    <div className="status-body">
      <span className={'symbol '+(has?'green':late?'orange':'blue')}>{has?<CircleCheck/>:late?<AlarmClock/>:<Clock3/>}</span>
      <div><h3>{has?"Rose checked in at "+when(s.checked,now):late?"Check-in overdue":"Check-in · "+dueLabel(due,now)}</h3>
      <p className="meta">{has?(s.acknowledged?"You acknowledged it at "+when(s.acknowledged,now):"Let Rose know you saw it."):late?"Due "+dueLabel(due,now)+". Contact Rose directly if you’re concerned.":"You’ll see a notice here if it’s 30 minutes late."}</p>
      </div>
    </div>
    {!!s.asked&&<p className="notice">You asked Rose to check in at {when(s.asked,now)}. Waiting for her reply.</p>}
    <div className="row">
      {has&&!s.acknowledged&&<button className="solid" onClick={()=>act({type:"ack"})}><CheckCheck/>I saw this</button>}
      {!s.asked&&<button className={has?"outline":"solid"} onClick={()=>act({type:"ask"})}>Ask for a check-in</button>}
    </div>
  </section>
}
export function dateText(now:number){
  return new Date(now).toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric",timeZone:"America/New_York"});
}
export function Entry({l,now,newItem}:{l:Log;now:number;newItem:boolean}){
  const Icon=l.topic==="call"?Phone:l.topic==="help"?HandHeart:l.topic==="heart"?Heart:l.topic==="note"?MessageCircleHeart:l.topic==="task"?Bell:l.topic==="schedule"?Timer:l.topic==="ask"?HeartHandshake:CheckCheck;
  return <div className="entry">
    <span className={"symbol "+(newItem?"green":"gray")}><Icon/></span>
    <div><h4>{l.text}</h4>{l.note&&<p>{l.note}</p>}<p className="meta">{when(l.at,now)}{newItem&&<strong> · New</strong>}</p></div>
  </div>
}
export function Catchup({c}:{c:Controls}){
  const {s,role,now,act,open}=c, items=unread(s,role);
  return <section className="box catch">
    <div className="section-heading"><h2><Clock3/>Catch up</h2><button className="textBtn" onClick={()=>open("activity")}>All activity</button></div>
    {items.length?<><p className="meta">{items.length} new {items.length===1?"update":"updates"} from Rose</p>
    {items.slice(0,3).map(l=><Entry key={l.seq} l={l} now={now} newItem/>)}
    <button className="outline wide" onClick={()=>items.length>3?open("activity"):act({type:"read"})}>{items.length>3?"See all updates":"Mark caught up"}</button></>:<p className="empty">No new updates from Rose.</p>}
    <p className="hint">Marking updates as read lets Rose know you saw her requests. They stay open.</p>
  </section>
}
