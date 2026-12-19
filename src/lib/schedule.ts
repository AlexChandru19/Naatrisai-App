import { FEEDS, MARKET_FEEDS, FACTCHECKERS } from "./sources";
import { DISTRICTS, STATES, WORLD_REGIONS } from "./geo";
import { TOPICS } from "./topics";

/**
 * Cron plan for the Cloudflare free build (pure data: imported by the Worker entry and by the task runner).
 * One cron fire per minute; minute % 10 is the "slot" inside a 10-minute cycle:
 *   slots 0-3  feed + market/misc data tasks      (each runs in its own tiny invocation)
 *   slots 4-5  merge tasks (grp:*) that read the fresh per-feed snapshots
 *   slots 6-9  page renders (HTML/JSON stored in D1 and served by the Worker with almost no CPU)
 * Slow classes (stories, stocks, districts…) re-render every 30 minutes (cycle % 3).
 */
export const SECTORS = ["it", "bank", "pharma", "auto", "fmcg", "metal"];
export const INDEXES = ["^NSEI", "^BSESN", "^NSEBANK"];

export const FEED_IDS = [
  ...FEEDS.map((f) => f.id),
  ...MARKET_FEEDS.map((_, i) => `mf${i}`),
  ...FACTCHECKERS.map((_, i) => `fc${i}`),
  "jn0", "jn1",
];
export const GRP_IDS = ["all", "tamilnadu", "india", "world", "market", "fact", "jobs"];
export const MISC_IDS = ["markets", "movers", "global", "nifty50list", "next50list", "board50", ...SECTORS.map((s) => `sector:${s}`), "bullion", "fuel", "cricket", "sports", "videos", "live", "alerts", "holidays", "otd", "tnpsc", "navs"];

/** Pages and JSON endpoints rendered every cycle. */
export const HUB_PATHS = [
  "/", "/tamilnadu", "/india", "/world", "/markets", "/markets/nifty50", "/markets/news", "/markets/ipo", "/markets/calculators", "/markets/mandi", "/markets/mutual-funds", "/markets/watchlist",
  "/bulletin", "/briefing", "/developing", "/coverage", "/four-directions", "/discover", "/following", "/trending", "/alerts", "/live", "/sports", "/map", "/photos", "/for-you", "/sources", "/status", "/factcheck", "/jobs", "/exam-digest", "/calendar",
  "/feed.xml", "/api/latest", "/api/live", "/api/gold", "/api/bulletin", "/api/market/list",
];
/** Rarely changing pages: re-rendered every 6 hours. */
export const STATIC_PATHS = ["/about", "/corrections", "/offline", "/panchangam", "/rss", "/saved", "/topics", "/watchwords"];

const h = (s: string) => { let x = 5381; for (let i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) | 0; return x >>> 0; };

export type Plan = { data: string[]; render: string[] };
/** `stories` and `stocks` come from the small `meta:*` snapshots written by the merge / list tasks. */
export function plan(minute: number, meta: { stories?: string[]; stocks?: string[] }): Plan {
  const slot = minute % 10, cycle = Math.floor(minute / 10);
  const data: string[] = [];
  FEED_IDS.forEach((id, i) => { if (i % 4 === slot) data.push(`feed:${id}`); });
  const quick = ["markets", "movers", "global"];
  if (slot === 1 || slot === 5) for (const q of quick) data.push(`m:${q}`);
  if (slot === 0) data.push("m:nifty50list", "m:next50list");
  const rest = [...MISC_IDS.filter((x) => !quick.includes(x) && !x.endsWith("list")), ...INDEXES.map((s) => `detail:${s}`), ...(meta.stocks ?? []).map((s) => `detail:${s}`)];
  rest.forEach((id, i) => { if (i % 4 === slot) data.push(`m:${id}`); });
  GRP_IDS.forEach((id, i) => { if (slot === 4 + (i % 2)) data.push(`grp:${id}`); });
  const render: string[] = [];
  if (slot >= 6) {
    const mine = (p: string, every: number) => h(p) % every === cycle % every && h(p) % 4 === slot - 6;
    for (const p of HUB_PATHS) if (h(p) % 4 === slot - 6) render.push(p);
    for (const t of TOPICS) { const p = `/topic/${t.slug}`; if (h(p) % 4 === slot - 6) render.push(p); }
    for (const p of STATIC_PATHS) if (mine(p, 36)) render.push(p);
    const slow = [
      ...(meta.stories ?? []).map((id) => `/story/${id}`),
      ...(meta.stocks ?? []).map((s) => `/markets/stock/${encodeURIComponent(s)}`),
      ...INDEXES.map((s) => `/markets/stock/${encodeURIComponent(s)}`),
      ...SECTORS.map((s) => `/markets/sector/${s}`),
      ...DISTRICTS.map((d) => `/tamilnadu/${d.slug}`), ...STATES.map((s) => `/india/${s.slug}`), ...WORLD_REGIONS.map((r) => `/world/${r.slug}`),
    ];
    for (const p of slow) if (h(p) % 3 === cycle % 3 && h(p) % 4 === slot - 6) render.push(p);
  }
  return { data, render };
}

const CLASSES = ["/topic/", "/story/", "/markets/stock/", "/markets/sector/", "/tamilnadu/", "/india/", "/world/"];
const STORED = new Set([...HUB_PATHS, ...STATIC_PATHS]);
/** Paths whose rendered output is kept in D1 and served by the Worker entry without loading Next. */
export const isStoredPath = (p: string) => STORED.has(p) || CLASSES.some((c) => p.startsWith(c) && p.length > c.length && !p.slice(c.length).includes("/"));
