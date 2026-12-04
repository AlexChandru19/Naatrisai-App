import { AsyncLocalStorage } from "node:async_hooks";
import { getCloudflareContext } from "@opennextjs/cloudflare";

/**
 * Snapshot store for the Cloudflare free-plan build.
 *
 * Request paths never fetch upstream sites: every network-touching data function is wrapped with snap(). On Workers it
 * reads a precomputed JSON snapshot from D1 (written by cron-driven refresh tasks). Without a snapshot it runs the original
 * function in "offline" mode (global fetch rejects), so the existing try/catch paths return their normal empty values.
 * Outside Workers (next dev / next build) snap() is a no-op and the functions run live as before.
 */
export type Ctx = { live?: string; offline?: boolean; cache?: Map<string, unknown> };
const G = globalThis as unknown as { __nt_als?: AsyncLocalStorage<Ctx>; __nt_fetch?: typeof fetch };
export const netLog = () => (globalThis as unknown as { __nt_net?: string[] }).__nt_net ?? [];
export const als: AsyncLocalStorage<Ctx> = (G.__nt_als ??= new AsyncLocalStorage<Ctx>());
if (!G.__nt_fetch) {
  const orig = globalThis.fetch.bind(globalThis);
  G.__nt_fetch = orig;
  const NET: string[] = ((globalThis as unknown as { __nt_net?: string[] }).__nt_net ??= []);
  globalThis.fetch = (async (...a: Parameters<typeof fetch>) => {
    if (als.getStore()?.offline) throw new Error("offline (no snapshot)");
    const host = (() => { try { return new URL(String(a[0] instanceof Request ? a[0].url : a[0])).host; } catch { return "?"; } })();
    try { const r = await orig(...a); if (!r.ok && als.getStore()?.live) NET.push(`${host}:${r.status}`); return r; }
    catch (e) { if (als.getStore()?.live) NET.push(`${host}:${String(e).slice(0, 40)}`); throw e; }
  }) as typeof fetch;
}

const IS_WORKER = typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
export function db(): D1Database | null {
  if (!IS_WORKER) return null;
  try { return ((getCloudflareContext().env as unknown as { SNAP_DB?: D1Database }).SNAP_DB) ?? null; } catch { return null; }
}

export async function snapGet<T>(k: string): Promise<T | null> {
  const c = als.getStore()?.cache;
  if (c?.has(k)) return c.get(k) as T | null;
  const d = db(); if (!d) return null;
  try {
    const r = await d.prepare("SELECT v FROM snap WHERE k=?").bind(k).first<{ v: string }>();
    const v = r ? (JSON.parse(r.v) as T) : null;
    c?.set(k, v);
    return v;
  } catch { return null; }
}
/** One query for many keys; results are kept in the per-request cache so later snapGet() calls are free. */
export async function snapPrime(keys: string[]) {
  const s = als.getStore(); const d = db(); if (!d || !s) return;
  s.cache ??= new Map();
  const need = keys.filter((k) => !s.cache!.has(k));
  for (let i = 0; i < need.length; i += 90) {
    const part = need.slice(i, i + 90);
    const rs = await d.prepare(`SELECT k, v FROM snap WHERE k IN (${part.map(() => "?").join(",")})`).bind(...part).all<{ k: string; v: string }>();
    for (const k of part) s.cache.set(k, null);
    for (const r of rs.results ?? []) s.cache.set(r.k, JSON.parse(r.v));
  }
}
export async function snapPut(k: string, v: unknown) {
  const d = db(); if (!d) return;
  await d.prepare("INSERT INTO snap(k,v,t) VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v, t=excluded.t").bind(k, JSON.stringify(v), Date.now()).run();
}

const short = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
const LISTY = ["articles", "quotes", "stocks", "cities", "matches", "leagues", "list", "items", "gainers", "channels", "alerts"];
/** Don't overwrite a good snapshot with a failed (all-empty) refresh. */
const usable = (v: unknown) => {
  if (v == null) return false;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    const lists = LISTY.filter((k) => Array.isArray(o[k]));
    if (lists.length && lists.every((k) => (o[k] as unknown[]).length === 0)) return false;
  }
  return true;
};

export type Snapped<A extends unknown[], R> = ((...a: A) => Promise<R>) & { key: (...a: A) => string; refresh: (...a: A) => Promise<R | null>; prev: (...a: A) => Promise<R | null> };
export function snap<A extends unknown[], R>(name: string, fn: (...a: A) => Promise<R>, keyOf?: (...a: A) => string): Snapped<A, R> {
  const key = (...a: A) => `${name}:${keyOf ? keyOf(...a) : a.length ? short(JSON.stringify(a)) : ""}`;
  const run = async (...a: A): Promise<R> => {
    if (!db()) return fn(...a);
    const k = key(...a);
    const s = als.getStore();
    if (s?.live === k) {
      const v = await fn(...a);
      if (usable(v)) await snapPut(k, v);
      return v;
    }
    const hit = await snapGet<R>(k);
    if (hit !== null) return hit;
    // inside a refresh task, nested data functions (e.g. a stock page's chart) may fetch live; feed/grp merges never do
    if (s?.live && name !== "feed" && name !== "grp") return fn(...a);
    return als.run({ ...(s ?? {}), offline: true }, () => fn(...a));
  };
  const refresh = (...a: A) => als.run({ live: key(...a), cache: new Map() }, () => run(...a)) as Promise<R | null>;
  const prev = (...a: A) => snapGet<R>(key(...a));
  return Object.assign(run, { key, refresh, prev });
}
