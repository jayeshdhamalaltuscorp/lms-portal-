import { apiAdmin, assertDb, badRequest, handler, json, notFoundError, parseBody, uuidParam } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { userUpdateSchema } from "@/lib/validation";

/** PATCH /api/admin/users/:userId — change role or suspend/unsuspend. */
export const PATCH = handler(async (request, ctx: RouteContext<"/api/admin/users/[userId]">) => {
  const admin = await apiAdmin();
  const userId = uuidParam((await ctx.params).userId, "user id");
  const body = await parseBody(request, userUpdateSchema);

  if (userId === admin.id) throw badRequest("You cannot change your own role or suspend yourself.");

  const update: Record<string, unknown> = {};
  if (body.role !== undefined) update.role = body.role;
  if (body.isSuspended !== undefined) update.is_suspended = body.isSuspended;

  const db = createAdminClient();
  const updated = assertDb(
    await db.from("profiles").update(update).eq("id", userId).select("id"),
    "update the user",
  ) as unknown[];
  if (updated.length === 0) throw notFoundError("User not found.");

  // Also ban at the Supabase Auth level so the user cannot log in or refresh
  // their session. (Every request is checked against is_suspended as well.)
  if (body.isSuspended !== undefined) {
    const { error } = await db.auth.admin.updateUserById(userId, {
      ban_duration: body.isSuspended ? "876000h" : "none",
    });
    if (error) console.warn("[admin] could not update auth ban for user", error.message);
  }

  return json({ ok: true });
});
