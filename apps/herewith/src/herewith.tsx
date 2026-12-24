"use client";
import {familyRequest,logout} from "./session";
import React,{useState,useEffect,useCallback,useRef} from "react";
import {Bell,CalendarDays,Check,CheckCheck,Clock3,HandHeart,House,LockKeyhole,MessageCircleHeart,Phone,Settings,UsersRound,WifiOff,Heart,Sunrise} from "lucide-react";
import {daily,minuteLabel,when,wall,unread,type View,type Role,type Action} from "./family";
import {RequestRow,Reminders,Connection,CheckStatus,Catchup,dateText,type Panel,type Controls} from "./sections";
import {Sheet} from "./sheet";

function Client({c}:{c:Controls}){
  const {now,s,act}=c;
  const hour=Math.floor((wall(now)%1440)/60);
  const greeting=hour<12?"morning":hour<18?"afternoon":"evening";
  const {has,ready}=daily(s,now);
  const checked=has&&!s.asked;
  const call=s.requests.find(r=>r.kind==="call"),help=s.requests.find(r=>r.kind==="help");
  const status=(kind:"call"|"help")=>{
    const item=kind==="call"?call:help;
    if(!item)return kind==="call"?"Ask Anna to call":"For everyday tasks";
    return item.stage==="confirm"?"Please confirm":item.stage==="promised"?"By "+when(item.due,now):item.stage==="retry"?"Anna tried to call":item.seenAt?"Seen by Anna":"Waiting for a reply";
  };
  return <main className="wrap client">
    <section className="greeting">
      <div className="art" aria-hidden="true"/>
      <div className="greeting-text">
        <p className="date"><CalendarDays/>{dateText(now)}</p>
        <h1>Good {greeting}, Rose!</h1>
        <p className="prompt" aria-live="polite">{s.asked?"Anna asked you to check in.":checked?(s.acknowledged?"Anna saw your check-in at "+when(s.acknowledged,now)+".":"You checked in at "+when(s.checked,now)+". Waiting for Anna."):"How are you doing today?"}</p>
      </div>
    </section>
    <div className="actions">
      <button className="action green" onClick={()=>act({type:"ok"})} disabled={checked}>
        <span className="symbol">{checked?<CheckCheck/>:<Check strokeWidth={3}/>}</span>
        <span><b>{checked?"Checked in":"I’m okay"}</b><small>{checked?when(s.checked,now):"Let Anna know"}</small></span>
      </button>
      <button className="action blue" onClick={()=>act({type:"call"})} disabled={!!call}>
        <span className="symbol"><Phone/></span><span><b>{call?"Call requested":"Call me"}</b><small>{status("call")}</small></span>
      </button>
      <button className="action orange" onClick={()=>act({type:"help"})} disabled={!!help}>
        <span className="symbol"><HandHeart/></span><span><b>{help?"Help requested":"I need a hand"}</b><small>{status("help")}</small></span>
      </button>
    </div>
    <div aria-live="polite" className="active">{s.requests.map(r=><RequestRow key={r.id} c={c} r={r}/>)}</div>
    <div className="columns client-cols">
      <Reminders c={c}/><Connection c={c}/>
    </div>
    <section className="daily-strip"><Sunrise/><div><b>Daily check-in · {minuteLabel(s.checkTime)}</b>
      <p>{checked?(s.acknowledged?"Anna saw your check-in.":"Your check-in is waiting for Anna."):(ready?"It’s time to check in. ":"")+"Tap “I’m okay” or ask Anna for a call."}</p></div></section>
  </main>
}
function Caregiver({c}:{c:Controls}){
  const {s,now,open}=c;
  return <main className="wrap caregiver">
    <div className="overview">
      <div><p className="date"><CalendarDays/>{dateText(now)}</p><h1>Rose’s day</h1></div>
      <div className="row">
        <button className="outline" onClick={()=>open("note")}><MessageCircleHeart/>Send a note</button>
        <button className="solid" onClick={()=>open("add")}><Bell/>Add reminder</button>
      </div>
    </div>
    <div className="columns">
      <div className="stack">
        <section className="box requests">
          <div className="section-heading"><h2><HandHeart/>Open requests</h2><span className="count">{s.requests.length} open</span></div>
          {s.requests.length?s.requests.map(r=><RequestRow key={r.id} c={c} r={r}/>):<p className="empty">No open requests from Rose.</p>}
          <p className="hint">After a call or visit, Rose confirms you connected.</p>
        </section>
        <CheckStatus c={c}/>
      </div>
      <div className="stack"><Catchup c={c}/><Reminders c={c}/></div>
    </div>
  </main>
}
function notices(c:Pick<Controls,"s"|"role"|"now">){
  const {s,role,now}=c;
  const result:string[]=[];
  const dailyState=daily(s,now);
  if(role==="client"&&(dailyState.ready||s.asked))result.push(s.asked?"Anna asked for a check-in.":"Your daily check-in is due.");
  if(role==="caregiver"&&dailyState.late)result.push("Rose’s check-in is overdue.");
  s.requests.forEach(r=>{
    const subject=r.kind==="call"?"Call":"Help";
    if(now>=r.due)result.push(subject+" · "+(r.stage==="confirm"?"Confirmation overdue":"Follow-up overdue"));
    else if(role==="client"&&r.stage==="confirm")result.push(subject+" · Please confirm.");
    else if(role==="caregiver"&&r.stage!=="confirm")result.push(subject+" · Follow up by "+when(r.due,now));
  });
  s.tasks.filter(t=>!t.done&&wall(now)>=t.due+(role==="caregiver"?30:0)).forEach(t=>result.push(t.title+(t.due+30<=wall(now)?" is overdue.":" is due.")));
  return result;
}
export default function Herewith(){
  const [view,setView]=useState<View|null>(null), [demoRole,selectRole]=useState<Role>("client");
  const [desktop,setDesktop]=useState(false);
  const [big,setBig]=useState(false),[busy,setBusy]=useState(false), [error,setError]=useState(""),[offline,setOffline]=useState(false),[signIn,setSignIn]=useState(false);
  const [panel,setPanel]=useState<{name:Panel;id?:string}|null>(null);
  const [toast,setToast]=useState("");
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const enabled=useRef(false),activeRole=useRef<Role>("client");
  const polling=useRef(false),inFlight=useRef(false),readSeq=useRef(0),previous=useRef<View|null>(null);
  const toastMsg=useCallback((msg:string)=>{
    clearTimeout(timer.current);setToast(msg);timer.current=setTimeout(()=>setToast(""),4200)
  },[]);
  const load=useCallback(async(action?:Action,role?:Role,expected?:View)=>{
    if(inFlight.current||(!action&&polling.current))return false;
    const seq=++readSeq.current;
    if(action){inFlight.current=true;setBusy(true);setError("")}else polling.current=true;
    try{
      const response=await familyRequest(action,role,expected||previous.current||undefined);
      if(seq!==readSeq.current)return false;
      if(response.status===401){setSignIn(true);setPanel(null);setView(null);return false}
      if(response.status>=500)throw Error();
      const result=await response.json();
      if(seq!==readSeq.current)return false;
      if(!response.ok){if(!action)setOffline(true);setError((result as {message?:string}).message||"That didn’t work. Please try again.");return false}
      const next=result as View;
      const prior=previous.current;
      if(!action && prior && prior.id===next.id && enabled.current && document.hidden){
        const currentRole=next.mode==="demo"?activeRole.current:next.mode;
        const incoming=next.data.logs.some(l=>l.seq>prior.data.seq && l.from!==currentRole);
        const newlyDue=notices({s:next.data,now:next.now,role:currentRole}).length>notices({s:prior.data,now:prior.now,role:currentRole}).length;
        if(incoming||newlyDue){
          try{
            if(Notification.permission!=="granted")throw Error();
            const notification=new Notification("Herewith",{body:"You have a new update or reminder. Open Herewith to review it.",tag:"herewith-activity",silent:true});
            notification.onclick=()=>{window.focus();notification.close()};
          }catch{enabled.current=false;setDesktop(false)}
        }
      }
      if(prior && prior.id!==next.id) {
        setPanel(null);selectRole("client");
        toastMsg(next.mode==="demo"?"Pairing ended. Back in your browser demo.":"Paired. You’re using the "+(next.mode==="client"?"My day":"caregiver")+" view.");
      }
      if(!action && prior && prior.id===next.id && next.version>prior.version && next.data.seq>prior.data.seq){
        toastMsg(next.data.logs[0]?.text||"New update");
      }
      if(!action && prior && prior.id===next.id && prior.data.seq===next.data.seq){
        const due=next.data.tasks.find(t=>!t.done&&wall(prior.now)<t.due&&wall(next.now)>=t.due);
        if(due)toastMsg(due.title+" is due.");
        else if(next.data.requests.some(r=>r.due>prior.now&&r.due<=next.now))toastMsg("Follow-up is due. Check open requests.");
        else if(!daily(prior.data,prior.now).late&&daily(next.data,next.now).late) toastMsg("Daily check-in overdue.");
        else if(!daily(prior.data,prior.now).ready&&daily(next.data,next.now).ready) toastMsg("Time to check in.");
      }
      previous.current=next;
      setView(next);setOffline(false);setSignIn(false);
      if(action)setError("");
      return true;
    }catch{
      if(seq===readSeq.current){setOffline(true);if(action)setError("Couldn’t confirm that update. Check activity before trying again.")}
      return false;
    }finally{
      if(action){inFlight.current=false;setBusy(false)}else polling.current=false;
    }
  },[toastMsg]);
  useEffect(()=>{
    try{setBig(localStorage.getItem("herewith-size")==="large");selectRole(sessionStorage.getItem("herewith-view")==="caregiver"?"caregiver":"client")}catch{}
    const refresh=()=>{if(!document.hidden || enabled.current)void load()};
    refresh();
    const id=setInterval(refresh,6500);
    window.addEventListener("storage",refresh);window.addEventListener("online",refresh);document.addEventListener("visibilitychange",refresh);
    return ()=>{clearInterval(id);clearTimeout(timer.current);window.removeEventListener("storage",refresh);window.removeEventListener("online",refresh);document.removeEventListener("visibilitychange",refresh)}
  },[load]);
  const toggle=()=>{setBig(v=>!v);try{localStorage.setItem("herewith-size",big?"normal":"large")}catch{}};
  const change=(r:Role)=>{
    setToast("");setError("");selectRole(r);
    try{sessionStorage.setItem("herewith-view",r)}catch{}
  };
  const open=(name:Panel,id?:string)=>{setError("");setPanel({name,id})};
  const close=()=>{setPanel(null);setError("")};
  if(!view)return <div className="loading"><div className="brand"><img src="/favicon.svg" alt=""/>Herewith</div>
    {signIn?<><p>Your DFE session ended.</p><button className="solid" onClick={logout}>Return to the demo</button></>:offline?<><p>Unable to load your day. Check your connection.</p><button className="solid" onClick={()=>load()}>Try again</button><button className="quiet" onClick={logout}>Sign out and use demo</button></>:<p role="status">Opening your day…</p>}</div>;
  const role=view.mode==="demo"?demoRole:view.mode;
  activeRole.current=role;
  const {data:s,now}=view;
  const act=async(a:Action)=>{
    const ok=await load(a,role,view);
    if(ok){
      const msgs:Record<string,string>={ok:"You checked in. Anna can see it now.",heart:"Heart sent to Anna",call:"Call requested. Waiting for Anna.",help:"Help requested. Waiting for Anna.",ack:"Rose can see you saw her check-in.",ask:"Check-in requested",done:"Marked done. Anna can see this.",note:"Note sent to Rose",add:"Reminder added",read:"You’re caught up",reset:"Demo reset",report:"Waiting for Rose to confirm",close:"Thanks for confirming.",again:"Anna can see you’re still waiting.",promise:"Rose can see your plan.",try:"Try again in 15 minutes.",set:"Check-in time updated"};
      if(msgs[a.type])toastMsg((view.mode==="demo"?"Demo · ":"")+msgs[a.type]);
    }else if(!inFlight.current)void load();
    return ok;
  };
  const c:Controls={s,now,role,act,open};
  const alerts=notices(c);
  const count=unread(s,role).length;
  return <div className={'app '+(big?'big':'')} aria-busy={busy}>
    <header><div className="wrap top">
      <div className="brand"><img src="/favicon.svg" alt=""/>Herewith<span className="badge">{view.mode==="demo"?"Demo":"Test"}</span></div>
      {view.mode==="demo"?<nav aria-label="Demo views">
        <button aria-pressed={role==="client"} onClick={()=>change("client")}><House/>My day</button>
        <button aria-pressed={role==="caregiver"} onClick={()=>change("caregiver")}><UsersRound/>Caregiver</button>
      </nav>:<div className="paired"><LockKeyhole/>{role==="client"?"Rose · My day":"Anna · Caregiver"}</div>}
      <div className="tools">
        <button className="icon font" aria-label="Larger text" title="Larger text" aria-pressed={big} onClick={toggle}>A<span>a</span></button>
        <button className="icon" aria-label={'Notifications, '+count+(count===1?' unread update, ':' unread updates, ')+alerts.length+(alerts.length===1?' reminder':' reminders')} title="Notifications" onClick={()=>open("activity")}><Bell/>{!!(alerts.length||count)&&<span className="dot"/>}</button>
        <button className="icon" aria-label="Settings" title="Settings" onClick={()=>open("settings")}><Settings/></button>
      </div>
    </div></header>
    {view.mode==="demo"&&<div className="wrap demo-line"><span>Practice mode · No one is contacted</span><button className="textBtn" onClick={()=>open("pair")}><LockKeyhole/>{view.invite?"Pairing code":"Pair accounts"}</button></div>}
    {offline&&<div className="wrap warning" role="alert"><WifiOff/> Disconnected. Updates may be out of date. <button className="quiet" onClick={()=>load()}>Retry</button>{view.signed&&<button className="quiet" onClick={logout}>Sign out</button>}</div>}
    {!!error&&!panel&&<div className="wrap warning" role="alert">{error}<button className="quiet" onClick={()=>setError("")}>Dismiss</button></div>}
    <div inert={busy||offline}>{role==="client"?<Client c={c}/>:<Caregiver c={c}/>}</div>
    <footer className="wrap"><span><LockKeyhole/>{view.mode==="demo"?"Browser demo · Fictional family":"Paired prototype · Sample names"}</span><span>Eastern time · Alerts only while open · For everyday help, not emergencies</span></footer>
    <div className={'toast '+(toast&&!panel?'show':'')} role="status">{toast&&!panel?<><Check/>{toast}</>:null}</div>
    {panel&&<Sheet key={panel.name} c={c} view={view} panel={panel} onLogin={()=>{polling.current=false;void load()}} close={close} big={big} toggle={toggle} error={error} busy={busy||offline} alerts={alerts} desktop={desktop} setDesktop={v=>{enabled.current=v;setDesktop(v)}}/>}
  </div>
}
