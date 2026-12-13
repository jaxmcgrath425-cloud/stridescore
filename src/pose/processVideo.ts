import appConfig from "../config/app.json";
import { getLandmarker } from "./landmarker";
import type { Point, PoseFrame, PoseTrack } from "./types";

export interface ProgressInfo {
  stage: "loading-model" | "reading-video" | "tracking";
  fraction: number;
}

function waitFor(el: HTMLVideoElement, event: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const ok = () => { cleanup(); resolve(); };
    const fail = () => { cleanup(); reject(new Error("Could not read this video.")); };
    const cleanup = () => {
      el.removeEventListener(event, ok);
      el.removeEventListener("error", fail);
    };
    el.addEventListener(event, ok, { once: true });
    el.addEventListener("error", fail, { once: true });
  });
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
  video.preload = "auto";
  video.src = url;

  try {
    await waitFor(video, "loadeddata");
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
    const total = Math.floor(duration / dt);
    const frames: PoseFrame[] = [];

    for (let i = 0; i <= total; i++) {
      if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
      const t = Math.min(i * dt, duration - 0.001);
      video.currentTime = t;
      await waitFor(video, "seeked");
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
      onProgress({ stage: "tracking", fraction: (i + 1) / (total + 1) });
    }

    return { frames, width: video.videoWidth, height: video.videoHeight, duration, fps: cfg.sample_fps };
  } finally {
    URL.revokeObjectURL(url);
    video.removeAttribute("src");
    video.load();
  }
}
