import { handler, json, parseBody } from "@/lib/api";
import { siteUrl } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { forgotPasswordSchema } from "@/lib/validation";

export const POST = handler(async (request) => {
  const { email } = await parseBody(request, forgotPasswordSchema);
  const supabase = await createClient();

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl(request.nextUrl.origin)}/auth/callback?next=/reset-password`,
  });
  if (error) console.warn("[auth] reset email failed:", error.message);

  // Always the same answer, so the endpoint cannot be used to find accounts.
  return json({ ok: true });
});
