import type { Article, Version } from "./types";
import { sourceKey } from "./types";
import { bucket, coverage, versionsOf, type Bucket } from "./coverage";

/** நாற்றிசைப் பார்வை · Four-Directions View — one Tamil Nadu story seen from Tamil, Indian-English and
 *  international media, plus official/fact-check notes. Built only from headlines we already collect. */
export type Direction = { a: Article; versions: Version[]; by: Record<Bucket, Version[]>; c: ReturnType<typeof coverage>; newest: string | null };

const WINDOW_MS = 72 * 3600e3; // reports older than this (relative to the newest one) are left out of a story
const FRESH_MS = 48 * 3600e3; // a story must have a report from the last 48 hours

export const isTamilNadu = (a: Article) => a.section === "tamilnadu" || a.districts.length > 0 || a.states.includes("tamil-nadu");

export function fourDirections(articles: Article[], limit = 10, now = Date.now()): Direction[] {
  const seen = new Set<string>();
  const out: Direction[] = [];
  for (const a of articles) {
    if (a.soft || !isTamilNadu(a) || seen.has(a.id)) continue;
    seen.add(a.id);
    const all = versionsOf(a);
    const dated = all.map((v) => (v.publishedAt ? Date.parse(v.publishedAt) : 0));
    const top = Math.max(0, ...dated);
    if (!top || now - top > FRESH_MS) continue;
    // one version per outlet, newest first, inside the story window
    const byOutlet = new Map<string, Version>();
    for (const v of [...all].sort((x, y) => (y.publishedAt ?? "").localeCompare(x.publishedAt ?? ""))) {
      if (v.publishedAt && top - Date.parse(v.publishedAt) > WINDOW_MS) continue;
      const k = sourceKey(v.source);
      if (!byOutlet.has(k)) byOutlet.set(k, v);
    }
    const versions = [...byOutlet.values()];
    if (versions.length < 2) continue;
    const by: Record<Bucket, Version[]> = { tamil: [], national: [], world: [] };
    for (const v of versions) by[bucket(v)].push(v);
    out.push({ a, versions, by, c: coverage(versions), newest: new Date(top).toISOString() });
  }
  // widest coverage first (more media types, then more outlets), then the newest
  const kinds = (d: Direction) => (["tamil", "national", "world"] as Bucket[]).filter((k) => d.c[k] > 0).length;
  out.sort((x, y) => kinds(y) - kinds(x) || y.c.total - x.c.total || (y.newest ?? "").localeCompare(x.newest ?? ""));
  return out.slice(0, limit);
}

/** How the day's top stories split across media types — shown as a one-line summary. */
export function directionSummary(list: Direction[]) {
  return {
    all: list.filter((d) => d.c.tamil && d.c.national && d.c.world).length,
    tamilOnly: list.filter((d) => d.c.only === "tamil").length,
    englishOnly: list.filter((d) => d.c.only === "national").length,
    noTamil: list.filter((d) => !d.c.tamil).length,
  };
}
