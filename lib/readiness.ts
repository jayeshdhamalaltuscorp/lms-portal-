/**
 * Publishing rules for a course. Used by the publish API (errors block
 * publishing) and by the admin course page (shown as a checklist).
 */

export interface ReadinessLevel {
  title: string;
  lessons: Array<{ title: string; hasVideo: boolean; hasNotes: boolean }>;
  test: { questionCount: number; questionsPerAttempt: number | null } | null;
}

export interface ReadinessCourse {
  shortDescription: string;
  hasThumbnail: boolean;
}

export interface Readiness {
  /** Must be fixed before the course can be published. */
  errors: string[];
  /** Allowed, but worth a look. */
  warnings: string[];
}

export function checkReadiness(course: ReadinessCourse, levels: ReadinessLevel[]): Readiness {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (levels.length === 0) errors.push("Add at least one level.");

  levels.forEach((level, index) => {
    const name = `Level ${index + 1} (${level.title})`;

    if (level.lessons.length === 0) {
      errors.push(`${name} has no lessons.`);
    }
    for (const lesson of level.lessons) {
      if (!lesson.hasVideo && !lesson.hasNotes) {
        errors.push(`"${lesson.title}" in ${name} has no video and no notes.`);
      }
    }

    if (!level.test) {
      warnings.push(`${name} has no test, so students move on as soon as they finish its lessons.`);
    } else if (level.test.questionCount === 0) {
      errors.push(`The ${name} test has no questions.`);
    } else if (level.test.questionsPerAttempt && level.test.questionsPerAttempt > level.test.questionCount) {
      warnings.push(
        `The ${name} test asks ${level.test.questionsPerAttempt} questions per attempt but has only ${level.test.questionCount}.`,
      );
    } else if (level.test.questionCount < 3) {
      warnings.push(`The ${name} test has only ${level.test.questionCount} question${level.test.questionCount === 1 ? "" : "s"}.`);
    }
  });

  if (!course.shortDescription.trim()) warnings.push("Add a short description. It is shown on the course card.");
  if (!course.hasThumbnail) warnings.push("Add a cover image.");

  return { errors, warnings };
}
