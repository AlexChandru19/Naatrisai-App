import type { Article } from "./types";
import { sourceCount, sourceKey } from "./types";
import { runningStory } from "./tamil";
import { isRoutinePrice } from "./rank";
export { pickLeads } from "./rank";
export const newest = (list: Article[]) => [...list].sort((a, b) => (b.publishedAt ? Date.parse(b.publishedAt) : 0) - (a.publishedAt ? Date.parse(a.publishedAt) : 0));
/** Breaking ticker: newest hard-news items from the last 6 hours (soft items excluded). */
export const tickerPick = (list: Article[]) => newest(list).filter((a) => !a.soft && a.publishedAt && Date.now() - Date.parse(a.publishedAt) < 6 * 3600e3).slice(0, 16);

/**
 * Dedicated top-N for one content language (computed on the server from the full ranked list, so a
 * Tamil-only / English-only reader doesn't just get the leftovers of the mixed-language hero).
 * Hard news only; a story needs a thumbnail unless it is corroborated by 2+ outlets; at most 2 stories
 * per outlet (except stories corroborated by 3+ outlets) and 1 per named running story (Mekedatu, Annan Seer…).
 */
export function pickLangTop(ranked: Article[], lang: "ta" | "en", n = 5): Article[] {
  // Routine daily price bulletins (gold/silver/fuel rates) never take a top-5 slot.
  const base = ranked.filter((a) => a.lang === lang && !a.soft && !isRoutinePrice(a.title));
  const hard = base.filter((a) => !["cinema", "spiritual"].includes(a.topics[0] ?? ""));
  // Order by editorial score (the list order also carries diversity penalties meant for long lists).
  const pool = [...(hard.length >= n ? hard : base)].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const ok = (a: Article) => !!a.image || sourceCount(a) >= 2;
  const out: Article[] = [];
  const perSrc: Record<string, number> = {}, events = new Set<string>();
  const take = (a: Article, strict: boolean) => {
    if (out.includes(a)) return;
    const k = sourceKey(a.source);
    const e = lang === "ta" ? runningStory(a.title) : null;
    // per-outlet cap of 2, except for widely corroborated stories (3+ outlets), which should not be pushed out
    // just because their displayed version happens to come from an outlet already shown twice
    if (strict && (((perSrc[k] ?? 0) >= 2 && sourceCount(a) < 3) || (e && events.has(e)))) return;
    out.push(a); perSrc[k] = (perSrc[k] ?? 0) + 1; if (e) events.add(e);
  };
  for (const a of pool) { if (out.length >= n) break; if (ok(a)) take(a, true); }
  for (const a of pool) { if (out.length >= n) break; take(a, true); }
  for (const a of pool) { if (out.length >= n) break; take(a, false); }
  return out;
}
