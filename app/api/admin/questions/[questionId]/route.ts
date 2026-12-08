import { apiAdmin, assertDb, badRequest, handler, json, notFoundError, parseBody, uuidParam } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { updateQuestion } from "@/lib/services/questions";
import { questionSchema } from "@/lib/validation";

type Ctx = RouteContext<"/api/admin/questions/[questionId]">;

export const PATCH = handler(async (request, ctx: Ctx) => {
  await apiAdmin();
  const questionId = uuidParam((await ctx.params).questionId, "question id");
  const body = await parseBody(request, questionSchema);
  await updateQuestion(questionId, body);
  return json({ ok: true });
});

export const DELETE = handler(async (_request, ctx: Ctx) => {
  await apiAdmin();
  const questionId = uuidParam((await ctx.params).questionId, "question id");
  const db = createAdminClient();

  const { data } = await db
    .from("questions")
    .select("id, tests(question_count, courses(is_published))")
    .eq("id", questionId)
    .maybeSingle();
  if (!data) throw notFoundError("Question not found.");

  // Students of a published course must never meet a test without questions.
  const test = (data as unknown as { tests: { question_count: number; courses: { is_published: boolean } | null } | null }).tests;
  if (test && test.question_count <= 1 && test.courses?.is_published) {
    throw badRequest("This is the test's last question and the course is published. Add another question first.");
  }

  assertDb(await db.from("questions").delete().eq("id", questionId), "delete the question");
  return json({ ok: true });
});
