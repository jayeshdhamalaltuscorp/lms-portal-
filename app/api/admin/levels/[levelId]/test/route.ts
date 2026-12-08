import { apiAdmin, assertDb, badRequest, handler, json, parseBody, uuidParam } from "@/lib/api";
import { getLevelContext } from "@/lib/services/course-content";
import { createAdminClient } from "@/lib/supabase/admin";
import { testSettingsSchema } from "@/lib/validation";

type Ctx = RouteContext<"/api/admin/levels/[levelId]/test">;

/** PUT /api/admin/levels/:levelId/test: create or update the level's test settings. */
export const PUT = handler(async (request, ctx: Ctx) => {
  await apiAdmin();
  const levelId = uuidParam((await ctx.params).levelId, "level id");
  const body = await parseBody(request, testSettingsSchema);
  const level = await getLevelContext(levelId);

  // A test checks what the level teaches, so the level needs lessons first.
  if (!level.testId && level.lessonCount === 0) {
    throw badRequest("Add at least one lesson to this level before creating its test.");
  }

  // course_id is filled in by a database trigger from the level.
  const test = assertDb(
    await createAdminClient()
      .from("tests")
      .upsert(
        {
          level_id: levelId,
          title: body.title,
          description: body.description,
          pass_percentage: body.passPercentage,
          time_limit_minutes: body.timeLimitMinutes,
          max_attempts: body.maxAttempts,
          questions_per_attempt: body.questionsPerAttempt,
        },
        { onConflict: "level_id" },
      )
      .select("id")
      .single(),
    "save the test",
  );
  return json(test);
});

/** DELETE /api/admin/levels/:levelId/test: remove the test, its questions and attempts. */
export const DELETE = handler(async (_request, ctx: Ctx) => {
  await apiAdmin();
  const levelId = uuidParam((await ctx.params).levelId, "level id");
  const level = await getLevelContext(levelId);
  if (!level.testId) throw badRequest("This level has no test.");

  assertDb(await createAdminClient().from("tests").delete().eq("id", level.testId), "delete the test");
  return json({ ok: true });
});
