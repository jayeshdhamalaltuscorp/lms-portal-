import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Plus } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/misc";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Courses" };

export default async function AdminCoursesPage() {
  await requireAdmin();
  const { data } = await createAdminClient()
    .from("courses")
    .select("id, slug, title, category, is_published, updated_at, levels(count), enrollments(count)")
    .order("updated_at", { ascending: false });

  const courses = (data ?? []) as Array<{
    id: string;
    slug: string;
    title: string;
    category: string;
    is_published: boolean;
    updated_at: string;
    levels: Array<{ count: number }>;
    enrollments: Array<{ count: number }>;
  }>;

  return (
    <>
      <PageHeader
        title="Courses"
        description="Create courses, add levels and lessons, and set up level tests."
        actions={
          <ButtonLink href="/admin/courses/new">
            <Plus className="size-4" aria-hidden /> New course
          </ButtonLink>
        }
      />

      {courses.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="size-10" />}
          title="No courses yet"
          description="Create your first course, then add levels, lessons and tests."
          action={<ButtonLink href="/admin/courses/new">Create a course</ButtonLink>}
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-neutral-200 bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Course</th>
                  <th scope="col" className="px-4 py-3 font-medium">Status</th>
                  <th scope="col" className="px-4 py-3 font-medium">Levels</th>
                  <th scope="col" className="px-4 py-3 font-medium">Students</th>
                  <th scope="col" className="px-4 py-3 font-medium">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {courses.map((c) => (
                  <tr key={c.id} className="hover:bg-neutral-50">
                    <td className="px-4 py-3">
                      <Link href={`/admin/courses/${c.id}`} className="font-medium text-neutral-900 hover:text-brand-700">
                        {c.title}
                      </Link>
                      <p className="text-xs text-neutral-500">{c.category}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={c.is_published ? "green" : "amber"}>{c.is_published ? "Published" : "Draft"}</Badge>
                    </td>
                    <td className="px-4 py-3 tabular-nums">{c.levels?.[0]?.count ?? 0}</td>
                    <td className="px-4 py-3 tabular-nums">{c.enrollments?.[0]?.count ?? 0}</td>
                    <td className="px-4 py-3 text-neutral-500">{formatDate(c.updated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}
