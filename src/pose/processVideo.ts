import appConfig from "../config/app.json";
import { getLandmarker, resetLandmarker } from "./landmarker";
import { withTimeout } from "../lib/timeout";
import type { Point, PoseFrame, PoseTrack } from "./types";

export interface ProgressInfo {
  stage: "loading-model" | "reading-video" | "tracking";
  fraction: number;
  done?: number;
  total?: number;
}

/** Error with a short code shown in small print, so a screenshot tells us what failed. */
export class VideoError extends Error {
  constructor(message: string, public code: string) { super(message); }
}

const READ_FAIL = "This video couldn't be read on this device. Try trimming it to just the walk, or record it in the app.";

function mediaErrorCode(el: HTMLVideoElement): string {
  return el.error ? `media-${el.error.code}${el.error.message ? `:${el.error.message}` : ""}` : "media-error";
}

function waitFor(el: HTMLVideoElement, event: string, ms = 20_000): Promise<void> {
  return withTimeout(new Promise<void>((resolve, reject) => {
    const ok = () => { cleanup(); resolve(); };
    const fail = () => { cleanup(); reject(new VideoError(READ_FAIL, mediaErrorCode(el))); };
    const cleanup = () => {
      el.removeEventListener(event, ok);
      el.removeEventListener("error", fail);
    };
    el.addEventListener(event, ok, { once: true });
    el.addEventListener("error", fail, { once: true });
  }), ms, `${event}-timeout`).catch((e: unknown) => {
    if (e instanceof VideoError) throw e;
    throw new VideoError(READ_FAIL, e instanceof Error ? e.message : `${event}-timeout`);
  });
}

/** Seeks and waits for the frame. Retries once with a tiny nudge, which unsticks iOS Safari. */
async function seekTo(video: HTMLVideoElement, t: number) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const done = waitFor(video, "seeked", 8_000);
    video.currentTime = attempt === 0 ? t : t + 0.001;
    try { await done; return; } catch (e) { if (attempt === 1) throw e; }
  }
}

/**
 * MediaPipe's VIDEO mode needs timestamps that only ever increase across the
 * landmarker's whole life, not per clip. Each run continues after the last one.
 */
let lastTimestampMs = 0;

/** Picks the person who appears largest in frame (nearest the camera). */
function pickMainPerson(people: Point[][]): Point[] | null {
  if (people.length === 0) return null;
  let best = people[0];
  let bestScore = -Infinity;
  for (const p of people) {
    const ys = p.map((pt) => pt.y);
    const height = Math.max(...ys) - Math.min(...ys);
    if (height > bestScore) { bestScore = height; best = p; }
  }
  return best;
}

function meanBrightness(ctx: CanvasRenderingContext2D, w: number, h: number): number {
  // Sample a small grid of pixels rather than the whole frame for speed.
  const step = 8;
  const data = ctx.getImageData(0, 0, w, h).data;
  let sum = 0, n = 0;
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4;
      sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      n++;
    }
  }
  return n ? sum / n / 255 : 0;
}

/**
 * video -> frames -> body points. Steps through the clip by seeking, so every
 * sampled frame is processed regardless of device speed.
 */
export async function processVideo(
  file: Blob,
  onProgress: (p: ProgressInfo) => void,
  signal?: AbortSignal,
): Promise<PoseTrack> {
  onProgress({ stage: "loading-model", fraction: 0 });
  const landmarker = await getLandmarker();

  onProgress({ stage: "reading-video", fraction: 0 });
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.setAttribute("playsinline", "");
  video.setAttribute("muted", "");
  video.preload = "auto";
  // iOS Safari won't decode frames for a video that isn't in the page, so keep it in, invisibly.
  Object.assign(video.style, { position: "fixed", left: "0", top: "0", width: "2px", height: "2px", opacity: "0", pointerEvents: "none" });
  document.body.appendChild(video);
  // Library videos can be large (4K, HDR), so give the first load more time.
  const loaded = waitFor(video, "loadedmetadata", 60_000);
  video.src = url;
  video.load();

  try {
    await loaded;
    if (video.readyState < 2) {
      // Nudge iOS into decoding: a muted play/pause is allowed without a tap.
      const ready = waitFor(video, "loadeddata", 60_000);
      ready.catch(() => undefined);
      await video.play().catch(() => undefined);
      video.pause();
      if (video.readyState < 2) await ready;
    }
    if (!isFinite(video.duration)) {
      // Some files only report their length after a bit more loading.
      await waitFor(video, "durationchange", 10_000).catch(() => undefined);
    }
    const duration = video.duration;
    if (!isFinite(duration) || duration <= 0) throw new VideoError(READ_FAIL, `bad-duration:${duration}`);
    if (!video.videoWidth || !video.videoHeight) throw new VideoError(READ_FAIL, "no-video-track");

    const cfg = appConfig.pose;
    const scale = Math.min(1, cfg.max_processing_width / video.videoWidth);
    const w = Math.round(video.videoWidth * scale);
    const h = Math.round(video.videoHeight * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;

    const dt = 1 / cfg.sample_fps;
    // Long clips take minutes on a phone; only the first max_clip_seconds are analyzed.
    const span = Math.min(duration, cfg.max_clip_seconds);
    const total = Math.floor(span / dt);
    const frames: PoseFrame[] = [];

    let failedSeeks = 0;
    const tsBase = lastTimestampMs + 1000;
    for (let i = 0; i <= total; i++) {
      if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
      const t = Math.min(i * dt, duration - 0.001);
      try {
        await seekTo(video, t);
        failedSeeks = 0;
      } catch (e) {
        // Skip an unreadable frame rather than fail the whole clip; give up if many in a row fail.
        if (++failedSeeks >= 8) throw e instanceof VideoError ? new VideoError(e.message, `${e.code}@${t.toFixed(2)}s`) : e;
        frames.push({ t, landmarks: null, peopleCount: 0, brightness: 0 });
        onProgress({ stage: "tracking", fraction: (i + 1) / (total + 1), done: i + 1, total: total + 1 });
        continue;
      }
      ctx.drawImage(video, 0, 0, w, h);
      const ts = tsBase + Math.round(t * 1000) + i; // +i keeps it strictly increasing
      lastTimestampMs = ts;
      const result = landmarker.detectForVideo(canvas, ts);
      const people = result.landmarks.map((p) =>
        p.map((pt) => ({ x: pt.x, y: pt.y, z: pt.z, visibility: pt.visibility ?? 0 })),
      );
      frames.push({
        t,
        landmarks: pickMainPerson(people),
        peopleCount: people.length,
        brightness: meanBrightness(ctx, w, h),
      });
      onProgress({ stage: "tracking", fraction: (i + 1) / (total + 1), done: i + 1, total: total + 1 });
    }

    return { frames, width: video.videoWidth, height: video.videoHeight, duration, fps: cfg.sample_fps };
  } catch (e) {
    if (!(e instanceof VideoError) && !(e instanceof DOMException && e.name === "AbortError")) resetLandmarker();
    throw e;
  } finally {
    URL.revokeObjectURL(url);
    video.removeAttribute("src");
    video.load();
    video.remove();
  }
}
