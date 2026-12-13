import { useEffect, useMemo, useRef, useState } from "react";
import { COLORS, drawMarkers, drawPose, frameAt, type Marker } from "../pose/draw";
import { L, LEG } from "../pose/landmarks";
import { analyze } from "../analysis/analyze";
import type { Analysis, AnalysisSettings, ScoringConfig } from "../analysis/types";
import scoring from "../config/scoring.json";
import appConfig from "../config/app.json";
import { CheckpointCard, OverallCard, fmt } from "../components/Results";
import type { PoseTrack } from "../pose/types";
import { TopBar } from "../components/ui";
import ConfigDebug from "../components/ConfigDebug";

const SPEEDS = [0.25, 0.5, 1];
const FOOT_POINTS = [L.leftHeel, L.rightHeel, L.leftFootIndex, L.rightFootIndex];

export default function Replay({ file, track, onBack }: { file: File; track: PoseTrack; onBack: () => void }) {
  const url = useMemo(() => URL.createObjectURL(file), [file]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(0.5);
  const [time, setTime] = useState(0);
  const [showDebug, setShowDebug] = useState(false);

  const analysis = useMemo<Analysis | { error: string }>(() => {
    try {
      return analyze(track, scoring as ScoringConfig, appConfig.analysis as AnalysisSettings);
    } catch (e) {
      return { error: e instanceof Error ? e.message : "Analysis failed." };
    }
  }, [track]);

  const stats = useMemo(() => {
    const n = track.frames.length || 1;
    const withPose = track.frames.filter((f) => f.landmarks).length;
    const feet = track.frames.filter((f) => f.landmarks && FOOT_POINTS.every((i) => f.landmarks![i].visibility > 0.5)).length;
    const multi = track.frames.filter((f) => f.peopleCount > 1).length;
    return { tracked: withPose / n, feet: feet / n, multi, n: track.frames.length };
  }, [track]);

  // Draw loop: keeps the overlay in step with the video while playing or scrubbing.
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const v = videoRef.current, c = canvasRef.current;
      if (v && c) {
        const dpr = window.devicePixelRatio || 1;
        const w = c.clientWidth * dpr, h = c.clientHeight * dpr;
        if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
        const ctx = c.getContext("2d")!;
        ctx.clearRect(0, 0, w, h);
        const f = frameAt(track.frames, v.currentTime);
        if (f?.landmarks) {
          drawPose(ctx, f.landmarks, w, h);
          if (!("error" in analysis)) drawMarkers(ctx, markersAt(analysis, f.landmarks, v.currentTime), w, h);
        }
        setTime(v.currentTime);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [track, analysis]);

  useEffect(() => { if (videoRef.current) videoRef.current.playbackRate = speed; }, [speed]);

  const toggle = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) { v.play(); } else { v.pause(); }
  };

  const step = (dir: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    v.currentTime = Math.max(0, Math.min(track.duration, v.currentTime + dir / track.fps));
  };

  return (
    <div className="safe-bottom min-h-dvh">
      <TopBar title="Results" onBack={onBack}
        right={<button type="button" onClick={() => setShowDebug((s) => !s)} className="text-xs font-semibold text-mute">{showDebug ? "Close" : "Debug"}</button>} />

      <div className="px-4">
        <div className="relative mx-auto overflow-hidden rounded-3xl border border-line bg-black"
          style={{ aspectRatio: `${track.width} / ${track.height}`, maxHeight: "62vh" }}>
          <video ref={videoRef} src={url} playsInline muted loop
            className="absolute inset-0 h-full w-full object-fill"
            onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
          <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
          <div className="absolute left-3 top-3 flex gap-1.5">
            <Legend color={COLORS.left} label="Left" />
            <Legend color={COLORS.right} label="Right" />
          </div>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <button type="button" onClick={() => step(-1)} className="h-11 w-11 rounded-full bg-panel-2 text-white/80" aria-label="Previous frame">‹</button>
          <button type="button" onClick={toggle} className="flex h-14 w-14 items-center justify-center rounded-full bg-lime text-ink" aria-label={playing ? "Pause" : "Play"}>
            {playing
              ? <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
              : <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>}
          </button>
          <button type="button" onClick={() => step(1)} className="h-11 w-11 rounded-full bg-panel-2 text-white/80" aria-label="Next frame">›</button>
          <div className="ml-auto flex rounded-full bg-panel-2 p-1">
            {SPEEDS.map((s) => (
              <button type="button" key={s} onClick={() => setSpeed(s)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ${speed === s ? "bg-white text-ink" : "text-mute"}`}>
                {s}×
              </button>
            ))}
          </div>
        </div>

        <input type="range" min={0} max={track.duration} step={1 / track.fps} value={time}
          onChange={(e) => { const v = videoRef.current; if (v) { v.pause(); v.currentTime = +e.target.value; } }}
          className="mt-4 w-full accent-[#c6ff3d]" />

        <div className="mt-4 grid grid-cols-3 gap-2">
          <Stat label="Body found" value={`${Math.round(stats.tracked * 100)}%`} />
          <Stat label="Feet visible" value={`${Math.round(stats.feet * 100)}%`} />
          <Stat label="Frames" value={`${stats.n}`} />
        </div>
        {stats.multi > 0 && (
          <p className="mt-3 rounded-2xl border border-partial/30 bg-partial/10 p-3 text-sm text-partial">
            More than one person was seen in {stats.multi} frames.
          </p>
        )}

        {"error" in analysis ? (
          <p className="mt-4 rounded-2xl border border-bad/30 bg-bad/10 p-4 text-sm text-bad">{analysis.error}</p>
        ) : (
          <div className="mt-4 space-y-3">
            <OverallCard analysis={analysis} />
            {analysis.checkpoints.filter((c) => c.enabled || showDebug).map((c) => <CheckpointCard key={c.key} c={c} />)}
          </div>
        )}

        {showDebug && <ConfigDebug />}
      </div>
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold backdrop-blur">
      <span className="h-2 w-2 rounded-full" style={{ background: color }} />{label}
    </span>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-line bg-panel p-3">
      <div className="font-display text-xl font-bold tabular-nums">{value}</div>
      <div className="text-[11px] text-mute">{label}</div>
    </div>
  );
}

/** Labels shown on the replay for steps whose toe-off is within ~0.3 s of now. */
function markersAt(a: Analysis, pts: { x: number; y: number }[], t: number): Marker[] {
  const out: Marker[] = [];
  for (const c of a.checkpoints) {
    if (!c.enabled) continue;
    for (const s of c.steps) {
      if (s.value === null || Math.abs(s.t - t) > 0.3) continue;
      const leg = LEG[s.side];
      const at = c.key === "heel_flick" ? pts[leg.heel] : c.key === "ankle_support" ? pts[leg.ankle] : pts[leg.knee];
      if (at) out.push({ x: at.x, y: at.y, label: `${c.label} ${fmt(s.value, c.unit)}`, rating: s.rating });
    }
  }
  return out;
}
