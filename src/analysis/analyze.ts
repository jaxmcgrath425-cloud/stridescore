import type { Side } from "../pose/landmarks";
import type { PoseTrack } from "../pose/types";
import { median } from "./geometry";
import { MEASURES } from "./measures";
import { overallResult } from "./overall";
import { aggregate, isConfigured, rateValue } from "./rate";
import { smoothTrack } from "./smooth";
import { detectAllSteps } from "./steps";
import type {
  Analysis, AnalysisSettings, CheckpointResult, LegResult, Rating, RatingOrUnset, ScoringConfig, Step, SmoothTrack,
} from "./types";

const SIDES: Side[] = ["left", "right"];

function rateLeg(values: number[], ratings: Rating[], configured: boolean, method: string): LegResult {
  return {
    values,
    median: median(values),
    rating: values.length === 0 ? null : configured ? aggregate(ratings, method) : "not_configured",
  };
}

export function scoreCheckpoints(
  track: SmoothTrack, steps: Step[], scoring: ScoringConfig, s: AnalysisSettings,
): CheckpointResult[] {
  return Object.entries(scoring.checkpoints).map(([key, cfg]) => {
    const enabled = cfg.enabled !== false;
    const measure = MEASURES[key];
    const configured = isConfigured(cfg);
    const stepResults = steps.map((st) => {
      const value = measure ? measure(track, st, s) : null;
      const rating: RatingOrUnset | null = value === null ? null : rateValue(value, cfg);
      return { side: st.side, t: track.t[st.end], value, rating };
    });
    const legs = Object.fromEntries(SIDES.map((side) => {
      const mine = stepResults.filter((r) => r.side === side && r.value !== null);
      const ratings = mine.map((r) => r.rating).filter((r): r is Rating => r === "good" || r === "partial" || r === "bad");
      return [side, rateLeg(mine.map((r) => r.value as number), ratings, configured, s.aggregation.per_leg)];
    })) as Record<Side, LegResult>;

    let rating: RatingOrUnset | null = null;
    const legRatings = SIDES.map((sd) => legs[sd].rating).filter((r): r is Rating => r === "good" || r === "partial" || r === "bad");
    if (!configured && SIDES.some((sd) => legs[sd].values.length)) rating = "not_configured";
    else if (legRatings.length) rating = aggregate(legRatings, s.aggregation.combine_legs);

    return { key, label: cfg.label, unit: cfg.unit, enabled, steps: stepResults, legs, rating };
  });
}

/** smoothing -> steps -> per-step measurements -> ratings -> overall. */
export function analyze(pose: PoseTrack, scoring: ScoringConfig, s: AnalysisSettings): Analysis {
  const track = smoothTrack(pose.frames, pose.width, pose.height, pose.fps, s);
  const steps = detectAllSteps(track, s);
  const checkpoints = scoreCheckpoints(track, steps, scoring, s);
  const overall = overallResult(scoring.overall_verdict.rule, checkpoints);
  return { steps, checkpoints, overall, track };
}
