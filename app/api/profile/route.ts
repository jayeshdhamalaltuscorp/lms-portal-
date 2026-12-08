import { apiUser, assertDb, handler, json, parseBody } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { profileSchema } from "@/lib/validation";

/** PATCH /api/profile — users can only change their own display name. */
export const PATCH = handler(async (request) => {
  const user = await apiUser();
  const { fullName } = await parseBody(request, profileSchema);
  assertDb(
    await createAdminClient().from("profiles").update({ full_name: fullName }).eq("id", user.id),
    "update your profile",
  );
  return json({ ok: true });
});
