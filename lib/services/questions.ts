import "server-only";
import type { z } from "zod";
import { ApiError, badRequest, notFoundError } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import type { questionSchema } from "@/lib/validation";

type QuestionInput = z.infer<typeof questionSchema>;

export async function createQuestion(testId: string, input: QuestionInput) {
  const db = createAdminClient();
  const { data: test } = await db.from("tests").select("id").eq("id", testId).maybeSingle();
  if (!test) throw notFoundError("Test not found.");

  const { data: last } = await db
    .from("questions")
    .select("position")
    .eq("test_id", testId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data: question, error } = await db
    .from("questions")
    .insert({
      test_id: testId,
      type: input.type,
      prompt: input.prompt,
      explanation: input.explanation,
      position: (last?.position ?? -1) + 1,
    })
    .select("id")
    .single();
  if (error || !question) throw new ApiError(500, "Could not create the question.");

  const { error: optionsError } = await db.from("question_options").insert(
    input.options.map((o, i) => ({ question_id: question.id, label: o.label, is_correct: o.isCorrect, position: i })),
  );
  if (optionsError) {
    await db.from("questions").delete().eq("id", question.id);
    throw new ApiError(500, "Could not save the answer options.");
  }
  return { id: question.id as string };
}

/**
 * Updates a question. Options are updated in place by id (so students in the
 * middle of an attempt keep valid answers); new ones are inserted, missing
 * ones deleted.
 */
export async function updateQuestion(questionId: string, input: QuestionInput) {
  const db = createAdminClient();
  const { data: existing, error: loadError } = await db
    .from("question_options")
    .select("id")
    .eq("question_id", questionId);
  if (loadError) throw new ApiError(500, "Could not load the question.");

  const { data: updated, error } = await db
    .from("questions")
    .update({ type: input.type, prompt: input.prompt, explanation: input.explanation })
    .eq("id", questionId)
    .select("id");
  if (error) throw new ApiError(500, "Could not update the question.");
  if (!updated?.length) throw notFoundError("Question not found.");

  const existingIds = new Set((existing as Array<{ id: string }>).map((o) => o.id));
  const keptIds = new Set<string>();

  for (const [position, option] of input.options.entries()) {
    if (option.id) {
      if (!existingIds.has(option.id)) throw badRequest("An option does not belong to this question.");
      keptIds.add(option.id);
      const { error: optionError } = await db
        .from("question_options")
        .update({ label: option.label, is_correct: option.isCorrect, position })
        .eq("id", option.id);
      if (optionError) throw new ApiError(500, "Could not update an answer option.");
    } else {
      const { error: insertError } = await db
        .from("question_options")
        .insert({ question_id: questionId, label: option.label, is_correct: option.isCorrect, position });
      if (insertError) throw new ApiError(500, "Could not add an answer option.");
    }
  }

  const removed = [...existingIds].filter((id) => !keptIds.has(id));
  if (removed.length) {
    const { error: deleteError } = await db.from("question_options").delete().in("id", removed);
    if (deleteError) throw new ApiError(500, "Could not remove old answer options.");
  }
}
