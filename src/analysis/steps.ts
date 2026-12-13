import { LEG, type Side } from "../pose/landmarks";
import { hipWidth, pt } from "./geometry";
import type { AnalysisSettings, SmoothTrack, Step } from "./types";

/**
 * Foot speed in hip-widths per second. Normalizing by hip width keeps the
 * numbers comparable as the walker gets smaller in frame.
 */
export function footSpeed(track: SmoothTrack, side: Side): number[] {
  const { heel, toe } = LEG[side];
  const n = track.t.length;
  const speed = new Array<number>(n).fill(NaN);
  for (let i = 1; i < n - 1; i++) {
    const w = hipWidth(track, i);
    const h0 = pt(track, heel, i - 1), h1 = pt(track, heel, i + 1);
    const t0 = pt(track, toe, i - 1), t1 = pt(track, toe, i + 1);
    if (!w || !h0 || !h1 || !t0 || !t1) continue;
    const dt = track.t[i + 1] - track.t[i - 1];
    const mx = ((h1.x + t1.x) - (h0.x + t0.x)) / 2;
    const my = ((h1.y + t1.y) - (h0.y + t0.y)) / 2;
    speed[i] = Math.hypot(mx, my) / w / dt;
  }
  return speed;
}

function percentile(values: number[], p: number): number {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (v.length === 0) return NaN;
  return v[Math.min(v.length - 1, Math.floor(p * v.length))];
}

/**
 * Finds stance phases for one foot: runs where the foot is nearly still on the
 * floor. A static camera sees a planted foot as stationary while the swinging
 * foot moves, so a speed threshold relative to that foot's own fast phase works
 * without knowing the camera distance. The last stance frame is toe-off.
 */
export function detectSteps(track: SmoothTrack, side: Side, s: AnalysisSettings): Step[] {
  const speed = footSpeed(track, side);
  const fast = percentile(speed, 0.9);
  if (!Number.isFinite(fast) || fast <= 0) return [];
  const threshold = fast * s.stance_speed_fraction;
  const minLen = Math.max(2, Math.round(s.min_stance_s * track.fps));
  const [m0, m1] = s.mid_stance_fraction;

  const steps: Step[] = [];
  let i = 0;
  const n = speed.length;
  while (i < n) {
    if (!(speed[i] < threshold)) { i++; continue; }
    let j = i;
    while (j < n && speed[j] < threshold) j++;
    // Only keep complete stances: a slower frame must come before and after.
    const complete = i > 0 && j < n && Number.isFinite(speed[i - 1]) && Number.isFinite(speed[j]);
    if (complete && j - i >= minLen) {
      const len = j - i;
      steps.push({
        side,
        start: i,
        end: j - 1,
        midStance: [i + Math.floor(len * m0), i + Math.max(Math.floor(len * m0), Math.ceil(len * m1) - 1)],
      });
    }
    i = j;
  }
  return steps;
}

export function detectAllSteps(track: SmoothTrack, s: AnalysisSettings): Step[] {
  return [...detectSteps(track, "left", s), ...detectSteps(track, "right", s)].sort((a, b) => a.end - b.end);
}
