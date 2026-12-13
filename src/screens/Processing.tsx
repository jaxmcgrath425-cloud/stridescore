import { useEffect, useState } from "react";
import { processVideo, VideoError, type ProgressInfo } from "../pose/processVideo";
import type { PoseTrack } from "../pose/types";
import { Button, TopBar } from "../components/ui";

const labels: Record<ProgressInfo["stage"], string> = {
  "loading-model": "Loading the body tracker",
  "reading-video": "Reading your video",
  tracking: "Tracking heels, ankles and knees",
};

export default function Processing({ file, onDone, onCancel }: { file: File; onDone: (t: PoseTrack) => void; onCancel: () => void }) {
  const [progress, setProgress] = useState<ProgressInfo>({ stage: "loading-model", fraction: 0 });
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [started] = useState(() => Date.now());
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const elapsed = Math.round((now - started) / 1000);

  useEffect(() => {
    const ctrl = new AbortController();
    // Dev-only hook so UI tests can inject a known pose track instead of running the model.
    const injected = import.meta.env.DEV ? (window as { __STRIDE_TEST_TRACK__?: PoseTrack }).__STRIDE_TEST_TRACK__ : undefined;
    (injected ? Promise.resolve(injected) : processVideo(file, setProgress, ctrl.signal))
      .then((t) => { if (!ctrl.signal.aborted) onDone(t); })
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        // Our own errors are written for people; library errors are not, so keep those in the small print.
        setError(e instanceof VideoError || (e instanceof Error && !/packet|stream|calculator|graph/i.test(e.message))
          ? e.message
          : "Something went wrong while analyzing this video. Tap Try again.");
        const info = `${file.type || "unknown type"}, ${(file.size / 1e6).toFixed(1)} MB`;
        setErrorCode(`${e instanceof VideoError ? e.code : e instanceof Error ? e.message.slice(0, 120) : "unknown"} · ${info}`);
        console.error("[processing]", e);
      });
    return () => ctrl.abort();
  }, [file, onDone, attempt]);

  const pct = Math.round(progress.fraction * 100);
  const r = 70, c = 2 * Math.PI * r;

  return (
    <div className="glow safe-bottom flex min-h-dvh flex-col">
      <TopBar title="Analyzing" onBack={onCancel} />
      <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
        {error ? (
          <>
            <div className="text-lg font-semibold">We couldn't process that video</div>
            <p className="mt-2 text-sm text-mute">{error}</p>
            {errorCode && <p className="mt-3 break-all font-mono text-[11px] text-mute/60">{errorCode}</p>}
            <Button className="mt-8" onClick={() => { setError(null); setErrorCode(null); setProgress({ stage: "loading-model", fraction: 0 }); setAttempt((a) => a + 1); }}>Try again</Button>
            <Button variant="ghost" className="mt-3" onClick={onCancel}>Back to start</Button>
          </>
        ) : (
          <>
            <div className="relative h-44 w-44">
              <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90">
                <circle cx="80" cy="80" r={r} fill="none" stroke="#26302c" strokeWidth="10" />
                <circle
                  cx="80" cy="80" r={r} fill="none" stroke="#c6ff3d" strokeWidth="10" strokeLinecap="round"
                  strokeDasharray={c} strokeDashoffset={c * (1 - progress.fraction)}
                  style={{ transition: "stroke-dashoffset 0.25s ease" }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <div className="font-display text-4xl font-extrabold tabular-nums">{progress.stage === "tracking" ? `${pct}%` : "…"}</div>
              </div>
            </div>
            <div className="mt-8 text-lg font-semibold">{labels[progress.stage]}</div>
            <p className="mt-2 max-w-xs text-sm text-mute">
              {progress.stage === "loading-model"
                ? "First time only: downloading about 25 MB. Keep this screen open."
                : "Everything runs on this device. Your video is never uploaded."}
            </p>
            <p className="mt-4 text-xs tabular-nums text-mute/70">
              {progress.total ? `Frame ${progress.done} of ${progress.total} · ` : ""}
              {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")} elapsed
              {progress.stage === "tracking" && progress.fraction > 0.05 &&
                ` · about ${left(elapsed / progress.fraction - elapsed)} left`}
            </p>
          </>
        )}
      </div>
      {!error && (
        <div className="px-5"><Button variant="ghost" onClick={onCancel}>Cancel</Button></div>
      )}
    </div>
  );
}

function left(sec: number): string {
  return sec < 60 ? `${Math.max(1, Math.round(sec))}s` : `${Math.ceil(sec / 60)} min`;
}
