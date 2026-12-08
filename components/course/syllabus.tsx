import Link from "next/link";
import { CheckCircle2, Circle, ClipboardCheck, FileText, Lock, PlayCircle, Trophy } from "lucide-react";
import { Badge } from "@/components/ui/misc";
import type { LessonState, LevelState } from "@/lib/services/course-state";
import { cn, formatDuration, formatWatchTime, pluralize } from "@/lib/utils";

interface SyllabusProps {
  slug: string;
  levels: LevelState[];
  /** Links are active only for users who can open lessons. */
  canNavigate: boolean;
  currentLessonId?: string;
  currentTestLevelId?: string;
  compact?: boolean;
}

export function levelStatusBadge(level: LevelState, canNavigate: boolean) {
  if (level.isCompleted) return <Badge tone="green">Completed</Badge>;
  if (!canNavigate) return null;
  if (!level.isUnlocked) return <Badge tone="neutral"><Lock className="size-3" aria-hidden /> Locked</Badge>;
  return <Badge tone="brand">In progress</Badge>;
}

/** "12m 30s of 40m watched" for a level, or the lesson count when there is no video. */
function levelMeta(level: LevelState, canNavigate: boolean) {
  const parts = [pluralize(level.lessons.length, "lesson")];
  if (level.durationSeconds > 0) {
    parts.push(
      canNavigate
        ? `${formatWatchTime(level.watchedSeconds)} of ${formatWatchTime(level.durationSeconds)} watched`
        : `${formatWatchTime(level.durationSeconds)} of video`,
    );
  }
  if (level.test) parts.push("test");
  return parts.join(" · ");
}

function lessonTime(lesson: LessonState, canNavigate: boolean) {
  if (!lesson.hasVideo || lesson.durationSeconds <= 0) return null;
  if (canNavigate && !lesson.completed && lesson.watchedSeconds > 0) {
    return `${formatDuration(lesson.watchedSeconds)} / ${formatDuration(lesson.durationSeconds)}`;
  }
  return formatDuration(lesson.durationSeconds);
}

export function Syllabus({ slug, levels, canNavigate, currentLessonId, currentTestLevelId, compact }: SyllabusProps) {
  if (levels.length === 0) {
    return <p className="text-sm text-neutral-500">The syllabus is being prepared.</p>;
  }

  return (
    <ol className={cn("space-y-4", compact && "space-y-3")}>
      {levels.map((level) => {
        const locked = canNavigate && !level.isUnlocked;
        return (
          <li key={level.id} className={cn("overflow-hidden rounded-lg border border-neutral-200 bg-white", locked && "bg-neutral-50")}>
            <div className={cn("flex items-start justify-between gap-3 border-b border-neutral-100", compact ? "px-3 py-3" : "px-5 py-4")}>
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">Level {level.number}</p>
                <h3 className={cn("mt-0.5 font-semibold tracking-tight text-neutral-950", compact ? "text-sm" : "text-base")}>
                  {level.title}
                </h3>
                {!compact && level.description && <p className="mt-1 text-sm text-neutral-600">{level.description}</p>}
                <p className={cn("text-xs text-neutral-500", compact ? "mt-0.5" : "mt-1.5")}>{levelMeta(level, canNavigate)}</p>
              </div>
              <div className="shrink-0">{levelStatusBadge(level, canNavigate)}</div>
            </div>

            <ul className="divide-y divide-neutral-100">
              {level.lessons.map((lesson) => {
                const active = lesson.id === currentLessonId;
                const time = lessonTime(lesson, canNavigate);
                const content = (
                  <>
                    <span className="shrink-0">
                      {canNavigate && lesson.completed ? (
                        <CheckCircle2 className="size-4 text-emerald-600" aria-label="Completed" />
                      ) : locked ? (
                        <Lock className="size-4 text-neutral-400" aria-label="Locked" />
                      ) : lesson.hasVideo ? (
                        <PlayCircle className={cn("size-4", active ? "text-brand-600" : "text-neutral-400")} aria-hidden />
                      ) : (
                        <FileText className={cn("size-4", active ? "text-brand-600" : "text-neutral-400")} aria-hidden />
                      )}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{lesson.title}</span>
                    {time && <span className="shrink-0 text-xs tabular-nums text-neutral-500">{time}</span>}
                  </>
                );
                const rowClass = cn(
                  "flex items-center gap-3 border-l-2 text-sm",
                  compact ? "px-3 py-2.5" : "px-5 py-3",
                  active ? "border-l-brand-600 bg-brand-50/70 font-medium text-neutral-950" : "border-l-transparent text-neutral-700",
                );
                return (
                  <li key={lesson.id}>
                    {canNavigate && level.isUnlocked ? (
                      <Link
                        href={`/learn/${slug}/lessons/${lesson.id}`}
                        className={cn(rowClass, !active && "hover:bg-neutral-50")}
                        aria-current={active ? "page" : undefined}
                      >
                        {content}
                      </Link>
                    ) : (
                      <div className={rowClass}>{content}</div>
                    )}
                  </li>
                );
              })}

              {level.test && (
                <li>
                  <TestRow
                    slug={slug}
                    level={level}
                    canNavigate={canNavigate}
                    active={currentTestLevelId === level.id}
                    compact={compact}
                  />
                </li>
              )}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}

function TestRow({ slug, level, canNavigate, active, compact }: { slug: string; level: LevelState; canNavigate: boolean; active: boolean; compact?: boolean }) {
  const test = level.test!;
  const status = level.testAvailability;
  const label =
    status === "passed"
      ? test.bestPercentage !== null
        ? `Passed · ${test.bestPercentage}%`
        : "Passed"
      : status === "available"
        ? `${pluralize(test.attemptsLeft, "attempt")} left`
        : status === "in_progress"
          ? "In progress"
          : status === "no_attempts_left"
            ? "No attempts left"
            : status === "lessons_incomplete"
              ? `${level.lessons.length - level.lessonsCompleted} lesson${level.lessons.length - level.lessonsCompleted === 1 ? "" : "s"} to go`
              : "Locked";

  const icon =
    status === "passed" ? (
      <Trophy className="size-4 text-emerald-600" aria-hidden />
    ) : status === "available" || status === "in_progress" ? (
      <ClipboardCheck className="size-4 text-brand-600" aria-hidden />
    ) : (
      <Circle className="size-4 text-neutral-300" aria-hidden />
    );

  const inner = (
    <>
      {icon}
      <span className="min-w-0 flex-1 truncate font-medium">{test.title}</span>
      {canNavigate && <span className="shrink-0 text-xs text-neutral-500">{label}</span>}
    </>
  );
  const cls = cn(
    "flex items-center gap-3 border-l-2 bg-neutral-50 text-sm",
    compact ? "px-3 py-2.5" : "px-5 py-3",
    active ? "border-l-brand-600 bg-brand-50/70 text-neutral-950" : "border-l-transparent text-neutral-800",
  );

  return canNavigate && level.isUnlocked ? (
    <Link href={`/learn/${slug}/levels/${level.id}/test`} className={cn(cls, "hover:bg-neutral-100")}>
      {inner}
    </Link>
  ) : (
    <div className={cls}>{inner}</div>
  );
}
