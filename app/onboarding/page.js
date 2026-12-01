"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { INDUSTRIES, JOB_TYPES, parseDescription, parseResume } from "@/lib/industries";
import { MED, SPECIALTIES, PATHS, medicalFocus } from "@/lib/medical";

const TEMPLATE = "I'm a [student / new graduate / professional with X years] looking for [role 1] or [role 2] roles in [city, state]. I want [full-time / part-time / internship] work that is [remote / hybrid / on-site], starting [month, year]. My background is in [your degree or field], and I'm good at [two or three skills].";
const EXAMPLES = [
  ["Nursing", "I'm a new graduate looking for registered nurse roles in New York, NY. I want full-time work that is on-site, starting January 2027. My background is in nursing (BSN), and I'm good at patient care and BLS."],
  ["Physical therapy", "I'm a student looking for physical therapist or rehab aide roles in New York, NY. I want part-time or internship work that is on-site, starting summer 2027. My background is in physical therapy."],
  ["Medical student", "I'm a fourth-year medical student applying for Internal Medicine residency programs in New York, NY through ERAS for the 2027 Match. I have passed USMLE Step 2."],
  ["Data", "I'm a new graduate looking for data analyst or business intelligence analyst roles in New York, NY. I want full-time work that is hybrid, starting June 2027. I'm good at SQL, Excel and Tableau."],
  ["Finance", "I'm an MBA student looking for financial analyst or investment banking analyst roles in New York, NY. I want internship or full-time work that is on-site, starting summer 2027."],
];

// Loads a script from cdnjs once (used for reading PDF and Word resumes in the browser)
const loaded = {};
function loadScript(src) {
  return loaded[src] ||= new Promise((ok, fail) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => fail(new Error("Could not load the file reader")); document.head.appendChild(s); });
}
async function readResumeFile(file) {
  const name = file.name.toLowerCase();
  if (name.endsWith(".txt")) return await file.text();
  if (name.endsWith(".pdf")) {
    await loadScript("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js");
    const lib = window.pdfjsLib; lib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    const doc = await lib.getDocument({ data: await file.arrayBuffer() }).promise; let out = "";
    for (let i = 1; i <= Math.min(doc.numPages, 5); i++) { const c = await (await doc.getPage(i)).getTextContent(); out += c.items.map((x) => x.str + (x.hasEOL ? "\n" : " ")).join("") + "\n"; }
    return out;
  }
  if (name.endsWith(".docx")) {
    await loadScript("https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js");
    return (await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
  }
  throw new Error("Use a PDF, Word (.docx) or text file.");
}

const OTHER = "__other";
const blank = { description: "", industry: "", roles: [], location: "", arrangement: "", level: "", job_types: ["fulltime", "internship"], posted_within_days: 30, weekly_goal: 5 };

export default function Onboarding() {
  const router = useRouter();
  const db = supabaseBrowser();
  const [p, setP] = useState(blank);
  const [indSel, setIndSel] = useState("");
  const [rolesText, setRolesText] = useState("");
  const ROLE_FOR = { residency: "residency", fellowship: "fellowship", research: "research fellow", away: "away rotation" };
  function setMed(spec, path) {
    setRolesText(`${spec} ${ROLE_FOR[path]}`);
    set("job_types", path === "residency" ? ["residency", "fellowship"] : path === "away" ? ["residency", "internship"] : ["fellowship", "fulltime"]);
  }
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

  function readDescription(text = p.description) {
    const r = parseDescription(text);
    let n = 0;
    if (r.industry) { setIndSel(r.industry); set("industry", r.industry); n++; }
    if (r.roles?.length) { setRolesText(r.roles.join(", ")); n++; }
    else if (r.industry && !rolesText) setRolesText(INDUSTRIES[r.industry].roles);
    if (r.location) { set("location", r.location); n++; }
    if (r.arrangement) { set("arrangement", r.arrangement); n++; }
    if (r.level) { set("level", r.level); n++; }
    if (r.job_types) { set("job_types", r.job_types); n++; }
    if (r.industry === MED) { const f = medicalFocus({ roles: [], description: text }); setMed(f.specialty || "Internal Medicine", f.path); }
    setMsg(n ? `Filled in ${n} setting${n > 1 ? "s" : ""} from your description. Check them below.` : "Nothing specific found. Fill in the details below.");
  }

  const [resumeMsg, setResumeMsg] = useState("");
  const [copied, setCopied] = useState(false);
  async function onResume(e) {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    setResumeMsg("Reading your resume…");
    try {
      const text = await readResumeFile(file);
      if (text.trim().length < 40) throw new Error("No text found. If it's a scanned PDF, try a Word or text version.");
      const r = parseResume(text);
      if (r.industry) { setIndSel(r.industry); set("industry", r.industry); }
      if (r.industry === MED) { const f = medicalFocus({ roles: [], description: text }); setMed(f.specialty || "Internal Medicine", f.path); }
      else if (r.roles?.length) setRolesText(r.roles.join(", "));
      if (r.location) set("location", r.location);
      if (r.level) set("level", r.level);
      if (r.job_types) set("job_types", r.job_types);
      const line = `Looking for ${r.roles?.length ? r.roles.join(" or ").toLowerCase() : "roles"} roles${r.location ? " in " + r.location : ""}.${r.skills?.length ? " Skills: " + r.skills.join(", ") + "." : ""}`;
      set("description", line);
      setResumeMsg(`Read ${file.name}. We filled in your field, roles, location and level. Check them below and adjust anything. Your resume itself is not saved.`);
    } catch (err) { setResumeMsg(String(err.message || err)); }
  }
  async function copyTemplate() {
    try { await navigator.clipboard.writeText(TEMPLATE); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { set("description", TEMPLATE); }
  }

  function pickIndustry(v) {
    setIndSel(v);
    if (v !== OTHER) {
      set("industry", v);
      const defaults = Object.values(INDUSTRIES).map((x) => x.roles);
      if (v === MED) setMed("Internal Medicine", "residency");
      else if (v && (!rolesText.trim() || defaults.includes(rolesText))) setRolesText(INDUSTRIES[v].roles);
      if (v === "Medical residency and fellowship") set("job_types", ["residency", "fellowship"]);
    } else set("industry", "");
  }

  async function save(e) {
    e.preventDefault();
    const roles = rolesText.split(",").map((s) => s.trim()).filter(Boolean);
    if (!industry && !roles.length) { setMsg("Choose an industry or add at least one role."); return; }
    setBusy("Saving your search…"); setMsg("");
    const { data: { user } } = await db.auth.getUser();
    const row = { user_id: user.id, description: p.description, industry, roles, location: p.location, arrangement: p.arrangement, level: p.level, job_types: p.job_types, posted_within_days: +p.posted_within_days || 30, weekly_goal: +p.weekly_goal || 5, onboarded: true, last_refreshed_at: null };
    const { error } = await db.from("profiles").upsert(row, { onConflict: "user_id" });
    if (error) { setBusy(""); setMsg(error.message); return; }
    // The dashboard sees no recent refresh and finds roles straight away, showing what each source returned
    router.push("/dashboard");
  }

  return (
    <>
      <header className="top"><Link className="brand" href="/dashboard"><span className="logo">JT</span>Job Tracker Live</Link>{editing && <Link className="btn ghost sm" href="/dashboard">Back to tracker</Link>}</header>
      <form className="card" style={{ padding: 22, display: "grid", gap: 16, maxWidth: 820, margin: "0 auto" }} onSubmit={save}>
        <div><h2 style={{ fontSize: 26 }}>{editing ? "Edit your search" : "Set up your tracker"}</h2><p className="note" style={{ fontSize: 15, margin: "4px 0 0" }}>Describe what you want in your own words, then check the details. You can change them any time.</p></div>
        <div className="upload">
          <div><b>Have a resume?</b><div className="note">Upload it and we'll fill in the form for you. PDF, Word or text. It is read in your browser and not stored.</div>{resumeMsg && <div className="note" style={{ marginTop: 6, color: "var(--accent)" }}>{resumeMsg}</div>}</div>
          <label className="btn ghost sm" style={{ cursor: "pointer" }}>Upload resume<input type="file" accept=".pdf,.docx,.txt" onChange={onResume} style={{ display: "none" }} /></label>
        </div>
        <div className="prompt">
          <div className="row between"><b>Fill-in-the-blanks prompt</b><div className="row"><button type="button" className="btn ghost sm" onClick={copyTemplate}>{copied ? "Copied" : "Copy"}</button><button type="button" className="btn sm" onClick={() => set("description", TEMPLATE)}>Use it below</button></div></div>
          <code>{TEMPLATE}</code>
          <div className="row" style={{ gap: 6 }}><span className="note">Or start from an example:</span>{EXAMPLES.map(([k, v]) => <button type="button" key={k} className="chip" onClick={() => { set("description", v); readDescription(v); }}>{k}</button>)}</div>
        </div>
        <div>
          <label className="l" htmlFor="desc">Describe what you're looking for</label>
          <textarea id="desc" rows={4} value={p.description} onChange={(e) => set("description", e.target.value)} placeholder="e.g. Entry-level data analyst or marketing coordinator roles in New York, full-time, starting summer 2027." />
          <div className="row" style={{ marginTop: 8 }}><button type="button" className="btn ghost sm" onClick={() => readDescription()} disabled={!p.description.trim()}>Fill in details from my description</button><span className="note">{msg}</span></div>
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
          {indSel === MED && (() => { const f = medicalFocus({ roles: [rolesText] }); const spec = f.specialty || "Internal Medicine"; return (
            <div className="full prompt" style={{ gap: 12 }}>
              <b>Residency and fellowship mode</b>
              <span className="note" style={{ margin: 0 }}>Residency positions aren’t posted on job boards, so your tracker lists programs from official directories and teaching hospitals, plus real fellow and research-year roles. Apply through ERAS; track every program here.</span>
              <div className="grid" style={{ gap: 12 }}>
                <div><label className="l" htmlFor="spec">Specialty</label><select id="spec" value={spec} onChange={(e) => setMed(e.target.value, f.path)}>{SPECIALTIES.map((s) => <option key={s}>{s}</option>)}</select></div>
                <div><label className="l">Applying for</label><div className="chips">{PATHS.map(([k, l]) => <button type="button" key={k} className="chip" aria-pressed={f.path === k && !!rolesText} onClick={() => setMed(spec, k)}>{l}</button>)}</div></div>
              </div>
            </div>); })()}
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
