import test from "node:test";
import assert from "node:assert";
import { scoreJob } from "./score.js";
import { normaliseAdzuna, normaliseJSearch } from "./sources.js";
import { dedupe } from "./refresh.js";
import { parseDescription } from "./industries.js";

test("adzuna normalises", () => {
  const j = normaliseAdzuna({ id: 123, title: "Data <b>Analyst</b>", company: { display_name: "Acme" }, location: { display_name: "New York, NY" }, redirect_url: "https://www.adzuna.com/land/ad/123", created: "2026-11-20T10:00:00Z", contract_time: "full_time", salary_min: 70000, salary_max: 90000, description: "SQL and Tableau" });
  assert.equal(j.title, "Data Analyst"); assert.equal(j.job_type, "fulltime"); assert.equal(j.salary, "$70,000 - $90,000 a year");
});
test("jsearch normalises", () => {
  const j = normaliseJSearch({ job_id: "x1", job_title: "Marketing Intern", employer_name: "Beta", job_city: "Brooklyn", job_state: "NY", job_apply_link: "https://beta.com/jobs/1", job_posted_at_datetime_utc: "2026-11-25T00:00:00Z", job_employment_type: "INTERN", job_min_salary: 20, job_max_salary: 25, job_salary_period: "HOUR" });
  assert.equal(j.job_type, "internship"); assert.equal(j.location, "Brooklyn, NY"); assert.equal(j.salary, "$20 - $25 an hour");
});
test("newer and closer jobs score higher", () => {
  const p = { roles: ["Data analyst"], industry: "Data and analytics", job_types: ["fulltime"], description: "" };
  const now = Date.parse("2026-11-28T00:00:00Z");
  const a = scoreJob({ title: "Data Analyst", description: "", posted_at: "2026-11-27T00:00:00Z", job_type: "fulltime" }, p, now);
  const b = scoreJob({ title: "Data Analyst", description: "", posted_at: "2026-10-27T00:00:00Z", job_type: "fulltime" }, p, now);
  const c = scoreJob({ title: "Accounts Payable Clerk", description: "", posted_at: "2026-11-27T00:00:00Z", job_type: "fulltime" }, p, now);
  assert.ok(a.score > b.score); assert.ok(a.score > c.score); assert.equal(c.fit, "Check fit");
});
test("dedupe by company and title", () => {
  const d = dedupe([{ title: "A", company: "X", url: "u1" }, { title: "a", company: "x", url: "u2" }, { title: "B", company: "X", url: "u1" }]);
  assert.equal(d.length, 1);
});
test("description parses", () => {
  const p = parseDescription("Entry-level data analyst or marketing coordinator roles in New York, full-time, remote ok");
  assert.equal(p.industry, "Data and analytics"); assert.deepEqual(p.job_types, ["fulltime"]); assert.equal(p.location, "New York"); assert.equal(p.arrangement, "Remote");
  assert.deepEqual(p.roles, ["data analyst", "marketing coordinator"]);
});
