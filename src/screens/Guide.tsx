import type { ReactNode } from "react";
import { Button, TopBar } from "../components/ui";

const tips: { icon: ReactNode; title: string; body: string }[] = [
  {
    icon: <path d="M4 20h16M8 20V9h8v11M10 9V5h4v4" />,
    title: "Phone at hip height",
    body: "Prop it on a steady surface. No hand-holding, so the video stays still.",
  },
  {
    icon: <path d="M12 3v14M7 12l5 5 5-5M5 21h14" />,
    title: "Walk straight away",
    body: "Start right in front of the camera and walk away in a straight line for about 10 steps.",
  },
  {
    icon: <path d="M7 3h10l-1 9H8L7 3zM8 12l-1 9M16 12l1 9" />,
    title: "Show your ankles",
    body: "Fitted shorts or pants. Bare feet or light shoes so heels and ankles are clear.",
  },
  {
    icon: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
    title: "Even light, just you",
    body: "Bright, even light and nobody else in frame.",
  },
];

export default function Guide({ onBack, onRecord, onImport }: { onBack: () => void; onRecord: () => void; onImport: () => void }) {
  return (
    <div className="safe-bottom flex min-h-dvh flex-col">
      <TopBar title="Filming guide" onBack={onBack} />
      <div className="px-5">
        <FilmDiagram />
        <div className="mt-6 space-y-3">
          {tips.map((t, i) => (
            <div key={t.title} className="rise flex gap-4 rounded-2xl border border-line bg-panel p-4" style={{ animationDelay: `${i * 50}ms` }}>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-lime/12 text-lime">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{t.icon}</svg>
              </div>
              <div>
                <div className="font-semibold">{t.title}</div>
                <div className="mt-0.5 text-sm leading-snug text-mute">{t.body}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-auto space-y-3 px-5 pt-8">
        <Button onClick={onRecord}>I'm set up, start recording</Button>
        <Button variant="ghost" onClick={onImport}>Import a video instead</Button>
      </div>
    </div>
  );
}

/** Simple top-down sketch: phone, then a walker moving away. */
function FilmDiagram() {
  return (
    <div className="rise overflow-hidden rounded-3xl border border-line bg-panel">
      <svg viewBox="0 0 340 150" className="block w-full">
        <defs>
          <linearGradient id="path" x1="0" x2="1">
            <stop offset="0" stopColor="#c6ff3d" stopOpacity="0.9" />
            <stop offset="1" stopColor="#c6ff3d" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect x="24" y="58" width="22" height="36" rx="5" fill="#1b2320" stroke="#8a9691" strokeWidth="2" />
        <circle cx="35" cy="66" r="3" fill="#c6ff3d" />
        <path d="M50 76 L120 46 M50 76 L120 106" stroke="#c6ff3d" strokeOpacity="0.35" strokeDasharray="4 4" strokeWidth="1.5" />
        <rect x="90" y="72" width="230" height="8" rx="4" fill="url(#path)" />
        {[110, 150, 190, 230, 270].map((x, i) => (
          <g key={x} opacity={1 - i * 0.17}>
            <ellipse cx={x} cy={i % 2 ? 84 : 68} rx="9" ry="5" fill="#f3f6f4" />
          </g>
        ))}
        <text x="35" y="118" fill="#8a9691" fontSize="11" textAnchor="middle">Phone</text>
        <text x="200" y="118" fill="#8a9691" fontSize="11" textAnchor="middle">Walk away, ~10 steps</text>
      </svg>
    </div>
  );
}
