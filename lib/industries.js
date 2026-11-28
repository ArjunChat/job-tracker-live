// Industries offered at onboarding, with typical roles and specialist job boards.
export const INDUSTRIES = {
  "Public health": { roles: "Epidemiology intern, Health data analyst, Health educator", boards: ["apha", "usajobs", "idealist"] },
  "Healthcare and clinical": { roles: "Registered nurse, Physical therapist, Clinical research coordinator", boards: ["hecareers", "usajobs"] },
  "Medical residency and fellowship": { roles: "Internal medicine residency, Preventive medicine residency", boards: ["freida", "acgme"] },
  "Biotech and pharma": { roles: "Research associate, Clinical research coordinator, Regulatory affairs analyst", boards: ["nature", "builtin"] },
  "Technology and software": { roles: "Software engineer, Product manager, QA engineer", boards: ["dice", "builtin", "wellfound"] },
  "Data and analytics": { roles: "Data analyst, Business intelligence analyst, Data scientist", boards: ["dice", "builtin"] },
  "Finance and banking": { roles: "Financial analyst, Investment banking analyst, Credit risk analyst", boards: ["efc"] },
  "Consulting": { roles: "Business analyst, Associate consultant, Strategy analyst", boards: ["handshake"] },
  "Marketing and communications": { roles: "Marketing coordinator, Social media specialist, Communications associate", boards: ["builtin"] },
  "Design and creative": { roles: "UX designer, Product designer, Graphic designer", boards: ["dribbble", "builtin"] },
  "Education and teaching": { roles: "Teacher, Teaching assistant, Instructional designer", boards: ["higher"] },
  "Government and policy": { roles: "Policy analyst, Program analyst, Legislative fellow", boards: ["usajobs"] },
  "Nonprofit and social impact": { roles: "Program coordinator, Development associate, Community organiser", boards: ["idealist"] },
  "Law and legal": { roles: "Paralegal, Legal assistant, Law clerk", boards: [] },
  "Engineering": { roles: "Mechanical engineer, Civil engineer, Electrical engineer", boards: ["dice"] },
  "Research and academia": { roles: "Research assistant, Research associate, Lab manager", boards: ["higher", "nature"] },
  "Operations and supply chain": { roles: "Operations analyst, Supply chain analyst, Logistics coordinator", boards: [] },
};

export const JOB_TYPES = [
  ["fulltime", "Full-time"], ["parttime", "Part-time"], ["internship", "Internship"],
  ["contract", "Contract"], ["temporary", "Temporary"], ["fellowship", "Fellowship"], ["residency", "Residency"],
];
export const TYPE_LABEL = Object.fromEntries(JOB_TYPES);

const enc = encodeURIComponent;
const BOARDS = {
  linkedin: (q, l) => ["LinkedIn", `https://www.linkedin.com/jobs/search/?keywords=${enc(q)}&location=${enc(l || "United States")}`],
  indeed: (q, l) => ["Indeed", `https://www.indeed.com/jobs?q=${enc(q)}&l=${enc(l || "")}`],
  glassdoor: (q) => ["Glassdoor", `https://www.glassdoor.com/Job/jobs.htm?sc.keyword=${enc(q)}`],
  handshake: (q) => ["Handshake", `https://app.joinhandshake.com/stu/postings?query=${enc(q)}`],
  usajobs: (q, l) => ["USAJOBS", `https://www.usajobs.gov/search/results/?k=${enc(q)}&l=${enc(l || "")}`],
  idealist: (q) => ["Idealist", `https://www.idealist.org/en/jobs?q=${enc(q)}`],
  dice: (q, l) => ["Dice", `https://www.dice.com/jobs?q=${enc(q)}&location=${enc(l || "")}`],
  builtin: () => ["Built In", "https://builtin.com/jobs"],
  wellfound: () => ["Wellfound", "https://wellfound.com/jobs"],
  apha: () => ["APHA CareerMart", "https://careers.apha.org/jobs/"],
  freida: () => ["AMA FREIDA", "https://freida.ama-assn.org/"],
  acgme: () => ["ACGME programmes", "https://apps.acgme.org/ads/Public/Programs/Search"],
  higher: () => ["HigherEdJobs", "https://www.higheredjobs.com/"],
  dribbble: () => ["Dribbble jobs", "https://dribbble.com/jobs"],
  efc: () => ["eFinancialCareers", "https://www.efinancialcareers.com/"],
  hecareers: () => ["Health eCareers", "https://www.healthecareers.com/"],
  nature: () => ["Nature Careers", "https://www.nature.com/naturecareers"],
};
export function boardLinks(industry, query, location) {
  const keys = ["linkedin", "indeed", "glassdoor", ...(INDUSTRIES[industry]?.boards || [])];
  return [...new Set(keys)].map((k) => BOARDS[k](query, location));
}

// Turn a plain-language description into search settings (no AI key needed).
export function parseDescription(text) {
  const t = (text || "").toLowerCase();
  const out = {};
  const map = [
    ["residen", "Medical residency and fellowship"], ["nurs", "Healthcare and clinical"], ["physical therap", "Healthcare and clinical"],
    ["clinical research", "Biotech and pharma"], ["biotech", "Biotech and pharma"], ["pharma", "Biotech and pharma"],
    ["software", "Technology and software"], ["developer", "Technology and software"], ["data", "Data and analytics"],
    ["analytics", "Data and analytics"], ["bank", "Finance and banking"], ["financ", "Finance and banking"],
    ["consult", "Consulting"], ["marketing", "Marketing and communications"], ["social media", "Marketing and communications"],
    ["design", "Design and creative"], ["teach", "Education and teaching"], ["policy", "Government and policy"],
    ["government", "Government and policy"], ["nonprofit", "Nonprofit and social impact"], ["paralegal", "Law and legal"],
    ["legal", "Law and legal"], ["engineer", "Engineering"], ["research", "Research and academia"],
    ["supply chain", "Operations and supply chain"], ["logistics", "Operations and supply chain"],
    ["public health", "Public health"], ["epidemiolog", "Public health"],
  ];
  for (const [k, v] of map) if (t.includes(k)) { out.industry = v; break; }
  const types = [];
  if (/intern/.test(t)) types.push("internship");
  if (/full[- ]?time|entry[- ]level|graduate/.test(t)) types.push("fulltime");
  if (/part[- ]?time/.test(t)) types.push("parttime");
  if (/contract/.test(t)) types.push("contract");
  if (/fellow/.test(t)) types.push("fellowship");
  if (types.length) out.job_types = types;
  const loc = (text || "").match(/\b(?:in|near|around|based in)\s+((?:New York City|NYC|[A-Z][a-z]+(?:\s[A-Z][a-z]+)?)(?:,\s?[A-Z]{2})?)/);
  if (loc) out.location = /NYC|New York City/.test(loc[1]) ? "New York, NY" : loc[1];
  if (/\bremote\b/.test(t)) out.arrangement = "Remote";
  else if (/\bhybrid\b/.test(t)) out.arrangement = "Hybrid";
  const roles = (text || "").match(/(?:as an?|as|for)\s+([A-Za-z][A-Za-z /&-]+?)(?:\s+(?:or|and)\s+([A-Za-z][A-Za-z /&-]+?))?\s+(?:roles?|jobs?|positions?)\b/i);
  const roles2 = roles || (text || "").match(/(?:^|[.,;]\s*)(?:i(?:'m| am) looking for\s+)?(?:an?\s+)?(?:entry[- ]level\s+|junior\s+|senior\s+)?([A-Za-z][A-Za-z /&-]{2,40}?)(?:\s+(?:or|and)\s+([A-Za-z][A-Za-z /&-]{2,40}?))?\s+(?:roles?|jobs?|positions?|internships?)\b/i);
  if (roles2) out.roles = [roles2[1], roles2[2]].filter(Boolean).map((s) => s.trim().toLowerCase());
  if (/entry[- ]level|graduate|junior/.test(t)) out.level = "Entry level";
  else if (/student|intern/.test(t)) out.level = "Student or intern";
  else if (/senior|lead\b/.test(t)) out.level = "Senior";
  return out;
}
