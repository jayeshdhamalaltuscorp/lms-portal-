import { apiAdmin, handler, json, parseBody, uuidParam } from "@/lib/api";
import { createQuestion } from "@/lib/services/questions";
import { questionSchema } from "@/lib/validation";

/** POST /api/admin/tests/:testId/questions — add a question with its options. */
export const POST = handler(async (request, ctx: RouteContext<"/api/admin/tests/[testId]/questions">) => {
  await apiAdmin();
  const testId = uuidParam((await ctx.params).testId, "test id");
  const body = await parseBody(request, questionSchema);
  return json(await createQuestion(testId, body), 201);
});
