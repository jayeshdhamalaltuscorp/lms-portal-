"use client";
// CSR: runs in the browser (forms, buttons, state). The data comes from page.tsx, which renders on the server.

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { CourseThumbnail } from "@/components/course/course-card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { apiFetch, errorMessage } from "@/lib/client/api";
import { uploadFile } from "@/lib/client/upload";
import { IMAGE_MIME_TYPES, MAX_THUMBNAIL_BYTES } from "@/lib/constants";

export function PublishToggle({
  courseId,
  isPublished,
  canPublish,
}: {
  courseId: string;
  isPublished: boolean;
  /** False while the publish checklist still has required items. */
  canPublish: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function toggle() {
    if (isPublished && !window.confirm("Unpublish this course? Students will no longer see it.")) return;
    setLoading(true);
    try {
      await apiFetch(`/api/admin/courses/${courseId}`, { method: "PATCH", body: { isPublished: !isPublished } });
      toast.success(isPublished ? "Course unpublished." : "Course published. Students can now enroll.");
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  const blocked = !isPublished && !canPublish;

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Badge tone={isPublished ? "green" : "amber"}>{isPublished ? "Published" : "Draft"}</Badge>
      <Button
        variant={isPublished ? "outline" : "primary"}
        size="sm"
        onClick={toggle}
        loading={loading}
        disabled={blocked}
        title={blocked ? "Fix the items in the publish checklist first" : undefined}
      >
        {isPublished ? "Unpublish" : "Publish course"}
      </Button>
    </div>
  );
}

export function DeleteCourseButton({ courseId, title }: { courseId: string; title: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function remove() {
    const typed = window.prompt(
      `This permanently deletes "${title}", its videos, and ALL student progress for it.\n\nType DELETE to confirm.`,
    );
    if (typed !== "DELETE") return;
    setLoading(true);
    try {
      await apiFetch(`/api/admin/courses/${courseId}`, { method: "DELETE" });
      toast.success("Course deleted.");
      router.push("/admin/courses");
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
      setLoading(false);
    }
  }

  return (
    <Button variant="danger" size="sm" onClick={remove} loading={loading}>
      <Trash2 className="size-4" aria-hidden /> Delete course
    </Button>
  );
}

export function ThumbnailUploader({ courseId, title, thumbnailPath }: { courseId: string; title: string; thumbnailPath: string | null }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (!(IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) return toast.error("Use a PNG, JPEG or WebP image.");
    if (file.size > MAX_THUMBNAIL_BYTES) return toast.error("Images must be 5 MB or smaller.");
    setProgress(0);
    try {
      const path = await uploadFile(file, { kind: "thumbnail", courseId }, setProgress);
      await apiFetch(`/api/admin/courses/${courseId}`, { method: "PATCH", body: { thumbnailPath: path } });
      toast.success("Cover image updated.");
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setProgress(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div>
      <div className="overflow-hidden rounded-lg border border-neutral-200">
        <CourseThumbnail path={thumbnailPath} title={title} />
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={IMAGE_MIME_TYPES.join(",")}
        className="hidden"
        onChange={(e) => onFile(e.target.files?.[0])}
      />
      <Button
        variant="outline"
        size="sm"
        className="mt-3 w-full"
        onClick={() => inputRef.current?.click()}
        loading={progress !== null}
      >
        <ImagePlus className="size-4" aria-hidden />
        {progress !== null ? `Uploading ${progress}%` : thumbnailPath ? "Change cover image" : "Upload cover image"}
      </Button>
      <p className="mt-1 text-xs text-neutral-500">16:9 works best · PNG, JPEG or WebP · max 5 MB</p>
    </div>
  );
}
