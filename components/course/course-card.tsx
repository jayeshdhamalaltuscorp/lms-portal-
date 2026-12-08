import Image from "next/image";
import Link from "next/link";
import { LogoMark } from "@/components/layout/logo";
import { ProgressBar } from "@/components/ui/misc";
import { cn, formatWatchTime, pluralize, thumbnailUrl } from "@/lib/utils";
import type { CourseDifficulty } from "@/lib/types";

export interface CourseCardData {
  slug: string;
  title: string;
  shortDescription: string;
  category: string;
  difficulty: CourseDifficulty;
  thumbnailPath: string | null;
  levelCount?: number;
  progressPercent?: number;
  isCompleted?: boolean;
  /** Seconds of video watched / total, for enrolled students. */
  watchedSeconds?: number;
  durationSeconds?: number;
  href?: string;
  cta?: string;
}

const difficultyLabel: Record<CourseDifficulty, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};

/** Cover image, or a typographic cover when none was uploaded. */
export function CourseThumbnail({ path, title, className }: { path: string | null; title: string; className?: string }) {
  const url = thumbnailUrl(path);
  return (
    <div className={cn("relative aspect-video overflow-hidden bg-neutral-900", className)}>
      {url ? (
        <Image src={url} alt="" fill sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw" className="object-cover" />
      ) : (
        <div className="flex h-full flex-col justify-between p-5">
          <LogoMark className="size-5" />
          <span className="line-clamp-3 text-xl font-semibold leading-snug tracking-tight text-white">{title}</span>
        </div>
      )}
    </div>
  );
}

/** `wide` lays the cover beside the text, for lists with only one or two courses. */
export function CourseCard({ course, wide = false }: { course: CourseCardData; wide?: boolean }) {
  const enrolled = course.progressPercent !== undefined;
  return (
    <Link
      href={course.href ?? `/courses/${course.slug}`}
      className={cn(
        "group flex flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white transition-colors hover:border-neutral-400 focus-visible:outline-2 focus-visible:outline-brand-600",
        wide && "md:flex-row",
      )}
    >
      <CourseThumbnail path={course.thumbnailPath} title={course.title} className={cn(wide && "md:w-2/5 md:shrink-0")} />
      <div className={cn("flex flex-1 flex-col p-5", wide && "md:p-6")}>
        <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">
          {course.category} · {difficultyLabel[course.difficulty]}
        </p>
        <h3 className="mt-2 text-lg font-semibold leading-snug tracking-tight text-neutral-950 group-hover:text-brand-700">
          {course.title}
        </h3>
        {course.shortDescription && <p className="mt-1.5 line-clamp-2 text-sm text-neutral-600">{course.shortDescription}</p>}

        <div className="mt-auto pt-5">
          {enrolled ? (
            <>
              <div className="mb-2 flex items-baseline justify-between text-xs">
                <span className="font-medium text-neutral-800">
                  {course.isCompleted ? "Completed" : `${course.progressPercent}% complete`}
                </span>
                {course.durationSeconds ? (
                  <span className="tabular-nums text-neutral-500">
                    {formatWatchTime(course.watchedSeconds ?? 0)} of {formatWatchTime(course.durationSeconds)} watched
                  </span>
                ) : null}
              </div>
              <ProgressBar value={course.progressPercent ?? 0} tone={course.isCompleted ? "dark" : "brand"} />
              {course.cta && (
                <p className="mt-4 text-sm font-medium text-brand-700 group-hover:underline">{course.cta}</p>
              )}
            </>
          ) : (
            <div className="flex items-center justify-between border-t border-neutral-100 pt-4 text-sm">
              <span className="text-neutral-600">
                {course.levelCount !== undefined ? pluralize(course.levelCount, "level") : "Course"}
              </span>
              <span className="font-medium text-neutral-900">Free</span>
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}
