import { apiUser, handler, json, uuidParam } from "@/lib/api";
import { enrollInCourse } from "@/lib/services/learning";

/** POST /api/courses/:courseId/enroll — free enrolment. */
export const POST = handler(async (_request, ctx: RouteContext<"/api/courses/[courseId]/enroll">) => {
  const user = await apiUser();
  const courseId = uuidParam((await ctx.params).courseId, "course id");
  const course = await enrollInCourse(user, courseId);
  return json({ enrolled: true, slug: course.slug });
});
