import React,{useState} from "react";
import {LockKeyhole} from "lucide-react";
import {login} from "./session";
export function Login({onLogin}:{onLogin:()=>void}){
  const [waiting,setWaiting]=useState(false),[err,setErr]=useState("");
  return <form className="sheet-content" onSubmit={async e=>{
    e.preventDefault();
    if(waiting)return;
    const fields=new FormData(e.currentTarget);
    setWaiting(true);setErr("");
    try{
      if(await login(String(fields.get("email")),String(fields.get("password"))))onLogin();
      else setErr("Sign-in failed. Use a verified DFE account and check your email and password.");
    }catch{setErr("Couldn’t reach DFE. Please try again.")}
    finally{setWaiting(false)}
  }}>
    <div className="notice"><h3>Sign in for private pairing</h3><p>Use the same verified DFE account you use for Dayboard or Mayhem Managed. Each tester needs their own account.</p></div>
    <label>Email<input type="email" autoComplete="username" name="email" required maxLength={254}/></label>
    <label>Password<input type="password" autoComplete="current-password" name="password" required maxLength={256}/></label>
    {err&&<p className="warning" role="alert">{err}</p>}
    <button type="submit" className="solid" disabled={waiting}><LockKeyhole/>{waiting?"Signing in…":"Sign in to DFE"}</button>
    <p className="hint">Your practice day stays in this browser. Pairing starts a separate shared history using sample names. Only use test information.</p>
  </form>
}
