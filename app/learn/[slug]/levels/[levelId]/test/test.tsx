"use client";
// CSR: runs in the browser (forms, buttons, state). The data comes from page.tsx, which renders on the server.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Award, CheckCircle2, ChevronLeft, Clock, RotateCcw, Trophy, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button, ButtonLink } from "@/components/ui/button";
import { Alert, Card } from "@/components/ui/misc";
import { apiFetch, errorMessage } from "@/lib/client/api";
import type { AttemptResult, AttemptView, InProgressAttempt } from "@/lib/services/tests";
import type { TestAvailability } from "@/lib/services/course-state";
import { cn } from "@/lib/utils";

interface TestInfo {
  id: string;
  title: string;
  description: string;
  passPercentage: number;
  timeLimitMinutes: number;
  maxAttempts: number;
  attemptsLeft: number;
  questionCount: number;
}

interface TestRunnerProps {
  slug: string;
  levelNumber: number;
  test: TestInfo;
  availability: TestAvailability;
  initialView: AttemptView | null;
  nextLevelHref: string | null;
  isLastLevel: boolean;
}

export function TestRunner(props: TestRunnerProps) {
  const router = useRouter();
  const [view, setView] = useState<AttemptView | null>(props.initialView);
  const [mode, setMode] = useState<"intro" | "running" | "result">(
    props.initialView?.status === "in_progress" ? "running" : props.initialView ? "result" : "intro",
  );
  const [starting, setStarting] = useState(false);

  async function start() {
    setStarting(true);
    try {
      const attempt = await apiFetch<InProgressAttempt>(`/api/tests/${props.test.id}/attempts`, { method: "POST" });
      setView(attempt);
      setMode("running");
      window.scrollTo({ top: 0 });
    } catch (error) {
      toast.error(errorMessage(error));
      router.refresh();
    } finally {
      setStarting(false);
    }
  }

  function onFinished(result: AttemptResult) {
    setView(result);
    setMode("result");
    window.scrollTo({ top: 0 });
    router.refresh(); // server state: unlocks, attempts left, certificate
  }

  if (mode === "running" && view?.status === "in_progress") {
    return <AttemptForm attempt={view} test={props.test} onFinished={onFinished} />;
  }

  if (mode === "result" && view?.status === "submitted") {
    return (
      <ResultView
        result={view}
        {...props}
        onRetry={view.attemptsLeft > 0 && !view.passed ? start : undefined}
        retrying={starting}
        onBack={() => setMode("intro")}
      />
    );
  }

  return <Intro {...props} onStart={start} starting={starting} />;
}

// ---------------------------------------------------------------- intro
function Intro({
  test,
  levelNumber,
  availability,
  slug,
  onStart,
  starting,
}: TestRunnerProps & { onStart: () => void; starting: boolean }) {
  const blocked: Partial<Record<TestAvailability, { tone: "info" | "warning" | "error" | "success"; text: string }>> = {
    lessons_incomplete: { tone: "warning", text: `Finish every lesson in Level ${levelNumber} to unlock this test.` },
    level_locked: { tone: "warning", text: "This level is still locked." },
    no_attempts_left: {
      tone: "error",
      text: `You have used all ${test.maxAttempts} attempts. Please contact an admin to reset your attempts.`,
    },
    passed: { tone: "success", text: "You passed this test." },
  };
  const message = blocked[availability];
  const canStart = availability === "available" || availability === "in_progress";

  return (
    <Card className="p-6 sm:p-8">
      <p className="text-sm font-medium text-brand-700">Level {levelNumber} test</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight text-neutral-950 sm:text-3xl">{test.title}</h1>
      {test.description && <p className="mt-2 text-neutral-600">{test.description}</p>}

      <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-neutral-200 bg-neutral-200 sm:grid-cols-4">
        {[
          ["Questions", test.questionCount],
          ["Time limit", `${test.timeLimitMinutes} min`],
          ["Pass mark", `${test.passPercentage}%`],
          ["Attempts left", `${test.attemptsLeft} of ${test.maxAttempts}`],
        ].map(([label, value]) => (
          <div key={label} className="bg-white p-4">
            <dt className="text-xs uppercase tracking-wider text-neutral-500">{label}</dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums text-neutral-950">{value}</dd>
          </div>
        ))}
      </dl>

      <h2 className="mt-8 text-sm font-semibold text-neutral-950">Before you start</h2>
      <ul className="mt-3 space-y-2 text-sm text-neutral-600">
        {[
          "The timer starts when you press Start and keeps running if you leave the page.",
          "Your answers are saved as you pick them. When time runs out, the test is submitted for you.",
          "Questions are drawn at random, so each attempt can be different.",
          `Score ${test.passPercentage}% or more to unlock the next level.`,
        ].map((line) => (
          <li key={line} className="flex gap-2">
            <span className="mt-2 size-1 shrink-0 rounded-full bg-brand-600" aria-hidden />
            {line}
          </li>
        ))}
      </ul>

      {message && (
        <Alert tone={message.tone} className="mt-6">
          {message.text}
        </Alert>
      )}

      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        {canStart && (
          <Button size="lg" onClick={onStart} loading={starting}>
            {availability === "in_progress" ? "Resume test" : "Start test"}
          </Button>
        )}
        {availability === "lessons_incomplete" && (
          <ButtonLink href={`/learn/${slug}`} size="lg">
            Continue lessons
          </ButtonLink>
        )}
        <ButtonLink href={`/courses/${slug}`} size="lg" variant="outline">
          Back to course
        </ButtonLink>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- running
/** Milliseconds left until `expiresAt`; calls `onExpire` once when it reaches zero. */
function useCountdown(expiresAt: string, serverNow: string, onExpire: () => void) {
  // Correct for the difference between the server clock and this device.
  const [offset] = useState(() => new Date(serverNow).getTime() - Date.now());
  const deadline = new Date(expiresAt).getTime();
  const [remaining, setRemaining] = useState(() => Math.max(0, deadline - (Date.now() + offset)));
  const onExpireRef = useRef(onExpire);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    let fired = false;
    const id = window.setInterval(() => {
      const left = Math.max(0, deadline - (Date.now() + offset));
      setRemaining(left);
      if (left <= 0 && !fired) {
        fired = true;
        onExpireRef.current();
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [deadline, offset]);

  return remaining;
}

function AttemptForm({
  attempt,
  test,
  onFinished,
}: {
  attempt: InProgressAttempt;
  test: TestInfo;
  onFinished: (result: AttemptResult) => void;
}) {
  const [answers, setAnswers] = useState<Record<string, string[]>>(attempt.savedAnswers ?? {});
  const [submitting, setSubmitting] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const submittedRef = useRef(false);
  const answersRef = useRef(answers);
  const saveTimer = useRef<number | undefined>(undefined);

  const answeredCount = attempt.questions.filter((q) => (answers[q.id] ?? []).length > 0).length;

  const submit = useCallback(
    async (auto = false) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setSubmitting(true);
      window.clearTimeout(saveTimer.current);
      try {
        const result = await apiFetch<AttemptResult>(`/api/attempts/${attempt.id}/submit`, {
          method: "POST",
          body: { answers: answersRef.current },
        });
        if (auto) toast.info("Time is up. Your test was submitted automatically.");
        onFinished(result);
      } catch (error) {
        submittedRef.current = false;
        setSubmitting(false);
        toast.error(errorMessage(error));
      }
    },
    [attempt.id, onFinished],
  );

  // Auto-submit when the timer reaches zero.
  const onExpire = useCallback(() => void submit(true), [submit]);
  const remaining = useCountdown(attempt.expiresAt, attempt.serverNow, onExpire);

  // Warn before leaving the page in the middle of a test.
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!submittedRef.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  function update(questionId: string, optionId: string, multiple: boolean) {
    const current = answersRef.current[questionId] ?? [];
    const nextValue = multiple
      ? current.includes(optionId)
        ? current.filter((id) => id !== optionId)
        : [...current, optionId]
      : [optionId];
    const next = { ...answersRef.current, [questionId]: nextValue };
    answersRef.current = next;
    setAnswers(next);
    scheduleSave();
  }

  function scheduleSave() {
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(async () => {
      if (submittedRef.current) return;
      setSaveState("saving");
      try {
        await apiFetch(`/api/attempts/${attempt.id}`, { method: "PATCH", body: { answers: answersRef.current } });
        setSaveState("saved");
      } catch {
        setSaveState("error");
      }
    }, 1200);
  }

  function confirmSubmit() {
    const unanswered = attempt.questions.length - answeredCount;
    if (unanswered > 0 && !window.confirm(`You have ${unanswered} unanswered question(s). Submit anyway?`)) return;
    void submit(false);
  }

  const minutes = Math.floor(remaining / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);
  const lowTime = remaining < 60_000;

  return (
    <div>
      <div className="sticky top-16 z-30 -mx-4 mb-6 border-b border-neutral-200 bg-white/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-lg sm:border">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-neutral-900">{test.title}</p>
            <p className="text-xs text-neutral-500">
              {answeredCount}/{attempt.questions.length} answered · Attempt {attempt.attemptNumber}
              {saveState === "saving" && " · Saving…"}
              {saveState === "saved" && " · Saved"}
              {saveState === "error" && " · Not saved (check connection)"}
            </p>
          </div>
          <div
            className={cn(
              "flex items-center gap-1.5 rounded-md px-3 py-1.5 font-mono text-lg font-semibold tabular-nums",
              lowTime ? "bg-brand-600 text-white" : "bg-neutral-900 text-white",
            )}
            role="timer"
            aria-live={lowTime ? "assertive" : "off"}
          >
            <Clock className="size-4" aria-hidden />
            {String(minutes).padStart(2, "0")}:{String(seconds).padStart(2, "0")}
          </div>
        </div>
      </div>

      <ol className="space-y-5">
        {attempt.questions.map((q, index) => {
          const multiple = q.type === "multiple";
          const selected = answers[q.id] ?? [];
          return (
            <li key={q.id}>
              <Card className="p-5 sm:p-6">
                <fieldset>
                  <legend className="w-full">
                    <span className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                      Question {index + 1} {multiple && "· Select all that apply"}
                    </span>
                    <span className="mt-1 block whitespace-pre-wrap text-base font-medium text-neutral-900">{q.prompt}</span>
                  </legend>
                  <div className="mt-4 space-y-2">
                    {q.options.map((o) => {
                      const checked = selected.includes(o.id);
                      return (
                        <label
                          key={o.id}
                          className={cn(
                            "flex cursor-pointer items-start gap-3 rounded-md border p-3 text-sm transition-colors",
                            checked ? "border-brand-600 bg-brand-50" : "border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50",
                          )}
                        >
                          <input
                            type={multiple ? "checkbox" : "radio"}
                            name={q.id}
                            value={o.id}
                            checked={checked}
                            onChange={() => update(q.id, o.id, multiple)}
                            disabled={submitting}
                            className="mt-0.5 size-4 accent-brand-600"
                          />
                          <span className="text-neutral-800">{o.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              </Card>
            </li>
          );
        })}
      </ol>

      <div className="mt-8 flex justify-end">
        <Button size="lg" onClick={confirmSubmit} loading={submitting}>
          Submit test
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- result
function ResultView({
  result,
  slug,
  levelNumber,
  nextLevelHref,
  isLastLevel,
  onRetry,
  retrying,
  onBack,
}: TestRunnerProps & { result: AttemptResult; onRetry?: () => void; retrying: boolean; onBack: () => void }) {
  return (
    <div className="space-y-6">
      <Card className="p-6 text-center sm:p-10">
        {result.passed ? (
          <Trophy className="mx-auto size-12 text-brand-600" aria-hidden />
        ) : (
          <RotateCcw className="mx-auto size-12 text-neutral-400" aria-hidden />
        )}
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-neutral-950">
          {result.passed ? `You passed the Level ${levelNumber} test` : "Not passed this time"}
        </h1>
        <p className="mt-2 text-neutral-600">
          You scored <strong className="text-neutral-900">{result.percentage}%</strong> ({result.score}/{result.total}). The pass mark is{" "}
          {result.passPercentage}%.
        </p>

        {!result.passed && (
          <p className="mt-2 text-sm text-neutral-500">
            {result.attemptsLeft > 0
              ? `You have ${result.attemptsLeft} ${result.attemptsLeft === 1 ? "attempt" : "attempts"} left. Review the lessons and try again.`
              : "You have no attempts left. Please contact an admin to reset your attempts."}
          </p>
        )}

        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          {result.passed && result.certificateCode && (
            <ButtonLink href={`/certificates/${result.certificateCode}`} size="lg">
              <Award className="size-5" aria-hidden /> View your certificate
            </ButtonLink>
          )}
          {result.passed && !isLastLevel && nextLevelHref && (
            <ButtonLink href={nextLevelHref} size="lg">
              Start Level {levelNumber + 1}
            </ButtonLink>
          )}
          {onRetry && (
            <Button size="lg" onClick={onRetry} loading={retrying}>
              Try again
            </Button>
          )}
          {!result.passed && (
            <ButtonLink href={`/learn/${slug}`} size="lg" variant="outline">
              Review lessons
            </ButtonLink>
          )}
          <Button size="lg" variant="ghost" onClick={onBack}>
            Test details
          </Button>
        </div>
      </Card>

      <section>
        <h2 className="mb-3 text-lg font-semibold text-neutral-900">Your answers</h2>
        {!result.showAnswers && (
          <Alert tone="info" className="mb-4">
            Correct answers are shown once you pass the test or use all your attempts.
          </Alert>
        )}
        <ol className="space-y-4">
          {result.review.map((item, index) => (
            <li key={item.questionId}>
              <Card className={cn("border-l-4 p-5", item.isCorrect ? "border-l-emerald-500" : "border-l-brand-600")}>
                <div className="flex items-start gap-3">
                  {item.isCorrect ? (
                    <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-500" aria-label="Correct" />
                  ) : (
                    <XCircle className="mt-0.5 size-5 shrink-0 text-brand-600" aria-label="Incorrect" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs uppercase tracking-wider text-neutral-500">Question {index + 1}</p>
                    <p className="mt-1 whitespace-pre-wrap font-medium text-neutral-900">{item.prompt}</p>
                    <ul className="mt-3 space-y-1.5">
                      {item.options.map((o) => {
                        const chosen = item.selectedOptionIds.includes(o.id);
                        return (
                          <li
                            key={o.id}
                            className={cn(
                              "rounded-md border px-3 py-2 text-sm",
                              o.isCorrect ? "border-emerald-300 bg-emerald-50" : chosen ? "border-neutral-300 bg-neutral-50" : "border-neutral-100",
                            )}
                          >
                            {o.label}
                            {chosen && <span className="ml-2 text-xs font-medium text-neutral-500">(your answer)</span>}
                            {o.isCorrect && <span className="ml-2 text-xs font-medium text-emerald-700">(correct answer)</span>}
                          </li>
                        );
                      })}
                    </ul>
                    {item.explanation && (
                      <p className="mt-3 border-t border-neutral-100 pt-3 text-sm text-neutral-600">
                        <span className="font-medium text-neutral-900">Why: </span>
                        {item.explanation}
                      </p>
                    )}
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <p className="text-center text-sm">
        <Link href={`/courses/${slug}`} className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline">
          <ChevronLeft className="size-4" aria-hidden /> Back to course
        </Link>
      </p>
    </div>
  );
}
