import type { PoseFrame } from "../pose/types";
import type { AnalysisSettings, Px, SmoothTrack } from "./types";

const NUM_LANDMARKS = 33;

/** Linear interpolation across short gaps (NaN runs) no longer than maxGap frames. */
export function fillGaps(values: number[], maxGap: number): number[] {
  const out = values.slice();
  let i = 0;
  while (i < out.length) {
    if (!Number.isNaN(out[i])) { i++; continue; }
    let j = i;
    while (j < out.length && Number.isNaN(out[j])) j++;
    const gap = j - i;
    if (i > 0 && j < out.length && gap <= maxGap) {
      const a = out[i - 1], b = out[j];
      for (let k = i; k < j; k++) out[k] = a + ((b - a) * (k - i + 1)) / (gap + 1);
    }
    i = j;
  }
  return out;
}

/** Centered moving average that ignores NaNs. A window of 1 returns the input. */
export function movingAverage(values: number[], window: number): number[] {
  const half = Math.max(0, Math.floor(window / 2));
  if (half === 0) return values.slice();
  return values.map((v, i) => {
    if (Number.isNaN(v)) return NaN;
    let sum = 0, n = 0;
    for (let k = i - half; k <= i + half; k++) {
      const x = values[k];
      if (x !== undefined && !Number.isNaN(x)) { sum += x; n++; }
    }
    return sum / n;
  });
}

/**
 * body points -> smoothing. Converts to pixels so x and y share one scale,
 * drops low-confidence points, fills short gaps, then smooths.
 */
export function smoothTrack(
  frames: PoseFrame[], width: number, height: number, fps: number, s: AnalysisSettings,
): SmoothTrack {
  const maxGap = Math.round(s.max_gap_fill_s * fps);
  const win = Math.max(1, Math.round(s.smoothing_window_s * fps) | 1);
  const series: Px[][] = [];
  for (let li = 0; li < NUM_LANDMARKS; li++) {
    const xs = frames.map((f) => {
      const p = f.landmarks?.[li];
      return p && p.visibility >= s.min_landmark_visibility ? p.x * width : NaN;
    });
    const ys = frames.map((f) => {
      const p = f.landmarks?.[li];
      return p && p.visibility >= s.min_landmark_visibility ? p.y * height : NaN;
    });
    const sx = movingAverage(fillGaps(xs, maxGap), win);
    const sy = movingAverage(fillGaps(ys, maxGap), win);
    series.push(sx.map((x, i) => ({ x, y: sy[i] })));
  }
  return { t: frames.map((f) => f.t), series, fps };
}
