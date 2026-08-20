"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import { LoaderCircle, LockKeyhole } from "lucide-react";

export function LoginForm(){
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(false);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setLoading(true);setError("");
    const form=new FormData(event.currentTarget);
    const response=await fetch("/api/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:form.get("email"),password:form.get("password")})});
    const data=await response.json() as {error?:string};
    if(!response.ok){setError(data.error??"Sign in failed.");setLoading(false);return}
    window.location.assign("/");
  }
  return <main className="login-screen"><form className="login-card" onSubmit={submit}>
    <Image src="/infonits-logo.png" alt="Infonits" width={180} height={48} priority/>
    <span className="login-icon"><LockKeyhole size={22}/></span>
    <div><h1>CEO sign in</h1><p>Sign in with the single administrator account configured for INFO BOT.</p></div>
    <label>Email<input name="email" type="email" autoComplete="email" required placeholder="ceo@infonits.io"/></label>
    <label>Password<input name="password" type="password" autoComplete="current-password" required minLength={8}/></label>
    {error&&<p className="login-error" role="alert">{error}</p>}
    <button className="primary-button login-submit" disabled={loading}>{loading?<LoaderCircle className="spin" size={17}/>:<LockKeyhole size={16}/>} {loading?"Signing in…":"Sign in securely"}</button>
    <small>Only the email configured in ADMIN_EMAIL is accepted.</small>
  </form></main>;
}
