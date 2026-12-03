import { careWords } from "./Care.words";

// The live rider score on Experiences (Care, 2026-12-03; W04; lib/care-server.ts riderScore): "92% of riders gave us 9
// or 10 last month · from 140 ratings", a star before it. Drawn only with a score (null hides it).
export default function RiderScore({ score, locale, className }: { score: { pct: number; n: number } | null; locale: string; className: string }) {
  if (!score) return null;
  const text = careWords(locale).score.replace("{0}", String(score.pct)).replace("{1}", String(score.n));
  return (
    <p className={`xp-score ${className}`} data-score={score.pct}>
      <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M12 2.8l2.75 5.6 6.15.9-4.45 4.33 1.05 6.12L12 16.86l-5.5 2.9 1.05-6.13L3.1 9.3l6.15-.9z" fill="currentColor" /></svg>
      <span>{text}</span>
    </p>
  );
}
