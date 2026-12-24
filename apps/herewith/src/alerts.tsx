import React,{useEffect,useState,useRef} from "react";
import {BellRing,Check,Mail,UsersRound,RotateCw} from "lucide-react";
import type {View} from "./family";
import {AlertError,alertRequest,type AlertStatus} from "./session";
import {currentDevice,needsHomeScreen,subscribeDevice,type Device} from "./push";

function InstallTip(){
  return <div className="notice">
    <h3>Push on iPhone or iPad</h3>
    <p>In Safari, tap Share, then Add to Home Screen. Open the new Herewith icon, sign in and turn on push here.</p>
  </div>
}
function PushHint({issue}:{issue?:string}){
  if(issue==="install")return <InstallTip/>;
  if(issue==="unsupported")return <p>This browser doesn’t support push. Try a current browser or use email.</p>;
  if(issue==="denied")return <p>Notifications are blocked. Allow notifications for Herewith in your device or browser settings, then reopen this page.</p>;
  if(issue==="unavailable")return <p>Couldn’t reach this device’s notification service. Try again or use email.</p>;
  return null;
}
export function AlertSettings({view,pair}:{view:View;pair:()=>void}){
  if(view.mode==="demo")return <>
    <div className="notice"><h3>Alerts for paired accounts</h3>
      <p>This demo stays in your browser. It can’t send push notifications or email.</p>
    </div>
    {needsHomeScreen()&&<InstallTip/>}
    <p>Pair two DFE accounts to get push alerts. Each person turns them on for their own device.</p>
    <p>Email alerts use your verified DFE address once a sender is configured.</p>
    <button className="solid" onClick={pair}><UsersRound/>{view.signed?"Pair accounts":"Sign in to DFE"}</button>
    <p className="hint">Already paired? Sign in, open the bell and choose Push &amp; email.</p>
  </>;
  return <Preferences key={view.id} id={view.id}/>;
}
type Op="status"|"subscribe"|"unsubscribe"|"email"|"test-push"|"test-email";
function Preferences({id}:{id:string}){
  const [status,setStatus]=useState<AlertStatus>();
  const [device,setDevice]=useState<Device>({});
  const [busy,setBusy]=useState<Op|"">("status");
  const [notice,setNotice]=useState<{op:Op;text:string;error?:boolean}>();
  const ongoing=useRef(false);
  const perform=async(op:Op)=>{
    if(ongoing.current)return;
    ongoing.current=true;
    setBusy(op);
    setNotice(undefined);
    try{
      let current=device;
      if(op==="status"){
        current=await currentDevice();
        setDevice(current);
      }else if(op==="subscribe"){
        if(!status?.publicKey||!device.registration)return;
        // Request permission in the original button tap, before network calls.
        const sub=await subscribeDevice(device,status.publicKey);
        current={...device,sub,issue:undefined};
        setDevice(current);
      }
      const result=await alertRequest(id,{
        op,endpoint:current.sub?.endpoint,
        subscription:op==="subscribe"?current.sub?.toJSON():undefined,
        enabled:op==="email"?!status?.emailEnabled:undefined
      });
      setStatus(result);
      if(op==="unsubscribe"){
        await current.sub?.unsubscribe().catch(()=>{});
        setDevice({...current,sub:undefined});
      }
      const messages:Record<Op,string>={
        status:"",subscribe:"Push is on for this device.",unsubscribe:"Push is off for this device.",
        email:result.emailEnabled?"Email alerts are on.":"Email alerts are off.",
        "test-push":"Test requested. Check your notifications.",
        "test-email":"Test requested. Check your inbox and spam folder."
      };
      if(op!=="status")setNotice({op,text:result.message||messages[op]});
    }catch(error){
      let text=error instanceof AlertError?error.message:"Couldn’t confirm the change. Refresh your settings before trying again.";
      if(op==="status"&&!(error instanceof AlertError))text="Couldn’t load your settings. Check your connection and try again.";
      if(op==="subscribe"&&!(error instanceof AlertError)){
        if(Notification.permission==="denied")setDevice({...device,issue:"denied"});
        text="Push wasn’t confirmed. Check notification permissions and try again.";
      }
      setNotice({op,text,error:true});
    }finally{ongoing.current=false;setBusy("")}
  };
  useEffect(()=>{void perform("status")},[id]);
  const refresh=<button className="textBtn" disabled={!!busy} onClick={()=>perform("status")}><RotateCw/>Refresh settings</button>;
  const message=(channel:"push"|"email"|"status")=>{
    if(!notice)return null;
    const belongs=notice.op==="status"?"status":notice.op.endsWith("email")?"email":"push";
    if(belongs!==channel)return null;
    return <div role={notice.error?"alert":"status"} className={notice.error?"warning":"alert-result"}>
      {!notice.error&&<Check/>}{notice.text}{notice.error&&status&&<div>{refresh}</div>}
    </div>;
  };
  if(!status)return busy?<p role="status">Checking your alert settings…</p>:<>{message("status")}{refresh}</>;
  const on=status.subscribed&&!!device.sub;
  const pushReady=status.pushReady&&!!status.publicKey;
  return <>
    {message("status")}
    <section className="alert-option">
      <h3><BellRing/>Push<span>{device.issue==="denied"?"Blocked":on?"On":"Off"}</span></h3>
      <p>Get updates and reminders on this device even when Herewith is closed.</p>
      <PushHint issue={device.issue}/>
      {device.issue==="unavailable"&&refresh}
      {!pushReady&&<p className="hint">Push is waiting for setup.</p>}
      {(on||(!device.issue&&pushReady))&&<button className={on?"outline":"solid"} disabled={!!busy}
        onClick={()=>perform(on?"unsubscribe":"subscribe")}>
        {busy==="subscribe"||busy==="unsubscribe"?"Updating…":on?"Turn off push":"Turn on push"}
      </button>}
      {on&&pushReady&&!device.issue&&<button className="textBtn" disabled={!!busy} onClick={()=>perform("test-push")}>
        {busy==="test-push"?"Requesting…":"Send me a test push"}
      </button>}
      {message("push")}
    </section>
    <section className="alert-option">
      <h3><Mail/>Email<span>{status.emailEnabled?"On":"Off"}</span></h3>
      <p>Get overdue reminders{status.emailHint?<span> at <strong>{status.emailHint}</strong></span>:" at your verified DFE address"}. With push off on all your devices, email also brings new updates.</p>
      {!status.emailReady&&<p className="notice">Email is waiting for sender setup. Push works independently.</p>}
      {(status.emailReady||status.emailEnabled)&&<button className={status.emailEnabled?"outline":"solid"} disabled={!!busy}
        onClick={()=>perform("email")}>
        {busy==="email"?"Updating…":status.emailEnabled?"Turn off email":"Turn on email"}
      </button>}
      {status.emailEnabled&&status.emailReady&&<button className="textBtn" disabled={!!busy} onClick={()=>perform("test-email")}>
        {busy==="test-email"?"Requesting…":"Send me a test email"}
      </button>}
      {message("email")}
    </section>
    <p className="hint">Alerts use generic wording. Open Herewith for details. Signing out stops push on this device. Email stays on until you turn it off or end the pairing.</p>
    <p className="hint">Delivery can be delayed. For urgent help, call directly.</p>
  </>
}
