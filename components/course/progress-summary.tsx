import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ProgressBar } from "@/components/ui/misc";
import type { CourseState, LevelState } from "@/lib/services/course-state";
import { cn, formatWatchTime, percent, pluralize } from "@/lib/utils";

/** Course-wide progress for the sidebar: completion, real watch time, lessons and levels. */
export function CourseProgressCard({ state, className }: { state: CourseState; className?: string }) {
  const levelsDone = state.levels.filter((l) => l.isCompleted).length;
  return (
    <div className={cn("rounded-lg border border-neutral-200 bg-white p-4", className)}>
      <div className="flex items-baseline justify-between">
        <p className="text-sm font-medium text-neutral-900">Course progress</p>
        <p className="text-2xl font-semibold tabular-nums tracking-tight text-neutral-950">{state.progressPercent}%</p>
      </div>
      <ProgressBar value={state.progressPercent} className="mt-2" tone={state.isCompleted ? "dark" : "brand"} />
      <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-md bg-neutral-50 px-2 py-2">
          <dt className="text-[11px] uppercase tracking-wider text-neutral-500">Watched</dt>
          <dd className="mt-0.5 text-sm font-semibold tabular-nums text-neutral-900">{formatWatchTime(state.watchedSeconds)}</dd>
        </div>
        <div className="rounded-md bg-neutral-50 px-2 py-2">
          <dt className="text-[11px] uppercase tracking-wider text-neutral-500">Lessons</dt>
          <dd className="mt-0.5 text-sm font-semibold tabular-nums text-neutral-900">
            {state.completedLessons}/{state.totalLessons}
          </dd>
        </div>
        <div className="rounded-md bg-neutral-50 px-2 py-2">
          <dt className="text-[11px] uppercase tracking-wider text-neutral-500">Levels</dt>
          <dd className="mt-0.5 text-sm font-semibold tabular-nums text-neutral-900">
            {levelsDone}/{state.levels.length}
          </dd>
        </div>
      </dl>
      {state.totalDurationSeconds > 0 && (
        <p className="mt-3 text-xs text-neutral-500">
          {formatWatchTime(state.watchedSeconds)} of {formatWatchTime(state.totalDurationSeconds)} of video watched
        </p>
      )}
    </div>
  );
}

/** What is left in a level and what comes next, in one sentence. */
export function nextStepFor(level: LevelState, nextLevel: LevelState | undefined): string {
  const remaining = level.lessons.length - level.lessonsCompleted;
  const unlocks = nextLevel ? `Level ${nextLevel.number}` : "your certificate";
  if (level.isCompleted) return nextLevel ? `Level ${level.number} is done. Level ${nextLevel.number} is open.` : `Level ${level.number} is done.`;
  if (remaining > 0) {
    return level.test
      ? `Finish ${pluralize(remaining, "more lesson")} to unlock the Level ${level.number} test.`
      : `Finish ${pluralize(remaining, "more lesson")} to unlock ${unlocks}.`;
  }
  switch (level.testAvailability) {
    case "available":
      return `Take the Level ${level.number} test. Score ${level.test!.passPercentage}% or more to unlock ${unlocks}.`;
    case "in_progress":
      return `Your Level ${level.number} test is still open. Finish it before the timer runs out.`;
    case "no_attempts_left":
      return "You have used every attempt on this test. Ask an admin to reset your attempts.";
    default:
      return `Keep going to unlock ${unlocks}.`;
  }
}

/** Overview of one level: lessons, watch time and the test, with the next step. */
export function LevelOverview({
  slug,
  level,
  nextLevel,
  preview,
}: {
  slug: string;
  level: LevelState;
  nextLevel?: LevelState;
  preview?: boolean;
}) {
  const test = level.test;
  const showTestLink = test && !preview && (level.testAvailability === "available" || level.testAvailability === "in_progress");

  return (
    <section className="rounded-lg border border-neutral-200 bg-white" aria-labelledby={`level-${level.id}-overview`}>
      <div className="flex flex-col gap-1 border-b border-neutral-100 px-5 py-4 sm:flex-row sm:items-baseline sm:justify-between">
        <h2 id={`level-${level.id}-overview`} className="font-semibold tracking-tight text-neutral-950">
          Level {level.number} at a glance
        </h2>
        <p className="text-sm text-neutral-500">{level.title}</p>
      </div>

      <div className="grid divide-y divide-neutral-100 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="px-5 py-4">
          <p className="text-xs uppercase tracking-wider text-neutral-500">Lessons</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-neutral-950">
            {level.lessonsCompleted} <span className="text-sm font-normal text-neutral-500">of {level.lessons.length} done</span>
          </p>
          <ProgressBar value={percent(level.lessonsCompleted, level.lessons.length)} className="mt-2" label="Lessons completed" />
        </div>

        <div className="px-5 py-4">
          <p className="text-xs uppercase tracking-wider text-neutral-500">Watch time</p>
          {level.durationSeconds > 0 ? (
            <>
              <p className="mt-1 text-lg font-semibold tabular-nums text-neutral-950">
                {formatWatchTime(level.watchedSeconds)}{" "}
                <span className="text-sm font-normal text-neutral-500">of {formatWatchTime(level.durationSeconds)}</span>
              </p>
              <ProgressBar value={percent(level.watchedSeconds, level.durationSeconds)} className="mt-2" label="Video watched" />
            </>
          ) : (
            <p className="mt-1 text-sm text-neutral-600">Reading lessons only</p>
          )}
        </div>

        <div className="px-5 py-4">
          <p className="text-xs uppercase tracking-wider text-neutral-500">Level test</p>
          {test ? (
            <>
              <p className="mt-1 text-lg font-semibold text-neutral-950">
                {level.testAvailability === "passed"
                  ? `Passed${test.bestPercentage !== null ? ` · ${test.bestPercentage}%` : ""}`
                  : level.testAvailability === "available" || level.testAvailability === "in_progress"
                    ? "Ready"
                    : level.testAvailability === "no_attempts_left"
                      ? "No attempts left"
                      : "Locked"}
              </p>
              <p className="mt-1 text-xs text-neutral-500">
                {pluralize(test.questionCount, "question")} · pass {test.passPercentage}% · {test.timeLimitMinutes} min ·{" "}
                {pluralize(test.attemptsLeft, "attempt")} left
              </p>
            </>
          ) : (
            <p className="mt-1 text-sm text-neutral-600">No test in this level</p>
          )}
        </div>
      </div>

      {!preview && (
        <div className="flex flex-col gap-3 border-t border-neutral-100 bg-neutral-50 px-5 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="text-neutral-700">{nextStepFor(level, nextLevel)}</p>
          {showTestLink && (
            <Link
              href={`/learn/${slug}/levels/${level.id}/test`}
              className="inline-flex shrink-0 items-center gap-1 font-medium text-brand-700 hover:underline"
            >
              {level.testAvailability === "in_progress" ? "Resume test" : "Go to the test"} <ArrowRight className="size-4" aria-hidden />
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
