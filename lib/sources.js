import { SEED_JOBS } from "./seed-jobs.js";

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
  if (!id || !key) return { jobs: [], skip: true };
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
  const call = (params) => getJson(`https://jsearch.p.rapidapi.com/search?${params}`, { headers: { "X-RapidAPI-Key": key, "X-RapidAPI-Host": "jsearch.p.rapidapi.com" } }, 20000);
  try {
    let d = await call(p);
    // Nothing with the job-type filter: try again without it (types are still used in ranking)
    if (!(d.data || []).length && emp.length) { p.delete("employment_types"); d = await call(p); }
    return { jobs: (d.data || []).map(normaliseJSearch) };
  } catch (e) {
    const why = /^40[13]$/.test(e.message) ? "your RapidAPI key is wrong or not subscribed to JSearch" : e.message === "429" ? "the monthly free limit is used up" : e.name === "AbortError" ? "it took too long" : e.message;
    return { jobs: [], note: `JSearch failed: ${why}` };
  }
}

// ---------- Free sources (no payment) ----------

// The Muse: free, no key. Searches by category, so we map each industry to its categories.
const MUSE_CATEGORIES = {
  "Public health": ["Healthcare"], "Healthcare and clinical": ["Healthcare"], "Medical residency and fellowship": ["Healthcare"],
  "Biotech and pharma": ["Science and Engineering", "Healthcare"], "Technology and software": ["Software Engineering", "IT"],
  "Data and analytics": ["Data and Analytics", "Data Science"], "Finance and banking": ["Finance", "Accounting"],
  "Consulting": ["Business Operations", "Project Management"], "Marketing and communications": ["Marketing", "Social Media and Community"],
  "Design and creative": ["Design and UX"], "Education and teaching": ["Education"], "Government and policy": ["Business Operations"],
  "Nonprofit and social impact": ["Business Operations"], "Law and legal": ["Legal"], "Engineering": ["Science and Engineering"],
  "Research and academia": ["Science and Engineering", "Data Science"], "Operations and supply chain": ["Business Operations"],
};
const MUSE_LEVEL = { "Student or intern": "Internship", "Entry level": "Entry Level", "Mid level": "Mid Level", "Senior": "Senior Level" };

export function normaliseMuse(r) {
  const lv = (r.levels || []).map((l) => l.name).join(" ");
  return {
    source: "muse", external_id: String(r.id), title: strip(r.name), company: strip(r.company?.name),
    location: (r.locations || []).map((l) => l.name).join("; "), is_remote: /remote|flexible/i.test((r.locations || []).map((l) => l.name).join(" ")),
    url: r.refs?.landing_page, posted_at: r.publication_date || null, job_type: /intern/i.test(lv) ? "internship" : "fulltime",
    salary: "", description: strip(r.contents).slice(0, 600),
  };
}

const STATES = { alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA", colorado: "CO", connecticut: "CT", delaware: "DE", florida: "FL", georgia: "GA", hawaii: "HI", idaho: "ID", illinois: "IL", indiana: "IN", iowa: "IA", kansas: "KS", kentucky: "KY", louisiana: "LA", maine: "ME", maryland: "MD", massachusetts: "MA", michigan: "MI", minnesota: "MN", mississippi: "MS", missouri: "MO", montana: "MT", nebraska: "NE", nevada: "NV", "new hampshire": "NH", "new jersey": "NJ", "new mexico": "NM", "new york": "NY", "north carolina": "NC", "north dakota": "ND", ohio: "OH", oklahoma: "OK", oregon: "OR", pennsylvania: "PA", "rhode island": "RI", "south carolina": "SC", "south dakota": "SD", tennessee: "TN", texas: "TX", utah: "UT", vermont: "VT", virginia: "VA", washington: "WA", "west virginia": "WV", wisconsin: "WI", wyoming: "WY" };
function museState(loc) {
  const l = loc.toLowerCase();
  if (/^[a-z]{2}$/i.test(loc) && Object.values(STATES).includes(loc.toUpperCase())) return loc.toUpperCase();
  return STATES[l] || "";
}

export async function searchMuse({ industry, location, remote, level }) {
  const cats = MUSE_CATEGORIES[industry] || [];
  if (!cats.length) return { jobs: [], skip: true };
  const p = new URLSearchParams({ page: "0", descending: "true" });
  cats.forEach((c) => p.append("category", c));
  const loc = String(location || "").trim();
  const state = museState(loc);
  if (remote) p.append("location", "Flexible / Remote");
  else if (/new york|nyc|^ny$/i.test(loc)) p.append("location", "New York, NY");
  else if (loc && !state) p.append("location", loc);
  if (MUSE_LEVEL[level]) p.append("level", MUSE_LEVEL[level]);
  try {
    const d = await getJson(`https://www.themuse.com/api/public/jobs?${p}`);
    let jobs = (d.results || []).map(normaliseMuse);
    // A state on its own (for example "NJ"): keep roles in that state, plus remote ones
    if (!remote && state && !/^ny$/i.test(state)) jobs = jobs.filter((j) => new RegExp(`,\\s*${state}\\b|remote|flexible`, "i").test(j.location));
    return { jobs };
  }
  catch (e) { return { jobs: [], note: `The Muse failed (${e.message})` }; }
}

// Remotive: free, no key, remote roles only.
export function normaliseRemotive(r) {
  const map = { full_time: "fulltime", part_time: "parttime", contract: "contract", internship: "internship", freelance: "contract" };
  return {
    source: "remotive", external_id: String(r.id), title: strip(r.title), company: strip(r.company_name),
    location: `Remote (${strip(r.candidate_required_location) || "anywhere"})`, is_remote: true, url: r.url,
    posted_at: r.publication_date ? new Date(r.publication_date + (/[zZ+]/.test(r.publication_date) ? "" : "Z")).toISOString() : null,
    job_type: map[r.job_type] || "", salary: strip(r.salary), description: strip(r.description).slice(0, 600),
  };
}

export async function searchRemotive({ query, remote, arrangement }) {
  if (!(remote || !arrangement)) return { jobs: [], skip: true };
  try { const d = await getJson(`https://remotive.com/api/remote-jobs?${new URLSearchParams({ search: query, limit: "30" })}`); return { jobs: (d.jobs || []).map(normaliseRemotive) }; }
  catch (e) { return { jobs: [], note: `Remotive failed (${e.message})` }; }
}

// USAJOBS: free key from developer.usajobs.gov. US government roles.
export function normaliseUsajobs(item) {
  const m = item.MatchedObjectDescriptor || {};
  const pay = (m.PositionRemuneration || [])[0];
  const per = { PA: "a year", PH: "an hour" }[pay?.RateIntervalCode] || "";
  const sched = (m.PositionSchedule || [])[0]?.Name || "";
  return {
    source: "usajobs", external_id: String(m.PositionID || item.MatchedObjectId), title: strip(m.PositionTitle), company: strip(m.OrganizationName),
    location: strip(m.PositionLocationDisplay), is_remote: /remote|anywhere/i.test(m.PositionLocationDisplay || ""), url: m.PositionURI,
    posted_at: m.PublicationStartDate || null, job_type: /part/i.test(sched) ? "parttime" : /intern|student/i.test(m.PositionTitle || "") ? "internship" : "fulltime",
    salary: pay ? `${money(+pay.MinimumRange)} - ${money(+pay.MaximumRange)} ${per}`.trim() : "",
    description: strip(m.UserArea?.Details?.JobSummary || m.QualificationSummary).slice(0, 600),
  };
}

export async function searchUsajobs({ query, location, remote, days }) {
  const { USAJOBS_API_KEY: key, USAJOBS_EMAIL: email } = process.env;
  if (!key || !email) return { jobs: [], skip: true };
  const p = new URLSearchParams({ Keyword: query, ResultsPerPage: "25", DatePosted: String(Math.min(60, days || 30)), SortField: "opendate", SortDirection: "desc" });
  if (remote) p.set("RemoteIndicator", "True"); else if (location) p.set("LocationName", location);
  try {
    const d = await getJson(`https://data.usajobs.gov/api/search?${p}`, { headers: { Host: "data.usajobs.gov", "User-Agent": email, "Authorization-Key": key } });
    return { jobs: (d.SearchResult?.SearchResultItems || []).map(normaliseUsajobs) };
  } catch (e) { return { jobs: [], note: `USAJOBS failed (${e.message})` }; }
}

// Starter set of real postings bundled with the app: always available, no key needed.
export function searchSeed({ industry, roles }) {
  const words = new Set(String((roles || []).join(" ")).toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3 && !["senior", "junior", "level", "intern", "assistant", "associate", "analyst", "coordinator", "manager", "specialist", "engineer", "officer"].includes(w)));
  const jobs = SEED_JOBS.filter((j) => j.industries.includes(industry) || j.title.toLowerCase().split(/[^a-z]+/).some((w) => words.has(w)))
    .map(({ industries, ...j }) => ({ ...j, in_field: industries.includes(industry) }));
  return { jobs };
}
