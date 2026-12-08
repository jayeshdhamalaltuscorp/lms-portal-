import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, PlayCircle } from "lucide-react";
import { CourseCard } from "@/components/course/course-card";
import { ButtonLink } from "@/components/ui/button";
import { Badge, Container, EmptyState, PageHeader, ProgressBar, SectionTitle, StatCard } from "@/components/ui/misc";
import { displayName, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatDuration, formatWatchTime, percent } from "@/lib/utils";
import type { CourseRow } from "@/lib/types";

export const metadata: Metadata = { title: "My learning" };

type EnrolledCourse = Pick<CourseRow, "id" | "slug" | "title" | "short_description" | "category" | "difficulty" | "thumbnail_path">;

interface LessonInfo {
  id: string;
  title: string;
  course_id: string;
  duration_seconds: number;
  video_path: string | null;
}

interface ProgressRow {
  lesson_id: string;
  course_id: string;
  watched_seconds: number;
  last_position: number;
  completed_at: string | null;
  updated_at: string;
}

export default async function DashboardPage() {
  const user = await requireUser("/dashboard");
  const db = await createClient();

  const { data: enrollmentRows } = await db
    .from("enrollments")
    .select("course_id, enrolled_at, completed_at, courses(id, slug, title, short_description, category, difficulty, thumbnail_path)")
    .eq("user_id", user.id)
    .order("enrolled_at", { ascending: false });

  const enrollments = ((enrollmentRows ?? []) as unknown as Array<{
    course_id: string;
    enrolled_at: string;
    completed_at: string | null;
    courses: EnrolledCourse | null;
  }>).filter((e) => e.courses); // hides courses that were unpublished

  const courseIds = enrollments.map((e) => e.course_id);

  const [lessonsRes, progressRes, certificatesRes, attemptsRes] = await Promise.all([
    courseIds.length
      ? db.from("lessons").select("id, title, course_id, duration_seconds, video_path").in("course_id", courseIds)
      : Promise.resolve({ data: [] }),
    db
      .from("lesson_progress")
      .select("lesson_id, course_id, watched_seconds, last_position, completed_at, updated_at")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false }),
    db.from("certificates").select("code, issued_at, courses(title)").eq("user_id", user.id).order("issued_at", { ascending: false }),
    db
      .from("test_attempts")
      .select("id, percentage, passed, submitted_at, tests(title), courses(title, slug)")
      .eq("user_id", user.id)
      .not("submitted_at", "is", null)
      .order("submitted_at", { ascending: false })
      .limit(5),
  ]);

  const lessons = (lessonsRes.data ?? []) as LessonInfo[];
  const lessonById = new Map(lessons.map((l) => [l.id, l]));
  const progress = ((progressRes.data ?? []) as ProgressRow[]).filter((p) => lessonById.has(p.lesson_id));

  // Per-course totals. Watch time never exceeds a video's length.
  const stats = new Map<string, { total: number; done: number; duration: number; watched: number }>();
  for (const id of courseIds) stats.set(id, { total: 0, done: 0, duration: 0, watched: 0 });
  for (const l of lessons) {
    const s = stats.get(l.course_id)!;
    s.total += 1;
    if (l.video_path) s.duration += l.duration_seconds;
  }
  for (const p of progress) {
    const lesson = lessonById.get(p.lesson_id)!;
    const s = stats.get(p.course_id);
    if (!s) continue;
    if (p.completed_at) s.done += 1;
    if (lesson.video_path) s.watched += Math.min(p.watched_seconds, lesson.duration_seconds);
  }

  const totals = [...stats.values()].reduce(
    (acc, s) => ({ watched: acc.watched + s.watched, duration: acc.duration + s.duration, done: acc.done + s.done, total: acc.total + s.total }),
    { watched: 0, duration: 0, done: 0, total: 0 },
  );

  const certificates = (certificatesRes.data ?? []) as unknown as Array<{ code: string; issued_at: string; courses: { title: string } | null }>;
  const attempts = (attemptsRes.data ?? []) as unknown as Array<{
    id: string;
    percentage: number;
    passed: boolean;
    submitted_at: string;
    tests: { title: string } | null;
    courses: { title: string; slug: string } | null;
  }>;
  const coursesCompleted = enrollments.filter((e) => e.completed_at).length;

  // The lesson touched most recently in a course that is not finished yet.
  const resume = progress.find((p) => !enrollments.find((e) => e.course_id === p.course_id)?.completed_at);
  const resumeLesson = resume ? lessonById.get(resume.lesson_id) : undefined;
  const resumeCourse = resume ? enrollments.find((e) => e.course_id === resume.course_id)?.courses : undefined;

  return (
    <div className="bg-neutral-50/70">
      <Container className="py-10">
        <PageHeader
          eyebrow="My learning"
          title={`Welcome back, ${displayName(user)}`}
          description={
            enrollments.length
              ? `You are enrolled in ${enrollments.length} ${enrollments.length === 1 ? "course" : "courses"}.`
              : "Enroll in a course to start Level 1."
          }
          actions={
            <ButtonLink href="/courses" variant="outline">
              Browse courses
            </ButtonLink>
          }
        />

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard
            accent
            label="Time watched"
            value={formatWatchTime(totals.watched)}
            hint={totals.duration ? `of ${formatWatchTime(totals.duration)} in your courses` : "No videos yet"}
          />
          <StatCard label="Lessons completed" value={totals.done} hint={`of ${totals.total} lessons`} />
          <StatCard label="Courses completed" value={coursesCompleted} hint={`of ${enrollments.length} enrolled`} />
          <StatCard label="Certificates" value={certificates.length} hint={certificates.length ? `Latest ${formatDate(certificates[0].issued_at)}` : "Finish a course to earn one"} />
        </div>

        {resume && resumeLesson && resumeCourse && (
          <Link
            href={`/learn/${resumeCourse.slug}/lessons/${resumeLesson.id}`}
            className="group mt-6 flex flex-col gap-4 rounded-lg border border-neutral-200 bg-white p-5 transition-colors hover:border-neutral-400 sm:flex-row sm:items-center"
          >
            <span className="flex size-12 shrink-0 items-center justify-center rounded-md bg-brand-600 text-white">
              <PlayCircle className="size-6" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs uppercase tracking-wider text-neutral-500">Pick up where you left off</p>
              <p className="mt-0.5 truncate font-semibold text-neutral-950">{resumeLesson.title}</p>
              <p className="truncate text-sm text-neutral-600">
                {resumeCourse.title}
                {resumeLesson.video_path && resumeLesson.duration_seconds > 0 && !resume.completed_at
                  ? ` · stopped at ${formatDuration(resume.last_position)} of ${formatDuration(resumeLesson.duration_seconds)}`
                  : ` · last opened ${formatDate(resume.updated_at)}`}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 group-hover:underline">
              Continue <ArrowRight className="size-4" aria-hidden />
            </span>
          </Link>
        )}

        <section className="mt-10">
          <SectionTitle>My courses</SectionTitle>
          {enrollments.length === 0 ? (
            <EmptyState
              title="You haven't enrolled in a course yet"
              description="Courses are free. Enroll in one and Level 1 opens right away."
              action={<ButtonLink href="/courses">Find a course</ButtonLink>}
            />
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {enrollments.map((e) => {
                const course = e.courses!;
                const s = stats.get(course.id)!;
                const done = Math.min(s.total, s.done);
                return (
                  <CourseCard
                    key={course.id}
                    course={{
                      slug: course.slug,
                      title: course.title,
                      shortDescription: course.short_description,
                      category: course.category,
                      difficulty: course.difficulty,
                      thumbnailPath: course.thumbnail_path,
                      progressPercent: e.completed_at ? 100 : percent(done, s.total),
                      isCompleted: Boolean(e.completed_at),
                      watchedSeconds: s.watched,
                      durationSeconds: s.duration,
                      href: e.completed_at ? `/courses/${course.slug}` : `/learn/${course.slug}`,
                      cta: e.completed_at ? "View course" : done > 0 ? "Continue learning" : "Start Level 1",
                    }}
                  />
                );
              })}
            </div>
          )}
        </section>

        {enrollments.length > 0 && totals.duration > 0 && (
          <section className="mt-10">
            <SectionTitle>Watch time by course</SectionTitle>
            <div className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
              {enrollments.map((e) => {
                const s = stats.get(e.course_id)!;
                if (!s.duration) return null;
                return (
                  <div key={e.course_id} className="grid gap-2 px-5 py-4 sm:grid-cols-[1fr_2fr_auto] sm:items-center sm:gap-6">
                    <Link href={`/courses/${e.courses!.slug}`} className="truncate font-medium text-neutral-900 hover:text-brand-700">
                      {e.courses!.title}
                    </Link>
                    <ProgressBar value={percent(s.watched, s.duration)} label={`Watched in ${e.courses!.title}`} />
                    <span className="text-sm tabular-nums text-neutral-600">
                      {formatWatchTime(s.watched)} of {formatWatchTime(s.duration)}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          <section className="rounded-lg border border-neutral-200 bg-white p-6">
            <SectionTitle>Recent test results</SectionTitle>
            {attempts.length === 0 ? (
              <p className="text-sm text-neutral-500">No tests taken yet. A level test opens once you finish the level&apos;s lessons.</p>
            ) : (
              <ul className="divide-y divide-neutral-100">
                {attempts.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-neutral-900">{a.tests?.title}</p>
                      <p className="truncate text-xs text-neutral-500">
                        {a.courses?.title} · {formatDate(a.submitted_at)}
                      </p>
                    </div>
                    <Badge tone={a.passed ? "green" : "red"}>
                      {a.passed ? "Passed" : "Not passed"} · {Number(a.percentage)}%
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-lg border border-neutral-200 bg-white p-6">
            <SectionTitle>Certificates</SectionTitle>
            {certificates.length === 0 ? (
              <p className="text-sm text-neutral-500">Finish every level of a course to earn its certificate.</p>
            ) : (
              <ul className="divide-y divide-neutral-100">
                {certificates.map((c) => (
                  <li key={c.code} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-neutral-900">{c.courses?.title}</p>
                      <p className="text-xs text-neutral-500">
                        Issued {formatDate(c.issued_at)} · <span className="font-mono">{c.code}</span>
                      </p>
                    </div>
                    <Link href={`/certificates/${c.code}`} className="shrink-0 font-medium text-brand-700 hover:underline">
                      Open
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </Container>
    </div>
  );
}
