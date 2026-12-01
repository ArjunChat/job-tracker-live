import { searchAdzuna, searchJSearch, searchMuse, searchRemotive, searchUsajobs, searchSeed } from "./sources.js";
import { scoreJob } from "./score.js";
import { checkLinks } from "./links.js";
import { INDUSTRIES } from "./industries.js";
import { MED, programRows, isMedicalTitle, medicalQueries } from "./medical.js";

export function dedupe(jobs) {
  const seen = new Set(); const out = [];
  for (const j of jobs) {
    if (!j.url || !j.title) continue;
    const key = `${j.company}|${j.title}`.toLowerCase().replace(/\s+/g, " ");
    if (seen.has(key) || seen.has(j.url)) continue;
    seen.add(key); seen.add(j.url); out.push(j);
  }
  return out;
}

// Finds new jobs for one person and saves them. `db` is a Supabase client allowed to write that person's rows.
export async function refreshForUser(db, profile) {
  const roles = (profile.roles || []).filter(Boolean).slice(0, 3);
  const med = profile.industry === MED;
  const queries = med ? medicalQueries(profile) : roles.length ? roles : [INDUSTRIES[profile.industry] ? profile.industry : profile.industry || "entry level"];
  const remote = profile.arrangement === "Remote";
  const days = profile.posted_within_days || 30;
  const notes = [];
  const tag = (name, p) => p.then((r) => ({ ...r, name }));
  const results = await Promise.all([
    ...queries.flatMap((query) => [
      tag("Adzuna", searchAdzuna({ query, location: profile.location, remote, days })),
      tag("JSearch", searchJSearch({ query, location: profile.location, remote, days, types: profile.job_types })),
      tag("Remotive", searchRemotive({ query, remote, arrangement: profile.arrangement })),
      tag("USAJOBS", searchUsajobs({ query, location: profile.location, remote, days })),
    ]),
    tag("The Muse", searchMuse({ industry: profile.industry, location: profile.location, remote, level: profile.level })),
    tag("Starter list", Promise.resolve(searchSeed({ industry: profile.industry, roles }))),
    ...(med ? [tag("Program lists", Promise.resolve({ jobs: programRows(profile) }))] : []),
  ]);
  [...new Set(results.map((r) => r.note).filter(Boolean))].forEach((n) => notes.push(n));
  const counts = {};
  results.forEach((r) => { if (!r.skip) counts[r.name] = (counts[r.name] || 0) + r.jobs.length; });
  const sourceLine = Object.entries(counts).map(([n, c]) => `${n} ${c}`).join(", ");
  if (sourceLine) notes.unshift(`Found by source: ${sourceLine}`);
  const cutoff = Date.now() - days * 864e5;
  let jobs = dedupe(results.flatMap((r) => r.jobs)).filter((j) => j.source === "seed" || !j.posted_at || new Date(j.posted_at).getTime() >= cutoff);
  if (med) {
    // Residency mode: only programs and real resident, fellow or research roles
    const before = jobs.length;
    jobs = jobs.filter((j) => j.source === "programs" || (j.source === "seed" && j.in_field) || isMedicalTitle(j.title));
    if (before > jobs.length) notes.push(`Left out ${before - jobs.length} roles that weren't resident, fellow or research positions`);
  }
  jobs = jobs.map((j) => {
    const s = scoreJob(j, profile);
    // Starter-list roles picked for this field always count as in field
    if (j.in_field && s.rel < 12) { s.score += 12 - s.rel; s.rel = 12; if (s.fit === "Check fit") s.fit = "Stretch"; }
    const { in_field, ...rest } = j;
    return { ...rest, ...s };
  });
  // Leave out roles that share nothing with the person's roles or field (for example accounting for a marketing search)
  const offField = jobs.filter((j) => j.rel < 6).length;
  jobs = jobs.filter((j) => j.rel >= 6).sort((a, b) => b.score - a.score).slice(0, 60);
  if (offField) notes.push(`Left out ${offField} role${offField > 1 ? "s" : ""} outside your field`);

  const status = await checkLinks(jobs.map((j) => j.url), { deadline: Date.now() + 25000 });
  const broken = jobs.filter((j) => status.get(j.url) === "broken").length;
  jobs = jobs.filter((j) => status.get(j.url) !== "broken");

  const now = new Date().toISOString();
  if (jobs.length) {
    const rows = jobs.map((j) => ({
      user_id: profile.user_id, source: j.source, external_id: j.external_id, title: j.title, company: j.company,
      location: j.location, is_remote: j.is_remote, url: j.url, posted_at: j.posted_at, job_type: j.job_type, salary: j.salary,
      description: j.description, score: j.score, fit: j.fit, why: j.why, link_status: status.get(j.url) || "unverified", last_seen: now,
    }));
    const { error } = await db.from("jobs").upsert(rows, { onConflict: "user_id,source,external_id" });
    if (error) throw new Error(error.message);
  }
  // Drop jobs not seen for two weeks (tracked applications keep their own copy of the details)
  await db.from("jobs").delete().eq("user_id", profile.user_id).lt("last_seen", new Date(Date.now() - 14 * 864e5).toISOString());
  await db.from("profiles").update({ last_refreshed_at: now }).eq("user_id", profile.user_id);
  return { added: jobs.length, broken, notes };
}
