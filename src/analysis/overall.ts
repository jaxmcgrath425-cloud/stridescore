import type { CheckpointResult, OverallResult, Rating } from "./types";

/**
 * Supported rule shape (set in scoring.json -> overall_verdict.rule):
 * {
 *   "type": "points",
 *   "points": { "good": number, "partial": number, "bad": number },
 *   "verdicts": [ { "min_score": number, "label": string }, ... ]   // optional
 * }
 * Score = points earned / points possible across enabled checkpoints, as 0..100.
 */
interface PointsRule {
  type: "points";
  points: Record<Rating, number>;
  verdicts?: { min_score: number; label: string }[];
}

function isPointsRule(r: unknown): r is PointsRule {
  if (!r || typeof r !== "object") return false;
  const o = r as Record<string, unknown>;
  const p = o.points as Record<string, unknown> | undefined;
  return o.type === "points" && !!p && ["good", "partial", "bad"].every((k) => typeof p[k] === "number");
}

export function overallResult(rule: unknown, checkpoints: CheckpointResult[]): OverallResult {
  if (rule === null || rule === undefined) return { configured: false, score: null, verdict: null };
  if (!isPointsRule(rule)) throw new Error("overall_verdict.rule in scoring.json has an unsupported shape");
  const rated = checkpoints
    .filter((c) => c.enabled)
    .map((c) => c.rating)
    .filter((r): r is Rating => r === "good" || r === "partial" || r === "bad");
  if (rated.length === 0) return { configured: true, score: null, verdict: null };
  const max = Math.max(rule.points.good, rule.points.partial, rule.points.bad);
  const earned = rated.reduce((s, r) => s + rule.points[r], 0);
  const score = max > 0 ? Math.round((earned / (max * rated.length)) * 100) : 0;
  const verdict = [...(rule.verdicts ?? [])]
    .sort((a, b) => b.min_score - a.min_score)
    .find((v) => score >= v.min_score)?.label ?? null;
  return { configured: true, score, verdict };
}
