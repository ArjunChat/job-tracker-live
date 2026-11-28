import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";

// The magic link lands here, signs the person in, then sends them on.
export async function GET(request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next");
  if (code) {
    const db = supabaseServer();
    const { error } = await db.auth.exchangeCodeForSession(code);
    if (!error) {
      const { data: { user } } = await db.auth.getUser();
      const { data: profile } = await db.from("profiles").select("onboarded").eq("user_id", user.id).maybeSingle();
      if (next === "/reset") return NextResponse.redirect(new URL("/reset", url.origin));
      return NextResponse.redirect(new URL(profile?.onboarded ? "/dashboard" : "/onboarding", url.origin));
    }
  }
  return NextResponse.redirect(new URL("/login?error=link", url.origin));
}
