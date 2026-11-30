// Pulls job details out of a posting page: structured data first, then page tags.
const decode = (s) => String(s || "").replace(/&amp;/g, "&").replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
const meta = (html, key) => { const m = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*content=["']([^"']*)["']`, "i")) || html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${key}["']`, "i")); return m ? decode(m[1]) : ""; };

function findPosting(node) {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) { for (const n of node) { const f = findPosting(n); if (f) return f; } return null; }
  const type = [].concat(node["@type"] || []);
  if (type.includes("JobPosting")) return node;
  return findPosting(node["@graph"]);
}

export function parsePosting(html, url) {
  const out = { url, title: "", company: "", location: "" };
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const jp = findPosting(JSON.parse(m[1].trim()));
      if (jp) {
        out.title = decode(jp.title);
        out.company = decode(jp.hiringOrganization?.name || (typeof jp.hiringOrganization === "string" ? jp.hiringOrganization : ""));
        const loc = [].concat(jp.jobLocation || [])[0]?.address || {};
        out.location = [loc.addressLocality, loc.addressRegion].filter(Boolean).map(decode).join(", ") || (jp.jobLocationType === "TELECOMMUTE" ? "Remote" : "");
        if (out.title) return out;
      }
    } catch {}
  }
  const og = meta(html, "og:title") || decode((html.match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1]);
  // LinkedIn: "Company hiring Title in Location | LinkedIn"
  const li = og.match(/^(.+?) hiring (.+?) in (.+?)(?: \| LinkedIn)?$/i);
  if (li) return { ...out, company: li[1], title: li[2], location: li[3] };
  // Common forms: "Title - Company", "Title at Company", "Title | Company"
  const at = og.match(/^(.+?)\s+(?:at|@)\s+(.+?)(?:\s+[|–-].*)?$/i);
  if (at) return { ...out, title: at[1], company: at[2] };
  const parts = og.split(/\s+[|–—-]\s+/).filter(Boolean);
  out.title = parts[0] || "";
  out.company = meta(html, "og:site_name") || parts[1] || new URL(url).hostname.replace(/^www\.|^jobs\.|^careers\./, "").split(".")[0];
  return out;
}
