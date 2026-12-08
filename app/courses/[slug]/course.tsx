"use client";
// CSR: runs in the browser (forms, buttons, state). The data comes from page.tsx, which renders on the server.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { apiFetch, errorMessage } from "@/lib/client/api";

export function EnrollButton({ courseId, firstLessonHref }: { courseId: string; firstLessonHref: string | null }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function enroll() {
    setLoading(true);
    try {
      await apiFetch(`/api/courses/${courseId}/enroll`, { method: "POST" });
      toast.success("You're enrolled. Level 1 is open.");
      if (firstLessonHref) router.push(firstLessonHref);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
      setLoading(false);
    }
  }

  return (
    <Button size="lg" onClick={enroll} loading={loading} className="w-full sm:w-auto">
      Enroll for free
    </Button>
  );
}
