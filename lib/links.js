// Opens each posting link and sorts it: ok, unverified (site blocks checkers) or broken.
export async function checkLink(url, ms = 7000) {
  if (!/^https?:\/\//.test(url || "")) return "broken";
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(url, { method: "GET", redirect: "follow", signal: ctl.signal, headers: { "User-Agent": "Mozilla/5.0 JobTrackerLive link check" }, cache: "no-store" });
    if (res.status === 404 || res.status === 410) return "broken";
    if (res.ok) {
      const text = (await res.text()).slice(0, 20000).toLowerCase();
      if (/this job (?:is no longer available|has expired)|job (?:posting )?(?:has been )?closed|no longer accepting applications/.test(text)) return "broken";
      return "ok";
    }
    return "unverified";
  } catch { return "unverified"; }
  finally { clearTimeout(t); }
}

export async function checkLinks(urls, { concurrency = 8, deadline = Infinity } = {}) {
  const out = new Map(); let i = 0;
  async function worker() {
    while (i < urls.length) {
      const u = urls[i++];
      // Out of time: keep the rest as unverified rather than lose the whole refresh
      out.set(u, Date.now() > deadline ? "unverified" : await checkLink(u, Math.min(7000, Math.max(1000, deadline - Date.now()))));
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, urls.length) }, worker));
  return out;
}
