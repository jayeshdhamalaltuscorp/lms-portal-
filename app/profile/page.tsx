// SSR: runs on the server. It checks the user, loads data and renders HTML; the interactive parts are in the client (.tsx) file next to it.
import type { Metadata } from "next";
import Link from "next/link";
import { NewPasswordForm } from "@/components/auth/new-password-form";
import { ProfileForm } from "./profile";
import { Badge, Card, Container, FactList, PageHeader } from "@/components/ui/misc";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatWatchTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const user = await requireUser("/profile");
  const db = await createClient();

  const [profileRes, enrollmentsRes, progressRes, certificatesRes, attemptsRes] = await Promise.all([
    db.from("profiles").select("created_at").eq("id", user.id).single(),
    db.from("enrollments").select("course_id, completed_at").eq("user_id", user.id),
    db.from("lesson_progress").select("watched_seconds, completed_at").eq("user_id", user.id),
    db.from("certificates").select("id", { count: "exact", head: true }).eq("user_id", user.id),
    db.from("test_attempts").select("passed").eq("user_id", user.id).not("submitted_at", "is", null),
  ]);

  const enrollments = (enrollmentsRes.data ?? []) as Array<{ completed_at: string | null }>;
  const progress = (progressRes.data ?? []) as Array<{ watched_seconds: number; completed_at: string | null }>;
  const attempts = (attemptsRes.data ?? []) as Array<{ passed: boolean | null }>;
  const memberSince = (profileRes.data as { created_at: string } | null)?.created_at;

  return (
    <div className="bg-neutral-50/70">
      <Container className="py-10">
        <PageHeader title="Profile" description="Your account details and a summary of your learning." />

        <div className="grid gap-8 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Card className="p-6">
              <div className="mb-6 flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold tracking-tight text-neutral-950">Personal details</h2>
                <Badge tone={user.role === "admin" ? "brand" : "neutral"} className="capitalize">
                  {user.role}
                </Badge>
              </div>
              <ProfileForm fullName={user.fullName} email={user.email} />
            </Card>
            <Card className="p-6">
              <h2 className="text-lg font-semibold tracking-tight text-neutral-950">Change password</h2>
              <p className="mb-6 mt-1 text-sm text-neutral-600">Use at least 8 characters with a letter and a number.</p>
              <NewPasswordForm />
            </Card>
          </div>

          <aside className="space-y-6">
            <Card className="p-6">
              <h2 className="font-semibold tracking-tight text-neutral-950">Your learning</h2>
              <FactList
                className="mt-3"
                items={[
                  { label: "Time watched", value: formatWatchTime(progress.reduce((s, p) => s + p.watched_seconds, 0)) },
                  { label: "Lessons completed", value: progress.filter((p) => p.completed_at).length },
                  { label: "Courses enrolled", value: enrollments.length },
                  { label: "Courses completed", value: enrollments.filter((e) => e.completed_at).length },
                  { label: "Tests passed", value: `${attempts.filter((a) => a.passed).length} of ${attempts.length} taken` },
                  { label: "Certificates", value: certificatesRes.count ?? 0 },
                ]}
              />
              <Link href="/dashboard" className="mt-4 inline-block text-sm font-medium text-brand-700 hover:underline">
                Go to my learning
              </Link>
            </Card>
            <Card className="p-6">
              <h2 className="font-semibold tracking-tight text-neutral-950">Account</h2>
              <FactList
                className="mt-3"
                items={[
                  { label: "Email", value: <span className="break-all">{user.email}</span> },
                  { label: "Role", value: <span className="capitalize">{user.role}</span> },
                  ...(memberSince ? [{ label: "Member since", value: formatDate(memberSince) }] : []),
                ]}
              />
            </Card>
          </aside>
        </div>
      </Container>
    </div>
  );
}
