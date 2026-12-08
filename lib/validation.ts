import { z } from "zod";
import { IMAGE_MIME_TYPES, MAX_THUMBNAIL_BYTES, MAX_VIDEO_BYTES, VIDEO_MIME_TYPES } from "@/lib/constants";

/** Request-body schemas shared by the API routes (and client forms). */

const email = z.email("Enter a valid email address.").trim().toLowerCase().max(254);
const password = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(72, "Password must be at most 72 characters.")
  .regex(/[a-zA-Z]/, "Password must contain a letter.")
  .regex(/[0-9]/, "Password must contain a number.");
const safeNext = z
  .string()
  .optional()
  .transform((v) => (v && v.startsWith("/") && !v.startsWith("//") ? v : undefined));

// ---------- auth ----------
export const signupSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your name.").max(100),
  email,
  password,
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password.").max(72),
  next: safeNext,
});

export const forgotPasswordSchema = z.object({ email });

export const updatePasswordSchema = z.object({ password });

export const profileSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your name.").max(100),
});

// ---------- learning ----------
const second = z.number().int().min(0).max(24 * 60 * 60);

export const progressSchema = z.object({
  /**
   * Parts of the video actually played since the last report, as
   * [fromSecond, toSecond] pairs. The server merges them with what was
   * watched before, so re-watching never counts twice.
   */
  segments: z
    .array(z.tuple([second, second]).refine(([from, to]) => to > from, "Each segment must end after it starts."))
    .max(50)
    .default([]),
  /** Current playback position (for resume). */
  position: z.number().int().min(0).max(24 * 60 * 60).default(0),
  /** Only allowed for lessons without a video. */
  markComplete: z.boolean().optional(),
});

export const submitAttemptSchema = z.object({
  answers: z.record(z.uuid(), z.array(z.uuid()).max(20)).default({}),
});

// ---------- admin: courses ----------
const slug = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Slug must be at least 3 characters.")
  .max(120)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single dashes.");

export const courseCreateSchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters.").max(150),
  slug: slug.optional(),
  shortDescription: z.string().trim().max(300).default(""),
  description: z.string().trim().max(10000).default(""),
  category: z.string().trim().min(1).max(50).default("General"),
  difficulty: z.enum(["beginner", "intermediate", "advanced"]).default("beginner"),
});

export const courseUpdateSchema = z
  .object({
    title: z.string().trim().min(3).max(150),
    slug,
    shortDescription: z.string().trim().max(300),
    description: z.string().trim().max(10000),
    category: z.string().trim().min(1).max(50),
    difficulty: z.enum(["beginner", "intermediate", "advanced"]),
    isPublished: z.boolean(),
    thumbnailPath: z.string().max(500).nullable(),
  })
  .partial();

export const levelSchema = z.object({
  title: z.string().trim().min(1, "Enter a title.").max(150),
  description: z.string().trim().max(2000).default(""),
});

export const levelUpdateSchema = levelSchema.partial();

export const reorderSchema = z.object({
  ids: z.array(z.uuid()).min(1).max(500),
});

export const lessonCreateSchema = z.object({
  title: z.string().trim().min(1, "Enter a title.").max(150),
  content: z.string().max(20000).default(""),
});

export const lessonUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(150),
    content: z.string().max(20000),
    videoPath: z.string().max(500).nullable(),
    durationSeconds: z.number().int().min(0).max(24 * 60 * 60),
  })
  .partial();

// ---------- admin: tests ----------
export const testSettingsSchema = z.object({
  title: z.string().trim().min(1).max(150),
  description: z.string().trim().max(2000).default(""),
  passPercentage: z.number().int().min(1).max(100),
  timeLimitMinutes: z.number().int().min(1).max(300),
  maxAttempts: z.number().int().min(1).max(20),
  questionsPerAttempt: z.number().int().min(1).max(500).nullable(),
});

export const questionSchema = z
  .object({
    type: z.enum(["single", "multiple", "true_false"]),
    prompt: z.string().trim().min(1, "Enter the question.").max(2000),
    explanation: z.string().trim().max(2000).default(""),
    options: z
      .array(
        z.object({
          /** Existing option id when editing (keeps in-progress attempts valid). */
          id: z.uuid().optional(),
          label: z.string().trim().min(1, "Options cannot be empty.").max(500),
          isCorrect: z.boolean(),
        }),
      )
      .min(2, "Add at least 2 options.")
      .max(8, "At most 8 options."),
  })
  .superRefine((q, ctx) => {
    const correct = q.options.filter((o) => o.isCorrect).length;
    if (correct === 0) {
      ctx.addIssue({ code: "custom", message: "Mark at least one option as correct.", path: ["options"] });
    }
    if ((q.type === "single" || q.type === "true_false") && correct !== 1) {
      ctx.addIssue({ code: "custom", message: "This question type needs exactly one correct option.", path: ["options"] });
    }
    if (q.type === "true_false" && q.options.length !== 2) {
      ctx.addIssue({ code: "custom", message: "True/False questions need exactly 2 options.", path: ["options"] });
    }
  });

// ---------- admin: uploads ----------
export const uploadSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("video"),
    lessonId: z.uuid(),
    contentType: z.enum(VIDEO_MIME_TYPES, "Only MP4, WebM or MOV videos are allowed."),
    size: z.number().int().positive().max(MAX_VIDEO_BYTES, "Videos must be 50 MB or smaller (Supabase free plan limit)."),
  }),
  z.object({
    kind: z.literal("thumbnail"),
    courseId: z.uuid(),
    contentType: z.enum(IMAGE_MIME_TYPES, "Only PNG, JPEG or WebP images are allowed."),
    size: z.number().int().positive().max(MAX_THUMBNAIL_BYTES, "Images must be 5 MB or smaller."),
  }),
]);

// ---------- admin: users ----------
export const userUpdateSchema = z
  .object({
    role: z.enum(["student", "admin"]),
    isSuspended: z.boolean(),
  })
  .partial()
  .refine((v) => v.role !== undefined || v.isSuspended !== undefined, "Nothing to update.");

export const resetAttemptsSchema = z.object({ testId: z.uuid() });
