import { apiUser, handler, json, parseBody, uuidParam } from "@/lib/api";
import { submitAttempt } from "@/lib/services/tests";
import { submitAttemptSchema } from "@/lib/validation";

/** POST /api/attempts/:attemptId/submit — grade on the server and return the result. */
export const POST = handler(async (request, ctx: RouteContext<"/api/attempts/[attemptId]/submit">) => {
  const user = await apiUser();
  const attemptId = uuidParam((await ctx.params).attemptId, "attempt id");
  const { answers } = await parseBody(request, submitAttemptSchema);
  return json(await submitAttempt(user, attemptId, answers));
});
