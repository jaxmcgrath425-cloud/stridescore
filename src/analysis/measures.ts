import { LEG } from "../pose/landmarks";
import { hipWidth, lateralTiltDeg, median, outwardSign, pt } from "./geometry";
import type { AnalysisSettings, SmoothTrack, Step } from "./types";

export type Measure = (track: SmoothTrack, step: Step, s: AnalysisSettings) => number | null;

function range(a: number, b: number): number[] {
  const out: number[] = [];
  for (let i = a; i <= b; i++) out.push(i);
  return out;
}

/** Median of a per-frame value across the step's mid-stance frames. */
function atMidStance(step: Step, f: (frame: number) => number | undefined): number | null {
  const vals = range(step.midStance[0], step.midStance[1])
    .map(f)
    .filter((v): v is number => v !== undefined && Number.isFinite(v));
  return median(vals);
}

/**
 * Heel flick: how far the heel swings sideways relative to the toe point
 * around toe-off, as % of hip width. Positive = heel moves outward.
 * We take the largest swing (in either direction) from the start of the window.
 */
export const heelFlick: Measure = (track, step, s) => {
  const { heel, toe } = LEG[step.side];
  const fps = track.fps;
  const a = Math.max(0, step.end - Math.round(s.heel_flick_window_before_toe_off_s * fps));
  const b = Math.min(track.t.length - 1, step.end + Math.round(s.heel_flick_window_after_toe_off_s * fps));
  const out = outwardSign(track, step.side, step.end);
  const w = hipWidth(track, step.end);
  if (!out || !w) return null;
  const rel = (i: number) => {
    const h = pt(track, heel, i), t = pt(track, toe, i);
    return h && t ? out * (h.x - t.x) : undefined;
  };
  const base = rel(a);
  if (base === undefined) return null;
  let best = 0, seen = false;
  for (let i = a + 1; i <= b; i++) {
    const r = rel(i);
    if (r === undefined) continue;
    seen = true;
    const d = r - base;
    if (Math.abs(d) > Math.abs(best)) best = d;
  }
  return seen ? (best / w) * 100 : null;
};

/**
 * Ankle support: tilt of the heel line (ankle -> heel) relative to the shin
 * line (knee -> ankle), degrees. 0 = stacked. Negative = heel kicked outward
 * under an inward-rolling ankle (pronation). Positive = rolling out (supination).
 */
export const ankleSupport: Measure = (track, step) => {
  const { knee, ankle, heel } = LEG[step.side];
  return atMidStance(step, (i) => {
    const k = pt(track, knee, i), a = pt(track, ankle, i), h = pt(track, heel, i);
    const out = outwardSign(track, step.side, i);
    if (!k || !a || !h || !out) return undefined;
    return lateralTiltDeg(k, a, out) - lateralTiltDeg(a, h, out);
  });
};

/** Bow: knee's sideways offset outside the straight hip-to-ankle line, % of leg length. */
export const bow: Measure = (track, step) => {
  const { hip, knee, ankle } = LEG[step.side];
  return atMidStance(step, (i) => {
    const hp = pt(track, hip, i), k = pt(track, knee, i), a = pt(track, ankle, i);
    const out = outwardSign(track, step.side, i);
    if (!hp || !k || !a || !out || a.y === hp.y) return undefined;
    const u = (k.y - hp.y) / (a.y - hp.y);
    const lineX = hp.x + u * (a.x - hp.x);
    const legLen = Math.hypot(a.x - hp.x, a.y - hp.y);
    return ((out * (k.x - lineX)) / legLen) * 100;
  });
};

/** Knee direction: knee's sideways position inside the toe line, % of hip width. Positive = knee in. */
export const kneeDirection: Measure = (track, step) => {
  const { knee, toe } = LEG[step.side];
  return atMidStance(step, (i) => {
    const k = pt(track, knee, i), t = pt(track, toe, i);
    const out = outwardSign(track, step.side, i), w = hipWidth(track, i);
    if (!k || !t || !out || !w) return undefined;
    return ((out * (t.x - k.x)) / w) * 100;
  });
};

export const MEASURES: Record<string, Measure> = {
  heel_flick: heelFlick,
  ankle_support: ankleSupport,
  bow,
  knee_direction: kneeDirection,
};
