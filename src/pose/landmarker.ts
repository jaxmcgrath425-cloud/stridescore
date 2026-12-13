import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import appConfig from "../config/app.json";

let instance: Promise<PoseLandmarker> | null = null;

/** Loads the pose model once. Everything runs on-device; video never leaves the phone. */
export function getLandmarker(): Promise<PoseLandmarker> {
  if (!instance) {
    instance = (async () => {
      const cfg = appConfig.pose;
      // Paths are relative to the app's base URL so it works under any host path.
      const base = new URL(import.meta.env.BASE_URL, window.location.href);
      const fileset = await FilesetResolver.forVisionTasks(new URL(cfg.wasm_path, base).href);
      const options = {
        baseOptions: { modelAssetPath: new URL(cfg.model_path, base).href, delegate: cfg.delegate as "GPU" | "CPU" },
        runningMode: "VIDEO" as const,
        numPoses: cfg.num_poses,
        minPoseDetectionConfidence: cfg.min_pose_detection_confidence,
        minPosePresenceConfidence: cfg.min_pose_presence_confidence,
        minTrackingConfidence: cfg.min_tracking_confidence,
      };
      try {
        return await PoseLandmarker.createFromOptions(fileset, options);
      } catch {
        // Some devices lack WebGL2 support for the GPU delegate; fall back to CPU.
        return await PoseLandmarker.createFromOptions(fileset, {
          ...options,
          baseOptions: { ...options.baseOptions, delegate: "CPU" },
        });
      }
    })();
    instance.catch(() => (instance = null));
  }
  return instance;
}
