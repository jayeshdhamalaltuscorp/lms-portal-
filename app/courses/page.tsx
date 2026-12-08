import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { CourseCard } from "@/components/course/course-card";
import { Input } from "@/components/ui/form";
import { Container, EmptyState, PageHeader } from "@/components/ui/misc";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import type { CourseRow } from "@/lib/types";

export const metadata: Metadata = {
  title: "Courses",
  description: "Browse all free courses.",
};

const PAGE_SIZE = 12;

export default async function CoursesPage({
  searchParams,
}: PageProps<"/courses">) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const category =
    typeof params.category === "string" ? params.category.slice(0, 50) : "";
  const page = Math.max(1, Number(params.page) || 1);

  const supabase = await createClient();

  let query = supabase
    .from("courses")
    .select(
      "slug, title, short_description, category, difficulty, thumbnail_path, levels(count)",
      { count: "exact" },
    )
    .eq("is_published", true)
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) {
    // Escape characters that have meaning in PostgREST filters / LIKE patterns.
    const safe = q.replace(/[%_,()\\]/g, " ");
    query = query.or(`title.ilike.%${safe}%,short_description.ilike.%${safe}%`);
  }
  if (category) query = query.eq("category", category);

  const [{ data, count }, { data: categoryRows }] = await Promise.all([
    query,
    supabase
      .from("courses")
      .select("category")
      .eq("is_published", true)
      .limit(1000),
  ]);

  const courses = (data ?? []) as Array<
    Pick<
      CourseRow,
      | "slug"
      | "title"
      | "short_description"
      | "category"
      | "difficulty"
      | "thumbnail_path"
    > & {
      levels: Array<{ count: number }>;
    }
  >;
  const categories = [
    ...new Set(
      ((categoryRows ?? []) as Array<{ category: string }>).map(
        (r) => r.category,
      ),
    ),
  ].sort();
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));

  const hrefFor = (overrides: Record<string, string | number | undefined>) => {
    const sp = new URLSearchParams();
    const merged = { q, category, page: 1, ...overrides };
    for (const [k, v] of Object.entries(merged))
      if (v && !(k === "page" && v === 1)) sp.set(k, String(v));
    const s = sp.toString();
    return s ? `/courses?${s}` : "/courses";
  };

  return (
    <Container className="py-10">
      <PageHeader
        title="Courses"
        eyebrow={
          count
            ? `${count} ${count === 1 ? "course" : "courses"}, all free`
            : undefined
        }
        description="Each course is split into levels. Enroll, start with Level 1, and unlock the next level by passing its test."
      />

      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <form
          action="/courses"
          className="relative w-full lg:max-w-sm"
          role="search"
        >
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-neutral-400"
            aria-hidden
          />
          <Input
            name="q"
            defaultValue={q}
            placeholder="Search courses…"
            className="pl-9"
            aria-label="Search courses"
          />
          {category && <input type="hidden" name="category" value={category} />}
        </form>
        {categories.length > 1 && (
          <nav className="flex flex-wrap gap-2" aria-label="Categories">
            {["", ...categories].map((c) => (
              <Link
                key={c || "all"}
                href={hrefFor({ category: c || undefined })}
                className={cn(
                  "rounded-md border px-3 py-1.5 text-sm font-medium transition-colors",
                  category === c
                    ? "border-neutral-900 bg-neutral-900 text-white"
                    : "border-neutral-300 bg-white text-neutral-700 hover:border-neutral-400",
                )}
              >
                {c || "All"}
              </Link>
            ))}
          </nav>
        )}
      </div>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div>
          {courses.length === 0 ? (
            <EmptyState
              title={
                q || category
                  ? "No courses match your search"
                  : "No courses yet"
              }
              description={
                q || category
                  ? "Try a different search term or category."
                  : "New courses are being prepared."
              }
            />
          ) : (
            <div
              className={cn(
                "grid gap-6",
                courses.length > 2 && "sm:grid-cols-2",
              )}
            >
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
          {totalPages > 1 && (
            <Pagination page={page} totalPages={totalPages} hrefFor={hrefFor} />
          )}
        </div>

        <aside className="h-fit rounded-lg border border-neutral-200 bg-neutral-50 p-5 lg:sticky lg:top-24">
          <h2 className="font-semibold tracking-tight text-neutral-950">
            How a course works
          </h2>
          <ol className="mt-4 space-y-4">
            {rules.map((rule, i) => (
              <li key={rule.title} className="flex gap-3">
                <span className="font-mono text-xs leading-6 text-brand-700">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div>
                  <p className="text-sm font-medium text-neutral-900">
                    {rule.title}
                  </p>
                  <p className="mt-0.5 text-sm leading-relaxed text-neutral-600">
                    {rule.text}
                  </p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-5 border-t border-neutral-200 pt-4 text-xs leading-relaxed text-neutral-500">
            Each test shows its pass mark and number of attempts on the course
            page before you start.
          </p>
        </aside>
      </div>
    </Container>
  );
}

const rules = [
  {
    title: "Enroll for free",
    text: "Your progress is saved from the first lesson.",
  },
  {
    title: "Watch the lessons",
    text: "Only the minutes you actually watch count toward your time.",
  },
  {
    title: "Pass the level test",
    text: "It opens once every lesson in the level is complete.",
  },
  {
    title: "Unlock the next level",
    text: "Finish the last level to earn a certificate.",
  },
];

function Pagination({
  page,
  totalPages,
  hrefFor,
}: {
  page: number;
  totalPages: number;
  hrefFor: (o: Record<string, string | number | undefined>) => string;
}) {
  return (
    <nav
      className="mt-10 flex items-center justify-center gap-2"
      aria-label="Pagination"
    >
      {page > 1 && (
        <Link
          href={hrefFor({ page: page - 1 })}
          className="inline-flex items-center gap-1 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm hover:border-neutral-400"
        >
          <ChevronLeft className="size-4" aria-hidden /> Previous
        </Link>
      )}
      <span className="px-3 text-sm text-neutral-600">
        Page {page} of {totalPages}
      </span>
      {page < totalPages && (
        <Link
          href={hrefFor({ page: page + 1 })}
          className="inline-flex items-center gap-1 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm hover:border-neutral-400"
        >
          Next <ChevronRight className="size-4" aria-hidden />
        </Link>
      )}
    </nav>
  );
}
