import type { Analysis, CheckpointResult, RatingOrUnset } from "../analysis/types";
import { Pill } from "./ui";

const RATING_TEXT: Record<RatingOrUnset, string> = {
  good: "Good",
  partial: "Partial",
  bad: "Needs work",
  not_configured: "Not configured",
};

const TEXT_CLASS: Record<RatingOrUnset, string> = {
  good: "text-good", partial: "text-partial", bad: "text-bad", not_configured: "text-mute",
};

const TONE: Record<RatingOrUnset, "good" | "partial" | "bad" | "mute"> = {
  good: "good", partial: "partial", bad: "bad", not_configured: "mute",
};

export function fmt(v: number | null, unit: string): string {
  if (v === null) return "–";
  const sign = v > 0 ? "+" : "";
  const short = unit.startsWith("%") ? "%" : unit === "degrees" ? "°" : ` ${unit}`;
  return `${sign}${v.toFixed(1)}${short}`;
}

export function OverallCard({ analysis }: { analysis: Analysis }) {
  const { overall, steps } = analysis;
  return (
    <div className="relative overflow-hidden rounded-3xl border border-line bg-panel p-5">
      <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-lime/10 blur-2xl" />
      <div className="text-xs font-semibold uppercase tracking-[0.14em] text-mute">Overall</div>
      {overall.score !== null ? (
        <div className="mt-1 flex items-end gap-3">
          <div className="font-display text-6xl font-extrabold tabular-nums text-lime">{overall.score}</div>
          {overall.verdict && <div className="pb-2 text-lg font-semibold">{overall.verdict}</div>}
        </div>
      ) : (
        <div className="mt-2">
          <div className="font-display text-2xl font-bold">{overall.configured ? "Not enough to score" : "Score rule not configured"}</div>
          <p className="mt-1 text-sm text-mute">
            {overall.configured
              ? "No checkpoint could be rated on this clip."
              : "Add your overall rule and thresholds in scoring.json to see a score here."}
          </p>
        </div>
      )}
      <div className="mt-3 text-xs text-mute">{steps.length} steps judged</div>
    </div>
  );
}

export function CheckpointCard({ c }: { c: CheckpointResult }) {
  const counted = c.steps.filter((s) => s.value !== null).length;
  return (
    <div className="rounded-2xl border border-line bg-panel p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="font-semibold">{c.label}</div>
          {!c.enabled && <Pill>beta</Pill>}
        </div>
        {c.rating ? <Pill tone={TONE[c.rating]}>{RATING_TEXT[c.rating]}</Pill> : <Pill>No data</Pill>}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {(["left", "right"] as const).map((side) => {
          const leg = c.legs[side];
          return (
            <div key={side} className="rounded-xl bg-panel-2 p-3">
              <div className="text-[11px] capitalize text-mute">{side} leg</div>
              <div className="mt-0.5 font-display text-lg font-bold tabular-nums">{fmt(leg.median, c.unit)}</div>
              {leg.rating && <div className={`text-[11px] ${TEXT_CLASS[leg.rating]}`}>{RATING_TEXT[leg.rating]}</div>}
            </div>
          );
        })}
      </div>
      <div className="mt-2 text-[11px] text-mute">Median of {counted} steps · {c.unit}</div>
    </div>
  );
}
