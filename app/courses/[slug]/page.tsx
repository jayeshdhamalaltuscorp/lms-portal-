// SSR: runs on the server. It checks the user, loads data and renders HTML; the interactive parts are in the client (.tsx) file next to it.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Award } from "lucide-react";
import { CourseThumbnail } from "@/components/course/course-card";
import { CourseProgressCard, nextStepFor } from "@/components/course/progress-summary";
import { EnrollButton } from "./course";
import { Syllabus } from "@/components/course/syllabus";
import { ButtonLink } from "@/components/ui/button";
import { Badge, Container, FactList, SectionTitle } from "@/components/ui/misc";
import { getCurrentUser } from "@/lib/auth";
import { getCourseBySlug, getCourseState } from "@/lib/services/course-state";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatTotalTime, pluralize } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/courses/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const course = await getCourseBySlug(await createClient(), slug);
  if (!course) return { title: "Course not found" };
  return { title: course.title, description: course.short_description || undefined };
}

const difficultyLabel = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" } as const;

export default async function CoursePage({ params }: PageProps<"/courses/[slug]">) {
  const { slug } = await params;
  const db = await createClient();
  const [course, user] = await Promise.all([getCourseBySlug(db, slug), getCurrentUser()]);
  if (!course) notFound();

  const state = await getCourseState(db, course, user);
  const canNavigate = state.isEnrolled || state.isPreview;
  const nextHref = state.nextLessonId ? `/learn/${course.slug}/lessons/${state.nextLessonId}` : null;
  const firstLessonId = state.levels[0]?.lessons[0]?.id;

  let certificateCode: string | null = null;
  if (state.isCompleted && user) {
    const { data } = await createAdminClient()
      .from("certificates")
      .select("code")
      .eq("user_id", user.id)
      .eq("course_id", course.id)
      .maybeSingle();
    certificateCode = (data as { code: string } | null)?.code ?? null;
  }

  const tests = state.levels.filter((l) => l.test);
  const currentLevelIndex = state.levels.findIndex((l) => l.isUnlocked && !l.isCompleted);
  const currentLevel = currentLevelIndex >= 0 ? state.levels[currentLevelIndex] : undefined;

  return (
    <>
      <section className="border-b border-neutral-200 bg-neutral-50">
        <Container className="grid gap-10 py-10 lg:grid-cols-5 lg:py-14">
          <div className="lg:col-span-3">
            <div className="flex flex-wrap items-center gap-2 text-sm text-neutral-600">
              <span className="font-medium text-brand-700">{course.category}</span>
              <span aria-hidden>·</span>
              <span>{difficultyLabel[course.difficulty]}</span>
              {!course.is_published && <Badge tone="amber">Draft: only admins can see this</Badge>}
            </div>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-neutral-950 sm:text-4xl">{course.title}</h1>
            {course.short_description && <p className="mt-4 max-w-2xl text-lg leading-relaxed text-neutral-600">{course.short_description}</p>}

            <dl className="mt-8 grid max-w-xl grid-cols-2 gap-x-6 gap-y-4 border-t border-neutral-200 pt-6 sm:grid-cols-4">
              <div>
                <dt className="text-xs uppercase tracking-wider text-neutral-500">Levels</dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums text-neutral-950">{state.levels.length}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-neutral-500">Lessons</dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums text-neutral-950">{state.totalLessons}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-neutral-500">Video</dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums text-neutral-950">
                  {state.totalDurationSeconds > 0 ? formatTotalTime(state.totalDurationSeconds) : "None"}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-neutral-500">Tests</dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums text-neutral-950">{tests.length}</dd>
              </div>
            </dl>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              {!user ? (
                <ButtonLink href={`/login?next=${encodeURIComponent(`/courses/${course.slug}`)}`} size="lg">
                  Log in to enroll
                </ButtonLink>
              ) : state.isEnrolled ? (
                nextHref &&
                !state.isCompleted && (
                  <ButtonLink href={nextHref} size="lg">
                    {state.completedLessons > 0 ? "Continue learning" : "Start Level 1"}
                  </ButtonLink>
                )
              ) : state.isPreview ? (
                <>
                  <ButtonLink href={`/admin/courses/${course.id}`} size="lg">
                    Edit course
                  </ButtonLink>
                  {nextHref && (
                    <ButtonLink href={nextHref} size="lg" variant="outline">
                      Preview lessons
                    </ButtonLink>
                  )}
                </>
              ) : (
                <EnrollButton
                  courseId={course.id}
                  firstLessonHref={firstLessonId ? `/learn/${course.slug}/lessons/${firstLessonId}` : null}
                />
              )}
              {certificateCode && (
                <ButtonLink href={`/certificates/${certificateCode}`} size="lg" variant="dark">
                  <Award className="size-5" aria-hidden /> View certificate
                </ButtonLink>
              )}
              {!user && <p className="text-sm text-neutral-500">Free. No card needed.</p>}
            </div>
          </div>

          <div className="lg:col-span-2">
            <div className="overflow-hidden rounded-lg border border-neutral-200 bg-white">
              <CourseThumbnail path={course.thumbnail_path} title={course.title} />
            </div>
            {state.isEnrolled && <CourseProgressCard state={state} className="mt-4" />}
          </div>
        </Container>
      </section>

      <Container className="grid gap-10 py-12 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <SectionTitle>Syllabus</SectionTitle>
          <p className="-mt-2 mb-6 text-sm text-neutral-600">
            Finish every lesson in a level, then pass its test to unlock the next level.
          </p>
          <Syllabus slug={course.slug} levels={state.levels} canNavigate={canNavigate} />
        </div>

        <aside className="space-y-8 lg:col-span-2">
          {state.isEnrolled && currentLevel && (
            <div className="rounded-lg border border-neutral-200 border-l-4 border-l-brand-600 p-5">
              <p className="text-xs uppercase tracking-wider text-neutral-500">Your next step</p>
              <p className="mt-1 font-medium text-neutral-950">{nextStepFor(currentLevel, state.levels[currentLevelIndex + 1])}</p>
            </div>
          )}

          {state.isCompleted && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900">
              <p className="font-semibold">Course completed</p>
              <p className="mt-1">
                You finished every level.{" "}
                {certificateCode && (
                  <Link href={`/certificates/${certificateCode}`} className="font-medium underline">
                    Open your certificate
                  </Link>
                )}
              </p>
            </div>
          )}

          {course.description && (
            <section>
              <SectionTitle>About this course</SectionTitle>
              <p className="lesson-content text-neutral-700">{course.description}</p>
            </section>
          )}

          <section>
            <SectionTitle>Course details</SectionTitle>
            <FactList
              items={[
                { label: "Price", value: "Free" },
                { label: "Level of difficulty", value: difficultyLabel[course.difficulty] },
                { label: "Structure", value: `${pluralize(state.levels.length, "level")}, ${pluralize(state.totalLessons, "lesson")}` },
                {
                  label: "Pass mark",
                  value: tests.length
                    ? [...new Set(tests.map((l) => `${l.test!.passPercentage}%`))].join(" / ")
                    : "No tests",
                },
                { label: "Certificate", value: "On completion" },
                ...(state.enrolledAt ? [{ label: "Enrolled", value: formatDate(state.enrolledAt) }] : []),
                { label: "Last updated", value: formatDate(course.updated_at) },
              ]}
            />
          </section>
        </aside>
      </Container>
    </>
  );
}
