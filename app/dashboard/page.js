"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { TYPE_LABEL, boardLinks } from "@/lib/industries";
import { MED, directories, medicalFocus } from "@/lib/medical";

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
  const [hasExtra, setHasExtra] = useState(false);

  const say = (m) => { setToast(m); clearTimeout(say.t); say.t = setTimeout(() => setToast(""), 2800); };

  const load = useCallback(async () => {
    const [p, j, a] = await Promise.all([
      db.from("profiles").select("*").eq("user_id", userId.current).maybeSingle(),
      db.from("jobs").select("*").eq("user_id", userId.current).eq("hidden", false).order("score", { ascending: false }).limit(200),
      db.from("applications").select("*").eq("user_id", userId.current).order("updated_at", { ascending: false }),
    ]);
    setProfile(p.data); setJobs(j.data || []); setApps(a.data || []);
    const probe = await db.from("applications").select("extra").limit(1);
    setHasExtra(!probe.error);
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
    if (!hasExtra) delete body.extra;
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
          <button aria-pressed={view === "ins"} onClick={() => setView("ins")}>Insights</button>
        </nav>
        <div className="row"><Link className="btn ghost sm" href="/onboarding">Edit search</Link><button className="btn ghost sm" onClick={signOut}>Sign out</button></div>
      </header>
      {view === "jobs" && <Jobs {...{ profile, jobs, sort, setSort, refreshing, refresh, notice, trackedByJob, track, hide, openApp: setEditing }} />}
      {view === "apps" && <Board {...{ apps, profile, setGoal, moveApp, openApp: setEditing }} />}
      {view === "sched" && <Schedule events={events} apps={apps} profile={profile} openApp={setEditing} saveApp={saveApp} />}
      {view === "ins" && <Insights apps={apps} profile={profile} />}
      {editing && <AppDialog app={editing} hasExtra={hasExtra} onClose={() => setEditing(null)} onSave={saveApp} onRemove={removeApp} say={say} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}

function Jobs({ profile, jobs, sort, setSort, refreshing, refresh, notice, trackedByJob, track, hide, openApp }) {
  const [fq, setFq] = useState(""); const [ft, setFt] = useState(""); const [fr, setFr] = useState(false); const [fs, setFs] = useState(false);
  const words = fq.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = jobs.filter((j) => (!ft || j.job_type === ft) && (!fr || j.is_remote || /remote/i.test(j.location)) && (!fs || j.salary) && words.every((w) => `${j.title} ${j.company} ${j.location}`.toLowerCase().includes(w)));
  const sorted = [...shown].sort(sort === "new" ? (a, b) => new Date(b.posted_at || 0) - new Date(a.posted_at || 0) : (a, b) => b.score - a.score);
  const q = profile.roles?.[0] || profile.industry || "jobs";
  return (
    <div className="card">
      <div className="trackhead">
        <div><div className="kick">{profile.industry || "All industries"}{profile.location ? ` · ${profile.location}` : ""}</div><h3>{shown.length === jobs.length ? `${jobs.length} matching role${jobs.length === 1 ? "" : "s"}` : `${shown.length} of ${jobs.length} roles`}</h3></div>
        <div className="row">
          <span className="note" style={{ color: "var(--band-ink)" }}>{profile.last_refreshed_at ? `Last updated ${new Date(profile.last_refreshed_at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` : "Not refreshed yet"}</span>
          <button className="btn sm" onClick={() => refresh(true)} disabled={refreshing}>{refreshing ? <><span className="spin" /> Refreshing</> : "Refresh now"}</button>
        </div>
      </div>
      <div className="bar"><div className="filters"><div className="seg">{[["score", "Best match"], ["new", "Newest"]].map(([k, l]) => <button key={k} aria-pressed={sort === k} onClick={() => setSort(k)}>{l}</button>)}</div>
        <input type="search" placeholder="Filter by title, organisation, place" value={fq} onChange={(e) => setFq(e.target.value)} aria-label="Filter jobs" />
        <select value={ft} onChange={(e) => setFt(e.target.value)} aria-label="Job type"><option value="">Any type</option>{Object.entries(TYPE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <label><input type="checkbox" checked={fr} onChange={(e) => setFr(e.target.checked)} /> Remote</label>
        <label><input type="checkbox" checked={fs} onChange={(e) => setFs(e.target.checked)} /> Shows salary</label></div>
        <span className="note">Refreshes automatically every 24 hours</span></div>
      {notice && <div className="notice">{notice}</div>}
      {profile.industry === MED && (() => { const f = medicalFocus(profile); const st = (String(profile.location || "").match(/\b([A-Z]{2})\b/) || [])[1] || ""; return (
        <div className="medkit">
          <div><b>Residency toolkit{f.specialty ? ` · ${f.specialty}` : ""}</b><span className="note">Residency spots aren’t posted on job boards. Below are program lists from teaching hospitals plus real fellow and research roles; track each program, then apply through ERAS. ERAS and Thalamus don’t allow outside connections, so update a program’s stage here when it changes.</span></div>
          <div className="medlinks">{directories(f.specialty, st).map((d) => <a key={d.name} href={d.url} target="_blank" rel="noopener noreferrer"><b>{d.name} ↗</b><span>{d.what}</span></a>)}</div>
        </div>); })()}
      <div className="tablewrap">
        {!sorted.length ? <div className="empty">{refreshing ? "Finding roles and checking every link…" : "No roles yet. Press Refresh now, or widen your search with Edit search."}</div> : (
          <table><thead><tr><th>Organisation</th><th>Role</th><th>Posted</th><th>Location</th><th>Fit</th><th>Priority</th><th>Why it fits you</th><th>Link</th><th>Track</th></tr></thead>
            <tbody>{sorted.map((j) => { const t = trackedByJob[j.id]; const isNew = j.source !== "programs" && j.posted_at && Date.now() - new Date(j.posted_at) < 72 * 36e5; const pr = j.score >= 70 ? "High" : j.score >= 45 ? "Medium" : "Low";
              return (<tr key={j.id}>
                <td className={"org" + (isNew ? " newp" : "")}>{j.company || "Not stated"}</td>
                <td className="role">{j.title}<small>{TYPE_LABEL[j.job_type] || "Type not stated"}{j.salary ? " · " + j.salary : ""}</small></td>
                <td style={{ whiteSpace: "nowrap" }}>{j.source === "programs" ? "Official list" : ago(j.posted_at)}</td>
                <td>{j.location || (j.is_remote ? "Remote" : "Not stated")}</td>
                <td><span className="pill">{j.fit}</span></td>
                <td><span className={"pill " + (pr === "High" ? "hi" : pr === "Medium" ? "md" : "")}>{pr}</span> <span className="note">{j.score}</span></td>
                <td className="why">{j.why}</td>
                <td><a href={j.url} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{j.source === "programs" ? "Open programs ↗" : "Open posting ↗"}</a><br /><span className={"pill " + (j.link_status === "ok" ? "ok" : "src")} style={{ marginTop: 6 }}>{j.link_status === "ok" ? "Link checked" : "Site blocks checks"}</span></td>
                <td>{t ? <button className="btn ghost sm" style={{ background: "var(--st-applied)", color: "var(--chip-ink)", border: 0 }} onClick={() => openApp(t)}>{t.stage === "Closed" ? t.result || "Closed" : t.stage}</button> : <div className="row"><button className="btn ghost sm" onClick={() => track(j)}>+ Track</button><button className="btn ghost sm" onClick={() => hide(j)} aria-label={`Hide ${j.title}`}>Hide</button></div>}</td>
              </tr>); })}</tbody></table>
        )}
      </div>
      <div className="boards"><span>Search more boards for “{q}”:</span>{boardLinks(profile.industry, q, profile.location).map(([n, u]) => <a key={n} href={u} target="_blank" rel="noopener noreferrer">{n} ↗</a>)}</div>
    </div>
  );
}

function exportCsv(apps) {
  const cols = [["company", "Organisation"], ["role", "Role"], ["stage", "Stage"], ["result", "Result"], ["applied_on", "Applied on"], ["deadline", "Deadline"], ["interview_at", "Interview"], ["interview_type", "Interview type"], ["follow_up_on", "Follow up on"], ["location", "Location"], ["url", "Link"], ["notes", "Notes"]];
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [cols.map((c) => c[1]).concat(["Contact", "Contact email"]).map(esc).join(","), ...apps.map((a) => cols.map(([k]) => esc(k === "interview_at" && a[k] ? new Date(a[k]).toLocaleString() : a[k])).concat([esc(a.extra?.contact_name), esc(a.extra?.contact_email)]).join(","))];
  const url = URL.createObjectURL(new Blob(["\ufeff" + rows.join("\n")], { type: "text/csv" }));
  const el = document.createElement("a"); el.href = url; el.download = `my-applications-${todayISO()}.csv`; el.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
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
      <div className="row between" style={{ marginBottom: 12 }}><div><h2 style={{ fontSize: 26 }}>My applications</h2><p className="note" style={{ margin: "2px 0 0" }}>Drag a card to a new stage, or open it to add dates, interview times and notes.</p></div><div className="row"><button className="btn ghost" onClick={() => exportCsv(apps)} disabled={!apps.length}>Export to spreadsheet</button><button className="btn" onClick={() => openApp({ stage: "Saved" })}>Add a job</button></div></div>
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


function Insights({ apps, profile }) {
  const reached = (a, st) => { const order = ["Saved", "Applied", "Interview", "Offer"]; if (st === "Applied") return !!a.applied_on || order.indexOf(a.stage) >= 1; if (st === "Interview") return !!a.interview_at || ["Interview", "Offer"].includes(a.stage); if (st === "Offer") return a.stage === "Offer" || (a.stage === "Closed" && a.result === "Declined offer"); return true; };
  const steps = ["Saved", "Applied", "Interview", "Offer"].map((st) => ({ st, n: apps.filter((a) => reached(a, st)).length }));
  const max = Math.max(1, steps[0].n);
  const monday = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const thisMon = monday(new Date());
  const weeks = Array.from({ length: 8 }, (_, i) => { const start = new Date(thisMon); start.setDate(start.getDate() - 7 * (7 - i)); const end = new Date(start); end.setDate(end.getDate() + 7); return { start, n: apps.filter((a) => a.applied_on && new Date(a.applied_on + "T12:00:00") >= start && new Date(a.applied_on + "T12:00:00") < end).length }; });
  const wmax = Math.max(1, ...weeks.map((w) => w.n));
  let streak = 0; for (let i = weeks.length - 1; i >= 0; i--) { if (weeks[i].n > 0) streak++; else if (i === weeks.length - 1) continue; else break; }
  const goal = profile.weekly_goal || 5;
  const best = weeks.reduce((b, w) => (w.n > b.n ? w : b), weeks[0]);
  const fromTracker = apps.filter((a) => a.job_id).length;
  const closed = apps.filter((a) => a.stage === "Closed");
  const waits = apps.filter((a) => a.applied_on && (a.stage === "Interview" || a.interview_at)).map((a) => (new Date(a.interview_at || a.updated_at) - new Date(a.applied_on + "T12:00:00")) / 864e5).filter((d) => d >= 0);
  const avgWait = waits.length ? Math.round(waits.reduce((x, y) => x + y, 0) / waits.length) : null;
  const tip = !apps.length ? "Track a few roles from Find jobs to start seeing your numbers." : steps[1].n === 0 ? "You've saved roles but not applied yet. Pick your top two and apply today." : steps[2].n === 0 && steps[1].n >= 8 ? "Lots of applications but no interviews yet. Try tailoring your resume to each posting and asking for referrals." : weeks[7].n < goal ? `${goal - weeks[7].n} more application${goal - weeks[7].n > 1 ? "s" : ""} this week to hit your goal.` : "You're on track this week. Keep the streak going.";
  return (
    <>
      <div style={{ marginBottom: 12 }}><h2 style={{ fontSize: 26 }}>Insights</h2><p className="note" style={{ margin: "2px 0 0" }}>How your search is going, from your own applications.</p></div>
      <div className="kpis" style={{ marginBottom: 14 }}>
        <div className="kpi goal"><div><div className="big">🔥 {streak}</div><div className="t">week streak of applying</div><div className="t">{tip}</div></div></div>
        <div className="kpi"><div className="n">{steps[1].n ? Math.round((100 * steps[2].n) / steps[1].n) + "%" : "–"}</div><div className="t">Applications that led to an interview</div></div>
        <div className="kpi"><div className="n">{steps[2].n ? Math.round((100 * steps[3].n) / steps[2].n) + "%" : "–"}</div><div className="t">Interviews that led to an offer</div></div>
        <div className="kpi"><div className="n">{avgWait ?? "–"}</div><div className="t">Average days from applying to interview</div></div>
        <div className="kpi"><div className="n">{apps.length ? Math.round((100 * fromTracker) / apps.length) + "%" : "–"}</div><div className="t">Applications found by your tracker</div></div>
      </div>
      <div className="ins">
        <div className="panel"><h3>Your funnel</h3>
          <div className="funnel">{steps.map((x, i) => <div key={x.st} className="frow"><span>{x.st}</span><div className="track"><div className="fill" style={{ width: `${Math.max(6, (100 * x.n) / max)}%`, background: `var(${STAGE_VAR[x.st]})` }}>{x.n}</div></div><span className="rate">{i && steps[i - 1].n ? Math.round((100 * x.n) / steps[i - 1].n) + "%" : ""}</span></div>)}</div>
          <p className="note" style={{ marginBottom: 0 }}>{closed.length} closed: {RESULTS.map((r) => `${closed.filter((a) => a.result === r).length} ${r.toLowerCase()}`).join(", ")}.</p>
        </div>
        <div className="panel"><h3>Applications per week</h3>
          <div className="bars">{weeks.map((w, i) => <div key={i}><b>{w.n || ""}</b><em><i style={{ height: `${(100 * w.n) / wmax}%`, background: w.n >= goal ? "var(--good)" : "var(--accent)" }} /></em><span>{i === 7 ? "This wk" : w.start.toLocaleDateString([], { month: "short", day: "numeric" })}</span></div>)}</div>
          <p className="note" style={{ marginBottom: 0 }}>Green weeks met your goal of {goal}. Best week: {best.n} application{best.n === 1 ? "" : "s"}.</p>
        </div>
      </div>
    </>
  );
}

const QUESTIONS = {
  _: ["Tell me about yourself.", "Why do you want this role and this organisation?", "Describe a challenge you faced and how you handled it.", "Tell me about a time you worked in a team that disagreed.", "Where do you see yourself in three years?"],
  "Healthcare and clinical": ["How do you prioritise care when several patients need you at once?", "Tell me about a time you advocated for a patient.", "How do you handle a patient who refuses treatment?"],
  "Public health": ["Describe a program you helped evaluate. What did you measure?", "How would you reach a community that distrusts health services?"],
  "Technology and software": ["Walk me through a project you built end to end.", "How do you debug a problem you've never seen before?", "Tell me about a trade-off you made between speed and quality."],
  "Data and analytics": ["Walk me through how you'd clean a messy dataset.", "Tell me about an analysis that changed a decision.", "How would you explain a regression result to a non-technical manager?"],
  "Finance and banking": ["Walk me through the three financial statements.", "How would you value a company?", "Pitch me a stock or a recent deal you followed."],
  "Consulting": ["How many coffee shops are there in Manhattan? Talk me through it.", "Tell me about a time you influenced someone without authority."],
  "Marketing and communications": ["Tell me about a campaign you admire and why it worked.", "How would you measure the success of a social media post?"],
  "Design and creative": ["Walk me through a project in your portfolio.", "How do you respond to feedback you disagree with?"],
  "Education and teaching": ["How do you support a student who is falling behind?", "Describe a lesson that didn't go to plan."],
  "Law and legal": ["How do you stay organised across many deadlines?", "Tell me about a time accuracy really mattered."],
  "Engineering": ["Walk me through a design you worked on and its constraints.", "Tell me about a time a test or build failed. What did you do?"],
  "Research and academia": ["Describe your research and its main finding.", "How do you handle data that contradicts your hypothesis?"],
};

const KIND = { int: "Interview", dl: "Deadline", fu: "Follow-up" };
const PREP = ["Research the organisation and its recent news", "Re-read the posting and match it to your experience", "Prepare three examples (situation, action, result)", "Write two questions to ask them", "Test your video link or plan your route"];
const readPrep = (id) => { try { return JSON.parse(localStorage.getItem("prep:" + id) || "[]"); } catch { return []; } };
const writePrep = (id, v) => { try { localStorage.setItem("prep:" + id, JSON.stringify(v)); } catch {} };
const evDate = (d) => new Date(String(d).length <= 10 ? d + "T12:00:00" : d);
const dayDiff = (d) => Math.round((new Date(evDate(d).toDateString()) - new Date(new Date().toDateString())) / 864e5);
const inDays = (n) => (n < 0 ? `${-n} day${n < -1 ? "s" : ""} overdue` : n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);

function calLink(e) {
  const z = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  let dates;
  if (e.k === "int") { const s = new Date(e.d); dates = `${z(s)}/${z(new Date(s.getTime() + 36e5))}`; }
  else { const s = String(e.d).slice(0, 10).replace(/-/g, ""); const n = new Date(String(e.d).slice(0, 10) + "T12:00:00"); n.setDate(n.getDate() + 1); dates = `${s}/${n.toISOString().slice(0, 10).replace(/-/g, "")}`; }
  const text = `${e.k === "int" ? e.a.interview_type || "Interview" : KIND[e.k]}: ${e.a.role} at ${e.a.company}`;
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: "TEMPLATE", text, dates, details: [e.a.url, e.a.notes].filter(Boolean).join("\n\n") })}`;
}

function Schedule({ events, apps, profile, openApp, saveApp }) {
  const [adding, setAdding] = useState(null);
  const [prep, setPrep] = useState({});
  const next = events.find((e) => e.k === "int");
  useEffect(() => { if (next) setPrep((p) => ({ ...p, [next.a.id]: readPrep(next.a.id) })); }, [next?.a.id]);
  const done = next ? prep[next.a.id] || [] : [];
  const togglePrep = (i) => { const v = done.includes(i) ? done.filter((x) => x !== i) : [...done, i]; setPrep((p) => ({ ...p, [next.a.id]: v })); writePrep(next.a.id, v); };
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; return { d, iso, ev: events.filter((e) => { const x = evDate(e.d); return x.toDateString() === d.toDateString(); }) }; });
  const nudges = apps.filter((a) => a.stage === "Applied" && !a.follow_up_on && a.applied_on && dayDiff(a.applied_on) <= -7).slice(0, 3);
  const quiet = apps.filter((a) => a.stage === "Saved" && !a.deadline).slice(0, 2);
  let last = "";
  return (
    <>
      <div className="row between" style={{ marginBottom: 12, alignItems: "flex-end" }}>
        <div><h2 style={{ fontSize: 26 }}>Schedule</h2><p className="note" style={{ margin: "2px 0 0" }}>Interviews, deadlines and follow-ups, soonest first.</p></div>
        <div className="row"><button className="btn ghost sm" onClick={() => setAdding({ kind: "fu" })}>+ Follow-up</button><button className="btn ghost sm" onClick={() => setAdding({ kind: "dl" })}>+ Deadline</button><button className="btn sm" onClick={() => setAdding({ kind: "int" })}>+ Interview</button></div>
      </div>

      <div className="week" role="list" aria-label="Next 7 days">
        {week.map((w, i) => (
          <button key={w.iso} role="listitem" className={"day" + (i === 0 ? " today" : "")} onClick={() => setAdding({ kind: "int", date: w.iso })} title="Add something on this day">
            <small>{i === 0 ? "Today" : w.d.toLocaleDateString([], { weekday: "short" })}</small><b>{w.d.getDate()}</b>
            <span className="dots">{w.ev.slice(0, 4).map((e, j) => <i key={j} className={e.k} />)}</span>
          </button>
        ))}
      </div>

      {next && (
        <div className="spot">
          <div>
            <small>Next interview · {inDays(dayDiff(next.d))}</small>
            <h3>{next.a.role} at {next.a.company}</h3>
            <p>{next.a.interview_type || "Interview"} · {new Date(next.d).toLocaleString([], { weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p>
            <div className="row" style={{ marginTop: 10 }}><a className="btn sm" href={calLink(next)} target="_blank" rel="noopener noreferrer">Add to Google Calendar</a><button className="btn ghost sm" onClick={() => openApp(next.a)}>Open application</button></div>
          </div>
          <div className="prep">
            <div className="row between"><b>Prep checklist</b><span className="mono">{done.length}/{PREP.length} ready</span></div>
            <div className="pbar"><i style={{ width: `${(done.length / PREP.length) * 100}%` }} /></div>
            {PREP.map((t, i) => <label key={i} className={done.includes(i) ? "on" : ""}><input type="checkbox" checked={done.includes(i)} onChange={() => togglePrep(i)} /> {t}</label>)}
            <details className="more"><summary>Practice questions</summary><ol className="qs">{[...(QUESTIONS[profile?.industry] || []), ...QUESTIONS._].slice(0, 6).map((q) => <li key={q}>{q}</li>)}</ol></details>
          </div>
        </div>
      )}

      {(nudges.length > 0 || quiet.length > 0) && (
        <div className="nudges">
          {nudges.map((a) => <div key={a.id} className="nudge"><span>📬 You applied to <b>{a.company}</b> {-dayDiff(a.applied_on)} days ago. A short follow-up note helps.</span><button className="btn ghost sm" onClick={() => saveApp({ ...a, follow_up_on: todayISO() })}>Remind me today</button></div>)}
          {quiet.map((a) => <div key={a.id} className="nudge"><span>⏳ <b>{a.role}</b> at {a.company} is saved but has no deadline.</span><button className="btn ghost sm" onClick={() => setAdding({ kind: "dl", appId: a.id })}>Add deadline</button></div>)}
        </div>
      )}

      <div className="sched">
        {!events.length ? (
          <div className="card empty" style={{ display: "grid", gap: 12, justifyItems: "center" }}>
            <span>Nothing scheduled yet. Add your first interview, deadline or follow-up and it shows here, with a countdown and a prep checklist.</span>
            <div className="row"><button className="btn sm" onClick={() => setAdding({ kind: "int" })}>Add an interview</button><button className="btn ghost sm" onClick={() => setAdding({ kind: "dl" })}>Add a deadline</button></div>
          </div>
        ) : events.map((e, i) => {
          const days = dayDiff(e.d); const d = evDate(e.d);
          const g = days < 0 ? "Overdue" : days === 0 ? "Today" : days <= 7 ? "This week" : "Later"; const head = g !== last; last = g;
          return (<div key={i} style={{ display: "contents" }}>{head && <div className="grouph">{g}</div>}
            <div className={"ev " + e.k}><div className="date"><small>{d.toLocaleDateString([], { month: "short" })}</small><span>{d.getDate()}</span></div>
              <div><h3>{e.title}</h3><p>{e.a.company} · {e.a.role} · <b>{inDays(days)}</b></p></div>
              <div className="row"><a className="btn ghost sm" href={calLink(e)} target="_blank" rel="noopener noreferrer" title="Add to Google Calendar">📅</a><button className="btn ghost sm" onClick={() => openApp(e.a)}>Open</button></div></div></div>);
        })}
      </div>
      {adding && <AddEvent init={adding} apps={apps} onClose={() => setAdding(null)} onSave={async (row) => { await saveApp(row); setAdding(null); }} />}
    </>
  );
}

function AddEvent({ init, apps, onClose, onSave }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.showModal?.(); }, []);
  const open = apps.filter((a) => a.stage !== "Closed");
  const [f, setF] = useState({ kind: init.kind || "int", appId: init.appId || open[0]?.id || "new", company: "", role: "", date: init.date || "", time: "10:00", type: "Video", note: "" });
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  function submit(e) {
    e.preventDefault();
    if (!f.date) return;
    const base = f.appId === "new" ? { company: f.company.trim(), role: f.role.trim(), stage: "Applied", applied_on: todayISO() } : { ...apps.find((a) => a.id === f.appId) };
    if (!base.company || !base.role) return;
    const patch = f.kind === "int" ? { interview_at: new Date(`${f.date}T${f.time || "09:00"}`).toISOString(), interview_type: f.type, stage: ["Saved", "Applied"].includes(base.stage) ? "Interview" : base.stage }
      : f.kind === "dl" ? { deadline: f.date } : { follow_up_on: f.date, stage: base.stage === "Saved" ? "Applied" : base.stage, applied_on: base.applied_on || todayISO() };
    const notes = f.note.trim() ? [base.notes, `${KIND[f.kind]} (${f.date}): ${f.note.trim()}`].filter(Boolean).join("\n") : base.notes || "";
    onSave({ ...base, ...patch, notes });
  }
  return (
    <dialog ref={ref} onClose={onClose} onCancel={onClose}>
      <form className="dlg" onSubmit={submit}>
        <h2 style={{ fontSize: 20 }}>Add to your schedule</h2>
        <div className="seg" role="group" aria-label="What are you adding">{Object.entries(KIND).map(([k, l]) => <button type="button" key={k} aria-pressed={f.kind === k} onClick={() => set("kind", k)}>{l}</button>)}</div>
        <div className="grid">
          <div className="full"><label className="l" htmlFor="ae-app">For which application?</label>
            <select id="ae-app" value={f.appId} onChange={(e) => set("appId", e.target.value)}>
              {open.map((a) => <option key={a.id} value={a.id}>{a.role} · {a.company}</option>)}
              <option value="new">+ A new one (not tracked yet)</option>
            </select></div>
          {f.appId === "new" && <><div><label className="l" htmlFor="ae-co">Organisation</label><input id="ae-co" type="text" required value={f.company} onChange={(e) => set("company", e.target.value)} /></div>
            <div><label className="l" htmlFor="ae-ro">Role</label><input id="ae-ro" type="text" required value={f.role} onChange={(e) => set("role", e.target.value)} /></div></>}
          <div><label className="l" htmlFor="ae-d">Date</label><input id="ae-d" type="date" required value={f.date} onChange={(e) => set("date", e.target.value)} /></div>
          {f.kind === "int" ? <div><label className="l" htmlFor="ae-t">Time</label><input id="ae-t" type="time" value={f.time} onChange={(e) => set("time", e.target.value)} /></div> : <div />}
          {f.kind === "int" && <div className="full"><label className="l">Interview type</label><div className="chips">{["Phone screen", "Video", "On-site", "Assessment", "Final round"].map((t) => <button type="button" key={t} className="chip" aria-pressed={f.type === t} onClick={() => set("type", t)}>{t}</button>)}</div></div>}
          <div className="full"><label className="l" htmlFor="ae-n">Note (optional)</label><input id="ae-n" type="text" value={f.note} onChange={(e) => set("note", e.target.value)} placeholder={f.kind === "int" ? "e.g. With the hiring manager, Zoom link in email" : f.kind === "dl" ? "e.g. Needs a cover letter" : "e.g. Email the recruiter"} /></div>
        </div>
        <div className="row between"><span className="note">It also appears on the application's card.</span><div className="row"><button type="button" className="btn ghost sm" onClick={onClose}>Cancel</button><button className="btn sm">Add</button></div></div>
      </form>
    </dialog>
  );
}

function draftEmail(kind, f) {
  const who = f.contact_name ? f.contact_name.split(" ")[0] : "there";
  const role = f.role || "the role"; const co = f.company || "your team";
  if (kind === "follow") return { subject: `Following up on my application: ${role}`, body: `Hi ${who},\n\nI hope your week is going well. I applied for the ${role} position at ${co}${f.applied_on ? ` on ${fmt(f.applied_on)}` : ""} and wanted to say how interested I remain in the role. I'd welcome the chance to talk about how I could contribute, whenever suits your schedule.\n\nThank you for your time,\n[Your name]` };
  if (kind === "thanks") return { subject: `Thank you for the conversation: ${role}`, body: `Hi ${who},\n\nThank you for taking the time to speak with me about the ${role} role. I enjoyed learning more about ${co}, and our conversation made me even more excited about the opportunity.\n\nPlease let me know if there's anything else I can share. I look forward to hearing about next steps.\n\nBest regards,\n[Your name]` };
  return { subject: `Quick question about the ${role} role at ${co}`, body: `Hi ${who},\n\nI hope you're well. I'm applying for the ${role} position at ${co} and would really value your perspective on the team. If you're comfortable with it, would you be open to referring me or sharing a few minutes to chat? I'm happy to send my resume.\n\nThank you either way,\n[Your name]` };
}

function AppDialog({ app, hasExtra, onClose, onSave, onRemove, say }) {
  const ref = useRef(null);
  const iv = app.interview_at ? new Date(app.interview_at) : null;
  const pad = (n) => String(n).padStart(2, "0");
  const [f, setF] = useState({ company: app.company || "", role: app.role || "", url: app.url || "", stage: app.stage || "Saved", result: app.result || "", applied_on: app.applied_on || "", deadline: app.deadline || "", int_date: iv ? `${iv.getFullYear()}-${pad(iv.getMonth() + 1)}-${pad(iv.getDate())}` : "", int_time: iv ? `${pad(iv.getHours())}:${pad(iv.getMinutes())}` : "", interview_type: app.interview_type || "", follow_up_on: app.follow_up_on || "", notes: app.notes || "", contact_name: app.extra?.contact_name || "", contact_email: app.extra?.contact_email || "", contact_link: app.extra?.contact_link || "" });
  const [fetching, setFetching] = useState(false);
  const [draft, setDraft] = useState(null);
  async function autofill() {
    setFetching(true);
    try {
      const res = await fetch("/api/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: f.url }) });
      const out = await res.json();
      if (!res.ok) say(out.error || "Couldn't read that link."); else { setF((x) => ({ ...x, role: out.title || x.role, company: out.company || x.company, location: out.location || x.location })); say("Filled in from the link. Check the details."); }
    } finally { setFetching(false); }
  }
  function makeDraft(kind) { setDraft(draftEmail(kind, f)); }
  const [arm, setArm] = useState(false);
  useEffect(() => { ref.current?.showModal?.(); }, []);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  function pick(stage, result = "") { setF((x) => ({ ...x, stage, result, ...(stage === "Applied" && !x.applied_on ? { applied_on: todayISO(), follow_up_on: x.follow_up_on || addDays(todayISO(), 7) } : {}) })); }
  function submit(e) {
    e.preventDefault();
    if (!f.company.trim() || !f.role.trim()) return;
    const interview_at = f.int_date ? new Date(`${f.int_date}T${f.int_time || "09:00"}`).toISOString() : null;
    onSave({ id: app.id, job_id: app.job_id || null, location: f.location || app.location || "", extra: { ...(app.extra || {}), contact_name: f.contact_name.trim(), contact_email: f.contact_email.trim(), contact_link: f.contact_link.trim() }, company: f.company.trim(), role: f.role.trim(), url: /^https?:\/\//.test(f.url) ? f.url : "", stage: f.stage, result: f.stage === "Closed" ? f.result || "No response" : "", applied_on: f.applied_on || null, deadline: f.deadline || null, interview_at, interview_type: f.interview_type, follow_up_on: f.follow_up_on || null, notes: f.notes });
  }
  const opts = [["Saved"], ["Applied"], ["Interview"], ["Offer"], ...RESULTS.map((r) => ["Closed", r])];
  return (
    <dialog ref={ref} onClose={onClose} onCancel={onClose}>
      <form className="dlg" onSubmit={submit}>
        <h2 style={{ fontSize: 20 }}>{app.id ? "Application" : "Add a job"}</h2>
        <div className="grid">
          <div><label className="l" htmlFor="co">Organisation</label><input id="co" type="text" required value={f.company} onChange={(e) => set("company", e.target.value)} /></div>
          <div><label className="l" htmlFor="ro">Role</label><input id="ro" type="text" required value={f.role} onChange={(e) => set("role", e.target.value)} /></div>
          <div className="full"><label className="l" htmlFor="url">Posting link</label><div className="row" style={{ flexWrap: "nowrap" }}><input id="url" type="url" value={f.url} onChange={(e) => set("url", e.target.value)} placeholder="Paste a link from LinkedIn, Handshake or a company site" /><button type="button" className="btn ghost sm" disabled={!/^https?:\/\//.test(f.url) || fetching} onClick={autofill}>{fetching ? <span className="spin" /> : "Fill in from link"}</button></div></div>
          <div className="full"><label className="l">Stage</label><div className="stagepick">{opts.map(([s, r]) => { const on = r ? f.stage === "Closed" && f.result === r : f.stage === s; return <button type="button" key={s + r} aria-pressed={on} style={on ? { background: `var(${STAGE_VAR[s]})` } : undefined} onClick={() => pick(s, r || "")}>{r || s}</button>; })}</div></div>
          <div><label className="l" htmlFor="ap">Date applied</label><input id="ap" type="date" value={f.applied_on} onChange={(e) => set("applied_on", e.target.value)} /></div>
          <div><label className="l" htmlFor="dl">Application deadline</label><input id="dl" type="date" value={f.deadline} onChange={(e) => set("deadline", e.target.value)} /></div>
          <div><label className="l" htmlFor="id">Interview date</label><input id="id" type="date" value={f.int_date} onChange={(e) => set("int_date", e.target.value)} /></div>
          <div><label className="l" htmlFor="it">Interview time</label><input id="it" type="time" value={f.int_time} onChange={(e) => set("int_time", e.target.value)} /></div>
          <div><label className="l" htmlFor="ty">Interview type</label><select id="ty" value={f.interview_type} onChange={(e) => set("interview_type", e.target.value)}><option value="">Not set</option><option>Phone screen</option><option>Video</option><option>On-site</option><option>Assessment</option><option>Final round</option></select></div>
          <div><label className="l" htmlFor="fu">Follow up on</label><input id="fu" type="date" value={f.follow_up_on} onChange={(e) => set("follow_up_on", e.target.value)} /></div>
          {hasExtra && <><div><label className="l" htmlFor="cn">Contact name</label><input id="cn" type="text" value={f.contact_name} onChange={(e) => set("contact_name", e.target.value)} placeholder="Recruiter or referral" /></div>
          <div><label className="l" htmlFor="ce">Contact email</label><input id="ce" type="email" value={f.contact_email} onChange={(e) => set("contact_email", e.target.value)} /></div>
          <div className="full"><label className="l" htmlFor="cl">Contact LinkedIn</label><input id="cl" type="url" value={f.contact_link} onChange={(e) => set("contact_link", e.target.value)} placeholder="https://linkedin.com/in/…" /></div></>}
          <div className="full"><label className="l">Draft an email</label><div className="chips"><button type="button" className="chip" onClick={() => makeDraft("follow")}>Follow-up</button><button type="button" className="chip" onClick={() => makeDraft("thanks")}>Thank you after interview</button><button type="button" className="chip" onClick={() => makeDraft("referral")}>Ask for a referral</button></div>
            {draft && <div className="draft" style={{ marginTop: 8 }}><input type="text" value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} aria-label="Subject" /><textarea value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} aria-label="Email" />
              <div className="row"><button type="button" className="btn ghost sm" onClick={async () => { try { await navigator.clipboard.writeText(`${draft.subject}\n\n${draft.body}`); say("Copied."); } catch { say("Select the text and copy it."); } }}>Copy</button><a className="btn sm" href={`mailto:${encodeURIComponent(f.contact_email || "")}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`}>Open in email app</a></div></div>}</div>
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
