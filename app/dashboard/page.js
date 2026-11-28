"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { TYPE_LABEL, boardLinks } from "@/lib/industries";

const STAGES = [["Saved", "--st-saved"], ["Applied", "--st-applied"], ["Interview", "--st-interview"], ["Offer", "--st-offer"], ["Closed", "--st-closed"]];
const STAGE_VAR = Object.fromEntries(STAGES);
const RESULTS = ["Rejected", "Withdrew", "No response", "Declined offer"];
const todayISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const addDays = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const fmt = (iso) => (iso ? new Date(iso.length <= 10 ? iso + "T12:00:00" : iso).toLocaleDateString([], { month: "short", day: "numeric" }) : "");
function ago(ts) { if (!ts) return "Date not given"; const h = (Date.now() - new Date(ts)) / 36e5; if (h < 24) return Math.max(1, Math.round(h)) + "h ago"; const d = Math.round(h / 24); return `${d} day${d > 1 ? "s" : ""} ago`; }

export default function Dashboard() {
  const db = supabaseBrowser();
  const router = useRouter();
  const [view, setView] = useState("jobs");
  const [profile, setProfile] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [apps, setApps] = useState([]);
  const [sort, setSort] = useState("score");
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState("");
  const [toast, setToast] = useState("");
  const [editing, setEditing] = useState(null);
  const userId = useRef(null);

  const say = (m) => { setToast(m); clearTimeout(say.t); say.t = setTimeout(() => setToast(""), 2800); };

  const load = useCallback(async () => {
    const [p, j, a] = await Promise.all([
      db.from("profiles").select("*").eq("user_id", userId.current).maybeSingle(),
      db.from("jobs").select("*").eq("user_id", userId.current).eq("hidden", false).order("score", { ascending: false }).limit(200),
      db.from("applications").select("*").eq("user_id", userId.current).order("updated_at", { ascending: false }),
    ]);
    setProfile(p.data); setJobs(j.data || []); setApps(a.data || []);
    return p.data;
  }, []);

  const refresh = useCallback(async (force) => {
    setRefreshing(true); setNotice("");
    try {
      const res = await fetch("/api/refresh", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ force }) });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) setNotice(out.error || "Refresh failed. Try again in a minute.");
      else if (!out.skipped) { setNotice(`Found ${out.added} role${out.added === 1 ? "" : "s"}${out.broken ? `, removed ${out.broken} dead link${out.broken > 1 ? "s" : ""}` : ""}.${out.notes?.length ? " " + out.notes.join(". ") + "." : ""}`); }
      await load();
    } finally { setRefreshing(false); }
  }, [load]);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await db.auth.getUser();
      if (!user) return router.replace("/login");
      userId.current = user.id;
      const p = await load();
      if (!p?.onboarded) return router.replace("/onboarding");
      const stale = !p.last_refreshed_at || Date.now() - new Date(p.last_refreshed_at) > 24 * 36e5;
      if (stale) refresh(false);
    })();
  }, []);

  const trackedByJob = useMemo(() => Object.fromEntries(apps.filter((a) => a.job_id).map((a) => [a.job_id, a])), [apps]);

  async function track(job) {
    const { data, error } = await db.from("applications").insert({ user_id: userId.current, job_id: job.id, company: job.company || "Unknown", role: job.title, url: job.url, location: job.location, stage: "Saved" }).select().single();
    if (error) return say(error.message);
    setApps((x) => [data, ...x]); say("Added to My applications under Saved.");
  }
  async function hide(job) {
    await db.from("jobs").update({ hidden: true }).eq("id", job.id);
    setJobs((x) => x.filter((j) => j.id !== job.id)); say("Hidden. It won't come back.");
  }
  async function saveApp(row) {
    const body = { ...row, user_id: userId.current };
    const q = row.id ? db.from("applications").update(body).eq("id", row.id).select().single() : db.from("applications").insert(body).select().single();
    const { data, error } = await q;
    if (error) return say(error.message);
    setApps((x) => [data, ...x.filter((a) => a.id !== data.id)]); setEditing(null); say("Saved.");
  }
  async function moveApp(id, stage) {
    const a = apps.find((x) => x.id === id); if (!a || a.stage === stage) return;
    const patch = { stage, result: stage === "Closed" ? a.result || "No response" : "" };
    if (stage === "Applied" && !a.applied_on) { patch.applied_on = todayISO(); patch.follow_up_on = a.follow_up_on || addDays(todayISO(), 7); }
    await saveApp({ ...a, ...patch });
  }
  async function removeApp(id) {
    await db.from("applications").delete().eq("id", id);
    setApps((x) => x.filter((a) => a.id !== id)); setEditing(null); say("Removed.");
  }
  async function setGoal(n) {
    const g = Math.max(1, Math.min(50, +n || 5));
    await db.from("profiles").update({ weekly_goal: g }).eq("user_id", userId.current);
    setProfile((p) => ({ ...p, weekly_goal: g }));
  }
  async function signOut() { await db.auth.signOut(); router.replace("/"); }

  const events = useMemo(() => {
    const t = todayISO(); const ev = [];
    apps.forEach((a) => {
      if (a.interview_at && a.interview_at.slice(0, 10) >= t) ev.push({ d: a.interview_at, k: "int", title: `${a.interview_type || "Interview"} at ${new Date(a.interview_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`, a });
      if (a.deadline && a.deadline >= t && !a.applied_on && a.stage !== "Closed") ev.push({ d: a.deadline, k: "dl", title: "Application deadline", a });
      if (a.follow_up_on && a.stage === "Applied") ev.push({ d: a.follow_up_on, k: "fu", title: a.follow_up_on < t ? "Follow-up overdue" : "Follow up", a });
    });
    return ev.sort((x, y) => String(x.d).localeCompare(String(y.d)));
  }, [apps]);

  if (!profile) return <p className="note" style={{ marginTop: 40 }}><span className="spin" /> Loading your tracker…</p>;
  const open = apps.filter((a) => a.stage !== "Closed").length;

  return (
    <>
      <header className="top">
        <span className="brand"><span className="logo">JT</span>Job Tracker Live</span>
        <nav className="tabs" aria-label="Views">
          <button aria-pressed={view === "jobs"} onClick={() => setView("jobs")}>Find jobs</button>
          <button aria-pressed={view === "apps"} onClick={() => setView("apps")}>My applications <span className="c">{open}</span></button>
          <button aria-pressed={view === "sched"} onClick={() => setView("sched")}>Schedule <span className="c">{events.length}</span></button>
        </nav>
        <div className="row"><Link className="btn ghost sm" href="/onboarding">Edit search</Link><button className="btn ghost sm" onClick={signOut}>Sign out</button></div>
      </header>
      {view === "jobs" && <Jobs {...{ profile, jobs, sort, setSort, refreshing, refresh, notice, trackedByJob, track, hide, openApp: setEditing }} />}
      {view === "apps" && <Board {...{ apps, profile, setGoal, moveApp, openApp: setEditing }} />}
      {view === "sched" && <Schedule events={events} openApp={setEditing} />}
      {editing && <AppDialog app={editing} onClose={() => setEditing(null)} onSave={saveApp} onRemove={removeApp} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}

function Jobs({ profile, jobs, sort, setSort, refreshing, refresh, notice, trackedByJob, track, hide, openApp }) {
  const sorted = [...jobs].sort(sort === "new" ? (a, b) => new Date(b.posted_at || 0) - new Date(a.posted_at || 0) : (a, b) => b.score - a.score);
  const q = profile.roles?.[0] || profile.industry || "jobs";
  return (
    <div className="card">
      <div className="trackhead">
        <div><div className="kick">{profile.industry || "All industries"}{profile.location ? ` · ${profile.location}` : ""}</div><h3>{jobs.length} matching role{jobs.length === 1 ? "" : "s"}</h3></div>
        <div className="row">
          <span className="note" style={{ color: "var(--band-ink)" }}>{profile.last_refreshed_at ? `Last updated ${new Date(profile.last_refreshed_at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` : "Not refreshed yet"}</span>
          <button className="btn sm" onClick={() => refresh(true)} disabled={refreshing}>{refreshing ? <><span className="spin" /> Refreshing</> : "Refresh now"}</button>
        </div>
      </div>
      <div className="bar"><div className="seg">{[["score", "Best match"], ["new", "Newest"]].map(([k, l]) => <button key={k} aria-pressed={sort === k} onClick={() => setSort(k)}>{l}</button>)}</div><span className="note">Refreshes automatically every 24 hours</span></div>
      {notice && <div className="notice">{notice}</div>}
      <div className="tablewrap">
        {!sorted.length ? <div className="empty">{refreshing ? "Finding roles and checking every link…" : "No roles yet. Press Refresh now, or widen your search with Edit search."}</div> : (
          <table><thead><tr><th>Organisation</th><th>Role</th><th>Posted</th><th>Location</th><th>Fit</th><th>Priority</th><th>Why it fits you</th><th>Link</th><th>Track</th></tr></thead>
            <tbody>{sorted.map((j) => { const t = trackedByJob[j.id]; const isNew = j.posted_at && Date.now() - new Date(j.posted_at) < 72 * 36e5; const pr = j.score >= 70 ? "High" : j.score >= 45 ? "Medium" : "Low";
              return (<tr key={j.id}>
                <td className={"org" + (isNew ? " newp" : "")}>{j.company || "Not stated"}</td>
                <td className="role">{j.title}<small>{TYPE_LABEL[j.job_type] || "Type not stated"}{j.salary ? " · " + j.salary : ""}</small></td>
                <td style={{ whiteSpace: "nowrap" }}>{ago(j.posted_at)}</td>
                <td>{j.location || (j.is_remote ? "Remote" : "Not stated")}</td>
                <td><span className="pill">{j.fit}</span></td>
                <td><span className={"pill " + (pr === "High" ? "hi" : pr === "Medium" ? "md" : "")}>{pr}</span> <span className="note">{j.score}</span></td>
                <td className="why">{j.why}</td>
                <td><a href={j.url} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 600, whiteSpace: "nowrap" }}>Open posting ↗</a><br /><span className={"pill " + (j.link_status === "ok" ? "ok" : "src")} style={{ marginTop: 6 }}>{j.link_status === "ok" ? "Link checked" : "Site blocks checks"}</span></td>
                <td>{t ? <button className="btn ghost sm" style={{ background: "var(--st-applied)", color: "var(--chip-ink)", border: 0 }} onClick={() => openApp(t)}>{t.stage === "Closed" ? t.result || "Closed" : t.stage}</button> : <div className="row"><button className="btn ghost sm" onClick={() => track(j)}>+ Track</button><button className="btn ghost sm" onClick={() => hide(j)} aria-label={`Hide ${j.title}`}>Hide</button></div>}</td>
              </tr>); })}</tbody></table>
        )}
      </div>
      <div className="boards"><span>Search more boards for “{q}”:</span>{boardLinks(profile.industry, q, profile.location).map(([n, u]) => <a key={n} href={u} target="_blank" rel="noopener noreferrer">{n} ↗</a>)}</div>
    </div>
  );
}

function Board({ apps, profile, setGoal, moveApp, openApp }) {
  const [over, setOver] = useState("");
  const sent = apps.filter((a) => a.applied_on).length;
  const ints = apps.filter((a) => a.stage === "Interview" || a.interview_at).length;
  const offers = apps.filter((a) => a.stage === "Offer").length;
  const heard = apps.filter((a) => a.applied_on && (a.stage === "Interview" || a.stage === "Offer" || (a.stage === "Closed" && a.result && a.result !== "No response"))).length;
  const mon = new Date(); mon.setHours(0, 0, 0, 0); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
  const week = apps.filter((a) => a.applied_on && new Date(a.applied_on + "T12:00:00") >= mon).length;
  const goal = profile.weekly_goal || 5; const C = 2 * Math.PI * 30; const pct = Math.min(1, week / goal);
  return (
    <>
      <div className="row between" style={{ marginBottom: 12 }}><div><h2 style={{ fontSize: 26 }}>My applications</h2><p className="note" style={{ margin: "2px 0 0" }}>Drag a card to a new stage, or open it to add dates, interview times and notes.</p></div><button className="btn" onClick={() => openApp({ stage: "Saved" })}>Add a job</button></div>
      <div className="kpis">
        <div className="kpi goal"><svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="30" fill="none" stroke="var(--surface)" strokeWidth="8" /><circle cx="36" cy="36" r="30" fill="none" stroke="var(--accent)" strokeWidth="8" strokeLinecap="round" strokeDasharray={C.toFixed(1)} strokeDashoffset={(C * (1 - pct)).toFixed(1)} /></svg>
          <div><div className="n">{week}/{goal}</div><div className="t">Applications this week · goal <input type="number" min={1} max={50} defaultValue={goal} onBlur={(e) => setGoal(e.target.value)} aria-label="Weekly goal" /></div><div className="t">{week >= goal ? "Goal met. Nice work." : `${goal - week} more to hit your goal`}</div></div></div>
        <div className="kpi"><div className="n">{sent}</div><div className="t">Applied</div></div>
        <div className="kpi"><div className="n">{ints}</div><div className="t">Interviews</div></div>
        <div className="kpi"><div className="n">{offers}</div><div className="t">Offers</div></div>
        <div className="kpi"><div className="n">{sent ? Math.round((100 * heard) / sent) + "%" : "–"}</div><div className="t">Response rate</div></div>
      </div>
      <div className="board">
        {STAGES.map(([st, c]) => { const list = apps.filter((a) => a.stage === st); return (
          <div key={st} className={"col" + (over === st ? " over" : "")} onDragOver={(e) => { e.preventDefault(); setOver(st); }} onDragLeave={() => setOver("")} onDrop={(e) => { e.preventDefault(); setOver(""); moveApp(e.dataTransfer.getData("text/plain"), st); }}>
            <div className="colhead"><span><i style={{ background: `var(${c})` }} />{st}</span><b>{list.length}</b></div>
            {list.length ? list.map((a) => (
              <button key={a.id} className="app" draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", a.id)} onClick={() => openApp(a)}>
                <span className="co">{a.company}</span><span className="ro">{a.role}</span>
                <span className="tags">
                  {a.applied_on && <span className="tag">Applied {fmt(a.applied_on)}</span>}
                  {a.interview_at && <span className="tag int">{a.interview_type || "Interview"} {fmt(a.interview_at)}</span>}
                  {a.deadline && !a.applied_on && <span className="tag due">Due {fmt(a.deadline)}</span>}
                  {a.stage === "Closed" && <span className="tag res">{a.result || "Closed"}</span>}
                  {a.stage === "Offer" && <span className="tag off">Offer</span>}
                </span>
              </button>)) : <div className="colempty">{st === "Saved" ? "Track roles from Find jobs, or add one." : "Drag a card here."}</div>}
          </div>); })}
      </div>
    </>
  );
}

function Schedule({ events, openApp }) {
  const t = todayISO(); let last = "";
  return (
    <>
      <div style={{ marginBottom: 12 }}><h2 style={{ fontSize: 26 }}>Schedule</h2><p className="note" style={{ margin: "2px 0 0" }}>Interviews, deadlines and follow-ups from your applications, soonest first.</p></div>
      <div className="sched">
        {!events.length ? <div className="card empty">Nothing scheduled yet. Add an interview, a deadline or a follow-up date to an application and it shows here.</div> :
          events.map((e, i) => { const d = new Date(String(e.d).length <= 10 ? e.d + "T12:00:00" : e.d); const days = Math.round((new Date(d.toDateString()) - new Date(new Date(t + "T12:00:00").toDateString())) / 864e5); const g = days < 0 ? "Overdue" : days === 0 ? "Today" : days <= 7 ? "This week" : "Later"; const head = g !== last; last = g;
            return (<div key={i} style={{ display: "contents" }}>{head && <div className="grouph">{g}</div>}
              <div className={"ev " + e.k}><div className="date"><small>{d.toLocaleDateString([], { month: "short" })}</small><span>{d.getDate()}</span></div><div><h3>{e.title}</h3><p>{e.a.company} · {e.a.role}{days > 0 ? ` · in ${days} day${days > 1 ? "s" : ""}` : ""}</p></div><button className="btn ghost sm" onClick={() => openApp(e.a)}>Open</button></div></div>); })}
      </div>
    </>
  );
}

function AppDialog({ app, onClose, onSave, onRemove }) {
  const ref = useRef(null);
  const iv = app.interview_at ? new Date(app.interview_at) : null;
  const pad = (n) => String(n).padStart(2, "0");
  const [f, setF] = useState({ company: app.company || "", role: app.role || "", url: app.url || "", stage: app.stage || "Saved", result: app.result || "", applied_on: app.applied_on || "", deadline: app.deadline || "", int_date: iv ? `${iv.getFullYear()}-${pad(iv.getMonth() + 1)}-${pad(iv.getDate())}` : "", int_time: iv ? `${pad(iv.getHours())}:${pad(iv.getMinutes())}` : "", interview_type: app.interview_type || "", follow_up_on: app.follow_up_on || "", notes: app.notes || "" });
  const [arm, setArm] = useState(false);
  useEffect(() => { ref.current?.showModal?.(); }, []);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  function pick(stage, result = "") { setF((x) => ({ ...x, stage, result, ...(stage === "Applied" && !x.applied_on ? { applied_on: todayISO(), follow_up_on: x.follow_up_on || addDays(todayISO(), 7) } : {}) })); }
  function submit(e) {
    e.preventDefault();
    if (!f.company.trim() || !f.role.trim()) return;
    const interview_at = f.int_date ? new Date(`${f.int_date}T${f.int_time || "09:00"}`).toISOString() : null;
    onSave({ id: app.id, job_id: app.job_id || null, location: app.location || "", company: f.company.trim(), role: f.role.trim(), url: /^https?:\/\//.test(f.url) ? f.url : "", stage: f.stage, result: f.stage === "Closed" ? f.result || "No response" : "", applied_on: f.applied_on || null, deadline: f.deadline || null, interview_at, interview_type: f.interview_type, follow_up_on: f.follow_up_on || null, notes: f.notes });
  }
  const opts = [["Saved"], ["Applied"], ["Interview"], ["Offer"], ...RESULTS.map((r) => ["Closed", r])];
  return (
    <dialog ref={ref} onClose={onClose} onCancel={onClose}>
      <form className="dlg" onSubmit={submit}>
        <h2 style={{ fontSize: 20 }}>{app.id ? "Application" : "Add a job"}</h2>
        <div className="grid">
          <div><label className="l" htmlFor="co">Organisation</label><input id="co" type="text" required value={f.company} onChange={(e) => set("company", e.target.value)} /></div>
          <div><label className="l" htmlFor="ro">Role</label><input id="ro" type="text" required value={f.role} onChange={(e) => set("role", e.target.value)} /></div>
          <div className="full"><label className="l" htmlFor="url">Posting link</label><input id="url" type="url" value={f.url} onChange={(e) => set("url", e.target.value)} placeholder="https://" /></div>
          <div className="full"><label className="l">Stage</label><div className="stagepick">{opts.map(([s, r]) => { const on = r ? f.stage === "Closed" && f.result === r : f.stage === s; return <button type="button" key={s + r} aria-pressed={on} style={on ? { background: `var(${STAGE_VAR[s]})` } : undefined} onClick={() => pick(s, r || "")}>{r || s}</button>; })}</div></div>
          <div><label className="l" htmlFor="ap">Date applied</label><input id="ap" type="date" value={f.applied_on} onChange={(e) => set("applied_on", e.target.value)} /></div>
          <div><label className="l" htmlFor="dl">Application deadline</label><input id="dl" type="date" value={f.deadline} onChange={(e) => set("deadline", e.target.value)} /></div>
          <div><label className="l" htmlFor="id">Interview date</label><input id="id" type="date" value={f.int_date} onChange={(e) => set("int_date", e.target.value)} /></div>
          <div><label className="l" htmlFor="it">Interview time</label><input id="it" type="time" value={f.int_time} onChange={(e) => set("int_time", e.target.value)} /></div>
          <div><label className="l" htmlFor="ty">Interview type</label><select id="ty" value={f.interview_type} onChange={(e) => set("interview_type", e.target.value)}><option value="">Not set</option><option>Phone screen</option><option>Video</option><option>On-site</option><option>Assessment</option><option>Final round</option></select></div>
          <div><label className="l" htmlFor="fu">Follow up on</label><input id="fu" type="date" value={f.follow_up_on} onChange={(e) => set("follow_up_on", e.target.value)} /></div>
          <div className="full"><label className="l" htmlFor="no">Notes</label><textarea id="no" rows={3} value={f.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Contacts, salary, questions to ask…" /></div>
        </div>
        <div className="row between">
          {app.id ? <button type="button" className="btn danger sm" onClick={() => (arm ? onRemove(app.id) : setArm(true))}>{arm ? "Tap again to remove" : "Remove"}</button> : <span />}
          <div className="row">{f.url && <a className="btn ghost sm" href={f.url} target="_blank" rel="noopener noreferrer">Open posting ↗</a>}<button type="button" className="btn ghost sm" onClick={onClose}>Cancel</button><button className="btn sm">Save</button></div>
        </div>
      </form>
    </dialog>
  );
}
