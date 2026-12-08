import { apiAdmin, ApiError, conflict, handler, json, parseBody } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { slugify } from "@/lib/utils";
import { courseCreateSchema } from "@/lib/validation";

/** POST /api/admin/courses — create a draft course. */
export const POST = handler(async (request) => {
  const admin = await apiAdmin();
  const body = await parseBody(request, courseCreateSchema);
  const slug = body.slug ?? slugify(body.title);
  if (slug.length < 3) throw new ApiError(400, "Please enter a longer title or a custom slug.", "bad_request");

  const { data, error } = await createAdminClient()
    .from("courses")
    .insert({
      title: body.title,
      slug,
      short_description: body.shortDescription,
      description: body.description,
      category: body.category,
      difficulty: body.difficulty,
      created_by: admin.id,
    })
    .select("id, slug")
    .single();

  if (error) {
    if (error.code === "23505") throw conflict(`The URL slug "${slug}" is already used by another course.`);
    throw new ApiError(500, "Could not create the course.");
  }
  return json(data, 201);
});
