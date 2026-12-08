// SSR: runs on the server. It checks the user, loads data and renders HTML; the interactive parts are in the client (.tsx) file next to it.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BookOpen, ChevronLeft, ChevronRight, ClipboardCheck, Lock } from "lucide-react";
import { CourseProgressCard, LevelOverview } from "@/components/course/progress-summary";
import { Syllabus } from "@/components/course/syllabus";
import { MarkCompleteButton, VideoPlayer } from "./lesson";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/misc";
import { requireUser } from "@/lib/auth";
import { findLessonInState, getCourseBySlug, getCourseState } from "@/lib/services/course-state";
import { createClient } from "@/lib/supabase/server";
import { readingMinutes } from "@/lib/utils";

export const metadata: Metadata = { title: "Lesson" };

export default async function LessonPage({ params }: PageProps<"/learn/[slug]/lessons/[lessonId]">) {
  const { slug, lessonId } = await params;
  const user = await requireUser(`/learn/${slug}/lessons/${lessonId}`);
  const db = await createClient();
  const course = await getCourseBySlug(db, slug);
  if (!course) notFound();

  const state = await getCourseState(db, course, user);
  if (!state.isEnrolled && !state.isPreview) redirect(`/courses/${slug}`);

  const found = findLessonInState(state, lessonId);
  if (!found) notFound();
  const { level, lesson } = found;

  if (!level.isUnlocked) {
    return (
      <Container className="max-w-xl py-20">
        <div className="rounded-lg border border-neutral-200 p-8 text-center">
          <Lock className="mx-auto size-8 text-neutral-400" aria-hidden />
          <h1 className="mt-4 text-xl font-semibold text-neutral-950">Level {level.number} is locked</h1>
          <p className="mt-2 text-sm text-neutral-600">Complete the previous level and pass its test to open this lesson.</p>
          <ButtonLink href={`/learn/${slug}`} className="mt-6">
            Go to my current lesson
          </ButtonLink>
        </div>
      </Container>
    );
  }

  const { data: lessonRow } = await db.from("lessons").select("content").eq("id", lessonId).single();
  const content = (lessonRow as { content: string } | null)?.content ?? "";

  // Previous / next lesson across the course (only into unlocked levels).
  const flat = state.levels.flatMap((l) => l.lessons.map((ls) => ({ lessonId: ls.id, unlocked: l.isUnlocked })));
  const index = flat.findIndex((x) => x.lessonId === lessonId);
  const prev = index > 0 ? flat[index - 1] : null;
  const next = index < flat.length - 1 && flat[index + 1].unlocked ? flat[index + 1] : null;
  const isLastInLevel = level.lessons[level.lessons.length - 1]?.id === lessonId;
  const levelIndex = state.levels.findIndex((l) => l.id === level.id);
  const nextLevel = state.levels[levelIndex + 1];
  const lessonNumber = level.lessons.findIndex((l) => l.id === lessonId) + 1;

  const testReady = level.test && (level.testAvailability === "available" || level.testAvailability === "in_progress");

  return (
    <div className="bg-neutral-50/70">
      <Container className="py-6 lg:py-8">
        <nav className="mb-5 flex items-center gap-1 text-sm text-neutral-500" aria-label="Breadcrumb">
          <Link href={`/courses/${slug}`} className="truncate hover:text-neutral-900">
            {course.title}
          </Link>
          <ChevronRight className="size-4 shrink-0" aria-hidden />
          <span className="truncate">
            Level {level.number}: {level.title}
          </span>
        </nav>

        <div className="grid gap-8 lg:grid-cols-3">
          <div className="min-w-0 space-y-6 lg:col-span-2">
            {lesson.hasVideo ? (
              <VideoPlayer
                key={lesson.id}
                lessonId={lesson.id}
                startPosition={lesson.lastPosition}
                durationSeconds={lesson.durationSeconds}
                initialWatchedSeconds={lesson.watchedSeconds}
                initiallyCompleted={lesson.completed}
                preview={state.isPreview}
              />
            ) : null}

            <header>
              <p className="text-sm font-medium text-brand-700">
                Level {level.number} · Lesson {lessonNumber} of {level.lessons.length}
                {!lesson.hasVideo && content && ` · ${readingMinutes(content)} min read`}
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-neutral-950 sm:text-3xl">{lesson.title}</h1>
            </header>

            {testReady && !state.isPreview && (
              <div className="flex flex-col gap-3 rounded-lg border border-neutral-200 border-l-4 border-l-brand-600 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium text-neutral-950">Every lesson in Level {level.number} is done</p>
                  <p className="text-sm text-neutral-600">The level test is ready for you.</p>
                </div>
                <ButtonLink href={`/learn/${slug}/levels/${level.id}/test`} size="sm">
                  <ClipboardCheck className="size-4" aria-hidden />
                  {level.testAvailability === "in_progress" ? "Resume the test" : "Take the test"}
                </ButtonLink>
              </div>
            )}

            {content ? (
              <article className="rounded-lg border border-neutral-200 bg-white p-5 sm:p-7">
                <h2 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-500">
                  <BookOpen className="size-3.5" aria-hidden /> {lesson.hasVideo ? "Lesson notes" : "Reading"}
                </h2>
                <div className="lesson-content text-[15px] text-neutral-800">{content}</div>
              </article>
            ) : (
              !lesson.hasVideo && (
                <p className="rounded-lg border border-dashed border-neutral-300 bg-white p-5 text-sm text-neutral-500">
                  This lesson has no content yet.
                </p>
              )
            )}

            {!lesson.hasVideo && !state.isPreview && <MarkCompleteButton lessonId={lesson.id} completed={lesson.completed} />}

            <div className="flex items-center justify-between gap-3 border-t border-neutral-200 pt-6">
              {prev ? (
                <ButtonLink href={`/learn/${slug}/lessons/${prev.lessonId}`} variant="outline">
                  <ChevronLeft className="size-4" aria-hidden /> Previous lesson
                </ButtonLink>
              ) : (
                <span />
              )}
              {next && !(isLastInLevel && level.test && !level.test.passed && !state.isPreview) ? (
                <ButtonLink href={`/learn/${slug}/lessons/${next.lessonId}`} variant="dark">
                  Next lesson <ChevronRight className="size-4" aria-hidden />
                </ButtonLink>
              ) : isLastInLevel && level.test && !level.test.passed ? (
                <ButtonLink href={`/learn/${slug}/levels/${level.id}/test`} variant="dark">
                  Level {level.number} test <ChevronRight className="size-4" aria-hidden />
                </ButtonLink>
              ) : null}
            </div>

            <LevelOverview slug={slug} level={level} nextLevel={nextLevel} preview={state.isPreview} />
          </div>

          <aside className="lg:col-span-1">
            <div className="space-y-4 lg:sticky lg:top-24">
              {state.isEnrolled && <CourseProgressCard state={state} />}
              <div className="lg:max-h-[calc(100vh-18rem)] lg:overflow-y-auto">
                <Syllabus slug={slug} levels={state.levels} canNavigate currentLessonId={lesson.id} compact />
              </div>
            </div>
          </aside>
        </div>
      </Container>
    </div>
  );
}
