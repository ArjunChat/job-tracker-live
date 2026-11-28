// Ranking: up to 50 points for freshness and 50 for fit.
const STOP = new Set("and or the a an of for in on at to with my i me we our you your is are be as by from this that it role roles job jobs looking want work experience skills new york remote hybrid level entry senior junior".split(" "));
export const tokens = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9+#\s-]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));

export function scoreJob(job, profile, now = Date.now()) {
  const ageH = job.posted_at ? Math.max(1, (now - new Date(job.posted_at).getTime()) / 36e5) : 24 * 14;
  const fresh = Math.round(50 * Math.exp(-ageH / 240));
  const roleWords = new Set(tokens((profile.roles || []).join(" ")));
  const all = new Set(tokens([(profile.roles || []).join(" "), profile.industry, profile.description].join(" ")));
  const titleHits = tokens(job.title).filter((w) => roleWords.has(w)).length;
  const hits = [...new Set(tokens(`${job.title} ${job.description}`).filter((w) => all.has(w)))];
  let rel = Math.min(50, titleHits * 16 + hits.length * 4);
  const types = profile.job_types || [];
  if (types.length && job.job_type && !types.includes(job.job_type)) rel = Math.max(0, rel - 12);
  if (profile.arrangement === "Remote" && !job.is_remote) rel = Math.max(0, rel - 8);
  const score = Math.min(100, fresh + rel);
  const fit = rel >= 35 ? "Strong match" : rel >= 18 ? "Stretch" : "Check fit";
  const why = hits.length ? `Matches ${hits.slice(0, 3).join(", ")} from your search.` : "Close to your search; read the posting to confirm.";
  return { score, fit, why, fresh, rel };
}
