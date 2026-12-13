import type { Side } from "../pose/landmarks";

export type Rating = "good" | "partial" | "bad";
export type RatingOrUnset = Rating | "not_configured";

/** One body point in pixels after gap-filling and smoothing. NaN where unknown. */
export interface Px { x: number; y: number }

/** Smoothed track: series[landmarkIndex][frameIndex]. */
export interface SmoothTrack {
  t: number[];
  series: Px[][];
  fps: number;
}

export interface Step {
  side: Side;
  /** Frame indices into the smoothed track. */
  start: number; // foot lands (stance begins)
  end: number; // toe-off (last stance frame)
  midStance: [number, number];
}

export interface AnalysisSettings {
  min_landmark_visibility: number;
  max_gap_fill_s: number;
  smoothing_window_s: number;
  stance_speed_fraction: number;
  min_stance_s: number;
  heel_flick_window_before_toe_off_s: number;
  heel_flick_window_after_toe_off_s: number;
  mid_stance_fraction: number[];
  aggregation: { per_leg: string; combine_legs: string };
}

export interface CheckpointConfig {
  label: string;
  enabled?: boolean;
  measurement: string;
  direction: string;
  target?: number;
  good: number | null;
  partial: number | null;
  unit: string;
}

export interface ScoringConfig {
  checkpoints: Record<string, CheckpointConfig>;
  overall_verdict: { rule: unknown };
}

export interface StepResult {
  side: Side;
  /** Time of toe-off, seconds. */
  t: number;
  value: number | null;
  rating: RatingOrUnset | null;
}

export interface LegResult {
  values: number[];
  median: number | null;
  rating: RatingOrUnset | null;
}

export interface CheckpointResult {
  key: string;
  label: string;
  unit: string;
  enabled: boolean;
  steps: StepResult[];
  legs: Record<Side, LegResult>;
  rating: RatingOrUnset | null;
}

export interface OverallResult {
  configured: boolean;
  score: number | null; // 0..100
  verdict: string | null;
}

export interface Analysis {
  steps: Step[];
  checkpoints: CheckpointResult[];
  overall: OverallResult;
  track: SmoothTrack;
}
