import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import appConfig from "../config/app.json";
import { withTimeout } from "../lib/timeout";

let instance: Promise<PoseLandmarker> | null = null;

/** Fails fast with a clear message if a model file is missing from the deploy. */
async function checkAsset(url: string) {
  const res = await fetch(url, { method: "HEAD", cache: "no-store" }).catch(() => null);
  if (!res || !res.ok) throw new Error(`The body tracker files didn't load (${new URL(url).pathname}). Check your connection and try again.`);
}

/** Loads the pose model once. Everything runs on-device; video never leaves the phone. */
export function getLandmarker(): Promise<PoseLandmarker> {
  if (!instance) {
    instance = (async () => {
      const cfg = appConfig.pose;
      // Paths are relative to the app's base URL so it works under any host path.
      const base = new URL(import.meta.env.BASE_URL, window.location.href);
      const wasmBase = new URL(cfg.wasm_path + "/", base).href;
      const modelUrl = new URL(cfg.model_path, base).href;
      await Promise.all([checkAsset(wasmBase + "vision_wasm_internal.wasm"), checkAsset(modelUrl)]);

      const fileset = await withTimeout(
        FilesetResolver.forVisionTasks(wasmBase.replace(/\/$/, "")),
        30_000, "The body tracker took too long to start.",
      );
      const options = (delegate: "GPU" | "CPU") => ({
        baseOptions: { modelAssetPath: modelUrl, delegate },
        runningMode: "VIDEO" as const,
        numPoses: cfg.num_poses,
        minPoseDetectionConfidence: cfg.min_pose_detection_confidence,
        minPosePresenceConfidence: cfg.min_pose_presence_confidence,
        minTrackingConfidence: cfg.min_tracking_confidence,
      });
      const preferred = cfg.delegate === "CPU" ? "CPU" : "GPU";
      try {
        return await withTimeout(PoseLandmarker.createFromOptions(fileset, options(preferred)), 45_000, "GPU start timed out");
      } catch (e) {
        if (preferred === "CPU") throw e;
        // Some devices can't use the GPU path (or hang starting it); fall back to CPU.
        console.warn("[pose] GPU delegate failed, using CPU:", e);
        return await withTimeout(
          PoseLandmarker.createFromOptions(fileset, options("CPU")),
          45_000, "The body tracker took too long to start.",
        );
      }
    })();
    instance.catch(() => (instance = null));
  }
  return instance;
}

/** Drops the current landmarker (e.g. after a MediaPipe graph error) so the next run starts clean. */
export function resetLandmarker() {
  const old = instance;
  instance = null;
  old?.then((l) => l.close()).catch(() => undefined);
}
