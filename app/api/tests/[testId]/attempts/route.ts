import { apiUser, handler, json, uuidParam } from "@/lib/api";
import { startAttempt } from "@/lib/services/tests";

/** POST /api/tests/:testId/attempts — start (or resume) an attempt. */
export const POST = handler(async (_request, ctx: RouteContext<"/api/tests/[testId]/attempts">) => {
  const user = await apiUser();
  const testId = uuidParam((await ctx.params).testId, "test id");
  return json(await startAttempt(user, testId), 201);
});
