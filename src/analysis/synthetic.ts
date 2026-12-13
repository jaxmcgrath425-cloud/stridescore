// Synthetic rear-view walker for unit tests. Pixel geometry on a 1000x1000 frame.
import { L } from "../pose/landmarks";
import type { Point, PoseFrame, PoseTrack } from "../pose/types";

export interface WalkerOptions {
  seconds?: number;
  fps?: number;
  period?: number; // seconds per stride of one leg
  stanceFraction?: number;
  /** Outward heel swing relative to toe around toe-off, px. Negative = inward. */
  heelFlickPx?: number;
  /** Heel-line tilt vs shin in degrees, sign as in ankleSupport (negative = pronation). */
  ankleDeg?: number;
  /** Knee offset outside the hip-ankle line, px. */
  kneeBowPx?: number;
  /** Mirror the image left-right. */
  mirrored?: boolean;
}

export const SIZE = 1000;
export const HIP_WIDTH_PX = 100;

export function syntheticWalk(o: WalkerOptions = {}): PoseTrack {
  const seconds = o.seconds ?? 6, fps = o.fps ?? 30, period = o.period ?? 1;
  const stanceFrac = o.stanceFraction ?? 0.6, flick = o.heelFlickPx ?? 0;
  const ankleRad = ((o.ankleDeg ?? 0) * Math.PI) / 180, bowPx = o.kneeBowPx ?? 0;
  const stride = 100; // px each foot travels up the image per swing
  const bodySpeed = stride / period; // px/s, hips drift up the image as the walker moves away
  const flickRamp = 0.2; // s before toe-off that the heel starts swinging

  const frames: PoseFrame[] = [];
  const n = Math.round(seconds * fps);
  for (let i = 0; i < n; i++) {
    const t = i / fps;
    const pts: Point[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.2, z: 0, visibility: 0.99 }));
    const set = (idx: number, x: number, y: number) => {
      const px = o.mirrored ? SIZE - x : x;
      pts[idx] = { x: px / SIZE, y: y / SIZE, z: 0, visibility: 0.99 };
    };
    const hipY = 500 - bodySpeed * t;
    set(L.leftHip, 450, hipY);
    set(L.rightHip, 550, hipY);
    set(L.leftShoulder, 440, hipY - 250);
    set(L.rightShoulder, 560, hipY - 250);
    set(L.nose, 500, hipY - 320);

    for (const side of ["left", "right"] as const) {
      const out = side === "left" ? -1 : 1;
      const phaseOffset = side === "left" ? 0 : 0.5;
      const cycle = t / period + phaseOffset;
      const k = Math.floor(cycle), ph = cycle - k; // 0..1 within this stride
      // Foot y: planted during stance, moves up by `stride` during swing.
      const baseY = 900 + phaseOffset * stride - k * stride;
      const footY = ph < stanceFrac ? baseY : baseY - stride * ((ph - stanceFrac) / (1 - stanceFrac));
      const footX = side === "left" ? 450 : 550;

      // Heel flick: ramps up over the last part of stance, held through swing, reset at landing.
      const toeOffPh = stanceFrac;
      const rampStart = toeOffPh - flickRamp / period;
      let flickNow = 0;
      if (ph >= rampStart) flickNow = flick * Math.min(1, (ph - rampStart) / (flickRamp / period));

      const ankle = { x: footX, y: footY - 40 };
      const heel = { x: footX - out * 40 * Math.tan(ankleRad) + out * flickNow, y: footY };
      const toe = { x: footX, y: footY - 15 };
      const hip = { x: footX, y: hipY };
      const knee = { x: (hip.x + ankle.x) / 2 + out * bowPx, y: (hip.y + ankle.y) / 2 };
      const idx = side === "left"
        ? [L.leftKnee, L.leftAnkle, L.leftHeel, L.leftFootIndex]
        : [L.rightKnee, L.rightAnkle, L.rightHeel, L.rightFootIndex];
      set(idx[0], knee.x, knee.y);
      set(idx[1], ankle.x, ankle.y);
      set(idx[2], heel.x, heel.y);
      set(idx[3], toe.x, toe.y);
    }
    frames.push({ t, landmarks: pts, peopleCount: 1, brightness: 0.5 });
  }
  return { frames, width: SIZE, height: SIZE, duration: seconds, fps };
}
