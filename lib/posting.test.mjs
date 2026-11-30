import test from "node:test"; import assert from "node:assert";
import { parsePosting } from "./posting.js";
test("reads JSON-LD job posting", () => {
  const html = `<script type="application/ld+json">{"@context":"https://schema.org","@type":"JobPosting","title":"Data Analyst","hiringOrganization":{"@type":"Organization","name":"Acme &amp; Co"},"jobLocation":{"@type":"Place","address":{"addressLocality":"New York","addressRegion":"NY"}}}</script>`;
  assert.deepStrictEqual(parsePosting(html, "https://x.com/j"), { url: "https://x.com/j", title: "Data Analyst", company: "Acme & Co", location: "New York, NY" });
});
test("reads LinkedIn title", () => {
  const r = parsePosting(`<meta property="og:title" content="Google hiring UX Designer in New York, NY | LinkedIn">`, "https://www.linkedin.com/jobs/view/1");
  assert.equal(r.company, "Google"); assert.equal(r.title, "UX Designer"); assert.equal(r.location, "New York, NY");
});
test("falls back to title and site name", () => {
  const r = parsePosting(`<title>Physical Therapist - Spear</title><meta property="og:site_name" content="SPEAR">`, "https://jobs.lever.co/spear/1");
  assert.equal(r.title, "Physical Therapist"); assert.equal(r.company, "SPEAR");
});
