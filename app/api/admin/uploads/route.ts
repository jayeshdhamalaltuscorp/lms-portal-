import { apiAdmin, ApiError, handler, json, notFoundError, parseBody } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { newObjectPath, thumbnailPathPrefix, videoPathPrefix } from "@/lib/services/storage";
import { uploadSchema } from "@/lib/validation";

/**
 * POST /api/admin/uploads — returns a signed upload URL.
 *
 * The browser uploads the file DIRECTLY to Supabase Storage with it, so large
 * videos never pass through our serverless functions (Vercel caps request
 * bodies at 4.5 MB). Afterwards the client PATCHes the lesson/course with
 * the returned path, which is validated there.
 */
export const POST = handler(async (request) => {
  await apiAdmin();
  const body = await parseBody(request, uploadSchema);
  const db = createAdminClient();

  let bucket: "videos" | "thumbnails";
  let path: string;

  if (body.kind === "video") {
    const { data: lesson } = await db.from("lessons").select("id, course_id").eq("id", body.lessonId).maybeSingle();
    if (!lesson) throw notFoundError("Lesson not found.");
    bucket = "videos";
    path = newObjectPath(videoPathPrefix(lesson.course_id, lesson.id), body.contentType);
  } else {
    const { data: course } = await db.from("courses").select("id").eq("id", body.courseId).maybeSingle();
    if (!course) throw notFoundError("Course not found.");
    bucket = "thumbnails";
    path = newObjectPath(thumbnailPathPrefix(course.id), body.contentType);
  }

  const { data, error } = await db.storage.from(bucket).createSignedUploadUrl(path);
  if (error || !data) {
    console.error("[uploads] could not sign upload", error);
    throw new ApiError(500, "Could not prepare the upload. Check that the storage buckets exist.");
  }

  return json({ signedUrl: data.signedUrl, path: data.path, bucket });
});
