import { apiUser, handler, json, parseBody, uuidParam } from "@/lib/api";
import { recordProgress } from "@/lib/services/learning";
import { progressSchema } from "@/lib/validation";

/** POST /api/lessons/:lessonId/progress — called by the video player every few seconds. */
export const POST = handler(async (request, ctx: RouteContext<"/api/lessons/[lessonId]/progress">) => {
  const user = await apiUser();
  const lessonId = uuidParam((await ctx.params).lessonId, "lesson id");
  const body = await parseBody(request, progressSchema);
  return json(await recordProgress(user, lessonId, body));
});
