"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase-browser";

export default function Reset() {
  const router = useRouter();
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    if (pw.length < 8) return setMsg("Use at least 8 characters.");
    setBusy(true);
    const { error } = await supabaseBrowser().auth.updateUser({ password: pw });
    setBusy(false);
    if (error) setMsg(error.message); else router.replace("/dashboard");
  }
  return (
    <form className="card center" style={{ padding: 24, display: "grid", gap: 14 }} onSubmit={submit}>
      <h2>Choose a new password</h2>
      <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="At least 8 characters" autoComplete="new-password" style={{ border: "1px solid var(--line)", borderRadius: 10, background: "var(--bg)", padding: "9px 12px", minHeight: 40 }} />
      <button className="btn" disabled={busy}>Save password</button>
      {msg && <p className="err" style={{ margin: 0 }}>{msg}</p>}
    </form>
  );
}
