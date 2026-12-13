import { LEFT_LEG_POINTS, LOWER_BODY_EDGES, RIGHT_LEG_POINTS, UPPER_BODY_EDGES } from "./landmarks";
import type { Point, PoseFrame } from "./types";

export const COLORS = { left: "#3dd6ff", right: "#c6ff3d", faint: "rgba(255,255,255,0.35)" };

/** Finds the tracked frame closest to time t (frames are evenly spaced and sorted). */
export function frameAt(frames: PoseFrame[], t: number): PoseFrame | null {
  if (frames.length === 0) return null;
  let lo = 0, hi = frames.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].t < t) lo = mid + 1; else hi = mid;
  }
  if (lo > 0 && Math.abs(frames[lo - 1].t - t) < Math.abs(frames[lo].t - t)) lo--;
  return frames[lo];
}

function sideColor(a: number, b: number): string {
  if (LEFT_LEG_POINTS.includes(a) && LEFT_LEG_POINTS.includes(b)) return COLORS.left;
  if (RIGHT_LEG_POINTS.includes(a) && RIGHT_LEG_POINTS.includes(b)) return COLORS.right;
  return COLORS.faint;
}

export function drawPose(ctx: CanvasRenderingContext2D, pts: Point[], w: number, h: number, minVis = 0.3) {
  const s = Math.max(w, h) / 400; // line scale relative to canvas size
  ctx.lineCap = "round";
  const line = (a: number, b: number, color: string, width: number) => {
    const p = pts[a], q = pts[b];
    if (!p || !q || p.visibility < minVis || q.visibility < minVis) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = width * s;
    ctx.beginPath();
    ctx.moveTo(p.x * w, p.y * h);
    ctx.lineTo(q.x * w, q.y * h);
    ctx.stroke();
  };
  for (const [a, b] of UPPER_BODY_EDGES) line(a, b, COLORS.faint, 1.5);
  for (const [a, b] of LOWER_BODY_EDGES) line(a, b, sideColor(a, b), 3);

  for (const i of [...LEFT_LEG_POINTS, ...RIGHT_LEG_POINTS]) {
    const p = pts[i];
    if (!p || p.visibility < minVis) continue;
    ctx.fillStyle = "#0b0f0e";
    ctx.strokeStyle = LEFT_LEG_POINTS.includes(i) ? COLORS.left : COLORS.right;
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.arc(p.x * w, p.y * h, 3.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

export const RATING_COLORS: Record<string, string> = {
  good: "#3ddc84",
  partial: "#ffc53d",
  bad: "#ff5a5f",
  not_configured: "#ffffff",
};

export interface Marker {
  /** Normalized position in the frame. */
  x: number;
  y: number;
  label: string;
  rating: string | null;
}

/** Circles and labels for the checkpoints judged near the current moment. */
export function drawMarkers(ctx: CanvasRenderingContext2D, markers: Marker[], w: number, h: number) {
  const s = Math.max(w, h) / 400;
  ctx.font = `600 ${11 * s}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.textBaseline = "middle";
  const th = 20 * s, gap = 4 * s;

  for (const m of markers) {
    ctx.strokeStyle = RATING_COLORS[m.rating ?? "not_configured"];
    ctx.lineWidth = 2.5 * s;
    ctx.beginPath();
    ctx.arc(m.x * w, m.y * h, 11 * s, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Lay labels out top to bottom so they never overlap, with a thin leader line to their circle.
  let nextTop = 4 * s;
  for (const m of [...markers].sort((a, b) => a.y - b.y)) {
    const color = RATING_COLORS[m.rating ?? "not_configured"];
    const x = m.x * w, y = m.y * h;
    const tw = ctx.measureText(m.label).width + 14 * s;
    const top = Math.min(h - th - 4 * s, Math.max(nextTop, y - th / 2));
    nextTop = top + th + gap;
    let lx = x + 22 * s;
    if (lx + tw > w - 4 * s) lx = x - 22 * s - tw;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.moveTo(x + (lx > x ? 11 : -11) * s, y);
    ctx.lineTo(lx > x ? lx : lx + tw, top + th / 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(11,15,14,0.85)";
    ctx.beginPath();
    ctx.roundRect(lx, top, tw, th, th / 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.fillText(m.label, lx + 7 * s, top + th / 2);
  }
}
