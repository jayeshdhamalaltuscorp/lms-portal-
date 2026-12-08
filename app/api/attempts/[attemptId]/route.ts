import { apiUser, handler, json, parseBody, uuidParam } from "@/lib/api";
import { getAttemptView, saveAnswers } from "@/lib/services/tests";
import { submitAttemptSchema } from "@/lib/validation";

/** GET /api/attempts/:attemptId — in-progress questions or the graded result. */
export const GET = handler(async (_request, ctx: RouteContext<"/api/attempts/[attemptId]">) => {
  const user = await apiUser();
  const attemptId = uuidParam((await ctx.params).attemptId, "attempt id");
  return json(await getAttemptView(user, attemptId));
});

/** PATCH /api/attempts/:attemptId — auto-save answers while the timer runs. */
export const PATCH = handler(async (request, ctx: RouteContext<"/api/attempts/[attemptId]">) => {
  const user = await apiUser();
  const attemptId = uuidParam((await ctx.params).attemptId, "attempt id");
  const { answers } = await parseBody(request, submitAttemptSchema);
  await saveAnswers(user, attemptId, answers);
  return json({ saved: true });
});
