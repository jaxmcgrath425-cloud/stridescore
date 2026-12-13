import appConfig from "../config/app.json";
import scoring from "../config/scoring.json";
import { Button, Logo, Pill } from "../components/ui";

const steps = [
  { n: "1", title: "Film from behind", body: "Phone at hip height. Walk straight away for about 10 steps." },
  { n: "2", title: "We track your stride", body: "Heels, ankles and knees are tracked on your phone. Video never leaves it." },
  { n: "3", title: "Get your score", body: "See each checkpoint, replay the overlay, and get routines for weak spots." },
];

export default function Home({ onRecord, onImport }: { onRecord: () => void; onImport: () => void }) {
  const checkpoints = Object.entries(scoring.checkpoints).filter(
    ([, c]) => !("enabled" in c) || c.enabled,
  );
  return (
    <div className="glow safe-top safe-bottom flex min-h-dvh flex-col px-5">
      <header className="rise flex items-center gap-3 pt-2">
        <Logo />
        <div>
          <div className="font-display text-[19px] font-bold tracking-tight">{appConfig.app.name}</div>
          <div className="text-xs text-mute">{appConfig.app.tagline}</div>
        </div>
      </header>

      <section className="rise mt-10" style={{ animationDelay: "60ms" }}>
        <h1 className="font-display text-[40px] font-extrabold leading-[1.02] tracking-tight">
          How good is<br />your <span className="text-lime">walk</span>?
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-mute">
          Film a short walk from behind. Get a score on each checkpoint and what to work on next.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {checkpoints.map(([key, c]) => <Pill key={key} tone="lime">{c.label}</Pill>)}
        </div>
      </section>

      <section className="rise mt-8 space-y-3" style={{ animationDelay: "120ms" }}>
        <Button onClick={onRecord}>
          <span className="inline-flex items-center gap-2">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="7" /></svg>
            Record a walk
          </span>
        </Button>
        <Button variant="ghost" onClick={onImport}>Import a video</Button>
      </section>

      <section className="rise mt-10 space-y-3" style={{ animationDelay: "180ms" }}>
        <div className="text-xs font-semibold uppercase tracking-[0.14em] text-mute">How it works</div>
        {steps.map((s) => (
          <div key={s.n} className="flex gap-4 rounded-2xl border border-line bg-panel p-4">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-lime/15 text-sm font-bold text-lime">{s.n}</div>
            <div>
              <div className="font-semibold">{s.title}</div>
              <div className="mt-0.5 text-sm leading-snug text-mute">{s.body}</div>
            </div>
          </div>
        ))}
      </section>

      <footer className="mt-auto pt-10 text-center text-[11px] leading-relaxed text-mute/80">
        {appConfig.app.disclaimer}
        <br />General movement practice, not medical advice.
      </footer>
    </div>
  );
}
