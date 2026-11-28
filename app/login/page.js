"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase-browser";

export default function Login() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState("idle"); // idle | sending | sent | error
  const [msg, setMsg] = useState("");
  async function submit(e) {
    e.preventDefault();
    setState("sending"); setMsg("");
    const { error } = await supabaseBrowser().auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: `${window.location.origin}/auth/callback` } });
    if (error) { setState("error"); setMsg(error.message); } else setState("sent");
  }
  const [linkError, setLinkError] = useState(false);
  useEffect(() => { setLinkError(new URLSearchParams(window.location.search).get("error") === "link"); }, []);
  return (
    <>
      <header className="top"><Link className="brand" href="/"><span className="logo">JT</span>Job Tracker Live</Link></header>
      <div className="card center" style={{ padding: 24 }}>
        {state === "sent" ? (
          <>
            <h2>Check your email</h2>
            <p className="note" style={{ fontSize: 15 }}>We sent a sign-in link to <b>{email}</b>. Open it on this device to continue. It can take a minute to arrive; check spam if you do not see it.</p>
            <button className="btn ghost sm" onClick={() => setState("idle")}>Use a different email</button>
          </>
        ) : (
          <form onSubmit={submit} style={{ display: "grid", gap: 14 }}>
            <div><h2>Sign in or sign up</h2><p className="note" style={{ fontSize: 15, margin: "4px 0 0" }}>Enter your email and we will send you a link. No password needed.</p></div>
            {linkError && <p className="err">That sign-in link has expired or was already used. Ask for a new one.</p>}
            <div><label className="l" htmlFor="email">Email</label><input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" /></div>
            <button className="btn" disabled={state === "sending"}>{state === "sending" ? <><span className="spin" /> Sending</> : "Email me a sign-in link"}</button>
            {state === "error" && <p className="err">{msg}</p>}
          </form>
        )}
      </div>
    </>
  );
}
