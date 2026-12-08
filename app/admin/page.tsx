import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { Badge, PageHeader, SectionTitle, StatCard } from "@/components/ui/misc";
import { requireAdmin } from "@/lib/auth";
import { checkReadiness } from "@/lib/readiness";
import { toReadinessLevel } from "@/lib/services/course-content";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDate, formatWatchTime } from "@/lib/utils";

interface Stats {
  total_students: number;
  new_students_7d: number;
  total_courses: number;
  published_courses: number;
  total_enrollments: number;
  completed_courses: number;
  tests_taken: number;
  tests_passed: number;
  certificates: number;
  active_learners_7d: number;
  watched_seconds: number;
}

export default async function AdminOverviewPage() {
  await requireAdmin();
  const db = createAdminClient();
  const [statsRes, usersRes, attemptsRes, draftsRes] = await Promise.all([
    db.rpc("admin_stats"),
    db.from("profiles").select("id, full_name, email, created_at").order("created_at", { ascending: false }).limit(6),
    db
      .from("test_attempts")
      .select("id, user_id, percentage, passed, submitted_at, profiles(full_name, email), tests(title)")
      .not("submitted_at", "is", null)
      .order("submitted_at", { ascending: false })
      .limit(6),
    db
      .from("courses")
      .select(
        "id, title, short_description, thumbnail_path, levels(id, title, position, lessons(id, title, video_path, content), tests(id, question_count, questions_per_attempt))",
      )
      .eq("is_published", false)
      .order("updated_at", { ascending: false })
      .limit(8),
  ]);

  const s = (statsRes.data ?? {}) as Partial<Stats>;
  const passRate = s.tests_taken ? Math.round(((s.tests_passed ?? 0) / s.tests_taken) * 100) : 0;
  const users = (usersRes.data ?? []) as Array<{ id: string; full_name: string; email: string; created_at: string }>;
  const attempts = (attemptsRes.data ?? []) as unknown as Array<{
    id: string;
    user_id: string;
    percentage: number;
    passed: boolean;
    submitted_at: string;
    profiles: { full_name: string; email: string } | null;
    tests: { title: string } | null;
  }>;

  // Draft courses and what still blocks publishing them.
  const drafts = ((draftsRes.data ?? []) as unknown as Array<{
    id: string;
    title: string;
    short_description: string;
    thumbnail_path: string | null;
    levels: Parameters<typeof toReadinessLevel>[0][];
  }>).map((c) => ({
    id: c.id,
    title: c.title,
    readiness: checkReadiness(
      { shortDescription: c.short_description, hasThumbnail: Boolean(c.thumbnail_path) },
      [...c.levels].sort((a, b) => a.position - b.position).map(toReadinessLevel),
    ),
  }));

  return (
    <>
      <PageHeader
        title="Overview"
        description="Students, courses and results across the platform."
        actions={<ButtonLink href="/admin/courses/new">New course</ButtonLink>}
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard accent label="Students" value={s.total_students ?? 0} hint={`${s.new_students_7d ?? 0} joined this week`} />
        <StatCard label="Active learners" value={s.active_learners_7d ?? 0} hint="Watched or read in the last 7 days" />
        <StatCard label="Total watch time" value={formatWatchTime(s.watched_seconds ?? 0)} hint="Unique video time watched by students" />
        <StatCard label="Enrollments" value={s.total_enrollments ?? 0} hint={`${s.completed_courses ?? 0} courses completed`} />
        <StatCard label="Courses" value={s.total_courses ?? 0} hint={`${s.published_courses ?? 0} published`} />
        <StatCard label="Tests taken" value={s.tests_taken ?? 0} hint={s.tests_taken ? `${passRate}% passed` : "None yet"} />
        <StatCard label="Certificates" value={s.certificates ?? 0} hint="Issued on course completion" />
        <StatCard
          label="Drafts"
          value={(s.total_courses ?? 0) - (s.published_courses ?? 0)}
          hint={drafts.filter((d) => d.readiness.errors.length === 0).length + " ready to publish"}
        />
      </div>

      {drafts.length > 0 && (
        <section className="mt-10">
          <SectionTitle
            action={
              <Link href="/admin/courses" className="text-sm font-medium text-brand-700 hover:underline">
                All courses
              </Link>
            }
          >
            Drafts
          </SectionTitle>
          <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200">
            {drafts.map((d) => (
              <li key={d.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <Link href={`/admin/courses/${d.id}`} className="font-medium text-neutral-900 hover:text-brand-700">
                    {d.title}
                  </Link>
                  <p className="truncate text-sm text-neutral-500">
                    {d.readiness.errors[0] ?? "Everything required is in place."}
                  </p>
                </div>
                {d.readiness.errors.length ? (
                  <Badge tone="amber">{d.readiness.errors.length} to fix before publishing</Badge>
                ) : (
                  <Badge tone="green">Ready to publish</Badge>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-10 grid gap-6 xl:grid-cols-2">
        <section className="rounded-lg border border-neutral-200 p-6">
          <SectionTitle
            action={
              <Link href="/admin/users" className="text-sm font-medium text-brand-700 hover:underline">
                All users
              </Link>
            }
          >
            Newest users
          </SectionTitle>
          <ul className="divide-y divide-neutral-100">
            {users.map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <Link href={`/admin/users/${u.id}`} className="min-w-0 hover:underline">
                  <p className="truncate font-medium text-neutral-900">{u.full_name || u.email.split("@")[0]}</p>
                  <p className="truncate text-xs text-neutral-500">{u.email}</p>
                </Link>
                <span className="shrink-0 text-xs text-neutral-500">{formatDate(u.created_at)}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-lg border border-neutral-200 p-6">
          <SectionTitle>Latest test results</SectionTitle>
          {attempts.length === 0 ? (
            <p className="text-sm text-neutral-500">No tests taken yet.</p>
          ) : (
            <ul className="divide-y divide-neutral-100">
              {attempts.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <Link href={`/admin/users/${a.user_id}`} className="min-w-0 hover:underline">
                    <p className="truncate font-medium text-neutral-900">{a.profiles?.full_name || a.profiles?.email}</p>
                    <p className="truncate text-xs text-neutral-500">
                      {a.tests?.title} · {formatDate(a.submitted_at)}
                    </p>
                  </Link>
                  <Badge tone={a.passed ? "green" : "red"}>
                    {a.passed ? "Passed" : "Not passed"} · {Number(a.percentage)}%
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
