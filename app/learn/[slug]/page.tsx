import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getCourseBySlug, getCourseState } from "@/lib/services/course-state";
import { createClient } from "@/lib/supabase/server";

/** /learn/:slug → jump to the next unfinished lesson. */
export default async function LearnCoursePage({ params }: PageProps<"/learn/[slug]">) {
  const { slug } = await params;
  const user = await requireUser(`/learn/${slug}`);
  const db = await createClient();
  const course = await getCourseBySlug(db, slug);
  if (!course) notFound();

  const state = await getCourseState(db, course, user);
  if ((!state.isEnrolled && !state.isPreview) || !state.nextLessonId) redirect(`/courses/${slug}`);
  redirect(`/learn/${slug}/lessons/${state.nextLessonId}`);
}
