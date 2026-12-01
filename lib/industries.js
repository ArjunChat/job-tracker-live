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
    ["residen", "Medical residency and fellowship"], ["medical student", "Medical residency and fellowship"], ["usmle", "Medical residency and fellowship"], ["the match", "Medical residency and fellowship"], ["nurs", "Healthcare and clinical"], ["physical therap", "Healthcare and clinical"],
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

// Reads resume text and suggests search settings (industry, roles, location, level).
export function parseResume(text) {
  const raw = String(text || ""); const t = raw.toLowerCase();
  const out = {};
  const hints = {
    "Medical residency and fellowship": ["usmle", "comlex", "medical student", "doctor of medicine", "m.d.", "clerkship", "sub-internship", "residency", "step 1", "step 2"],
    "Healthcare and clinical": ["nurs", "patient", "clinical", "physical therap", "rehab", "hospital", "bls", "cpr"],
    "Public health": ["public health", "epidemiolog", "community health", "mph", "health education"],
    "Biotech and pharma": ["biotech", "pharma", "assay", "pcr", "laborator", "regulatory"],
    "Technology and software": ["software", "javascript", "python", "react", "java", "developer", "api", "git"],
    "Data and analytics": ["sql", "tableau", "power bi", "analytics", "data analys", "excel", "dashboard", "statistic"],
    "Finance and banking": ["financ", "valuation", "investment", "accounting", "bank", "m&a", "dcf", "cfa"],
    "Consulting": ["consult", "strategy", "client engagement", "stakeholder"],
    "Marketing and communications": ["marketing", "social media", "brand", "campaign", "seo", "content", "communications"],
    "Design and creative": ["figma", "ux", "ui design", "adobe", "illustrator", "photoshop", "prototype"],
    "Education and teaching": ["teach", "classroom", "curriculum", "tutor", "lesson"],
    "Government and policy": ["policy", "government", "legislat", "public administration"],
    "Nonprofit and social impact": ["nonprofit", "non-profit", "volunteer", "fundrais", "community outreach"],
    "Law and legal": ["legal", "paralegal", "litigation", "law ", "contract review"],
    "Engineering": ["mechanical", "civil", "electrical", "autocad", "solidworks", "cad"],
    "Research and academia": ["research", "publication", "thesis", "lab ", "manuscript"],
    "Operations and supply chain": ["supply chain", "logistics", "operations", "inventory", "procurement"],
  };
  let best = "", bestN = 0;
  for (const [ind, ks] of Object.entries(hints)) {
    const n = ks.reduce((s, k) => s + (t.split(k).length - 1), 0);
    if (n > bestN) { best = ind; bestN = n; }
  }
  if (best) out.industry = best;
  // Roles: titles from the industry's list that appear in the resume, else its defaults
  if (best) {
    const list = INDUSTRIES[best].roles.split(",").map((s) => s.trim());
    const seen = list.filter((r) => t.includes(r.toLowerCase().replace(/ intern$/, "")) || t.includes(r.toLowerCase().split(" ")[0].slice(0, 6)));
    out.roles = (seen.length ? seen : list).slice(0, 3);
  }
  const loc = raw.match(/\b([A-Z][a-zA-Z.]+(?:\s[A-Z][a-zA-Z.]+)?),\s?(A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY])\b/);
  if (loc) out.location = `${loc[1]}, ${loc[2]}`;
  if (/expected\s+(?:graduation|20\d\d)|class of 20\d\d|candidate|undergraduate|bachelor.{0,40}20(2[6-9]|3\d)|student/i.test(raw)) { out.level = "Student or intern"; out.job_types = ["internship", "fulltime"]; }
  else if (/senior|lead|manager|director/i.test(raw) && /\b(1[0-9]|[7-9])\+?\s+years/i.test(raw)) out.level = "Senior";
  else if (/\b([3-6])\+?\s+years/i.test(raw)) out.level = "Mid level";
  else out.level = "Entry level";
  // A few skills to sharpen ranking
  const skills = ["sql", "python", "excel", "tableau", "power bi", "r", "figma", "salesforce", "epic", "bls", "acls", "cpr", "autocad", "spss", "stata", "react", "java", "javascript", "aws", "seo", "adobe", "spanish"]
    .filter((k) => new RegExp(`\\b${k.replace(/ /g, "\\s")}\\b`, "i").test(raw)).slice(0, 8);
  out.skills = skills;
  return out;
}
