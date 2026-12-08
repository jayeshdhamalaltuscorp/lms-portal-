import { CheckCircle2, Lock, PlayCircle } from "lucide-react";
import { CourseCard } from "@/components/course/course-card";
import { ButtonLink } from "@/components/ui/button";
import { Container, ProgressBar } from "@/components/ui/misc";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatTotalTime, pluralize } from "@/lib/utils";
import type { CourseRow } from "@/lib/types";

const steps = [
  { title: "Watch the lessons", text: "A level is a short set of lessons. Watch them in any order. Only time you actually watch is counted." },
  { title: "Take the level test", text: "Once every lesson is done, the test opens. It is timed and saves your answers as you go." },
  { title: "Unlock the next level", text: "Pass the test and the next level opens. Not there yet? Review the lessons and try again." },
  { title: "Earn the certificate", text: "Finish the last level to get a certificate with a code anyone can check." },
];

export default async function HomePage() {
  const [user, supabase] = await Promise.all([getCurrentUser(), createClient()]);

  // Row Level Security only returns published content here.
  const [{ data, count: courseCount }, { count: levelCount }, { data: lessonRows, count: lessonCount }] = await Promise.all([
    supabase
      .from("courses")
      .select("slug, title, short_description, category, difficulty, thumbnail_path, levels(count)", { count: "exact" })
      .eq("is_published", true)
      .order("created_at", { ascending: false })
      .limit(6),
    supabase.from("levels").select("id", { count: "exact", head: true }),
    supabase.from("lessons").select("duration_seconds", { count: "exact" }).limit(10000),
  ]);

  const courses = (data ?? []) as Array<
    Pick<CourseRow, "slug" | "title" | "short_description" | "category" | "difficulty" | "thumbnail_path"> & {
      levels: Array<{ count: number }>;
    }
  >;
  const videoSeconds = ((lessonRows ?? []) as Array<{ duration_seconds: number }>).reduce((s, l) => s + l.duration_seconds, 0);

  return (
    <>
      <section className="border-b border-neutral-200">
        <Container className="grid items-center gap-12 py-16 lg:grid-cols-2 lg:py-24">
          <div>
            <p className="text-sm font-medium text-brand-700">Free courses, one level at a time</p>
            <h1 className="mt-4 max-w-xl text-4xl font-semibold leading-[1.1] tracking-tight text-neutral-950 sm:text-5xl lg:text-6xl">
              Learn in levels. Move on when you&apos;re ready.
            </h1>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-neutral-600">
              Every course is split into levels. Watch the lessons, pass the level test, and the next level opens. Your watch
              time, scores and certificates are tracked for you.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <ButtonLink href="/courses" size="lg">
                Browse courses
              </ButtonLink>
              {user ? (
                <ButtonLink href="/dashboard" size="lg" variant="outline">
                  Continue learning
                </ButtonLink>
              ) : (
                <ButtonLink href="/signup" size="lg" variant="outline">
                  Create a free account
                </ButtonLink>
              )}
            </div>

            <dl className="mt-12 grid max-w-md grid-cols-3 gap-6 border-t border-neutral-200 pt-6">
              <div>
                <dt className="text-xs uppercase tracking-wider text-neutral-500">Courses</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums text-neutral-950">{courseCount ?? 0}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-neutral-500">Levels</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums text-neutral-950">{levelCount ?? 0}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-neutral-500">{videoSeconds > 0 ? "Video" : "Lessons"}</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums text-neutral-950">
                  {videoSeconds > 0 ? formatTotalTime(videoSeconds) : (lessonCount ?? 0)}
                </dd>
              </div>
            </dl>
          </div>

          <LevelPathPreview />
        </Container>
      </section>

      <section className="bg-neutral-50">
        <Container className="py-16 lg:py-20">
          <h2 className="max-w-xl text-2xl font-semibold tracking-tight text-neutral-950 sm:text-3xl">How a course works</h2>
          <ol className="mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((step, i) => (
              <li key={step.title} className="border-t-2 border-neutral-900 pt-5 first:border-brand-600">
                <span className="font-mono text-sm text-neutral-500">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="mt-2 font-semibold text-neutral-950">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-neutral-600">{step.text}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <section>
        <Container className="py-16 lg:py-20">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-neutral-950 sm:text-3xl">Latest courses</h2>
              <p className="mt-2 text-neutral-600">All free. Start with Level 1.</p>
            </div>
            {courses.length > 0 && (
              <ButtonLink href="/courses" variant="outline">
                {courseCount && courseCount > courses.length ? `See all ${pluralize(courseCount, "course")}` : "Browse courses"}
              </ButtonLink>
            )}
          </div>
          {courses.length === 0 ? (
            <p className="mt-8 rounded-lg border border-dashed border-neutral-300 p-10 text-center text-neutral-500">
              The first courses are being prepared.
            </p>
          ) : (
            <div className={courses.length > 2 ? "mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3" : "mt-8 grid gap-6"}>
              {courses.map((c) => (
                <CourseCard
                  key={c.slug}
                  wide={courses.length <= 2}
                  course={{
                    slug: c.slug,
                    title: c.title,
                    shortDescription: c.short_description,
                    category: c.category,
                    difficulty: c.difficulty,
                    thumbnailPath: c.thumbnail_path,
                    levelCount: c.levels?.[0]?.count ?? 0,
                  }}
                />
              ))}
            </div>
          )}
        </Container>
      </section>

      {!user && (
        <section className="bg-neutral-950 text-white">
          <Container className="flex flex-col items-start justify-between gap-6 py-14 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">Start with Level 1 today.</h2>
              <p className="mt-2 text-neutral-400">Create an account, enroll in a course, and your progress is saved from the first minute.</p>
            </div>
            <ButtonLink href="/signup" size="lg" className="shrink-0">
              Create a free account
            </ButtonLink>
          </Container>
        </section>
      )}
    </>
  );
}

/** A picture of the level path, drawn with the same pieces the course pages use. */
function LevelPathPreview() {
  return (
    <div aria-hidden className="relative mx-auto w-full max-w-md lg:max-w-none">
      <div className="absolute -inset-4 -z-10 rounded-2xl bg-brand-50 sm:-inset-6" />
      <div className="space-y-3">
        <div className="rounded-lg border border-neutral-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider text-neutral-500">Level 1</p>
              <p className="font-semibold text-neutral-950">Foundations</p>
            </div>
            <span className="rounded bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">Passed · 85%</span>
          </div>
          <div className="mt-3 space-y-1.5 text-sm text-neutral-600">
            <p className="flex items-center gap-2"><CheckCircle2 className="size-4 text-emerald-600" /> Getting set up</p>
            <p className="flex items-center gap-2"><CheckCircle2 className="size-4 text-emerald-600" /> Core ideas</p>
          </div>
        </div>

        <div className="rounded-lg border border-neutral-200 border-l-4 border-l-brand-600 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider text-neutral-500">Level 2</p>
              <p className="font-semibold text-neutral-950">Putting it together</p>
            </div>
            <span className="rounded bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">In progress</span>
          </div>
          <div className="mt-3 space-y-1.5 text-sm text-neutral-600">
            <p className="flex items-center gap-2"><CheckCircle2 className="size-4 text-emerald-600" /> Working with data</p>
            <p className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2"><PlayCircle className="size-4 text-brand-600" /> Small project</span>
              <span className="tabular-nums text-xs text-neutral-500">6:40 / 12:00</span>
            </p>
          </div>
          <div className="mt-4 flex items-center gap-3 text-xs text-neutral-500">
            <ProgressBar value={62} label="Watched" />
            <span className="shrink-0 tabular-nums">18m of 29m watched</span>
          </div>
        </div>

        <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider text-neutral-400">Level 3</p>
              <p className="font-semibold text-neutral-500">Going further</p>
            </div>
            <span className="inline-flex items-center gap-1 rounded bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-600">
              <Lock className="size-3" /> Opens after the Level 2 test
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
