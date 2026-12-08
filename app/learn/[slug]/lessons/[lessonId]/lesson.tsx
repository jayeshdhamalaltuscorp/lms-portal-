"use client";
// CSR: runs in the browser (forms, buttons, state). The data comes from page.tsx, which renders on the server.

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/misc";
import { Spinner } from "@/components/ui/spinner";
import { apiFetch, errorMessage } from "@/lib/client/api";
import { COMPLETION_THRESHOLD, PROGRESS_REPORT_INTERVAL_MS } from "@/lib/constants";
import { formatDuration, percent } from "@/lib/utils";

interface VideoPlayerProps {
  lessonId: string;
  startPosition: number;
  durationSeconds: number;
  initialWatchedSeconds: number;
  initiallyCompleted: boolean;
  /** Admin preview: play, but do not record progress. */
  preview: boolean;
}

interface ProgressResponse {
  completed: boolean;
  watchedSeconds: number;
}

type Segment = [number, number];

/**
 * Plays a lesson video from a short-lived signed URL and reports WHICH parts
 * were actually played (seeking does not count). The server merges them with
 * earlier viewing, so re-watching a part never counts twice, and marks the
 * lesson complete at 90% of the video watched.
 */
export function VideoPlayer({
  lessonId,
  startPosition,
  durationSeconds,
  initialWatchedSeconds,
  initiallyCompleted,
  preview,
}: VideoPlayerProps) {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(initiallyCompleted);
  const [watched, setWatched] = useState(initialWatchedSeconds);
  const reloadsRef = useRef(0);

  const lastTimeRef = useRef<number | null>(null);
  const segmentsRef = useRef<Segment[]>([]); // played but not yet reported
  const resumeAtRef = useRef(startPosition);
  const completedRef = useRef(initiallyCompleted);

  const loadUrl = useCallback(async () => {
    setError(null);
    try {
      const { url } = await apiFetch<{ url: string }>(`/api/lessons/${lessonId}/video`);
      setSrc(url);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [lessonId]);

  useEffect(() => {
    // Fetching the signed URL is a side effect that must run on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadUrl();
  }, [loadUrl]);

  const report = useCallback(
    async (options: { keepalive?: boolean } = {}) => {
      if (preview) return;
      const pending = segmentsRef.current;
      segmentsRef.current = [];
      // Whole seconds; pieces shorter than half a second round away.
      const segments = pending
        .map(([from, to]): Segment => [Math.round(from), Math.round(to)])
        .filter(([from, to]) => to > from);
      const position = Math.floor(videoRef.current?.currentTime ?? 0);
      if (segments.length === 0 && !options.keepalive) return;
      try {
        const res = await apiFetch<ProgressResponse>(`/api/lessons/${lessonId}/progress`, {
          method: "POST",
          body: { segments, position },
          keepalive: options.keepalive,
        });
        setWatched(res.watchedSeconds);
        if (res.completed && !completedRef.current) {
          completedRef.current = true;
          setCompleted(true);
          toast.success("Lesson completed.");
          router.refresh(); // update the syllabus / unlock the test button
        }
      } catch {
        // Keep the played parts and send them with the next report.
        segmentsRef.current = [...pending, ...segmentsRef.current];
      }
    },
    [lessonId, preview, router],
  );

  // Periodic reporting + flush when the tab is hidden or the page is left.
  useEffect(() => {
    const interval = window.setInterval(() => void report(), PROGRESS_REPORT_INTERVAL_MS);
    const onHide = () => {
      if (document.visibilityState === "hidden") void report({ keepalive: true });
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onHide);
      void report({ keepalive: true });
    };
  }, [report]);

  function onTimeUpdate() {
    const video = videoRef.current;
    if (!video) return;
    const now = video.currentTime;
    const last = lastTimeRef.current;
    // Count only continuous playback: small forward steps, not seeks.
    if (last !== null && !video.seeking && !video.paused) {
      const diff = now - last;
      if (diff > 0 && diff < 2.5) {
        const segments = segmentsRef.current;
        const tail = segments[segments.length - 1];
        if (tail && Math.abs(tail[1] - last) < 0.01) tail[1] = now;
        else segments.push([last, now]);
      }
    }
    lastTimeRef.current = now;
  }

  function onLoadedMetadata() {
    const video = videoRef.current;
    if (!video) return;
    const resumeAt = resumeAtRef.current;
    // Resume where the student left off (unless they were at the very end).
    if (resumeAt > 5 && resumeAt < video.duration - 5) video.currentTime = resumeAt;
    lastTimeRef.current = video.currentTime;
  }

  function onError() {
    // Signed URLs expire after a while: fetch a fresh one and resume.
    // Give up after a couple of tries so a broken file can't loop forever.
    if (reloadsRef.current >= 2) {
      setError("This video could not be played. Please try again later.");
      return;
    }
    reloadsRef.current += 1;
    const video = videoRef.current;
    if (video && video.currentTime > 0) resumeAtRef.current = video.currentTime;
    setSrc(null);
    void loadUrl();
  }

  if (error) {
    return (
      <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-lg bg-neutral-950 p-6 text-center text-white">
        <AlertCircle className="size-8 text-brand-400" aria-hidden />
        <p className="max-w-md text-sm">{error}</p>
        <Button variant="outline" size="sm" onClick={() => void loadUrl()}>
          Try again
        </Button>
      </div>
    );
  }

  const watchedPct = percent(watched, durationSeconds);
  const needed = Math.round(COMPLETION_THRESHOLD * 100);

  return (
    <div>
      <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-black">
        {src ? (
          <video
            ref={videoRef}
            src={src}
            controls
            playsInline
            preload="metadata"
            controlsList="nodownload"
            onContextMenu={(e) => e.preventDefault()}
            onTimeUpdate={onTimeUpdate}
            onSeeking={() => (lastTimeRef.current = null)}
            onSeeked={() => (lastTimeRef.current = videoRef.current?.currentTime ?? null)}
            onPause={() => void report()}
            onEnded={() => void report()}
            onLoadedMetadata={onLoadedMetadata}
            onError={onError}
            className="h-full w-full"
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <Spinner className="size-8 text-white/70" />
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-col gap-2 text-sm sm:flex-row sm:items-center sm:gap-4">
        {preview ? (
          <span className="text-neutral-500">Admin preview. Your viewing is not recorded.</span>
        ) : (
          <>
            <div className="flex items-center gap-3 sm:w-56">
              <ProgressBar value={watchedPct} label="Watched" tone={completed ? "dark" : "brand"} />
              <span className="shrink-0 tabular-nums text-neutral-700">{watchedPct}%</span>
            </div>
            <span className="tabular-nums text-neutral-600">
              {formatDuration(watched)} of {formatDuration(durationSeconds)} watched
            </span>
            {completed ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 sm:ml-auto">
                <CheckCircle2 className="size-4" aria-hidden /> Completed
              </span>
            ) : (
              <span className="text-neutral-500 sm:ml-auto">Watch {needed}% to complete</span>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** For lessons without a video (reading lessons). */
export function MarkCompleteButton({ lessonId, completed }: { lessonId: string; completed: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  if (completed) {
    return (
      <p className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700">
        <CheckCircle2 className="size-4" aria-hidden /> You finished this lesson
      </p>
    );
  }

  async function markComplete() {
    setLoading(true);
    try {
      await apiFetch(`/api/lessons/${lessonId}/progress`, { method: "POST", body: { markComplete: true } });
      toast.success("Lesson completed.");
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button onClick={markComplete} loading={loading}>
      <CheckCircle2 className="size-4" aria-hidden /> Mark as complete
    </Button>
  );
}
