"use client";
import {familyRequest,logout} from "./session";
import React,{useState,useEffect,useCallback,useRef} from "react";
import {Bell,Sun,Moon,CalendarDays,Check,CheckCheck,Clock3,HandHeart,House,LockKeyhole,MessageCircleHeart,Phone,Settings,UsersRound,X,WifiOff,Heart,Sunrise} from "lucide-react";
import {daily,minuteLabel,when,wall,unread,type View,type Role,type Action} from "./family";
import {RequestRow,TaskRow,Reminders,Connection,CheckStatus,Catchup,dateText,type Panel,type Controls} from "./sections";
import {Sheet} from "./sheet";

function Client({c}:{c:Controls}){
  const [tab,setTab]=useState<"home"|"reminders"|"anna">("home");
  const [recentTask,setRecentTask]=useState("");
  useEffect(()=>{
    if(!recentTask)return;
    const timeout=setTimeout(()=>setRecentTask(""),10000);
    return ()=>clearTimeout(timeout);
  },[recentTask]);
  const [phone,setPhone]=useState(()=>matchMedia("(max-width:740px)").matches);
  useEffect(()=>{
    const q=matchMedia("(max-width:740px)");
    const update=()=>{setPhone(q.matches);setTab("home")};
    q.addEventListener("change",update);
    return ()=>q.removeEventListener("change",update);
  },[]);
  const go=(to:typeof tab)=>{
    setRecentTask("");
    setTab(to);
    requestAnimationFrame(()=>{
      window.scrollTo({top:0,behavior:"instant"});
      document.getElementById("client-main")?.focus({preventScroll:true});
    });
  };
  const showRequest=(id:string)=>{
    const item=document.getElementById("request-"+id);
    item?.focus({preventScroll:true});
    item?.scrollIntoView({block:"center"});
  };
  const {now,s,act}=c;
  const hour=Math.floor((wall(now)%1440)/60);
  const greeting=hour<12?"morning":hour<18?"afternoon":"evening";
  const {has,ready}=daily(s,now);
  const checked=has&&!s.asked;
  const call=s.requests.find(r=>r.kind==="call"),help=s.requests.find(r=>r.kind==="help");
  const status=(kind:"call"|"help")=>{
    const item=kind==="call"?call:help;
    if(!item)return kind==="call"?"Ask Anna to call":"For everyday tasks";
    return item.stage==="confirm"?"Tap to confirm":item.due<=now?"Still waiting · View":item.stage==="promised"?"By "+when(item.due,now):item.stage==="retry"?"Anna tried to call":item.seenAt?"Seen by Anna":"Waiting for a reply";
  };
  const due=s.tasks.filter(t=>!t.done&&t.due<=wall(now));
  // Hold the completed row briefly so the next task doesn't move under a second tap.
  const next=s.tasks.find(t=>t.id===recentTask)??s.tasks.find(t=>!t.done && t.due<Math.floor(wall(now)/1440)*1440+1440);
  const news=unread(s,"client");
  const showHome=!phone||tab==="home";
  const hasReply=s.requests.some(r=>r.stage==="confirm"||r.due<=now);
  return <>
    <main id="client-main" className={"wrap client page-"+tab} tabIndex={-1}>
    {showHome&&<>
    <section className="greeting">
      <div className="art" aria-hidden="true"/>
      <div className="greeting-text">
        <p className="date"><CalendarDays/>{dateText(now)}</p>
        <h1><span className="full-hello">Good {greeting},</span><span className="short-hello">Hi,</span> Rose!</h1>
        <p className={"prompt"+(s.asked||checked?"":" welcome")} aria-live="polite">{s.asked?"Anna asked you to check in.":checked?(s.acknowledged?"Anna saw your check-in at "+when(s.acknowledged,now)+".":"You checked in at "+when(s.checked,now)+". Waiting for Anna."):"How are you doing today?"}</p>
      </div>
    </section>
    <div className="actions">
      <button className="action green" onClick={()=>act({type:"ok"})} disabled={checked}>
        <span className="symbol">{checked?<CheckCheck/>:<Check strokeWidth={3}/>}</span>
        <span><b>{checked?"Checked in":"I’m okay"}</b><small>{checked?when(s.checked,now):"Let Anna know"}</small></span>
      </button>
      <button className="action blue" onClick={()=>call?showRequest(call.id):act({type:"call"})} aria-controls={call?"request-"+call.id:undefined}>
        <span className="symbol"><Phone/></span><span><b>{call?"Call requested":"Call me"}</b><small>{status("call")}</small></span>
      </button>
      <button className="action orange" onClick={()=>help?showRequest(help.id):act({type:"help"})} aria-controls={help?"request-"+help.id:undefined}>
        <span className="symbol"><HandHeart/></span><span><b>{help?"Help requested":"I need a hand"}</b><small>{status("help")}</small></span>
      </button>
    </div>
    </>}
    {(showHome||tab==="anna")&&<div aria-live="polite" className="active">{s.requests.map(r=><RequestRow key={r.id} c={c} r={r}/>)}</div>}
    {phone&&tab==="home"&&next&&<section className="box next-task">
      <h2 aria-live="polite">{next.done?<><CheckCheck/>Completed</>:<><Clock3/>{due.length?"Due now":"Up next"}</>}</h2>
      <TaskRow key={next.id} c={c} t={next} holdTask={setRecentTask}/>
    </section>}
    {(!phone||tab!=="home")&&<div className="columns client-cols">
      {(!phone||tab==="reminders")&&<Reminders c={c}/>}
      {(!phone||tab==="anna")&&<Connection c={c}/>}
    </div>}
    {(!phone||tab==="reminders")&&<section className="daily-strip"><Sunrise/><div><b>Daily check-in · {minuteLabel(s.checkTime)}</b>
      <p>{checked?(s.acknowledged?"Anna saw your check-in.":"Your check-in is waiting for Anna."):(ready?"It’s time to check in. ":"")+"Tap “I’m okay” or ask Anna for a call."}</p>
      {phone&&!checked&&<button className="solid wide" onClick={()=>act({type:"ok"})}><Check/>I’m okay</button>}</div></section>}
    {phone&&tab==="anna"&&<div className="actions">
      <button className="action blue" onClick={()=>call?showRequest(call.id):act({type:"call"})}>
        <span className="symbol"><Phone/></span><span><b>{call?"Call requested":"Call me"}</b><small>{status("call")}</small></span>
      </button>
    </div>}
    </main>
    {phone&&<div className="dock" role="navigation" aria-label="My day navigation">
      <button aria-label={hasReply||s.asked?"Home, response needed":"Home"} aria-current={tab==="home"?"page":undefined} onClick={()=>go("home")}><span><House/>{(hasReply||!!s.asked)&&<i/>}</span>Home</button>
      <button aria-current={tab==="reminders"?"page":undefined} aria-label={due.length?"Reminders, "+due.length+" due":"Reminders"} onClick={()=>go("reminders")}><span><Clock3/>{!!due.length&&<i/>}</span>Reminders</button>
      <button aria-current={tab==="anna"?"page":undefined} aria-label={news.some(n=>n.note)?"Anna, new note":"Anna"} onClick={()=>go("anna")}><span><MessageCircleHeart/>{news.some(n=>n.note)&&<i/>}</span>Anna</button>
      <button aria-label={news.length?"Alerts, "+news.length+" unread":"Alerts"} onClick={()=>c.open("activity")}><span><Bell/>{news.length>0&&<i/>}</span>Alerts</button>
    </div>}
  </>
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
  const [night,setNight]=useState(()=>document.documentElement.dataset.theme!=="light");
  const switchTheme=()=>{
    const next=night?"light":"night";
    document.documentElement.dataset.theme=next;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content",night?"#f7f9fa":"#0c1525");
    try{localStorage.setItem("herewith-theme",next)}catch{}
    setNight(!night);
  };
  const alertLaunch=useRef(location.hash==="#alerts");
  const setupLaunch=useRef(location.hash==="#notifications");
  const [big,setBig]=useState(false),[busy,setBusy]=useState(false), [error,setError]=useState(""),[offline,setOffline]=useState(false),[signIn,setSignIn]=useState(false);
  const [panel,setPanel]=useState<{name:Panel;id?:string}|null>(null);
  const [toast,setToast]=useState("");
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);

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
      if(setupLaunch.current){
        setupLaunch.current=false;
        history.replaceState(null,"",location.pathname+location.search);
        setPanel({name:"alerts"});
      }else if(alertLaunch.current){
        alertLaunch.current=false;
        if(location.hash==="#alerts")history.replaceState(null,"",location.pathname+location.search);
        setPanel(existing=>existing??{name:next.mode==="demo"?"pair":"activity"});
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
    let poll:number|undefined,lastUse=Date.now();
    const idle=()=>Date.now()-lastUse>90000;
    const schedule=()=>{
      clearTimeout(poll);
      if(!document.hidden)poll=window.setTimeout(refresh,idle()?45000:8000);
    };
    const refresh=()=>{
      if(!document.hidden)void load();
      schedule();
    };
    const interact=()=>{
      const wasIdle=idle();
      lastUse=Date.now();
      if(wasIdle)schedule();
    };
    const resume=()=>{lastUse=Date.now();refresh()};
    const routeAlert=()=>{
      if(location.hash==="#alerts")alertLaunch.current=true;
      else if(location.hash==="#notifications")setupLaunch.current=true;
      else return;
      resume();
    };
    const fromPush=(event:MessageEvent)=>{
      if(event.data?.type!=="herewith-open")return;
      alertLaunch.current=true;
      resume();
    };
    refresh();
    window.addEventListener("storage",refresh);
    window.addEventListener("online",resume);
    window.addEventListener("hashchange",routeAlert);
    window.addEventListener("focus",resume);
    window.addEventListener("pointerdown",interact);
    window.addEventListener("keydown",interact);
    document.addEventListener("visibilitychange",resume);
    navigator.serviceWorker?.addEventListener("message",fromPush);
    return ()=>{
      clearTimeout(poll);clearTimeout(timer.current);
      window.removeEventListener("storage",refresh);
      window.removeEventListener("online",resume);
      window.removeEventListener("hashchange",routeAlert);
      window.removeEventListener("focus",resume);
      window.removeEventListener("pointerdown",interact);
      window.removeEventListener("keydown",interact);
      document.removeEventListener("visibilitychange",resume);
      navigator.serviceWorker?.removeEventListener("message",fromPush);
    };
  },[load]);
  const toggle=()=>{setBig(v=>!v);try{localStorage.setItem("herewith-size",big?"normal":"large")}catch{}};
  const change=(r:Role)=>{
    setToast("");setError("");selectRole(r);window.scrollTo(0,0);
    try{sessionStorage.setItem("herewith-view",r)}catch{}
  };
  const open=(name:Panel,id?:string)=>{setError("");setPanel({name,id})};
  const close=()=>{setPanel(null);setError("")};
  if(!view)return <div className="loading"><div className="brand"><img src="/favicon.svg" alt=""/>Herewith</div>
    {signIn?<><p>Your DFE session ended.</p><button className="solid" onClick={logout}>Return to the demo</button></>:offline?<><p>Unable to load your day. Check your connection.</p><button className="solid" onClick={()=>load()}>Try again</button><button className="quiet" onClick={logout}>Sign out and use demo</button></>:<p role="status">Opening your day…</p>}</div>;
  const role=view.mode==="demo"?demoRole:view.mode;
  const {data:s,now}=view;
  const act=async(a:Action)=>{
    const ok=await load(a,role,view);
    if(ok){
      const msgs:Record<string,string>={ok:"You checked in. Anna can see it now.",heart:"Heart sent to Anna",call:"Call requested. Waiting for Anna.",help:"Help requested. Waiting for Anna.",ack:"Rose can see you saw her check-in.",ask:"Check-in requested",done:"Marked done. Anna can see this.",note:"Note sent to Rose",add:"Reminder added",read:"You’re caught up",reset:"Practice day reset",report:"Waiting for Rose to confirm",close:"Thanks for confirming.",again:"Anna can see you’re still waiting.",promise:"Rose can see your plan.",try:"Try again in 15 minutes.",set:"Check-in time updated"};
      if(msgs[a.type])toastMsg((view.mode==="demo"?"Demo · ":"")+msgs[a.type]);
    }else if(!inFlight.current)void load();
    return ok;
  };
  const c:Controls={s,now,role,act,open};
  const alerts=notices(c);
  const count=unread(s,role).length;
  return <div className={"app "+role+"-view "+(big?"big":"")} aria-busy={busy}>
    <header><div className="wrap top">
      <div className="brand"><img src="/favicon.svg" alt=""/>Herewith<span className="badge">{view.mode==="demo"?"Demo":"Test"}</span></div>
      {view.mode==="demo"?<nav aria-label="Demo views">
        <button aria-pressed={role==="client"} onClick={()=>change("client")}><House/>My day</button>
        <button aria-pressed={role==="caregiver"} onClick={()=>change("caregiver")}><UsersRound/>Caregiver</button>
      </nav>:<div className="paired"><LockKeyhole/>{role==="client"?"Rose · My day":"Anna · Caregiver"}</div>}
      <div className="tools">
        <button className="icon font" aria-label="Larger text" title="Larger text" aria-pressed={big} onClick={toggle}>A<span>a</span></button>
        <button className="icon theme-toggle" aria-label={night?"Switch to day mode":"Switch to night mode"} title={night?"Day mode":"Night mode"} onClick={switchTheme}>{night?<Sun/>:<Moon/>}</button>
        <button className="icon header-alert" aria-label={'Notifications, '+count+(count===1?' unread update, ':' unread updates, ')+alerts.length+(alerts.length===1?' reminder':' reminders')} title="Notifications" onClick={()=>open("activity")}><Bell/>{!!(alerts.length||count)&&<span className="dot"/>}</button>
        <button className="icon" aria-label="Settings" title="Settings" onClick={()=>open("settings")}><Settings/></button>
      </div>
    </div></header>
    {view.mode==="demo"&&<div className="wrap demo-line"><span className="demo-caption">Practice mode · No one is contacted</span><span className="mini-caption">Demo · No one contacted</span>
      <button className="textBtn mobile-swap" onClick={()=>change("caregiver")}><UsersRound/>Caregiver</button>
      <button className="textBtn pair-btn" onClick={()=>open("pair")}><LockKeyhole/>{view.invite?"Pairing code":"Pair accounts"}</button></div>}
    {offline&&<div className="wrap warning" role="alert"><WifiOff/> Disconnected. Updates may be out of date. <button className="quiet" onClick={()=>load()}>Retry</button>{view.signed&&<button className="quiet" onClick={logout}>Sign out</button>}</div>}
    {!!error&&!panel&&<div className="wrap warning" role="alert">{error}<button className="quiet" onClick={()=>setError("")}>Dismiss</button></div>}
    <div inert={busy||offline}>{role==="client"?<Client key={view.id} c={c}/>:<Caregiver c={c}/>}</div>
    <footer className="wrap"><span><LockKeyhole/>{view.mode==="demo"?"Browser demo · Fictional family":"Paired prototype · Sample names"}</span><span>Eastern time · {view.mode==="demo"?"Demo alerts stay here":"Optional push & email"} · For everyday help, not emergencies</span></footer>
    <div className={'toast '+(toast&&!panel?'show':'')} role="status">{toast&&!panel?<><Check/>{toast}<button className="dismiss-toast" aria-label="Dismiss message" onClick={()=>setToast("")}><X/></button></>:null}</div>
    {panel&&<Sheet key={panel.name} c={c} view={view} panel={panel} onLogin={()=>{polling.current=false;void load()}} close={close} big={big} toggle={toggle} night={night} switchTheme={switchTheme} error={error} busy={busy||offline} alerts={alerts}/>}
  </div>
}
