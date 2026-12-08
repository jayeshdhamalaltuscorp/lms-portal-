import type { Metadata } from "next";
import { CourseForm } from "@/components/admin/course-form";
import { Card, PageHeader } from "@/components/ui/misc";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "New course" };

export default async function NewCoursePage() {
  await requireAdmin();
  return (
    <>
      <PageHeader title="New course" description="Start with the basics. You add levels, lessons and tests on the next screen." />
      <Card className="max-w-3xl p-6">
        <CourseForm />
      </Card>
    </>
  );
}
