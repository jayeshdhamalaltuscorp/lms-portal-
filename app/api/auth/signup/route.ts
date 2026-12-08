import { badRequest, handler, json, parseBody } from "@/lib/api";
import { siteUrl } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { signupSchema } from "@/lib/validation";

export const POST = handler(async (request) => {
  const { fullName, email, password } = await parseBody(request, signupSchema);
  const supabase = await createClient();

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: `${siteUrl(request.nextUrl.origin)}/auth/callback?next=/dashboard`,
    },
  });

  if (error) {
    if (error.code === "weak_password") throw badRequest(error.message);
    if (error.code === "over_email_send_rate_limit" || error.status === 429) {
      throw badRequest("Too many sign-up attempts. Please wait a minute and try again.");
    }
    // Do not reveal whether the email is already registered.
    if (error.code === "user_already_exists" || error.code === "email_exists") {
      return json({ needsConfirmation: true });
    }
    throw badRequest(error.message);
  }

  // With email confirmation on (recommended) there is no session yet.
  return json({ needsConfirmation: !data.session }, 201);
});
