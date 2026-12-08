import { apiUser, handler, json, uuidParam } from "@/lib/api";
import { getLessonVideoUrl } from "@/lib/services/learning";

/** GET /api/lessons/:lessonId/video — short-lived signed URL, only if the level is unlocked. */
export const GET = handler(async (_request, ctx: RouteContext<"/api/lessons/[lessonId]/video">) => {
  const user = await apiUser();
  const lessonId = uuidParam((await ctx.params).lessonId, "lesson id");
  return json(await getLessonVideoUrl(user, lessonId));
});
