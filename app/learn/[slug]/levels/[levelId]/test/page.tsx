// SSR: runs on the server. It checks the user, loads data and renders HTML; the interactive parts are in the client (.tsx) file next to it.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { CourseProgressCard } from "@/components/course/progress-summary";
import { Syllabus } from "@/components/course/syllabus";
import { TestRunner } from "./test";
import { ButtonLink } from "@/components/ui/button";
import { Alert, Container } from "@/components/ui/misc";
import { requireUser } from "@/lib/auth";
import { getCourseBySlug, getCourseState } from "@/lib/services/course-state";
import { getAttemptView, getLatestAttemptId, type AttemptView } from "@/lib/services/tests";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Level test" };

export default async function LevelTestPage({ params }: PageProps<"/learn/[slug]/levels/[levelId]/test">) {
  const { slug, levelId } = await params;
  const user = await requireUser(`/learn/${slug}/levels/${levelId}/test`);
  const db = await createClient();
  const course = await getCourseBySlug(db, slug);
  if (!course) notFound();

  const state = await getCourseState(db, course, user);
  if (!state.isEnrolled && !state.isPreview) redirect(`/courses/${slug}`);

  const levelIndex = state.levels.findIndex((l) => l.id === levelId);
  const level = state.levels[levelIndex];
  if (!level?.test) notFound();
  const test = level.test;

  const { data: testRow } = await db.from("tests").select("description, questions_per_attempt").eq("id", test.id).single();
  const bankSize = test.questionCount;
  const perAttempt = (testRow as { questions_per_attempt: number | null } | null)?.questions_per_attempt;
  const questionCount = Math.min(bankSize, perAttempt ?? Number.MAX_SAFE_INTEGER);

  if (state.isPreview) {
    return (
      <Container className="max-w-3xl py-10">
        <Alert tone="info" title="Admin preview">
          Admins don&apos;t take tests. This test has {bankSize} {bankSize === 1 ? "question" : "questions"} in its bank.
          <div className="mt-3">
            <ButtonLink href={`/admin/courses/${course.id}/levels/${level.id}/test`} size="sm">
              Edit this test
            </ButtonLink>
          </div>
        </Alert>
      </Container>
    );
  }

  // Show the open attempt, or the most recent result.
  let initialView: AttemptView | null = null;
  const latestId = await getLatestAttemptId(user, test.id);
  if (latestId) {
    try {
      initialView = await getAttemptView(user, latestId);
    } catch {
      initialView = null;
    }
  }

  const nextLevel = state.levels[levelIndex + 1];
  const nextLevelHref = nextLevel?.lessons[0] ? `/learn/${slug}/lessons/${nextLevel.lessons[0].id}` : null;

  return (
    <div className="bg-neutral-50/70">
      <Container className="py-6 lg:py-8">
        <nav className="mb-5 flex items-center gap-1 text-sm text-neutral-500" aria-label="Breadcrumb">
          <Link href={`/courses/${slug}`} className="truncate hover:text-neutral-900">
            {course.title}
          </Link>
          <ChevronRight className="size-4 shrink-0" aria-hidden />
          <span>Level {level.number} test</span>
        </nav>

        <div className="grid gap-8 lg:grid-cols-3">
          <div className="min-w-0 lg:col-span-2">
            <TestRunner
              key={initialView?.id ?? "intro"}
              slug={slug}
              levelNumber={level.number}
              test={{
                id: test.id,
                title: test.title,
                description: (testRow as { description: string } | null)?.description ?? "",
                passPercentage: test.passPercentage,
                timeLimitMinutes: test.timeLimitMinutes,
                maxAttempts: test.maxAttempts,
                attemptsLeft: test.attemptsLeft,
                questionCount,
              }}
              availability={level.testAvailability ?? "level_locked"}
              initialView={initialView}
              nextLevelHref={nextLevelHref}
              isLastLevel={levelIndex === state.levels.length - 1}
            />
          </div>

          <aside className="lg:col-span-1">
            <div className="space-y-4 lg:sticky lg:top-24">
              {state.isEnrolled && <CourseProgressCard state={state} />}
              <div className="lg:max-h-[calc(100vh-18rem)] lg:overflow-y-auto">
                <Syllabus slug={slug} levels={state.levels} canNavigate currentTestLevelId={level.id} compact />
              </div>
            </div>
          </aside>
        </div>
      </Container>
    </div>
  );
}
