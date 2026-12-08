import { NextResponse, type NextRequest } from "next/server";
import { siteUrl } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

/** Starts "Continue with Google": redirects to Google's consent screen. */
export async function GET(request: NextRequest) {
  const origin = siteUrl(request.nextUrl.origin);
  const nextParam = request.nextUrl.searchParams.get("next");
  const next = nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/dashboard";

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}` },
  });

  if (error || !data.url) {
    return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent("Google sign-in is not available right now.")}`);
  }
  return NextResponse.redirect(data.url);
}
