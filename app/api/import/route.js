import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";
import { parsePosting } from "@/lib/posting";

export const runtime = "nodejs";

// Reads a job posting link and returns its title, organisation and location.
export async function POST(request) {
  const { data: { user } } = await supabaseServer().auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const { url } = await request.json().catch(() => ({}));
  if (!/^https?:\/\//i.test(url || "")) return NextResponse.json({ error: "Paste a full link starting with https://" }, { status: 400 });
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 9000);
  try {
    const res = await fetch(url, { signal: ctl.signal, redirect: "follow", headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36", Accept: "text/html" } });
    const html = (await res.text()).slice(0, 600000);
    const out = parsePosting(html, res.url || url);
    if (!out.title) return NextResponse.json({ error: "This site doesn't share the job details. Type them in instead." }, { status: 422 });
    return NextResponse.json(out);
  } catch {
    return NextResponse.json({ error: "Couldn't open that link. Type the details in instead." }, { status: 422 });
  } finally { clearTimeout(t); }
}
