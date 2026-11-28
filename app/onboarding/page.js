"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { INDUSTRIES, JOB_TYPES, parseDescription } from "@/lib/industries";

const OTHER = "__other";
const blank = { description: "", industry: "", roles: [], location: "", arrangement: "", level: "", job_types: ["fulltime", "internship"], posted_within_days: 30, weekly_goal: 5 };

export default function Onboarding() {
  const router = useRouter();
  const db = supabaseBrowser();
  const [p, setP] = useState(blank);
  const [indSel, setIndSel] = useState("");
  const [rolesText, setRolesText] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await db.auth.getUser();
      if (!user) return router.replace("/login");
      const { data } = await db.from("profiles").select("*").eq("user_id", user.id).maybeSingle();
      if (data) {
        setEditing(!!data.onboarded);
        setP({ ...blank, ...data });
        setIndSel(data.industry && !INDUSTRIES[data.industry] ? OTHER : data.industry || "");
        setRolesText((data.roles || []).join(", "));
      }
    })();
  }, []);

  const set = (k, v) => setP((x) => ({ ...x, [k]: v }));
  const industry = indSel === OTHER ? p.industry : indSel;

  function readDescription() {
    const r = parseDescription(p.description);
    let n = 0;
    if (r.industry) { setIndSel(r.industry); set("industry", r.industry); n++; }
    if (r.roles?.length) { setRolesText(r.roles.join(", ")); n++; }
    else if (r.industry && !rolesText) setRolesText(INDUSTRIES[r.industry].roles);
    if (r.location) { set("location", r.location); n++; }
    if (r.arrangement) { set("arrangement", r.arrangement); n++; }
    if (r.level) { set("level", r.level); n++; }
    if (r.job_types) { set("job_types", r.job_types); n++; }
    setMsg(n ? `Filled in ${n} setting${n > 1 ? "s" : ""} from your description. Check them below.` : "Nothing specific found. Fill in the details below.");
  }

  function pickIndustry(v) {
    setIndSel(v);
    if (v !== OTHER) {
      set("industry", v);
      const defaults = Object.values(INDUSTRIES).map((x) => x.roles);
      if (v && (!rolesText.trim() || defaults.includes(rolesText))) setRolesText(INDUSTRIES[v].roles);
      if (v === "Medical residency and fellowship") set("job_types", ["residency", "fellowship"]);
    } else set("industry", "");
  }

  async function save(e) {
    e.preventDefault();
    const roles = rolesText.split(",").map((s) => s.trim()).filter(Boolean);
    if (!industry && !roles.length) { setMsg("Choose an industry or add at least one role."); return; }
    setBusy("Saving your search…"); setMsg("");
    const { data: { user } } = await db.auth.getUser();
    const row = { user_id: user.id, description: p.description, industry, roles, location: p.location, arrangement: p.arrangement, level: p.level, job_types: p.job_types, posted_within_days: +p.posted_within_days || 30, weekly_goal: +p.weekly_goal || 5, onboarded: true };
    const { error } = await db.from("profiles").upsert(row, { onConflict: "user_id" });
    if (error) { setBusy(""); setMsg(error.message); return; }
    setBusy("Finding and checking roles… this takes about 20 seconds");
    const res = await fetch("/api/refresh", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ force: true }) });
    const out = await res.json().catch(() => ({}));
    if (!res.ok && res.status !== 429) { setBusy(""); setMsg(out.error || "Could not find roles right now. Your search is saved; try Refresh on your tracker."); }
    router.push("/dashboard");
  }

  return (
    <>
      <header className="top"><Link className="brand" href="/dashboard"><span className="logo">JT</span>Job Tracker Live</Link>{editing && <Link className="btn ghost sm" href="/dashboard">Back to tracker</Link>}</header>
      <form className="card" style={{ padding: 22, display: "grid", gap: 16, maxWidth: 820, margin: "0 auto" }} onSubmit={save}>
        <div><h2 style={{ fontSize: 26 }}>{editing ? "Edit your search" : "Set up your tracker"}</h2><p className="note" style={{ fontSize: 15, margin: "4px 0 0" }}>Describe what you want in your own words, then check the details. You can change them any time.</p></div>
        <div>
          <label className="l" htmlFor="desc">Describe what you're looking for</label>
          <textarea id="desc" rows={3} value={p.description} onChange={(e) => set("description", e.target.value)} placeholder="e.g. Entry-level data analyst or marketing coordinator roles in New York, full-time, starting summer 2027." />
          <div className="row" style={{ marginTop: 8 }}><button type="button" className="btn ghost sm" onClick={readDescription} disabled={!p.description.trim()}>Fill in details from my description</button><span className="note">{msg}</span></div>
        </div>
        <div className="grid">
          <div className="full">
            <label className="l" htmlFor="industry">Industry</label>
            <select id="industry" value={indSel} onChange={(e) => pickIndustry(e.target.value)}>
              <option value="">Choose your industry</option>
              {Object.keys(INDUSTRIES).map((k) => <option key={k} value={k}>{k}</option>)}
              <option value={OTHER}>Other (type your own)</option>
            </select>
            {indSel === OTHER && <input type="text" style={{ marginTop: 8 }} value={p.industry} onChange={(e) => set("industry", e.target.value)} placeholder="Type your field, e.g. Sports management" autoFocus />}
          </div>
          <div className="full"><label className="l" htmlFor="roles">Roles (comma separated)</label><input id="roles" type="text" value={rolesText} onChange={(e) => setRolesText(e.target.value)} placeholder="e.g. Data analyst, Marketing coordinator" /></div>
          <div><label className="l" htmlFor="loc">Location</label><input id="loc" type="text" value={p.location} onChange={(e) => set("location", e.target.value)} placeholder="e.g. New York, NY" /></div>
          <div><label className="l" htmlFor="arr">Work arrangement</label><select id="arr" value={p.arrangement} onChange={(e) => set("arrangement", e.target.value)}><option value="">Any</option><option>Remote</option><option>Hybrid</option><option>On-site</option></select></div>
          <div><label className="l" htmlFor="lvl">Experience</label><select id="lvl" value={p.level} onChange={(e) => set("level", e.target.value)}><option value="">Any level</option><option>Student or intern</option><option>Entry level</option><option>Mid level</option><option>Senior</option></select></div>
          <div><label className="l" htmlFor="days">Show jobs posted within</label><select id="days" value={p.posted_within_days} onChange={(e) => set("posted_within_days", +e.target.value)}><option value={3}>3 days</option><option value={7}>7 days</option><option value={30}>30 days</option><option value={60}>60 days</option></select></div>
          <div className="full"><label className="l">Job types</label><div className="chips">{JOB_TYPES.map(([v, l]) => <button type="button" key={v} className="chip" aria-pressed={p.job_types.includes(v)} onClick={() => set("job_types", p.job_types.includes(v) ? p.job_types.filter((t) => t !== v) : [...p.job_types, v])}>{l}</button>)}</div></div>
          <div><label className="l" htmlFor="goal">Weekly application goal</label><input id="goal" type="number" min={1} max={50} value={p.weekly_goal} onChange={(e) => set("weekly_goal", e.target.value)} /></div>
        </div>
        <div className="row between"><button className="btn" disabled={!!busy}>{busy ? <><span className="spin" /> {busy}</> : editing ? "Save and refresh" : "Build my tracker"}</button></div>
      </form>
    </>
  );
}
