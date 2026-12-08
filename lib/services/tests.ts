import "server-only";
import { randomInt } from "node:crypto";
import { ApiError, badRequest, conflict, forbidden, notFoundError } from "@/lib/api";
import type { SessionUser } from "@/lib/auth";
import { SUBMIT_GRACE_SECONDS } from "@/lib/constants";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getCourseById, getCourseState } from "@/lib/services/course-state";
import { seededShuffle } from "@/lib/utils";
import type { QuestionType, TestAttemptRow, TestRow } from "@/lib/types";

/**
 * Test engine. Correct answers never leave the server: questions are sent
 * without `is_correct`, grading happens here, and the timer is enforced with
 * the server-side `expires_at`.
 */

// ---------- public types (sent to the browser) ----------
export interface AttemptQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  options: Array<{ id: string; label: string }>;
}

export interface InProgressAttempt {
  status: "in_progress";
  id: string;
  testId: string;
  attemptNumber: number;
  expiresAt: string;
  serverNow: string;
  questions: AttemptQuestion[];
  savedAnswers: Record<string, string[]>;
}

export interface ReviewItem {
  questionId: string;
  prompt: string;
  type: QuestionType;
  isCorrect: boolean;
  selectedOptionIds: string[];
  options: Array<{ id: string; label: string; isCorrect?: boolean }>;
  explanation?: string;
}

export interface AttemptResult {
  status: "submitted";
  id: string;
  testId: string;
  attemptNumber: number;
  score: number;
  total: number;
  percentage: number;
  passed: boolean;
  passPercentage: number;
  submittedAt: string;
  attemptsLeft: number;
  /** Correct answers are revealed only after passing or using every attempt. */
  showAnswers: boolean;
  review: ReviewItem[];
  courseCompleted: boolean;
  certificateCode: string | null;
}

export type AttemptView = InProgressAttempt | AttemptResult;

// ---------- internals ----------
interface QuestionWithOptions {
  id: string;
  type: QuestionType;
  prompt: string;
  explanation: string;
  question_options: Array<{ id: string; label: string; is_correct: boolean; position: number }>;
}

const ATTEMPT_COLUMNS =
  "id, user_id, test_id, course_id, attempt_number, question_ids, answers, score, total, percentage, passed, started_at, expires_at, submitted_at, voided_at";

function isPastDeadline(attempt: Pick<TestAttemptRow, "expires_at">, now = Date.now()) {
  return now > new Date(attempt.expires_at).getTime() + SUBMIT_GRACE_SECONDS * 1000;
}

async function loadQuestions(ids: string[]): Promise<QuestionWithOptions[]> {
  if (ids.length === 0) return [];
  const { data, error } = await createAdminClient()
    .from("questions")
    .select("id, type, prompt, explanation, question_options(id, label, is_correct, position)")
    .in("id", ids);
  if (error) throw new ApiError(500, "Could not load test questions.");
  const byId = new Map((data as QuestionWithOptions[]).map((q) => [q.id, q]));
  // Keep the attempt's order; skip questions deleted since the attempt started.
  return ids.map((id) => byId.get(id)).filter((q): q is QuestionWithOptions => Boolean(q));
}

function toPublicQuestions(attemptId: string, questions: QuestionWithOptions[]): AttemptQuestion[] {
  return questions.map((q) => ({
    id: q.id,
    type: q.type,
    prompt: q.prompt,
    options:
      q.type === "true_false"
        ? [...q.question_options].sort((a, b) => a.position - b.position).map(({ id, label }) => ({ id, label }))
        : seededShuffle(q.question_options, attemptId).map(({ id, label }) => ({ id, label })),
  }));
}

/** Pure grading: a question scores 1 only if the selected set equals the correct set. */
export function gradeAnswers(questions: QuestionWithOptions[], answers: Record<string, string[]>) {
  let score = 0;
  const results = questions.map((q) => {
    const validIds = new Set(q.question_options.map((o) => o.id));
    const selected = [...new Set((answers[q.id] ?? []).filter((id) => validIds.has(id)))];
    const correct = q.question_options.filter((o) => o.is_correct).map((o) => o.id);
    const singleAnswer = q.type !== "multiple";
    const isCorrect =
      selected.length > 0 &&
      (!singleAnswer || selected.length === 1) &&
      selected.length === correct.length &&
      selected.every((id) => correct.includes(id));
    if (isCorrect) score++;
    return { question: q, selected, isCorrect };
  });
  const total = questions.length;
  const percentage = total ? Math.round((score / total) * 10000) / 100 : 0;
  return { score, total, percentage, results };
}

async function getTest(testId: string): Promise<TestRow> {
  const db = await createClient();
  const { data, error } = await db
    .from("tests")
    .select("id, level_id, course_id, title, description, pass_percentage, time_limit_minutes, max_attempts, questions_per_attempt")
    .eq("id", testId)
    .maybeSingle();
  if (error) throw new ApiError(500, "Could not load the test.");
  if (!data) throw notFoundError("Test not found.");
  return data as TestRow;
}

async function getOwnAttempt(user: SessionUser, attemptId: string): Promise<TestAttemptRow> {
  const { data, error } = await createAdminClient()
    .from("test_attempts")
    .select(ATTEMPT_COLUMNS)
    .eq("id", attemptId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throw new ApiError(500, "Could not load the attempt.");
  if (!data) throw notFoundError("Attempt not found.");
  return data as TestAttemptRow;
}

async function countActiveAttempts(userId: string, testId: string) {
  const { count, error } = await createAdminClient()
    .from("test_attempts")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("test_id", testId)
    .is("voided_at", null);
  if (error) throw new ApiError(500, "Could not count attempts.");
  return count ?? 0;
}

// ---------- start ----------
export async function startAttempt(user: SessionUser, testId: string): Promise<InProgressAttempt> {
  const test = await getTest(testId);
  const db = await createClient();
  const course = await getCourseById(db, test.course_id);
  if (!course) throw notFoundError("Test not found.");

  const state = await getCourseState(db, course, user);
  const level = state.levels.find((l) => l.id === test.level_id);
  if (!level) throw notFoundError("Test not found.");
  if (state.isPreview) throw forbidden("Admins can preview tests from the admin panel, not take them.");
  if (!state.isEnrolled) throw forbidden("Enrol in this course first.");

  const admin = createAdminClient();

  // Resume an open attempt, or close it if its time ran out.
  const { data: open } = await admin
    .from("test_attempts")
    .select(ATTEMPT_COLUMNS)
    .eq("user_id", user.id)
    .eq("test_id", testId)
    .is("submitted_at", null)
    .is("voided_at", null)
    .maybeSingle();
  if (open) {
    const openAttempt = open as TestAttemptRow;
    if (!isPastDeadline(openAttempt)) return buildInProgressView(openAttempt);
    const result = await finalizeAttempt(user, openAttempt, test, openAttempt.answers ?? {});
    if (result.passed) {
      throw conflict("Your previous attempt ran out of time and was submitted automatically, and you passed. Refresh the page.");
    }
    // Otherwise fall through: the student may still have attempts left.
  }

  switch (level.testAvailability) {
    case "passed":
      throw conflict("You have already passed this test.");
    case "level_locked":
      throw forbidden(`Level ${level.number} is locked.`);
    case "lessons_incomplete":
      throw forbidden("Complete every lesson in this level before taking the test.");
    default:
      break;
  }

  const used = await countActiveAttempts(user.id, testId);
  if (used >= test.max_attempts) {
    throw forbidden(`You have used all ${test.max_attempts} attempts. Contact an admin to reset your attempts.`);
  }

  const { data: questionRows, error: qError } = await admin.from("questions").select("id").eq("test_id", testId);
  if (qError) throw new ApiError(500, "Could not load test questions.");
  const ids = (questionRows as Array<{ id: string }>).map((q) => q.id);
  if (ids.length === 0) throw badRequest("This test has no questions yet. Please check back later.");

  // Fisher–Yates with a crypto RNG, then take the configured number of questions.
  for (let i = ids.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  const selected = ids.slice(0, test.questions_per_attempt ?? ids.length);

  // attempt_number keeps increasing even after an admin reset (voided attempts).
  const { count: allAttempts } = await admin
    .from("test_attempts")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("test_id", testId);

  const now = new Date();
  const { data: created, error: insertError } = await admin
    .from("test_attempts")
    .insert({
      user_id: user.id,
      test_id: testId,
      course_id: test.course_id,
      attempt_number: (allAttempts ?? 0) + 1,
      question_ids: selected,
      started_at: now.toISOString(),
      expires_at: new Date(now.getTime() + test.time_limit_minutes * 60_000).toISOString(),
    })
    .select(ATTEMPT_COLUMNS)
    .single();

  if (insertError) {
    if (insertError.code === "23505") throw conflict("A test attempt is already in progress. Refresh the page.");
    throw new ApiError(500, "Could not start the test.");
  }

  return buildInProgressView(created as TestAttemptRow);
}

async function buildInProgressView(attempt: TestAttemptRow): Promise<InProgressAttempt> {
  const questions = await loadQuestions(attempt.question_ids);
  return {
    status: "in_progress",
    id: attempt.id,
    testId: attempt.test_id,
    attemptNumber: attempt.attempt_number,
    expiresAt: attempt.expires_at,
    serverNow: new Date().toISOString(),
    questions: toPublicQuestions(attempt.id, questions),
    savedAnswers: attempt.answers ?? {},
  };
}

// ---------- autosave ----------
export async function saveAnswers(user: SessionUser, attemptId: string, answers: Record<string, string[]>) {
  const attempt = await getOwnAttempt(user, attemptId);
  if (attempt.submitted_at || attempt.voided_at) throw conflict("This attempt is already finished.");
  if (isPastDeadline(attempt)) throw conflict("Time is up for this attempt.");

  const allowed = new Set(attempt.question_ids);
  const filtered = Object.fromEntries(Object.entries(answers).filter(([qid]) => allowed.has(qid)));

  const { error } = await createAdminClient()
    .from("test_attempts")
    .update({ answers: filtered })
    .eq("id", attemptId)
    .is("submitted_at", null);
  if (error) throw new ApiError(500, "Could not save your answers.");
}

// ---------- submit ----------
export async function submitAttempt(
  user: SessionUser,
  attemptId: string,
  answers: Record<string, string[]>,
): Promise<AttemptResult> {
  const attempt = await getOwnAttempt(user, attemptId);
  if (attempt.voided_at) throw conflict("This attempt was reset by an admin.");

  const test = await getTest(attempt.test_id);
  if (attempt.submitted_at) return buildResult(user, attempt, test);

  // After the deadline only answers auto-saved in time are counted.
  const finalAnswers = isPastDeadline(attempt) ? (attempt.answers ?? {}) : answers;
  return finalizeAttempt(user, attempt, test, finalAnswers);
}

async function finalizeAttempt(
  user: SessionUser,
  attempt: TestAttemptRow,
  test: TestRow,
  answers: Record<string, string[]>,
): Promise<AttemptResult> {
  const questions = await loadQuestions(attempt.question_ids);
  const { score, total, percentage } = gradeAnswers(questions, answers);
  const passed = total > 0 && percentage >= test.pass_percentage;

  // Conditional update: only the first submission wins (double-click safe).
  const { data: updated, error } = await createAdminClient()
    .from("test_attempts")
    .update({ answers, score, total, percentage, passed, submitted_at: new Date().toISOString() })
    .eq("id", attempt.id)
    .is("submitted_at", null)
    .select(ATTEMPT_COLUMNS)
    .maybeSingle();
  if (error) throw new ApiError(500, "Could not submit the test.");

  const finalAttempt = (updated as TestAttemptRow | null) ?? (await getOwnAttempt(user, attempt.id));
  const certificateCode = finalAttempt.passed ? await completeCourseIfFinished(user, test.course_id) : null;
  return buildResult(user, finalAttempt, test, certificateCode);
}

/** Marks the enrolment completed and issues a certificate when every level is done. */
async function completeCourseIfFinished(user: SessionUser, courseId: string): Promise<string | null> {
  const db = await createClient();
  const course = await getCourseById(db, courseId);
  if (!course) return null;
  const state = await getCourseState(db, course, user);
  if (!state.isCompleted) return null;

  const admin = createAdminClient();
  await admin
    .from("enrollments")
    .update({ completed_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .eq("course_id", courseId)
    .is("completed_at", null);

  await admin
    .from("certificates")
    .upsert({ user_id: user.id, course_id: courseId }, { onConflict: "user_id,course_id", ignoreDuplicates: true });

  const { data } = await admin
    .from("certificates")
    .select("code")
    .eq("user_id", user.id)
    .eq("course_id", courseId)
    .maybeSingle();
  return (data as { code: string } | null)?.code ?? null;
}

async function buildResult(
  user: SessionUser,
  attempt: TestAttemptRow,
  test: TestRow,
  certificateCode: string | null = null,
): Promise<AttemptResult> {
  const questions = await loadQuestions(attempt.question_ids);
  const { results } = gradeAnswers(questions, attempt.answers ?? {});
  const used = await countActiveAttempts(user.id, test.id);
  const attemptsLeft = Math.max(0, test.max_attempts - used);
  const passed = Boolean(attempt.passed);
  const showAnswers = passed || attemptsLeft === 0;

  if (passed && !certificateCode) {
    const { data } = await createAdminClient()
      .from("certificates")
      .select("code")
      .eq("user_id", user.id)
      .eq("course_id", test.course_id)
      .maybeSingle();
    certificateCode = (data as { code: string } | null)?.code ?? null;
  }

  return {
    status: "submitted",
    id: attempt.id,
    testId: test.id,
    attemptNumber: attempt.attempt_number,
    score: attempt.score ?? 0,
    total: attempt.total ?? questions.length,
    percentage: Number(attempt.percentage ?? 0),
    passed,
    passPercentage: test.pass_percentage,
    submittedAt: attempt.submitted_at ?? new Date().toISOString(),
    attemptsLeft,
    showAnswers,
    courseCompleted: certificateCode !== null,
    certificateCode,
    review: results.map(({ question, selected, isCorrect }) => ({
      questionId: question.id,
      prompt: question.prompt,
      type: question.type,
      isCorrect,
      selectedOptionIds: selected,
      options: [...question.question_options]
        .sort((a, b) => a.position - b.position)
        .map((o) => ({ id: o.id, label: o.label, ...(showAnswers ? { isCorrect: o.is_correct } : {}) })),
      ...(showAnswers && question.explanation ? { explanation: question.explanation } : {}),
    })),
  };
}

// ---------- read ----------
export async function getAttemptView(user: SessionUser, attemptId: string): Promise<AttemptView> {
  const attempt = await getOwnAttempt(user, attemptId);
  if (attempt.voided_at) throw notFoundError("This attempt was reset by an admin.");
  const test = await getTest(attempt.test_id);

  if (attempt.submitted_at) return buildResult(user, attempt, test);
  if (isPastDeadline(attempt)) return finalizeAttempt(user, attempt, test, attempt.answers ?? {});
  return buildInProgressView(attempt);
}

/** Latest finished attempt for a test (for the test page). */
export async function getLatestAttemptId(user: SessionUser, testId: string): Promise<string | null> {
  const { data } = await createAdminClient()
    .from("test_attempts")
    .select("id")
    .eq("user_id", user.id)
    .eq("test_id", testId)
    .is("voided_at", null)
    .order("attempt_number", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as { id: string } | null)?.id ?? null;
}
