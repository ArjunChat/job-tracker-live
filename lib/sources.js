// Job sources. Each returns normalised jobs:
// { source, external_id, title, company, location, is_remote, url, posted_at, job_type, salary, description }

const strip = (s) => String(s || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const money = (n) => (Number.isFinite(n) ? "$" + Math.round(n).toLocaleString("en-US") : "");

export function normaliseAdzuna(r) {
  const ct = r.contract_time === "part_time" ? "parttime" : r.contract_time === "full_time" ? "fulltime" : "";
  const type = r.contract_type === "contract" ? "contract" : /intern/i.test(r.title || "") ? "internship" : ct;
  const lo = r.salary_min, hi = r.salary_max;
  const salary = lo && hi && lo !== hi ? `${money(lo)} - ${money(hi)} a year` : lo ? `${money(lo)} a year` : "";
  return {
    source: "adzuna", external_id: String(r.id), title: strip(r.title), company: strip(r.company?.display_name),
    location: strip(r.location?.display_name), is_remote: /remote/i.test(`${r.title} ${r.description}`),
    url: r.redirect_url, posted_at: r.created || null, job_type: type, salary, description: strip(r.description).slice(0, 600),
  };
}

export function normaliseJSearch(r) {
  const map = { FULLTIME: "fulltime", PARTTIME: "parttime", INTERN: "internship", CONTRACTOR: "contract", TEMPORARY: "temporary" };
  const per = { YEAR: "a year", HOUR: "an hour", MONTH: "a month", WEEK: "a week" }[r.job_salary_period] || "";
  const lo = r.job_min_salary, hi = r.job_max_salary;
  const salary = lo && hi && lo !== hi ? `${money(lo)} - ${money(hi)} ${per}`.trim() : lo ? `${money(lo)} ${per}`.trim() : "";
  const loc = [r.job_city, r.job_state].filter(Boolean).join(", ") || (r.job_is_remote ? "Remote" : r.job_country || "");
  return {
    source: "jsearch", external_id: String(r.job_id), title: strip(r.job_title), company: strip(r.employer_name),
    location: loc, is_remote: !!r.job_is_remote, url: r.job_apply_link || r.job_google_link,
    posted_at: r.job_posted_at_datetime_utc || null, job_type: map[r.job_employment_type] || "",
    salary, description: strip(r.job_description).slice(0, 600),
  };
}

async function getJson(url, init = {}, ms = 12000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try { const res = await fetch(url, { ...init, signal: ctl.signal, cache: "no-store" }); if (!res.ok) throw new Error(`${res.status}`); return await res.json(); }
  finally { clearTimeout(t); }
}

export async function searchAdzuna({ query, location, remote, days }) {
  const { ADZUNA_APP_ID: id, ADZUNA_APP_KEY: key } = process.env;
  if (!id || !key) return { jobs: [], note: "Adzuna is not configured" };
  const p = new URLSearchParams({ app_id: id, app_key: key, what: remote ? `${query} remote` : query, results_per_page: "40", sort_by: "date", max_days_old: String(days || 30), "content-type": "application/json" });
  if (location && !remote) p.set("where", location);
  try { const d = await getJson(`https://api.adzuna.com/v1/api/jobs/us/search/1?${p}`); return { jobs: (d.results || []).map(normaliseAdzuna) }; }
  catch (e) { return { jobs: [], note: `Adzuna failed (${e.message})` }; }
}

export async function searchJSearch({ query, location, remote, days, types }) {
  const key = process.env.JSEARCH_API_KEY;
  if (!key) return { jobs: [], note: "JSearch is not configured" };
  const date = days <= 1 ? "today" : days <= 3 ? "3days" : days <= 7 ? "week" : "month";
  const emp = (types || []).map((t) => ({ fulltime: "FULLTIME", parttime: "PARTTIME", internship: "INTERN", contract: "CONTRACTOR" }[t])).filter(Boolean);
  const p = new URLSearchParams({ query: `${query}${location && !remote ? " in " + location : ""}`, page: "1", num_pages: "1", date_posted: date, country: "us" });
  if (remote) p.set("work_from_home", "true");
  if (emp.length) p.set("employment_types", emp.join(","));
  try {
    const d = await getJson(`https://jsearch.p.rapidapi.com/search?${p}`, { headers: { "X-RapidAPI-Key": key, "X-RapidAPI-Host": "jsearch.p.rapidapi.com" } });
    return { jobs: (d.data || []).map(normaliseJSearch) };
  } catch (e) { return { jobs: [], note: `JSearch failed (${e.message})` }; }
}
