"use client";
import {Login} from "./login";
import {logout} from "./session";
import React,{useEffect,useRef,useState} from "react";
import {X, Moon, Type, Bell, Check, Copy, Clock3, LockKeyhole, UsersRound, Heart, RotateCcw, LogOut} from "lucide-react";
import {unread, titles, notes, wall, when, type Action, type View} from "./family";
import {Entry,type Panel,type Controls} from "./sections";
const labels:Record<Panel,string>={
  activity:"Notifications & activity",settings:"Settings",pair:"Pair two accounts",unlink:"End this connection?",
  reset:"Reset the demo?",schedule:"Daily check-in",add:"Add a reminder",note:"Send Rose a note",
  remove:"Remove this reminder?",cancel:"Cancel this request?"
};
const asInput=(v:number)=>[Math.floor(v/60)%24,v%60].map(i=>String(i).padStart(2,"0")).join(":");
export function Sheet({c,view,panel,close,onLogin,big,toggle,night,switchTheme,error,busy,alerts,desktop,setDesktop}:{
  c:Controls;view:View;panel:{name:Panel;id?:string};close:()=>void;onLogin:()=>void;big:boolean;toggle:()=>void;night:boolean;switchTheme:()=>void;error:string;busy:boolean;alerts:string[];desktop:boolean;setDesktop:(v:boolean)=>void
}){
  const modal=useRef<HTMLDialogElement>(null);
  const {s,role,now,act,open}=c;
  const {name,id}=panel;
  const next=Math.ceil((wall(now)%1440+15)/15)*15;
  const [time,setTime]=useState(asInput(name==="schedule"?s.checkTime:next));
  const [day,setDay]=useState(next>=1440?1:0);
  const [title,setTitle]=useState(titles[0]);
  const [code,setCode]=useState("");
  const [copied,setCopied]=useState("");
  const [desktopMessage,setMessage]=useState("");
  const desktopAlerts=async()=>{
    if(desktop){setDesktop(false);setMessage("Browser alerts are off.");return}
    try{
      if(!("Notification" in window)||!window.isSecureContext)throw Error();
      const permission=await Notification.requestPermission();
      if(permission!=="granted"){setMessage("Browser alerts are off. You can still check the bell here.");return}
      const test=new Notification("Herewith",{body:"Test alert. Leave this tab open to receive updates.",silent:true,tag:"herewith-test"});
      test.onerror=()=>{setDesktop(false);setMessage("Browser alerts aren’t available here.")};
      setDesktop(true);setMessage("Test alert requested. If it didn’t appear, check your browser and device settings.");
    }catch{setDesktop(false);setMessage("This browser doesn’t support these alerts. Updates still appear in the app.")}
  };
  const [confirm,setConfirm]=useState(false);
  const [h,m]=time.split(":").map(Number);
  const submit=async(a:Action)=>{if(await act(a))close()};
  const current=view.invite && view.expires && view.expires>now ?view.invite:"";
  const copy=async()=>{try{await navigator.clipboard.writeText(current);setCopied("Copied")}catch{setCopied("Select the code to copy it.")}};
  useEffect(()=>{
    const el=modal.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  return <dialog ref={modal} onCancel={e=>{e.preventDefault();close()}} aria-labelledby="sheet-title" onClick={e=>{if(e.target===modal.current)close()}}>
    <div className="sheet"><div className="section-heading modal-top"><h2 id="sheet-title">{labels[name]}</h2><button className="icon" aria-label="Close" onClick={close}><X/></button></div>
    {error&&<div className="warning" role="alert">{error}</div>}
    <div className="sheet-content" inert={busy}>
      {name==="activity"&&<>
        <p className="hint">In-app alerts appear while Herewith is open. No texts, calls or emails are sent.</p>
        {!!alerts.length&&<div className="notice"><h3>Due or waiting</h3>{alerts.map((text,i)=><p key={i}>{text}</p>)}</div>}
        {unread(s,role).length>0&&<button className="solid" onClick={()=>submit({type:"read"})}><Check/>Mark caught up</button>}
        <div><h3>Recent activity</h3><p className="hint">{role==="caregiver"?"Marking updates as read tells Rose you saw her requests. They stay open.":"Reading updates leaves requests open."} Showing up to 100 events.</p>
          {s.logs.map(l=><Entry l={l} key={l.seq} now={now} newItem={l.from!==role&&l.seq>s.read[role]}/>)}
          {!s.logs.length&&<p className="empty">Your first check-in will appear here.</p>}</div>
      </>}
      {name==="settings"&&<>
        <div className="notice"><h3>{view.mode==="demo"?"Browser demo":"Paired test"}</h3>
          <p>{view.mode==="demo"?"Try both roles. Rose uses My day and Anna uses Caregiver. Your practice activity stays in this browser. It never sends a request to another person.":"You’re signed in as the "+(role==="client"?"person checking in.":"caregiver.")+" Your partner sees shared updates."}</p></div>
        <div><h3>Display</h3><button className="setting" onClick={switchTheme} aria-pressed={night}><Moon/>Night mode<span>{night?"On":"Off"}</span></button><button className="setting" onClick={toggle} aria-pressed={big}><Type/>Larger text<span>{big?"On":"Off"}</span></button></div>
        <div><h3>Reminders & alerts</h3><p>Times use Eastern time. Alerts appear here while the app is open. Missed items stay visible when you return.</p>
          {typeof Notification!=="undefined"&&<><button className="setting" aria-pressed={desktop} onClick={desktopAlerts}><Bell/>{desktop?"Turn off browser alerts":"Enable & test browser alerts"}</button>
          <p className="hint">Optional for this tab until reload. If the browser keeps it running in the background, alerts show no family details.</p>
          {desktopMessage&&<p role="status">{desktopMessage}</p>}</>}
          {role==="caregiver"&&<button className="setting" onClick={()=>open("schedule")}><Clock3/>Change check-in time</button>}
          <button className="setting" onClick={()=>open("activity")}><Bell/>Notifications & activity</button></div>
        <div><h3>Connection</h3>
          {view.mode==="demo"?<><button className="setting" onClick={()=>open("pair")}><UsersRound/>Pair two accounts</button>
            <button className="setting" onClick={()=>open("reset")}><RotateCcw/>Reset demo</button></>:<button className="setting" onClick={()=>open("unlink")}><UsersRound/>End pairing</button>}
          {view.signed&&<button className="setting" onClick={logout}><LogOut/>Sign out of Herewith</button>}
        </div>
        <p className="hint">DailyFlyer · Herewith prototype. Use sample information only. No emergency monitoring or medical record storage.</p>
      </>}
      {name==="pair"&&!view.signed&&<Login onLogin={onLogin}/>}
      {name==="pair"&&view.signed&&<>
        <div className="notice"><h3>Two signed-in testers</h3>
          <p>Sign in on a second device with a different verified DFE account. No invitation is sent. Share the code privately.</p></div>
        <p>Pairing starts a blank shared history. You’ll both see check-ins, reminders, notes and requests. Either person can end pairing and delete the shared history. The demo stays separate.</p>
        <h3>As Anna · Caregiver</h3>
        {current?<><p>Give this one-time code only to your test partner. It expires at {when(view.expires!,now)} Eastern.</p>
          <input aria-label="Your pairing code" readOnly value={current} onFocus={e=>e.target.select()}/>
          <div className="row"><button className="solid" onClick={copy}><Copy/>{copied||"Copy code"}</button><button className="outline" onClick={()=>act({type:"revoke"})}>Revoke code</button></div></>
          :<button className="outline" onClick={()=>{setCopied("");act({type:"invite"})}}><LockKeyhole/>Create a 10-minute code</button>}
        <h3>As Rose · My day</h3>
        <label>Caregiver’s code<input value={code} placeholder="Paste code" autoComplete="off" onChange={e=>setCode(e.target.value.trim())}/></label>
        <label className="agree"><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/>I agree to share my test activity with the person who gave me this code.</label>
        <button className="solid" disabled={!confirm||!code} onClick={()=>submit({type:"join",value:code})}>Pair as Rose</button>
      </>}
      {(name==="schedule"||name==="add")&&<form className="sheet-content" onSubmit={e=>{e.preventDefault();submit({type:name==="add"?"add":"set",value:title,day,minutes:h*60+m})}}>
        {name==="add"?<>
          <label>Reminder<select value={title} onChange={e=>setTitle(e.target.value)}>{titles.map(t=><option key={t}>{t}</option>)}</select></label>
          <label>Day<select value={day} onChange={e=>setDay(Number(e.target.value))}><option value={0}>Today</option><option value={1}>Tomorrow</option></select></label>
        </>:<p>Rose will see a daily prompt. If she hasn’t checked in after 30 minutes, her check-in is flagged as overdue in your view.</p>}
        <label>Time · Eastern<input type="time" required value={time} onChange={e=>setTime(e.target.value)}/></label>
        {name==="add"&&<p className="hint">This appears on both sides. Rose can mark it done. After 30 minutes, an unfinished reminder shows as overdue.</p>}
        <button className="solid" type="submit">{name==="add"?"Add reminder":"Save daily time"}</button>
      </form>}
      {name==="note"&&<><p>Choose a note to send to Rose’s screen.</p>
        {notes.map(n=><button key={n} className="preset" onClick={()=>submit({type:"note",value:n})}><Heart/>{n}</button>)}</>}
      {["reset","unlink","remove","cancel"].includes(name)&&<>
        <p>{name==="reset"?"This clears practice activity, requests and changes to reminders on this browser.":name==="unlink"?"This deletes shared activity for both testers and returns each to their own demo.":name==="remove"?"“"+(s.tasks.find(t=>t.id===id)?.title||"Reminder")+"” will leave both lists.":"Anna will see you no longer need "+(s.requests.find(r=>r.id===id)?.kind==="call"?"a call.":"a hand.")}</p>
        <div className="row"><button className="outline" onClick={close}>Go back</button><button className="danger" onClick={()=>submit({type:name,id})}>{
          name==="unlink"?"Delete & end pairing":name==="reset"?"Reset demo":name==="remove"?"Remove reminder":"Yes, cancel request"
        }</button></div>
      </>}
    </div>
    </div>
  </dialog>
}
