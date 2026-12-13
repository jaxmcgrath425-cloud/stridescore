import type { ReactNode } from "react";

export function Button({
  children, onClick, variant = "primary", className = "",
}: { children: ReactNode; onClick?: () => void; variant?: "primary" | "ghost"; className?: string }) {
  const base = "w-full rounded-2xl px-5 py-4 text-[17px] font-semibold transition active:scale-[0.98]";
  const styles = variant === "primary"
    ? "bg-lime text-ink shadow-[0_8px_30px_-8px_rgba(198,255,61,0.55)]"
    : "bg-panel-2 text-white border border-line";
  return <button type="button" onClick={onClick} className={`${base} ${styles} ${className}`}>{children}</button>;
}

export function TopBar({ title, onBack, right }: { title?: string; onBack?: () => void; right?: ReactNode }) {
  return (
    <div className="safe-top sticky top-0 z-10 flex items-center justify-between bg-ink/80 px-5 pb-3 backdrop-blur">
      <button type="button" onClick={onBack} className={`-ml-2 flex h-10 w-10 items-center justify-center rounded-full text-white/80 ${onBack ? "" : "invisible"}`} aria-label="Back">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
      </button>
      <div className="text-[15px] font-semibold text-white/90">{title}</div>
      <div className="flex h-10 w-10 items-center justify-center">{right}</div>
    </div>
  );
}

export function Logo({ size = 36 }: { size?: number }) {
  return <img src={`${import.meta.env.BASE_URL}icon.svg`} width={size} height={size} alt="" className="rounded-[22%]" />;
}

export function Pill({ children, tone = "mute" }: { children: ReactNode; tone?: "mute" | "good" | "partial" | "bad" | "lime" }) {
  const tones = {
    mute: "bg-white/5 text-mute border-line",
    good: "bg-good/10 text-good border-good/30",
    partial: "bg-partial/10 text-partial border-partial/30",
    bad: "bg-bad/10 text-bad border-bad/30",
    lime: "bg-lime/10 text-lime border-lime/30",
  };
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}
