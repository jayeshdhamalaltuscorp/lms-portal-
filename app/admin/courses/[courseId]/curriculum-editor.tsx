"use client";
// CSR: runs in the browser (forms, buttons, state). The data comes from page.tsx, which renders on the server.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, ClipboardCheck, Film, Pencil, Plus, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonClasses } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Badge, Card, EmptyState } from "@/components/ui/misc";
import { apiFetch, errorMessage } from "@/lib/client/api";
import { formatBytes, readVideoDuration, uploadFile } from "@/lib/client/upload";
import { MAX_VIDEO_BYTES, VIDEO_MIME_TYPES } from "@/lib/constants";
import { formatDuration } from "@/lib/utils";

export interface EditorLesson {
  id: string;
  title: string;
  content: string;
  videoPath: string | null;
  durationSeconds: number;
}

export interface EditorLevel {
  id: string;
  title: string;
  description: string;
  lessons: EditorLesson[];
  test: { id: string; title: string; questionCount: number } | null;
}

function useRunner() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  async function run(key: string, fn: () => Promise<unknown>, success?: string) {
    setBusy(key);
    try {
      await fn();
      if (success) toast.success(success);
      router.refresh();
      return true;
    } catch (error) {
      toast.error(errorMessage(error));
      return false;
    } finally {
      setBusy(null);
    }
  }
  return { busy, run };
}

function move<T>(list: T[], index: number, delta: number): T[] {
  const next = [...list];
  const [item] = next.splice(index, 1);
  next.splice(index + delta, 0, item);
  return next;
}

export function CurriculumEditor({ courseId, levels }: { courseId: string; levels: EditorLevel[] }) {
  const { busy, run } = useRunner();

  async function addLevel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    const ok = await run(
      "add-level",
      () =>
        apiFetch(`/api/admin/courses/${courseId}/levels`, {
          method: "POST",
          body: { title: form.get("title"), description: form.get("description") },
        }),
      "Level added.",
    );
    if (ok) formEl.reset();
  }

  function reorderLevels(index: number, delta: number) {
    const ids = move(levels, index, delta).map((l) => l.id);
    void run("reorder", () => apiFetch(`/api/admin/courses/${courseId}/levels/order`, { method: "PUT", body: { ids } }));
  }

  return (
    <div className="space-y-5">
      {levels.length === 0 && (
        <EmptyState title="No levels yet" description="Add Level 1 below. A level holds lessons and, once it has lessons, a test." />
      )}

      {levels.map((level, index) => (
        <LevelCard
          key={level.id}
          courseId={courseId}
          level={level}
          number={index + 1}
          canMoveUp={index > 0}
          canMoveDown={index < levels.length - 1}
          onMove={(delta) => reorderLevels(index, delta)}
          reordering={busy === "reorder"}
        />
      ))}

      <Card className="border-dashed p-5">
        <h3 className="mb-4 font-semibold tracking-tight text-neutral-950">Add level {levels.length + 1}</h3>
        <form onSubmit={addLevel} className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label="Title" htmlFor="new-level-title">
            <Input id="new-level-title" name="title" required maxLength={150} placeholder="e.g. Basics" />
          </Field>
          <Field label="Description (optional)" htmlFor="new-level-desc">
            <Input id="new-level-desc" name="description" maxLength={2000} placeholder="What students learn" />
          </Field>
          <Button type="submit" loading={busy === "add-level"}>
            <Plus className="size-4" aria-hidden /> Add level
          </Button>
        </form>
      </Card>
    </div>
  );
}

function LevelCard({
  courseId,
  level,
  number,
  canMoveUp,
  canMoveDown,
  onMove,
  reordering,
}: {
  courseId: string;
  level: EditorLevel;
  number: number;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMove: (delta: number) => void;
  reordering: boolean;
}) {
  const { busy, run } = useRunner();
  const [editing, setEditing] = useState(false);
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);

  async function saveLevel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const ok = await run(
      "save",
      () =>
        apiFetch(`/api/admin/levels/${level.id}`, {
          method: "PATCH",
          body: { title: form.get("title"), description: form.get("description") },
        }),
      "Level saved.",
    );
    if (ok) setEditing(false);
  }

  function deleteLevel() {
    if (!window.confirm(`Delete Level ${number} "${level.title}" with all its lessons, videos and test?`)) return;
    void run("delete", () => apiFetch(`/api/admin/levels/${level.id}`, { method: "DELETE" }), "Level deleted.");
  }

  async function addLesson(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    const ok = await run(
      "add-lesson",
      () => apiFetch(`/api/admin/levels/${level.id}/lessons`, { method: "POST", body: { title: form.get("title") } }),
      "Lesson added. Open it to upload a video or write notes.",
    );
    if (ok) formEl.reset();
  }

  function reorderLessons(index: number, delta: number) {
    const ids = move(level.lessons, index, delta).map((l) => l.id);
    void run("reorder-lessons", () => apiFetch(`/api/admin/levels/${level.id}/lessons/order`, { method: "PUT", body: { ids } }));
  }

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-neutral-200 bg-neutral-50 p-4 sm:flex-row sm:items-start sm:justify-between">
        {editing ? (
          <form onSubmit={saveLevel} className="grid flex-1 gap-3">
            <Input name="title" defaultValue={level.title} required maxLength={150} aria-label="Level title" />
            <Textarea name="description" defaultValue={level.description} maxLength={2000} rows={2} aria-label="Level description" />
            <div className="flex gap-2">
              <Button type="submit" size="sm" loading={busy === "save"}>
                Save
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">Level {number}</p>
            <h3 className="font-semibold text-neutral-900">{level.title}</h3>
            {level.description && <p className="mt-0.5 text-sm text-neutral-600">{level.description}</p>}
          </div>
        )}
        {!editing && (
          <div className="flex shrink-0 gap-1">
            <IconButton label="Move level up" disabled={!canMoveUp || reordering} onClick={() => onMove(-1)}>
              <ArrowUp className="size-4" />
            </IconButton>
            <IconButton label="Move level down" disabled={!canMoveDown || reordering} onClick={() => onMove(1)}>
              <ArrowDown className="size-4" />
            </IconButton>
            <IconButton label="Edit level" onClick={() => setEditing(true)}>
              <Pencil className="size-4" />
            </IconButton>
            <IconButton label="Delete level" onClick={deleteLevel} disabled={busy === "delete"} danger>
              <Trash2 className="size-4" />
            </IconButton>
          </div>
        )}
      </div>

      <ul className="divide-y divide-neutral-100">
        {level.lessons.map((lesson, index) => (
          <li key={lesson.id}>
            <div className="flex items-center gap-3 px-4 py-3">
              <span className="w-6 shrink-0 text-center text-xs font-medium text-neutral-400">{index + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-neutral-900">{lesson.title}</p>
                <p className="text-xs text-neutral-500">
                  {lesson.videoPath ? (
                    <span className="inline-flex items-center gap-1">
                      <Film className="size-3" aria-hidden /> Video · {formatDuration(lesson.durationSeconds)}
                    </span>
                  ) : lesson.content.trim() ? (
                    <span>Reading lesson (notes only)</span>
                  ) : (
                    <span className="font-medium text-brand-700">Empty: upload a video or write notes</span>
                  )}
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                <IconButton label="Move lesson up" disabled={index === 0 || busy === "reorder-lessons"} onClick={() => reorderLessons(index, -1)}>
                  <ArrowUp className="size-4" />
                </IconButton>
                <IconButton
                  label="Move lesson down"
                  disabled={index === level.lessons.length - 1 || busy === "reorder-lessons"}
                  onClick={() => reorderLessons(index, 1)}
                >
                  <ArrowDown className="size-4" />
                </IconButton>
                <IconButton
                  label={editingLessonId === lesson.id ? "Close editor" : "Edit lesson"}
                  onClick={() => setEditingLessonId(editingLessonId === lesson.id ? null : lesson.id)}
                >
                  {editingLessonId === lesson.id ? <X className="size-4" /> : <Pencil className="size-4" />}
                </IconButton>
              </div>
            </div>
            {editingLessonId === lesson.id && <LessonEditor lesson={lesson} onClose={() => setEditingLessonId(null)} />}
          </li>
        ))}

        <li className="px-4 py-3">
          <form onSubmit={addLesson} className="flex flex-col gap-2 sm:flex-row">
            <Input name="title" required maxLength={150} placeholder="New lesson title" aria-label="New lesson title" />
            <Button type="submit" variant="secondary" loading={busy === "add-lesson"}>
              <Plus className="size-4" aria-hidden /> Add lesson
            </Button>
          </form>
        </li>

        <li className="flex flex-col gap-2 bg-neutral-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-sm">
            <ClipboardCheck className={level.test ? "size-4 text-brand-600" : "size-4 text-neutral-400"} aria-hidden />
            {level.test ? (
              <>
                <span className="font-medium text-neutral-900">{level.test.title}</span>
                <Badge tone={level.test.questionCount > 0 ? "neutral" : "amber"}>
                  {level.test.questionCount === 0
                    ? "No questions yet"
                    : `${level.test.questionCount} ${level.test.questionCount === 1 ? "question" : "questions"}`}
                </Badge>
              </>
            ) : level.lessons.length === 0 ? (
              <span className="text-neutral-500">Add a lesson first. A level test can only be created once the level has lessons.</span>
            ) : (
              <span className="text-neutral-600">No test yet. Students move on as soon as they finish the lessons.</span>
            )}
          </div>
          {level.test || level.lessons.length > 0 ? (
            <Link href={`/admin/courses/${courseId}/levels/${level.id}/test`} className={buttonClasses("outline", "sm")}>
              {level.test ? "Edit test" : "Create test"}
            </Link>
          ) : (
            <button type="button" disabled className={buttonClasses("outline", "sm")} title="Add a lesson to this level first">
              Create test
            </button>
          )}
        </li>
      </ul>
    </Card>
  );
}

function LessonEditor({ lesson, onClose }: { lesson: EditorLesson; onClose: () => void }) {
  const { busy, run } = useRunner();
  const inputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await run(
      "save",
      () =>
        apiFetch(`/api/admin/lessons/${lesson.id}`, {
          method: "PATCH",
          body: { title: form.get("title"), content: form.get("content") },
        }),
      "Lesson saved.",
    );
  }

  async function onVideo(file: File | undefined) {
    if (!file) return;
    if (!(VIDEO_MIME_TYPES as readonly string[]).includes(file.type)) {
      toast.error("Use an MP4, WebM or MOV video.");
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      toast.error(`This video is ${formatBytes(file.size)}. The Supabase free plan allows up to 50 MB per file. Compress it first.`);
      return;
    }
    setProgress(0);
    try {
      const durationSeconds = await readVideoDuration(file);
      const path = await uploadFile(file, { kind: "video", lessonId: lesson.id }, setProgress);
      await run(
        "video",
        () => apiFetch(`/api/admin/lessons/${lesson.id}`, { method: "PATCH", body: { videoPath: path, durationSeconds } }),
        "Video uploaded.",
      );
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setProgress(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function removeVideo() {
    if (!window.confirm("Remove this lesson's video? The file will be deleted.")) return;
    void run("video", () => apiFetch(`/api/admin/lessons/${lesson.id}`, { method: "PATCH", body: { videoPath: null } }), "Video removed.");
  }

  async function deleteLesson() {
    if (!window.confirm(`Delete the lesson "${lesson.title}" and its video?`)) return;
    const ok = await run("delete", () => apiFetch(`/api/admin/lessons/${lesson.id}`, { method: "DELETE" }), "Lesson deleted.");
    if (ok) onClose();
  }

  return (
    <div className="space-y-5 border-t border-neutral-100 bg-neutral-50/60 px-4 py-5 sm:px-10">
      <div className="rounded-lg border border-neutral-200 bg-white p-4">
        <p className="text-sm font-medium text-neutral-900">Video</p>
        <p className="mt-1 text-sm text-neutral-600">
          {lesson.videoPath
            ? `Uploaded · ${formatDuration(lesson.durationSeconds)}. Uploading a new file replaces it.`
            : "No video yet. MP4 (H.264) recommended · max 50 MB on the Supabase free plan."}
        </p>
        {progress !== null && (
          <div className="mt-3">
            <div className="h-2 overflow-hidden rounded-full bg-neutral-100">
              <div className="h-full bg-brand-600 transition-all" style={{ width: `${progress}%` }} />
            </div>
            <p className="mt-1 text-xs text-neutral-500">Uploading… {progress}%</p>
          </div>
        )}
        <input
          ref={inputRef}
          type="file"
          accept={VIDEO_MIME_TYPES.join(",")}
          className="hidden"
          onChange={(e) => onVideo(e.target.files?.[0])}
        />
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => inputRef.current?.click()} loading={progress !== null || busy === "video"}>
            <Upload className="size-4" aria-hidden /> {lesson.videoPath ? "Replace video" : "Upload video"}
          </Button>
          {lesson.videoPath && (
            <Button size="sm" variant="ghost" onClick={removeVideo} disabled={busy === "video"}>
              Remove video
            </Button>
          )}
        </div>
      </div>

      <form onSubmit={save} className="space-y-4">
        <Field label="Lesson title" htmlFor={`title-${lesson.id}`}>
          <Input id={`title-${lesson.id}`} name="title" defaultValue={lesson.title} required maxLength={150} />
        </Field>
        <Field label="Lesson notes (optional)" htmlFor={`content-${lesson.id}`} hint="Shown below the video. Plain text; line breaks are kept.">
          <Textarea id={`content-${lesson.id}`} name="content" defaultValue={lesson.content} maxLength={20000} rows={6} />
        </Field>
        <div className="flex flex-wrap justify-between gap-2">
          <Button type="submit" size="sm" loading={busy === "save"}>
            Save lesson
          </Button>
          <Button size="sm" variant="danger" onClick={deleteLesson} loading={busy === "delete"}>
            <Trash2 className="size-4" aria-hidden /> Delete lesson
          </Button>
        </div>
      </form>
    </div>
  );
}

function IconButton({
  label,
  children,
  onClick,
  disabled,
  danger,
}: {
  label: string;
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`rounded-md p-1.5 disabled:opacity-30 ${danger ? "text-red-500 hover:bg-red-50" : "text-neutral-500 hover:bg-neutral-200 hover:text-neutral-900"}`}
    >
      {children}
    </button>
  );
}
