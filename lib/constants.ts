/** A lesson video counts as completed once this fraction has been watched. */
export const COMPLETION_THRESHOLD = 0.9;

/** Supabase free plan: max 50 MB per uploaded file. */
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
export const MAX_THUMBNAIL_BYTES = 5 * 1024 * 1024;
export const VIDEO_MIME_TYPES = ["video/mp4", "video/webm", "video/quicktime"] as const;
export const IMAGE_MIME_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;

/** How long a signed video URL stays valid. */
export const VIDEO_URL_TTL_SECONDS = 2 * 60 * 60;

/** Extra time accepted after a test timer ends (network latency). */
export const SUBMIT_GRACE_SECONDS = 60;

/** How often the player reports watch progress. */
export const PROGRESS_REPORT_INTERVAL_MS = 15_000;

export const ADMIN_PAGE_SIZE = 20;
