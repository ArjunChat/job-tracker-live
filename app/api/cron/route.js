import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-server";
import { refreshForUser } from "@/lib/refresh";

export const runtime = "nodejs";
export const maxDuration = 300;

// Daily refresh for everyone (Vercel Cron calls this once a day; see vercel.json).
export async function GET(request) {
  if (request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  }
  const db = supabaseAdmin();
  const cutoff = new Date(Date.now() - 20 * 36e5).toISOString();
  const { data: people, error } = await db.from("profiles").select("*").eq("onboarded", true)
    .or(`last_refreshed_at.is.null,last_refreshed_at.lt.${cutoff}`).order("last_refreshed_at", { ascending: true, nullsFirst: true }).limit(25);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const done = [];
  for (const p of people || []) {
    try { const r = await refreshForUser(db, p); done.push({ added: r.added, broken: r.broken }); }
    catch (e) { done.push({ error: e.message }); }
  }
  return NextResponse.json({ refreshed: done.length, done });
}
