import scoring from "../config/scoring.json";
import appConfig from "../config/app.json";

function show(v: unknown): string {
  return v === null || v === undefined ? "not configured" : String(v);
}

/** Shows every threshold the app is using, and flags the ones still missing. */
export default function ConfigDebug() {
  return (
    <div className="mt-4 space-y-3 rounded-2xl border border-line bg-panel p-4 font-mono text-[12px]">
      <div className="font-sans text-xs font-semibold uppercase tracking-[0.14em] text-mute">Scoring config</div>
      {Object.entries(scoring.checkpoints).map(([key, c]) => (
        <div key={key} className="rounded-xl bg-panel-2 p-3">
          <div className="flex justify-between font-sans text-sm font-semibold">
            <span>{c.label}</span>
            {"enabled" in c && <span className={c.enabled ? "text-good" : "text-mute"}>{c.enabled ? "enabled" : "beta, off"}</span>}
          </div>
          <Row k="good" v={c.good} unit={c.unit} />
          <Row k="partial" v={c.partial} unit={c.unit} />
          <Row k="direction" v={c.direction} />
          {"target" in c && <Row k="target" v={c.target} unit={c.unit} />}
        </div>
      ))}
      <div className="rounded-xl bg-panel-2 p-3"><Row k="overall rule" v={scoring.overall_verdict.rule} /></div>
      <div className="font-sans text-xs font-semibold uppercase tracking-[0.14em] text-mute">Quality gate</div>
      <div className="rounded-xl bg-panel-2 p-3">
        {Object.entries(appConfig.quality_gate).filter(([k]) => !k.startsWith("_")).map(([k, v]) => <Row key={k} k={k} v={v} />)}
      </div>
    </div>
  );
}

function Row({ k, v, unit }: { k: string; v: unknown; unit?: string }) {
  const missing = v === null || v === undefined;
  return (
    <div className="mt-1 flex justify-between gap-3">
      <span className="text-mute">{k}</span>
      <span className={missing ? "text-partial" : "text-white"}>{show(v)}{!missing && unit ? ` ${unit}` : ""}</span>
    </div>
  );
}
