import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";
import { refreshForUser } from "@/lib/refresh";

export const runtime = "nodejs";
export const maxDuration = 60;

// Refreshes the signed-in person's jobs. Called on login when the last refresh is over 24 hours old, and by the Refresh button.
export async function POST(request) {
  const db = supabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const { data: profile, error } = await db.from("profiles").select("*").eq("user_id", user.id).single();
  if (error || !profile) return NextResponse.json({ error: "Finish setting up your search first." }, { status: 400 });
  const { force } = await request.json().catch(() => ({}));
  const last = profile.last_refreshed_at ? new Date(profile.last_refreshed_at).getTime() : 0;
  if (!force && Date.now() - last < 24 * 36e5) return NextResponse.json({ skipped: true, last_refreshed_at: profile.last_refreshed_at });
  if (force && Date.now() - last < 2 * 60e3) return NextResponse.json({ error: "Your tracker was refreshed less than 2 minutes ago. Try again shortly." }, { status: 429 });
  try {
    const result = await refreshForUser(db, profile);
    return NextResponse.json({ ...result, last_refreshed_at: new Date().toISOString() });
  } catch (e) {
    return NextResponse.json({ error: `Refresh failed: ${e.message}` }, { status: 500 });
  }
}
