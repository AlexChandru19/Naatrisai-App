import Link from "next/link";
import { L } from "./providers";

/** Coverage Compass shortcuts: Coverage Lens and Four-Directions View, shown on Home and the Daily Briefing. */
export function CompassLinks({ className = "" }: { className?: string }) {
  const cls = "inline-flex items-center gap-1.5 rounded-full border border-peacock-600/40 bg-white px-3 py-1.5 hover:bg-peacock-600/10 dark:border-white/15 dark:bg-ink-900";
  return (
    <nav aria-label="Coverage Compass · கவரேஜ் திசைகாட்டி" data-compass className={"flex flex-wrap items-center gap-2 text-sm font-bold " + className}>
      <span className="text-xs font-extrabold uppercase tracking-wider opacity-70">🧭 <L ta="கவரேஜ் திசைகாட்டி" en="Coverage Compass" /></span>
      <Link href="/coverage" className={cls}>🔍 <L ta="கவரேஜ் லென்ஸ்" en="Coverage Lens" /></Link>
      <Link href="/four-directions" className={cls}>🧭 <L ta="நாற்றிசைப் பார்வை" en="Four-Directions View" /></Link>
    </nav>
  );
}
