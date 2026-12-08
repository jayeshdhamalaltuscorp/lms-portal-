import { apiFetch } from "@/lib/client/api";

type UploadTarget = { kind: "video"; lessonId: string } | { kind: "thumbnail"; courseId: string };

/**
 * Uploads a file straight from the browser to Supabase Storage using a
 * signed upload URL from our API (the file never passes through Vercel).
 * Returns the storage path to save on the lesson / course.
 */
export async function uploadFile(file: File, target: UploadTarget, onProgress?: (percent: number) => void): Promise<string> {
  const { signedUrl, path } = await apiFetch<{ signedUrl: string; path: string }>("/api/admin/uploads", {
    method: "POST",
    body: { ...target, contentType: file.type, size: file.size },
  });

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", signedUrl);
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.setRequestHeader("cache-control", "max-age=3600");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let message = `Upload failed (${xhr.status}).`;
      try {
        const body = JSON.parse(xhr.responseText);
        message = body.message || body.error || message;
      } catch {
        /* keep default */
      }
      reject(new Error(message));
    };
    xhr.onerror = () => reject(new Error("Upload failed. Check your internet connection."));
    xhr.send(file);
  });

  return path;
}

/** Reads a video's length (seconds) in the browser before uploading. */
export function readVideoDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const duration = video.duration;
      URL.revokeObjectURL(url);
      if (!Number.isFinite(duration) || duration <= 0) reject(new Error("Could not read the video length."));
      else resolve(Math.round(duration));
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("This browser cannot read this video. Please convert it to MP4 (H.264) and try again."));
    };
    video.src = url;
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
