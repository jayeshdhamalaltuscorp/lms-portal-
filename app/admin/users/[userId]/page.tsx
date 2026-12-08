// SSR: runs on the server. It checks the user, loads data and renders HTML; the interactive parts are in the client (.tsx) file next to it.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { ResetAttemptsButton, UserActions } from "./user";
import { Badge, Card, EmptyState, PageHeader, ProgressBar, StatCard } from "@/components/ui/misc";
import { requireAdmin, type SessionUser } from "@/lib/auth";
import { COURSE_COLUMNS, getCourseState } from "@/lib/services/course-state";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDate, formatWatchTime } from "@/lib/utils";
import type { CourseRow, ProfileRow } from "@/lib/types";

export const metadata: Metadata = { title: "User" };

export default async function AdminUserPage({ params }: PageProps<"/admin/users/[userId]">) {
  const admin = await requireAdmin();
  const { userId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(userId)) notFound();

  const db = createAdminClient();
  const { data: profileData } = await db.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (!profileData) notFound();
  const profile = profileData as ProfileRow;

  const { data: enrollmentRows } = await db
    .from("enrollments")
    .select(`enrolled_at, completed_at, courses(${COURSE_COLUMNS})`)
    .eq("user_id", userId)
    .order("enrolled_at", { ascending: false });

  const asUser: SessionUser = {
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    avatarUrl: profile.avatar_url,
    role: "student", // evaluate unlocks as the student sees them
    isSuspended: profile.is_suspended,
  };

  const enrollments = ((enrollmentRows ?? []) as unknown as Array<{ enrolled_at: string; completed_at: string | null; courses: CourseRow | null }>).filter(
    (e) => e.courses,
  );
  const states = await Promise.all(enrollments.map((e) => getCourseState(db, e.courses!, asUser)));

  return (
    <>
      <Link href="/admin/users" className="mb-4 inline-flex items-center gap-1 text-sm text-neutral-500 hover:text-neutral-900">
        <ChevronLeft className="size-4" aria-hidden /> All users
      </Link>
      <PageHeader
        title={profile.full_name || profile.email}
        description={
          <span className="flex flex-wrap items-center gap-2 text-sm">
            {profile.email} · joined {formatDate(profile.created_at)}
            <Badge tone={profile.role === "admin" ? "brand" : "neutral"} className="capitalize">
              {profile.role}
            </Badge>
            {profile.is_suspended && <Badge tone="red">Suspended</Badge>}
          </span>
        }
      />

      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          accent
          label="Time watched"
          value={formatWatchTime(states.reduce((sum, st) => sum + st.watchedSeconds, 0))}
          hint={`of ${formatWatchTime(states.reduce((sum, st) => sum + st.totalDurationSeconds, 0))} in enrolled courses`}
        />
        <StatCard
          label="Lessons completed"
          value={states.reduce((sum, st) => sum + st.completedLessons, 0)}
          hint={`of ${states.reduce((sum, st) => sum + st.totalLessons, 0)}`}
        />
        <StatCard
          label="Levels completed"
          value={states.reduce((sum, st) => sum + st.levels.filter((l) => l.isCompleted).length, 0)}
          hint={`of ${states.reduce((sum, st) => sum + st.levels.length, 0)}`}
        />
        <StatCard label="Courses completed" value={enrollments.filter((e) => e.completed_at).length} hint={`of ${enrollments.length} enrolled`} />
      </div>

      <Card className="mb-8 p-5">
        <h2 className="mb-4 font-semibold tracking-tight text-neutral-950">Account</h2>
        <UserActions userId={profile.id} role={profile.role} isSuspended={profile.is_suspended} isSelf={profile.id === admin.id} />
      </Card>

      <h2 className="mb-4 text-lg font-semibold tracking-tight text-neutral-950">Courses ({enrollments.length})</h2>
      {enrollments.length === 0 ? (
        <EmptyState title="Not enrolled in any course" />
      ) : (
        <div className="space-y-6">
          {states.map((state, i) => (
            <Card key={state.course.id} className="overflow-hidden">
              <div className="flex flex-col gap-3 border-b border-neutral-200 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <Link href={`/admin/courses/${state.course.id}`} className="font-semibold text-neutral-900 hover:text-brand-700">
                    {state.course.title}
                  </Link>
                  <p className="text-xs text-neutral-500">
                    Enrolled {formatDate(enrollments[i].enrolled_at)}
                    {enrollments[i].completed_at && ` · Completed ${formatDate(enrollments[i].completed_at!)}`}
                  </p>
                </div>
                <div className="w-full sm:w-56">
                  <div className="mb-1 flex justify-between text-xs text-neutral-600">
                    <span>{state.progressPercent}% complete</span>
                    {state.totalDurationSeconds > 0 && (
                      <span className="tabular-nums">
                        {formatWatchTime(state.watchedSeconds)} / {formatWatchTime(state.totalDurationSeconds)} watched
                      </span>
                    )}
                  </div>
                  <ProgressBar value={state.progressPercent} />
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
                    <tr>
                      <th scope="col" className="px-5 py-2 font-medium">Level</th>
                      <th scope="col" className="px-5 py-2 font-medium">Lessons</th>
                      <th scope="col" className="px-5 py-2 font-medium">Watched</th>
                      <th scope="col" className="px-5 py-2 font-medium">Test</th>
                      <th scope="col" className="px-5 py-2 font-medium"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {state.levels.map((level) => (
                      <tr key={level.id}>
                        <td className="px-5 py-3">
                          <p className="font-medium text-neutral-900">
                            {level.number}. {level.title}
                          </p>
                          <p className="text-xs text-neutral-500">
                            {level.isCompleted ? "Completed" : level.isUnlocked ? "Unlocked" : "Locked"}
                          </p>
                        </td>
                        <td className="px-5 py-3 tabular-nums">
                          {level.lessonsCompleted}/{level.lessons.length}
                        </td>
                        <td className="px-5 py-3 tabular-nums text-neutral-700">
                          {level.durationSeconds > 0
                            ? `${formatWatchTime(level.watchedSeconds)} of ${formatWatchTime(level.durationSeconds)}`
                            : "Reading only"}
                        </td>
                        <td className="px-5 py-3">
                          {level.test ? (
                            <span className="flex flex-wrap items-center gap-2">
                              {level.test.passed ? (
                                <Badge tone="green">Passed</Badge>
                              ) : level.test.attemptsLeft === 0 ? (
                                <Badge tone="red">Out of attempts</Badge>
                              ) : null}
                              <span className="text-xs text-neutral-600">
                                {level.test.attemptsUsed}/{level.test.maxAttempts} attempts
                                {level.test.bestPercentage !== null && ` · best ${level.test.bestPercentage}%`}
                              </span>
                            </span>
                          ) : (
                            <span className="text-xs text-neutral-400">No test</span>
                          )}
                        </td>
                        <td className="px-5 py-3 text-right">
                          {level.test && level.test.attemptsUsed > 0 && (
                            <ResetAttemptsButton userId={profile.id} testId={level.test.id} />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
