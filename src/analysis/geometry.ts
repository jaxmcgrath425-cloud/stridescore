import { L, LEG, type Side } from "../pose/landmarks";
import type { Px, SmoothTrack } from "./types";

export const isOk = (p: Px | undefined): p is Px => !!p && Number.isFinite(p.x) && Number.isFinite(p.y);

export function pt(track: SmoothTrack, landmark: number, frame: number): Px | undefined {
  const p = track.series[landmark]?.[frame];
  return isOk(p) ? p : undefined;
}

/** Hip width in pixels at a frame: the scale every measurement is normalized by. */
export function hipWidth(track: SmoothTrack, frame: number): number | undefined {
  const a = pt(track, L.leftHip, frame), b = pt(track, L.rightHip, frame);
  if (!a || !b) return undefined;
  const w = Math.hypot(a.x - b.x, a.y - b.y);
  return w > 1 ? w : undefined;
}

/**
 * +1 or -1: the image x direction that points away from the body's midline for this leg.
 * Taken from the hips themselves, so it holds whether the video is mirrored or not.
 */
export function outwardSign(track: SmoothTrack, side: Side, frame: number): number | undefined {
  const own = pt(track, LEG[side].hip, frame);
  const other = pt(track, LEG[side === "left" ? "right" : "left"].hip, frame);
  if (!own || !other || own.x === other.x) return undefined;
  return own.x > other.x ? 1 : -1;
}

/** Sideways lean of a downward-pointing segment a->b from vertical, in degrees. Positive = outward. */
export function lateralTiltDeg(a: Px, b: Px, outward: number): number {
  return (Math.atan2(outward * (b.x - a.x), b.y - a.y) * 180) / Math.PI;
}

export function median(values: number[]): number | null {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (v.length === 0) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}
