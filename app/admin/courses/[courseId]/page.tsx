// SSR: runs on the server. It checks the user, loads data and renders HTML; the interactive parts are in the client (.tsx) file next to it.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, CheckCircle2, ExternalLink, XCircle } from "lucide-react";
import { CourseForm } from "@/components/admin/course-form";
import { DeleteCourseButton, PublishToggle, ThumbnailUploader } from "./course-settings";
import { CurriculumEditor, type EditorLevel } from "./curriculum-editor";
import { Card, PageHeader } from "@/components/ui/misc";
import { checkReadiness } from "@/lib/readiness";
import { toReadinessLevel } from "@/lib/services/course-content";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { CourseRow } from "@/lib/types";

export const metadata: Metadata = { title: "Edit course" };

interface LevelQuery {
  id: string;
  title: string;
  description: string;
  position: number;
  lessons: Array<{ id: string; title: string; content: string; video_path: string | null; duration_seconds: number; position: number }>;
  tests: TestQuery | TestQuery[] | null;
}

interface TestQuery {
  id: string;
  title: string;
  question_count: number;
  questions_per_attempt: number | null;
}

export default async function EditCoursePage({ params }: PageProps<"/admin/courses/[courseId]">) {
  await requireAdmin();
  const { courseId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(courseId)) notFound();

  const db = createAdminClient();
  const [{ data: course }, { data: levelRows }] = await Promise.all([
    db.from("courses").select("*").eq("id", courseId).maybeSingle(),
    db
      .from("levels")
      .select("id, title, description, position, lessons(id, title, content, video_path, duration_seconds, position), tests(id, title, question_count, questions_per_attempt)")
      .eq("course_id", courseId)
      .order("position")
      .order("position", { referencedTable: "lessons" }),
  ]);
  if (!course) notFound();
  const c = course as CourseRow;

  const levels: EditorLevel[] = ((levelRows ?? []) as LevelQuery[]).map((l) => {
    const test = Array.isArray(l.tests) ? l.tests[0] : l.tests;
    return {
      id: l.id,
      title: l.title,
      description: l.description,
      lessons: [...l.lessons]
        .sort((a, b) => a.position - b.position)
        .map((ls) => ({
          id: ls.id,
          title: ls.title,
          content: ls.content,
          videoPath: ls.video_path,
          durationSeconds: ls.duration_seconds,
        })),
      test: test ? { id: test.id, title: test.title, questionCount: test.question_count } : null,
    };
  });

  const readiness = checkReadiness(
    { shortDescription: c.short_description, hasThumbnail: Boolean(c.thumbnail_path) },
    ((levelRows ?? []) as LevelQuery[]).map(toReadinessLevel),
  );

  return (
    <>
      <PageHeader
        title={c.title}
        description={
          <Link href={`/courses/${c.slug}`} className="inline-flex items-center gap-1 text-sm text-brand-700 hover:underline">
            View course page <ExternalLink className="size-3.5" aria-hidden />
          </Link>
        }
        actions={<PublishToggle courseId={c.id} isPublished={c.is_published} canPublish={readiness.errors.length === 0} />}
      />

      <div className="grid gap-8 xl:grid-cols-3">
        <section className="xl:col-span-2">
          <h2 className="mb-1 text-lg font-semibold tracking-tight text-neutral-950">Curriculum</h2>
          <p className="mb-5 text-sm text-neutral-600">
            Levels unlock in order. Students finish every lesson of a level and pass its test to unlock the next one. Add
            lessons to a level before creating its test.
          </p>
          <CurriculumEditor courseId={c.id} levels={levels} />
        </section>

        <aside className="space-y-6">
          <Card className="p-5">
            <h2 className="text-lg font-semibold tracking-tight text-neutral-950">
              {c.is_published ? "Content check" : "Publish checklist"}
            </h2>
            <p className="mt-1 text-sm text-neutral-600">
              {readiness.errors.length
                ? `${readiness.errors.length} ${readiness.errors.length === 1 ? "item needs" : "items need"} fixing before students can see this course.`
                : c.is_published
                  ? "The course is live and complete."
                  : "Everything required is in place. You can publish."}
            </p>
            {(readiness.errors.length > 0 || readiness.warnings.length > 0) && (
              <ul className="mt-4 space-y-2.5 text-sm">
                {readiness.errors.map((e) => (
                  <li key={e} className="flex gap-2 text-neutral-900">
                    <XCircle className="mt-0.5 size-4 shrink-0 text-brand-600" aria-label="Required" />
                    {e}
                  </li>
                ))}
                {readiness.warnings.map((w) => (
                  <li key={w} className="flex gap-2 text-neutral-600">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" aria-label="Suggestion" />
                    {w}
                  </li>
                ))}
              </ul>
            )}
            {readiness.errors.length === 0 && readiness.warnings.length === 0 && (
              <p className="mt-4 flex items-center gap-2 text-sm text-emerald-700">
                <CheckCircle2 className="size-4" aria-hidden /> Nothing to fix
              </p>
            )}
          </Card>
          <Card className="p-5">
            <h2 className="mb-4 text-lg font-semibold tracking-tight text-neutral-950">Cover image</h2>
            <ThumbnailUploader courseId={c.id} title={c.title} thumbnailPath={c.thumbnail_path} />
          </Card>
          <Card className="p-5">
            <h2 className="mb-4 text-lg font-semibold tracking-tight text-neutral-950">Details</h2>
            <CourseForm
              course={{
                id: c.id,
                title: c.title,
                slug: c.slug,
                shortDescription: c.short_description,
                description: c.description,
                category: c.category,
                difficulty: c.difficulty,
              }}
            />
          </Card>
          <Card className="border-red-200 p-5">
            <h2 className="text-lg font-semibold text-red-700">Danger zone</h2>
            <p className="mb-4 mt-1 text-sm text-neutral-600">Deleting removes all content, videos and student progress.</p>
            <DeleteCourseButton courseId={c.id} title={c.title} />
          </Card>
        </aside>
      </div>
    </>
  );
}
