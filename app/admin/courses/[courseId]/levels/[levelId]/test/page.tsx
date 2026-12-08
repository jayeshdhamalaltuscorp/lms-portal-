// SSR: runs on the server. It checks the user, loads data and renders HTML; the interactive parts are in the client (.tsx) file next to it.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { DeleteTestButton, QuestionManager, TestSettingsForm, type AdminQuestion } from "./test-builder";
import { ButtonLink } from "@/components/ui/button";
import { Alert, Card, EmptyState, PageHeader } from "@/components/ui/misc";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { QuestionType, TestRow } from "@/lib/types";

export const metadata: Metadata = { title: "Level test" };

export default async function AdminTestPage({ params }: PageProps<"/admin/courses/[courseId]/levels/[levelId]/test">) {
  await requireAdmin();
  const { courseId, levelId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(levelId) || !/^[0-9a-f-]{36}$/i.test(courseId)) notFound();

  const db = createAdminClient();
  const [{ data: level }, { data: testData }] = await Promise.all([
    db.from("levels").select("id, title, position, course_id, courses(title), lessons(count)").eq("id", levelId).eq("course_id", courseId).maybeSingle(),
    db
      .from("tests")
      .select("id, title, description, pass_percentage, time_limit_minutes, max_attempts, questions_per_attempt")
      .eq("level_id", levelId)
      .maybeSingle(),
  ]);
  if (!level) notFound();

  const { count: levelIndex } = await db
    .from("levels")
    .select("id", { count: "exact", head: true })
    .eq("course_id", courseId)
    .lt("position", (level as { position: number }).position);
  const levelNumber = (levelIndex ?? 0) + 1;

  const test = testData as Omit<TestRow, "level_id" | "course_id"> | null;
  let questions: AdminQuestion[] = [];
  if (test) {
    const { data } = await db
      .from("questions")
      .select("id, type, prompt, explanation, position, question_options(id, label, is_correct, position)")
      .eq("test_id", test.id)
      .order("position")
      .order("position", { referencedTable: "question_options" });
    questions = ((data ?? []) as Array<{
      id: string;
      type: QuestionType;
      prompt: string;
      explanation: string;
      question_options: Array<{ id: string; label: string; is_correct: boolean; position: number }>;
    }>).map((q) => ({
      id: q.id,
      type: q.type,
      prompt: q.prompt,
      explanation: q.explanation,
      options: [...q.question_options].sort((a, b) => a.position - b.position).map((o) => ({ id: o.id, label: o.label, isCorrect: o.is_correct })),
    }));
  }

  const courseTitle = (level as unknown as { courses: { title: string } | null }).courses?.title ?? "Course";
  const lessonCount = (level as unknown as { lessons: Array<{ count: number }> }).lessons?.[0]?.count ?? 0;
  const backHref = `/admin/courses/${courseId}`;

  // A test checks what the level teaches: no lessons, no test.
  if (!test && lessonCount === 0) {
    return (
      <>
        <Link href={backHref} className="mb-4 inline-flex items-center gap-1 text-sm text-neutral-500 hover:text-neutral-900">
          <ChevronLeft className="size-4" aria-hidden /> {courseTitle}
        </Link>
        <PageHeader title={`Level ${levelNumber} test`} description={(level as { title: string }).title} />
        <EmptyState
          title="Add lessons to this level first"
          description="A level test checks what the level's lessons teach, so it can only be created once the level has at least one lesson."
          action={<ButtonLink href={backHref}>Back to the curriculum</ButtonLink>}
        />
      </>
    );
  }
  const perAttempt = test?.questions_per_attempt ?? null;

  return (
    <>
      <Link href={`/admin/courses/${courseId}`} className="mb-4 inline-flex items-center gap-1 text-sm text-neutral-500 hover:text-neutral-900">
        <ChevronLeft className="size-4" aria-hidden /> {courseTitle}
      </Link>
      <PageHeader
        title={`Level ${levelNumber} test`}
        description={(level as { title: string }).title}
        actions={test ? <DeleteTestButton levelId={levelId} backHref={backHref} /> : undefined}
      />

      {test && questions.length === 0 && (
        <Alert tone="warning" className="mb-6">
          Students don&apos;t see this test until it has at least one question. Add questions below.
        </Alert>
      )}

      <div className="grid gap-8 xl:grid-cols-5">
        <section className="xl:col-span-3">
          <h2 className="mb-4 text-lg font-semibold tracking-tight text-neutral-950">Question bank ({questions.length})</h2>
          {!test ? (
            <Alert tone="info">Create the test first (settings on the right), then add questions here.</Alert>
          ) : (
            <>
              {perAttempt !== null && perAttempt > questions.length && (
                <Alert tone="warning" className="mb-4">
                  Each attempt is set to use {perAttempt} questions, but the bank has only {questions.length}. Students will get all{" "}
                  {questions.length}.
                </Alert>
              )}
              <QuestionManager testId={test.id} questions={questions} />
            </>
          )}
        </section>
        <aside className="xl:col-span-2">
          <Card className="p-5 xl:sticky xl:top-24">
            <h2 className="mb-4 text-lg font-semibold tracking-tight text-neutral-950">Settings</h2>
            <TestSettingsForm
              levelId={levelId}
              exists={Boolean(test)}
              initial={{
                title: test?.title ?? `Level ${levelNumber} test`,
                description: test?.description ?? "",
                passPercentage: test?.pass_percentage ?? 70,
                timeLimitMinutes: test?.time_limit_minutes ?? 20,
                maxAttempts: test?.max_attempts ?? 3,
                questionsPerAttempt: perAttempt,
              }}
            />
          </Card>
        </aside>
      </div>
    </>
  );
}
