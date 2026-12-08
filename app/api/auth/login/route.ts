import { ApiError, handler, json, parseBody } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { loginSchema } from "@/lib/validation";

export const POST = handler(async (request) => {
  const { email, password, next } = await parseBody(request, loginSchema);
  const supabase = await createClient();

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    if (error?.code === "email_not_confirmed") {
      throw new ApiError(403, "Please confirm your email first. Check your inbox for the link.", "email_not_confirmed");
    }
    if (error?.status === 429) {
      throw new ApiError(429, "Too many login attempts. Please wait a minute and try again.", "rate_limited");
    }
    throw new ApiError(401, "Incorrect email or password.", "invalid_credentials");
  }

  const { data: profile } = await createAdminClient()
    .from("profiles")
    .select("role, is_suspended")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profile?.is_suspended) {
    await supabase.auth.signOut();
    throw new ApiError(403, "Your account has been suspended. Contact support.", "suspended");
  }

  return json({ redirectTo: next ?? (profile?.role === "admin" ? "/admin" : "/dashboard") });
});
