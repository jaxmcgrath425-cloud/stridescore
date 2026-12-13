import { describe, expect, it } from "vitest";
import appConfig from "../config/app.json";
import { analyze } from "./analyze";
import { fillGaps, movingAverage } from "./smooth";
import { aggregate, majority, rateValue, worst } from "./rate";
import { overallResult } from "./overall";
import { HIP_WIDTH_PX, syntheticWalk } from "./synthetic";
import type { AnalysisSettings, CheckpointConfig, CheckpointResult, ScoringConfig } from "./types";

const settings = appConfig.analysis as AnalysisSettings;

const cp = (over: Partial<CheckpointConfig> = {}): CheckpointConfig => ({
  label: "x", measurement: "", direction: "higher_is_better", good: null, partial: null, unit: "", ...over,
});

const scoring = (over: Partial<Record<string, CheckpointConfig>> = {}): ScoringConfig => ({
  checkpoints: {
    heel_flick: cp({ label: "Heel flick" }),
    ankle_support: cp({ label: "Ankle", direction: "closest_to_target", target: 0 }),
    bow: cp({ label: "Bow" }),
    knee_direction: cp({ label: "Knee" }),
    ...over,
  } as Record<string, CheckpointConfig>,
  overall_verdict: { rule: null },
});

const legMedians = (c: CheckpointResult) => [c.legs.left.median, c.legs.right.median];
const byKey = (a: ReturnType<typeof analyze>, key: string) => a.checkpoints.find((c) => c.key === key)!;

describe("smoothing", () => {
  it("fills short gaps linearly and leaves long gaps", () => {
    expect(fillGaps([0, NaN, 2], 1)).toEqual([0, 1, 2]);
    expect(fillGaps([0, NaN, NaN, 3], 1).slice(1, 3).every(Number.isNaN)).toBe(true);
  });
  it("averages while ignoring NaN", () => {
    expect(movingAverage([1, 2, 3], 3)).toEqual([1.5, 2, 2.5]);
    expect(movingAverage([1, NaN, 3], 3)[1]).toBeNaN();
  });
});

describe("step detection", () => {
  it("finds the stance phases of both feet", () => {
    const a = analyze(syntheticWalk({ seconds: 6 }), scoring(), settings);
    const left = a.steps.filter((s) => s.side === "left").length;
    const right = a.steps.filter((s) => s.side === "right").length;
    expect(left).toBeGreaterThanOrEqual(4);
    expect(right).toBeGreaterThanOrEqual(4);
    expect(left + right).toBeLessThanOrEqual(12);
  });
  it("finds nothing when nobody is in frame", () => {
    const walk = syntheticWalk();
    walk.frames.forEach((f) => (f.landmarks = null));
    expect(analyze(walk, scoring(), settings).steps).toEqual([]);
  });
});

describe("measurements", () => {
  it("heel flick: outward is positive, inward negative, scaled by hip width", () => {
    const out = analyze(syntheticWalk({ heelFlickPx: 20 }), scoring(), settings);
    const inw = analyze(syntheticWalk({ heelFlickPx: -20 }), scoring(), settings);
    const expected = (20 / HIP_WIDTH_PX) * 100;
    // The window can start just after the heel begins to move, so allow a small shortfall.
    for (const m of legMedians(byKey(out, "heel_flick"))) { expect(m).toBeGreaterThan(expected * 0.85); expect(m).toBeLessThan(expected * 1.05); }
    for (const m of legMedians(byKey(inw, "heel_flick"))) { expect(m).toBeLessThan(-expected * 0.85); expect(m).toBeGreaterThan(-expected * 1.05); }
  });

  it("ankle support recovers the heel-line angle, signed", () => {
    for (const deg of [-10, 0, 8]) {
      const a = analyze(syntheticWalk({ ankleDeg: deg }), scoring(), settings);
      for (const m of legMedians(byKey(a, "ankle_support"))) expect(m).toBeCloseTo(deg, 0);
    }
  });

  it("bow recovers knee offset as % of leg length", () => {
    const a = analyze(syntheticWalk({ kneeBowPx: 15 }), scoring(), settings);
    for (const m of legMedians(byKey(a, "bow"))) {
      expect(m).toBeGreaterThan(3);
      expect(m).toBeLessThan(6);
    }
    const flat = analyze(syntheticWalk(), scoring(), settings);
    for (const m of legMedians(byKey(flat, "bow"))) expect(m).toBeCloseTo(0, 1);
  });

  it("knee direction: knee outside the toe line is negative", () => {
    const a = analyze(syntheticWalk({ kneeBowPx: 20 }), scoring(), settings);
    for (const m of legMedians(byKey(a, "knee_direction"))) expect(m).toBeCloseTo(-20, 0);
  });

  it("gives the same answers on a mirrored video", () => {
    const opts = { heelFlickPx: 20, ankleDeg: -6, kneeBowPx: 10 };
    const a = analyze(syntheticWalk(opts), scoring(), settings);
    const b = analyze(syntheticWalk({ ...opts, mirrored: true }), scoring(), settings);
    for (const key of ["heel_flick", "ankle_support", "bow", "knee_direction"]) {
      const ma = legMedians(byKey(a, key)).sort(), mb = legMedians(byKey(b, key)).sort();
      expect(ma[0]).toBeCloseTo(mb[0]!, 3);
      expect(ma[1]).toBeCloseTo(mb[1]!, 3);
    }
  });
});

describe("rating", () => {
  it("returns not_configured while thresholds are null", () => {
    expect(rateValue(5, cp())).toBe("not_configured");
    expect(rateValue(5, cp({ direction: "closest_to_target", good: 1, partial: 2 }))).toBe("not_configured");
  });
  it("higher_is_better", () => {
    const c = cp({ good: 10, partial: 5 });
    expect(rateValue(12, c)).toBe("good");
    expect(rateValue(10, c)).toBe("good");
    expect(rateValue(7, c)).toBe("partial");
    expect(rateValue(1, c)).toBe("bad");
  });
  it("lower_is_better", () => {
    const c = cp({ direction: "lower_is_better", good: 2, partial: 5 });
    expect(rateValue(1, c)).toBe("good");
    expect(rateValue(4, c)).toBe("partial");
    expect(rateValue(9, c)).toBe("bad");
  });
  it("closest_to_target treats both directions alike", () => {
    const c = cp({ direction: "closest_to_target", target: 0, good: 3, partial: 6 });
    expect(rateValue(-2, c)).toBe("good");
    expect(rateValue(5, c)).toBe("partial");
    expect(rateValue(-5, c)).toBe("partial");
    expect(rateValue(-9, c)).toBe("bad");
    expect(rateValue(9, c)).toBe("bad");
  });
  it("rejects an unknown direction", () => {
    expect(() => rateValue(1, cp({ direction: "sideways", good: 1, partial: 0 }))).toThrow();
  });
  it("aggregates: majority ties go worse, worst picks worst", () => {
    expect(majority(["good", "good", "bad"])).toBe("good");
    expect(majority(["good", "bad"])).toBe("bad");
    expect(worst(["good", "partial"])).toBe("partial");
    expect(aggregate([], "worst")).toBeNull();
  });
});

describe("end to end ratings", () => {
  it("rates per step, per leg and per checkpoint from config only", () => {
    const cfg = scoring({ heel_flick: cp({ label: "Heel flick", good: 15, partial: 5 }) });
    const good = analyze(syntheticWalk({ heelFlickPx: 20 }), cfg, settings);
    const bad = analyze(syntheticWalk({ heelFlickPx: -20 }), cfg, settings);
    expect(byKey(good, "heel_flick").rating).toBe("good");
    expect(byKey(bad, "heel_flick").rating).toBe("bad");
    expect(byKey(good, "ankle_support").rating).toBe("not_configured");
  });
});

describe("overall", () => {
  const result = (rating: CheckpointResult["rating"], enabled = true) =>
    ({ key: "k", label: "", unit: "", enabled, steps: [], legs: {} as never, rating }) as CheckpointResult;

  it("is not configured when the rule is null", () => {
    expect(overallResult(null, [result("good")])).toEqual({ configured: false, score: null, verdict: null });
  });
  it("scores with a points rule and picks a verdict", () => {
    const rule = { type: "points", points: { good: 2, partial: 1, bad: 0 }, verdicts: [{ min_score: 75, label: "A" }, { min_score: 0, label: "B" }] };
    expect(overallResult(rule, [result("good"), result("partial")])).toEqual({ configured: true, score: 75, verdict: "A" });
    expect(overallResult(rule, [result("bad"), result("good", false)])).toEqual({ configured: true, score: 0, verdict: "B" });
  });
  it("rejects a malformed rule", () => {
    expect(() => overallResult({ type: "vibes" }, [])).toThrow();
  });
});
