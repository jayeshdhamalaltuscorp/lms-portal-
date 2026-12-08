import { apiUser, badRequest, handler, json, parseBody } from "@/lib/api";
import { createClient } from "@/lib/supabase/server";
import { updatePasswordSchema } from "@/lib/validation";

/** Sets a new password for the logged-in user (also used after a reset link). */
export const POST = handler(async (request) => {
  await apiUser();
  const { password } = await parseBody(request, updatePasswordSchema);
  const supabase = await createClient();

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (error.code === "same_password") throw badRequest("New password must be different from the old one.");
    throw badRequest(error.message);
  }
  return json({ ok: true });
});
