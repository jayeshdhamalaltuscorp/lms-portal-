import { apiAdmin, assertDb, handler, json, parseBody, uuidParam } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { resetAttemptsSchema } from "@/lib/validation";

/**
 * POST /api/admin/users/:userId/reset-attempts — gives the student a fresh set
 * of attempts for a test. Old attempts are voided (kept for history), not deleted.
 */
export const POST = handler(async (request, ctx: RouteContext<"/api/admin/users/[userId]/reset-attempts">) => {
  await apiAdmin();
  const userId = uuidParam((await ctx.params).userId, "user id");
  const { testId } = await parseBody(request, resetAttemptsSchema);

  const voided = assertDb(
    await createAdminClient()
      .from("test_attempts")
      .update({ voided_at: new Date().toISOString() })
      .eq("user_id", userId)
      .eq("test_id", testId)
      .is("voided_at", null)
      .select("id"),
    "reset attempts",
  ) as unknown[];

  return json({ voided: voided.length });
});
