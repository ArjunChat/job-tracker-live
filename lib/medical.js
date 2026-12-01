// Residency and fellowship mode for medical students.
// Residency positions are not posted on job boards: students apply to programs through ERAS (or a
// program's own system) and interview through Thalamus. So this mode tracks PROGRAMS, using official
// directories and teaching-hospital program pages, and filters live job results down to real
// resident, fellow and research-year roles.

export const MED = "Medical residency and fellowship";

export const SPECIALTIES = [
  "Internal Medicine", "Family Medicine", "Pediatrics", "General Surgery", "Emergency Medicine", "Psychiatry",
  "Obstetrics and Gynecology", "Anesthesiology", "Neurology", "Diagnostic Radiology", "Orthopaedic Surgery",
  "Dermatology", "Pathology", "Physical Medicine and Rehabilitation", "Preventive Medicine", "Ophthalmology",
  "Otolaryngology", "Urology", "Neurological Surgery", "Radiation Oncology", "Plastic Surgery", "Transitional Year",
  // Common fellowships
  "Cardiology", "Gastroenterology", "Pulmonary and Critical Care", "Hematology and Oncology", "Nephrology",
  "Infectious Disease", "Endocrinology", "Rheumatology", "Geriatric Medicine", "Addiction Medicine", "Neonatology", "Sports Medicine",
];

export const PATHS = [
  ["residency", "Residency (PGY-1)"], ["fellowship", "Fellowship"], ["research", "Research year"], ["away", "Away rotation"],
];

// Official places to search and apply. Each is the real site; none of them allows outside connections.
export function directories(specialty, state) {
  const st = /^[A-Z]{2}$/.test(state || "") ? state : "";
  return [
    { name: "FREIDA (AMA)", what: `Every accredited ${specialty ? specialty.toLowerCase() + " " : ""}program${st ? " in " + st : ""}, with size, salary and requirements`, url: st ? `https://freida.ama-assn.org/search/list?loc=${st}` : "https://freida.ama-assn.org/" },
    { name: "ACGME program finder", what: "Check a program's accreditation and status", url: "https://apps.acgme.org/ads/Public/Programs/Search" },
    { name: "ERAS (AAMC)", what: "Search participating programs and submit applications", url: "https://students-residents.aamc.org/applying-residencies-eras/publication-chapters/search-programs" },
    { name: "Thalamus", what: "Interview invitations and scheduling", url: "https://thalamusgme.com/" },
    { name: "NRMP (The Match)", what: "Register, rank programs and see Match dates", url: "https://www.nrmp.org/" },
    { name: "VSLO (AAMC)", what: "Away rotations and sub-internships", url: "https://students-residents.aamc.org/visiting-student-learning-opportunities/visiting-student-learning-opportunities-vslo" },
  ];
}

// Teaching hospitals' own residency and fellowship program lists (New York and New Jersey).
export const TEACHING = [
  { name: "NYU Langone Health", location: "New York, NY", url: "https://med.nyu.edu/education/graduate-medical-education/programs" },
  { name: "Mount Sinai (Icahn School of Medicine)", location: "New York, NY", url: "https://icahn.mssm.edu/education/residencies-fellowships" },
  { name: "NewYork-Presbyterian (Columbia and Weill Cornell)", location: "New York, NY", url: "https://www.nyp.org/for-professionals/graduate-medical-education/gmes-programs-list" },
  { name: "NYC Health + Hospitals", location: "New York, NY", url: "https://www.nychealthandhospitals.org/gme-programs/" },
  { name: "Northwell Health (Zucker School of Medicine)", location: "New York, NY", url: "https://medicine.hofstra.edu/education/gme/" },
  { name: "New York Medical College", location: "Valhalla, NY", url: "https://www.nymc.edu/som/education/gme/" },
  { name: "Rutgers New Jersey Medical School", location: "Newark, NJ", url: "https://njms.rutgers.edu/education/gme/" },
  { name: "Rutgers Health", location: "New Brunswick, NJ", url: "https://rutgershealth.org/education-training/graduate-medical-education" },
  { name: "Hackensack Meridian Health", location: "Hackensack, NJ", url: "https://www.hackensackmeridianhealth.org/en/healthcare-professionals/humc/prospective-applicants" },
];

// Reads the specialty and path from a profile's roles, e.g. ["Internal Medicine residency"].
export function medicalFocus(profile) {
  const text = `${(profile.roles || []).join(" ")} ${profile.description || ""}`.toLowerCase();
  const specialty = SPECIALTIES.find((s) => text.includes(s.toLowerCase())) || (text.includes("internal") ? "Internal Medicine" : "");
  const path = /fellow/.test(text) ? "fellowship" : /research/.test(text) ? "research" : /away|rotation|sub-?i/.test(text) ? "away" : "residency";
  return { specialty, path };
}

const STATE_OF = (loc) => (String(loc || "").match(/\b(NY|NJ|CT|PA|MA|CA|TX|IL|FL)\b/) || [])[1] || (/new york/i.test(loc || "") ? "NY" : /new jersey/i.test(loc || "") ? "NJ" : "");

// Program rows for the tracker: one per teaching hospital near the person, for their specialty and path.
export function programRows(profile) {
  const { specialty, path } = medicalFocus(profile);
  const st = STATE_OF(profile.location);
  if (st && !["NY", "NJ"].includes(st)) return [];
  const label = { residency: "residency", fellowship: "fellowships", research: "research fellowships", away: "away rotations" }[path];
  const what = `${specialty || "All specialty"} ${label}`;
  return TEACHING.map((h) => ({
    source: "programs", external_id: `${h.url}#${what}`, title: `${what} – program list`, company: h.name, location: h.location,
    is_remote: false, url: h.url, posted_at: new Date().toISOString(), job_type: path === "fellowship" || path === "research" ? "fellowship" : "residency", salary: "",
    description: `Official graduate medical education program list from ${h.name}. Find the ${specialty || ""} ${label} here, then apply through ERAS.`,
    in_field: true,
  }));
}

// Keeps real resident, fellow and research roles; drops look-alikes such as "Resident Assistant".
const MED_TITLE = /\b(resident physician|residency|resident\b|fellow\b|fellowship|pgy|house staff|research year|postdoc|post-doctoral|postdoctoral|sub-?internship|visiting student|clinical research)/i;
const NOT_MED = /resident (assistant|advisor|care|services|aide|manager|director)|residential|community resident|resident life|teaching fellow|fellowship program coordinator|fellow(ship)? (in )?(math|mathematics|education|policy)/i;
export const isMedicalTitle = (title) => MED_TITLE.test(title || "") && !NOT_MED.test(title || "");

// What to send to live job searches for this mode.
export function medicalQueries(profile) {
  const { specialty, path } = medicalFocus(profile);
  const s = specialty || "physician";
  return path === "fellowship" ? [`${s} fellow physician`, `${s} fellowship`]
    : path === "research" ? [`${s} research fellow`, "clinical research fellow"]
    : path === "away" ? [`${s} research fellow`, "clinical research coordinator"]
    : [`${s} resident physician`, `${s} research fellow`];
}
