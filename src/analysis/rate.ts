import type { CheckpointConfig, Rating, RatingOrUnset } from "./types";

const ORDER: Rating[] = ["bad", "partial", "good"];

export function isConfigured(c: CheckpointConfig): boolean {
  if (c.good === null || c.partial === null) return false;
  if (c.direction === "closest_to_target" && (c.target === undefined || c.target === null)) return false;
  return true;
}

/** Turns one measured value into good / partial / bad using only the config. */
export function rateValue(value: number, c: CheckpointConfig): RatingOrUnset {
  if (!isConfigured(c)) return "not_configured";
  const good = c.good as number, partial = c.partial as number;
  switch (c.direction) {
    case "higher_is_better":
      return value >= good ? "good" : value >= partial ? "partial" : "bad";
    case "lower_is_better":
      return value <= good ? "good" : value <= partial ? "partial" : "bad";
    case "closest_to_target": {
      const d = Math.abs(value - (c.target as number));
      return d <= good ? "good" : d <= partial ? "partial" : "bad";
    }
    default:
      throw new Error(`Unknown direction "${c.direction}" in scoring config`);
  }
}

export function worst(ratings: Rating[]): Rating | null {
  if (ratings.length === 0) return null;
  return ratings.reduce((a, b) => (ORDER.indexOf(a) <= ORDER.indexOf(b) ? a : b));
}

/** Most common rating; ties go to the worse rating. */
export function majority(ratings: Rating[]): Rating | null {
  if (ratings.length === 0) return null;
  const counts = new Map<Rating, number>();
  for (const r of ratings) counts.set(r, (counts.get(r) ?? 0) + 1);
  let best: Rating | null = null, bestN = -1;
  for (const r of ORDER) {
    const n = counts.get(r) ?? 0;
    if (n > bestN) { best = r; bestN = n; }
  }
  return best;
}

export function aggregate(ratings: Rating[], method: string): Rating | null {
  if (method === "majority") return majority(ratings);
  if (method === "worst") return worst(ratings);
  throw new Error(`Unknown aggregation "${method}" in app config`);
}
