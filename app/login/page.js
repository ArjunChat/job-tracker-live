"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase-browser";

export default function Login() {
  const router = useRouter();
  const db = supabaseBrowser();
  const [mode, setMode] = useState("signin"); // signin | signup | forgot
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ kind: "", text: "" });

  useEffect(() => {
    const qs = new URLSearchParams(window.location.search);
    if (qs.get("mode") === "signup") setMode("signup");
    const e = qs.get("error");
    if (e === "link") setMsg({ kind: "err", text: "That link has expired or was already used. Sign in with your password, or ask for a new link." });
    db.auth.getUser().then(({ data }) => { if (data.user) goNext(); });
  }, []);

  async function goNext() {
    const { data: { user } } = await db.auth.getUser();
    const { data: p } = await db.from("profiles").select("onboarded").eq("user_id", user.id).maybeSingle();
    router.replace(p?.onboarded ? "/dashboard" : "/onboarding");
  }

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setMsg({ kind: "", text: "" });
    const em = email.trim();
    try {
      if (mode === "signin") {
        const { error } = await db.auth.signInWithPassword({ email: em, password });
        if (error) throw error;
        await goNext();
      } else if (mode === "signup") {
        if (password.length < 8) throw new Error("Use at least 8 characters for your password.");
        const { data, error } = await db.auth.signUp({ email: em, password, options: { emailRedirectTo: `${window.location.origin}/auth/callback` } });
        if (error) throw error;
        if (data.session) await goNext();
        else setMsg({ kind: "ok", text: `Account created. We sent a confirmation link to ${em}; open it, then sign in here.` });
      } else {
        const { error } = await db.auth.resetPasswordForEmail(em, { redirectTo: `${window.location.origin}/auth/callback?next=/reset` });
        if (error) throw error;
        setMsg({ kind: "ok", text: `If ${em} has an account, a reset link is on its way.` });
      }
    } catch (err) {
      const t = String(err.message || err);
      setMsg({ kind: "err", text: /invalid login/i.test(t) ? "That email and password don't match. Check them, or create an account." : /already registered/i.test(t) ? "That email already has an account. Sign in instead." : t });
    } finally { setBusy(false); }
  }

  const title = mode === "signup" ? "Create your account" : mode === "forgot" ? "Reset your password" : "Sign in";
  return (
    <>
      <header className="top"><Link className="brand" href="/"><span className="logo">JT</span>Job Tracker Live</Link></header>
      <form className="card center" style={{ padding: 24, display: "grid", gap: 14 }} onSubmit={submit}>
        {mode !== "forgot" && (
          <div className="seg" role="group" aria-label="Sign in or create account" style={{ justifySelf: "start" }}>
            <button type="button" aria-pressed={mode === "signin"} onClick={() => { setMode("signin"); setMsg({ kind: "", text: "" }); }}>Sign in</button>
            <button type="button" aria-pressed={mode === "signup"} onClick={() => { setMode("signup"); setMsg({ kind: "", text: "" }); }}>Create account</button>
          </div>
        )}
        <h2>{title}</h2>
        <div><label className="l" htmlFor="email">Email</label><input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" /></div>
        {mode !== "forgot" && (
          <div><label className="l" htmlFor="pw">Password</label><input id="pw" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder={mode === "signup" ? "At least 8 characters" : ""} autoComplete={mode === "signup" ? "new-password" : "current-password"} style={{ width: "100%", border: "1px solid var(--line)", borderRadius: 10, background: "var(--bg)", padding: "9px 12px", minHeight: 40 }} /></div>
        )}
        <button className="btn" disabled={busy}>{busy ? <><span className="spin" /> Please wait</> : mode === "signup" ? "Create account" : mode === "forgot" ? "Email me a reset link" : "Sign in"}</button>
        {msg.text && <p className={msg.kind === "err" ? "err" : "note"} style={{ margin: 0, fontSize: 14 }}>{msg.text}</p>}
        <div className="row between">
          {mode === "forgot" ? <button type="button" className="btn ghost sm" onClick={() => setMode("signin")}>Back to sign in</button>
            : <button type="button" className="btn ghost sm" onClick={() => { setMode("forgot"); setMsg({ kind: "", text: "" }); }}>Forgot password?</button>}
        </div>
      </form>
    </>
  );
}
