import "server-only";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

const EXTENSIONS: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export function videoPathPrefix(courseId: string, lessonId: string) {
  return `courses/${courseId}/lessons/${lessonId}/`;
}

export function thumbnailPathPrefix(courseId: string) {
  return `courses/${courseId}/`;
}

export function newObjectPath(prefix: string, contentType: string) {
  return `${prefix}${randomUUID()}.${EXTENSIONS[contentType] ?? "bin"}`;
}

/** Best-effort delete; failures are logged, never thrown (DB is the source of truth). */
export async function removeObjects(bucket: "videos" | "thumbnails", paths: Array<string | null | undefined>) {
  const list = paths.filter((p): p is string => Boolean(p));
  if (list.length === 0) return;
  for (let i = 0; i < list.length; i += 100) {
    const { error } = await createAdminClient().storage.from(bucket).remove(list.slice(i, i + 100));
    if (error) console.warn(`[storage] failed to remove ${bucket} objects:`, error.message);
  }
}
