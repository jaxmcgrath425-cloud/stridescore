import appConfig from "../config/app.json";
import { getLandmarker } from "./landmarker";
import { withTimeout } from "../lib/timeout";
import type { Point, PoseFrame, PoseTrack } from "./types";

export interface ProgressInfo {
  stage: "loading-model" | "reading-video" | "tracking";
  fraction: number;
  done?: number;
  total?: number;
}

function waitFor(el: HTMLVideoElement, event: string, ms = 20_000): Promise<void> {
  return withTimeout(new Promise<void>((resolve, reject) => {
    const ok = () => { cleanup(); resolve(); };
    const fail = () => { cleanup(); reject(new Error("Could not read this video.")); };
    const cleanup = () => {
      el.removeEventListener(event, ok);
      el.removeEventListener("error", fail);
    };
    el.addEventListener(event, ok, { once: true });
    el.addEventListener("error", fail, { once: true });
  }), ms, "This video couldn't be read on this device. Try recording again, or import it from your library.");
}

/** Seeks and waits for the frame. Retries once with a tiny nudge, which unsticks iOS Safari. */
async function seekTo(video: HTMLVideoElement, t: number) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const done = waitFor(video, "seeked", 5_000);
    video.currentTime = attempt === 0 ? t : t + 0.001;
    try { await done; return; } catch (e) { if (attempt === 1) throw e; }
  }
}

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
  const loaded = waitFor(video, "loadedmetadata");
  video.src = url;
  video.load();

  try {
    await loaded;
    if (video.readyState < 2) {
      // Nudge iOS into decoding: a muted play/pause is allowed without a tap.
      const ready = waitFor(video, "loadeddata");
      ready.catch(() => undefined);
      await video.play().catch(() => undefined);
      video.pause();
      if (video.readyState < 2) await ready;
    }
    const duration = video.duration;
    if (!isFinite(duration) || duration <= 0) throw new Error("Could not read the length of this video.");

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

    for (let i = 0; i <= total; i++) {
      if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
      const t = Math.min(i * dt, duration - 0.001);
      await seekTo(video, t);
      ctx.drawImage(video, 0, 0, w, h);
      const result = landmarker.detectForVideo(canvas, Math.round(t * 1000) + 1);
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
  } finally {
    URL.revokeObjectURL(url);
    video.removeAttribute("src");
    video.load();
    video.remove();
  }
}
