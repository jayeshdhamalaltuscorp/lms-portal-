"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { ApiClientError, apiFetch, errorMessage } from "@/lib/client/api";
import { slugify } from "@/lib/utils";
import type { CourseDifficulty } from "@/lib/types";

interface CourseFormValues {
  id: string;
  title: string;
  slug: string;
  shortDescription: string;
  description: string;
  category: string;
  difficulty: CourseDifficulty;
}

/** Create (no `course`) or edit (with `course`) a course's details. */
export function CourseForm({ course }: { course?: CourseFormValues }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [slug, setSlug] = useState(course?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(course));

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = {
      title: String(form.get("title") ?? ""),
      slug: slug || undefined,
      shortDescription: String(form.get("shortDescription") ?? ""),
      description: String(form.get("description") ?? ""),
      category: String(form.get("category") ?? "General"),
      difficulty: String(form.get("difficulty") ?? "beginner"),
    };
    setLoading(true);
    setErrors({});
    try {
      if (course) {
        await apiFetch(`/api/admin/courses/${course.id}`, { method: "PATCH", body });
        toast.success("Course saved.");
        router.refresh();
      } else {
        const created = await apiFetch<{ id: string }>("/api/admin/courses", { method: "POST", body });
        toast.success("Course created. Now add its levels and lessons.");
        router.push(`/admin/courses/${created.id}`);
      }
    } catch (error) {
      if (error instanceof ApiClientError && error.details) setErrors(error.details);
      toast.error(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <Field label="Title" htmlFor="title" error={errors.title?.[0]}>
        <Input
          id="title"
          name="title"
          defaultValue={course?.title}
          required
          minLength={3}
          maxLength={150}
          placeholder="e.g. JavaScript from Zero"
          onChange={(e) => !slugTouched && setSlug(slugify(e.target.value))}
        />
      </Field>
      <Field label="URL slug" htmlFor="slug" error={errors.slug?.[0]} hint={slug ? `/courses/${slug}` : "Generated from the title"}>
        <Input
          id="slug"
          value={slug}
          onChange={(e) => {
            setSlugTouched(true);
            setSlug(slugify(e.target.value));
          }}
          maxLength={120}
          placeholder="javascript-from-zero"
        />
      </Field>
      <Field label="Short description" htmlFor="shortDescription" error={errors.shortDescription?.[0]} hint="Shown on course cards (max 300 characters).">
        <Textarea id="shortDescription" name="shortDescription" defaultValue={course?.shortDescription} maxLength={300} rows={2} />
      </Field>
      <Field label="Full description" htmlFor="description" error={errors.description?.[0]}>
        <Textarea id="description" name="description" defaultValue={course?.description} maxLength={10000} rows={6} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Category" htmlFor="category" error={errors.category?.[0]}>
          <Input id="category" name="category" defaultValue={course?.category ?? "General"} required maxLength={50} />
        </Field>
        <Field label="Difficulty" htmlFor="difficulty">
          <Select id="difficulty" name="difficulty" defaultValue={course?.difficulty ?? "beginner"}>
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </Select>
        </Field>
      </div>
      <Button type="submit" loading={loading}>
        {course ? "Save details" : "Create course"}
      </Button>
    </form>
  );
}
