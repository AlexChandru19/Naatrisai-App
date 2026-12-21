// Worker entry for the Cloudflare free plan: serves pre-rendered pages from D1, runs the cron planner, and falls back to
// the OpenNext (Next.js) handler for everything else.
// @ts-ignore built by `opennextjs-cloudflare build`
import openNext from "../.open-next/worker.js";
import { AsyncLocalStorage } from "node:async_hooks";
import { plan, isStoredPath } from "../src/lib/schedule";

type Env = { SNAP_DB: D1Database; TASK_SECRET: string; WORKER_SELF_REFERENCE: Fetcher; CF_VERSION_METADATA?: { id: string } };
type Ctx = { live?: string; offline?: boolean; cache?: Map<string, unknown> };
const G = globalThis as unknown as { __nt_als?: AsyncLocalStorage<Ctx> };
const als = (G.__nt_als ??= new AsyncLocalStorage<Ctx>());
const ver = (env: Env) => (env.CF_VERSION_METADATA?.id ?? "dev").slice(0, 8);
const norm = (p: string) => (p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : p);
const CC = "public, max-age=0, s-maxage=120, stale-while-revalidate=600";

const isTask0 = (url: URL) => url.pathname === "/api/internal-task";
async function readMeta(db: D1Database) {
  const rows = await db.prepare("SELECT k,v FROM snap WHERE k IN ('meta:stories','meta:stocks')").all<{ k: string; v: string }>();
  const m: { stories?: string[]; stocks?: string[] } = {};
  for (const r of rows.results ?? []) { try { if (r.k === "meta:stories") m.stories = JSON.parse(r.v); else m.stocks = JSON.parse(r.v); } catch {} }
  return m;
}

// Background re-render of one stored page for the current deploy (the render request stores it in D1 on 200).
const REFRESHING = new Set<string>();
async function refreshCurrent(env: Env, origin: string, path: string) {
  const key = `${ver(env)}|${path}`;
  if (REFRESHING.has(key)) return;
  REFRESHING.add(key);
  try {
    const r = await env.WORKER_SELF_REFERENCE.fetch(`${origin}${path}`, { method: "GET", headers: { "x-nt-render": "1", "x-nt-secret": env.TASK_SECRET } });
    await r.body?.cancel().catch(() => {});
  } catch { /* best effort: the cron re-renders the page anyway */ }
  finally { REFRESHING.delete(key); }
}

async function storePage(env: Env, path: string, res: Response) {
  const body = await res.text();
  await env.SNAP_DB.prepare("INSERT INTO page(k,body,ct,t) VALUES(?,?,?,?) ON CONFLICT(k) DO UPDATE SET body=excluded.body, ct=excluded.ct, t=excluded.t")
    .bind(`${ver(env)}|${path}`, body, res.headers.get("content-type") ?? "text/html; charset=utf-8", Date.now()).run();
  return body.length;
}

async function dispatch(env: Env, secret: string, kind: "data" | "render", x: string) {
  const u = kind === "data" ? `https://naatrisai.in/api/internal-task?id=${encodeURIComponent(x)}` : `https://naatrisai.in${x}`;
  const t0 = Date.now();
  try {
    const r = await env.WORKER_SELF_REFERENCE.fetch(u, { method: kind === "data" ? "POST" : "GET", headers: { "x-nt-secret": secret, ...(kind === "render" ? { "x-nt-render": "1" } : {}) } });
    const j = (await r.json().catch(() => ({}))) as { ok?: boolean; note?: string; net?: string[] };
    return { x, status: r.status, ok: r.status === 200 && j.ok !== false, ms: Date.now() - t0, note: j.note ?? (j.net?.length && j.ok === false ? j.net.join("|") : undefined) };
  } catch (e) { return { x, status: 0, ok: false, ms: Date.now() - t0, note: String(e).slice(0, 100) }; }
}

async function runPlan(env: Env, minute: number) {
  const meta = await readMeta(env.SNAP_DB);
  const p = plan(minute, meta);
  const jobs: (() => ReturnType<typeof dispatch>)[] = [...p.data.map((x) => () => dispatch(env, env.TASK_SECRET, "data", x)), ...p.render.map((x) => () => dispatch(env, env.TASK_SECRET, "render", x))];
  const out: Awaited<ReturnType<typeof dispatch>>[] = []; let next = 0;
  // at most 3 in flight: keeps isolates warm/reused and avoids hammering upstream hosts
  await Promise.all([0, 1, 2].map(async () => { while (next < jobs.length) { const j = jobs[next++]; out.push(await j()); } }));
  const bad = out.filter((o) => !o.ok);
  console.log(JSON.stringify({ cron: minute % 10, tasks: out.length, failed: bad.length, bad: bad.slice(0, 20).map((b) => `${b.x}:${b.status}${b.note ? ":" + b.note : ""}`), maxMs: Math.max(0, ...out.map((o) => o.ms)) }));
  return { tasks: out.length, failed: bad.length, bad };
}

// Automatic pruning keeps D1 (500 MB free-plan cap) small. Pages left behind by earlier deploys are kept as a fallback
// (served as blob-prev) until the current deploy has rendered the same path, so a fresh deploy never leaves state /
// district pages to be rendered on demand (which can exceed the free-plan CPU limit). Old-version pages that are never
// replaced are dropped after 2 days, current-version pages nobody has refreshed for 3 days are dropped, and the table is
// capped by row count (oldest first) as a hard guard.
const PRUNE_EVERY_MIN = 10;
const PAGE_MAX_AGE_MS = 3 * 24 * 3600 * 1000;
const PREV_MAX_AGE_MS = 2 * 24 * 3600 * 1000;
const PAGE_MAX_ROWS = 2500;
const SNAP_MAX_AGE_MS = 30 * 24 * 3600 * 1000;

async function prune(env: Env) {
  const db = env.SNAP_DB;
  const v = ver(env);
  const now = Date.now();
  const replaced = (await db.prepare("DELETE FROM page WHERE k NOT LIKE ? AND substr(k,10) IN (SELECT substr(k,10) FROM page WHERE k LIKE ?)").bind(`${v}|%`, `${v}|%`).run()) as { meta: { changes: number } };
  const orphan = (await db.prepare("DELETE FROM page WHERE k NOT LIKE ? AND t < ?").bind(`${v}|%`, now - PREV_MAX_AGE_MS).run()) as { meta: { changes: number } };
  const stale = (await db.prepare("DELETE FROM page WHERE t < ?").bind(now - PAGE_MAX_AGE_MS).run()) as { meta: { changes: number } };
  const over = (await db.prepare("DELETE FROM page WHERE k IN (SELECT k FROM page ORDER BY t DESC LIMIT 1000000 OFFSET ?)").bind(PAGE_MAX_ROWS).run()) as { meta: { changes: number } };
  const snaps = (await db.prepare("DELETE FROM snap WHERE t < ? AND k NOT LIKE 'meta:%'").bind(now - SNAP_MAX_AGE_MS).run()) as { meta: { changes: number } };
  const left = await db.prepare("SELECT count(*) AS n FROM page").first<{ n: number }>();
  console.log(JSON.stringify({ prune: "ok", ver: v, replacedOldVersions: replaced.meta.changes, orphanOldVersions: orphan.meta.changes, stale: stale.meta.changes, overCap: over.meta.changes, oldSnaps: snaps.meta.changes, pages: left?.n }));
}


// React Flight (RSC) responses are cached in the Cloudflare Cache API (not D1, so D1 storage does not grow).
// Why: rendering Flight payloads through Next on the free plan intermittently fails with 503 (CPU limit exceeded)
// or 500 ("promise was created by a request that has since ended") when a page prefetches many links at once.
// Route-tree prefetches (`/_tree`) only describe the route structure, so they are kept for the life of a deploy;
// other Flight payloads follow the same freshness as the stored HTML pages.
type MemEntry = { body: ArrayBuffer; headers: [string, string][]; status: number; exp: number };
const RSC_MEM = new Map<string, MemEntry>();
const RSC_MEM_MAX = 300;
const RSC_TREE_TTL = 7 * 24 * 3600;
const RSC_TTL = 120;
const RSC_KEEP = ["content-type", "vary", "x-nextjs-postponed", "x-nextjs-prerender", "x-nextjs-stale-time"];
const edgeCache = () => (caches as unknown as { default: Cache }).default;

async function rscCacheKey(request: Request, env: Env, url: URL) {
  const u = new URL(url.toString());
  u.searchParams.delete("_rsc");
  u.searchParams.sort();
  const h = request.headers;
  const variant = [h.get("rsc") ?? "", h.get("next-router-prefetch") ?? "", h.get("next-router-segment-prefetch") ?? "", h.get("next-router-state-tree") ?? "", h.get("next-url") ?? ""].join("|");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(variant));
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
  return { key: `${ver(env)} ${u.pathname}${u.search} ${hex}`, tree: h.get("next-router-segment-prefetch") === "/_tree" };
}

function memGet(key: string) {
  const e = RSC_MEM.get(key);
  if (!e) return null;
  if (e.exp < Date.now()) { RSC_MEM.delete(key); return null; }
  return new Response(e.body.slice(0), { status: e.status, headers: [...e.headers, ["x-nt-rsc", "mem"]] });
}
function memPut(key: string, e: MemEntry) {
  RSC_MEM.delete(key);
  RSC_MEM.set(key, e);
  while (RSC_MEM.size > RSC_MEM_MAX) { const first = RSC_MEM.keys().next().value; if (first === undefined) break; RSC_MEM.delete(first); }
}

async function serveRsc(request: Request, env: Env, ctx: ExecutionContext, url: URL, run: () => Promise<Response>) {
  const cacheable = request.method === "GET";
  const { key, tree } = await rscCacheKey(request, env, url);
  const ttl = tree ? RSC_TREE_TTL : RSC_TTL;
  if (cacheable) {
    const m = memGet(key);
    if (m) return m;
    const hit = await edgeCache().match(`https://rsc-cache.naatrisai.internal/${encodeURIComponent(key)}`).catch(() => undefined);
    if (hit) {
      const body = await hit.arrayBuffer();
      const headers = RSC_KEEP.filter((k) => hit.headers.has(k)).map((k) => [k, hit.headers.get(k)!] as [string, string]);
      headers.push(["cache-control", hit.headers.get("x-nt-cc") ?? "no-cache"]);
      memPut(key, { body, headers, status: hit.status, exp: Date.now() + ttl * 1000 });
      return new Response(body.slice(0), { status: hit.status, headers: [...headers, ["x-nt-rsc", "edge"]] });
    }
  }
  const attempt = async () => { try { return await als.run({ offline: true, cache: new Map() }, run); } catch (e) { console.log(JSON.stringify({ rsc: "error", path: url.pathname, note: String(e).slice(0, 160) })); return null; } };
  let res = await attempt();
  // A Flight request that failed with 500 (or threw) is retried once in the same invocation (cheap when it fails in a few ms).
  if (!res || res.status === 500) {
    await res?.body?.cancel().catch(() => {});
    res = await attempt();
  }
  // Still failing: answer 503 with an empty body. The Next router then falls back to a full browser navigation, which is a
  // document request served from D1 (blob / blob-prev). Never answer with stored HTML here (that caused the reload loop).
  if (!res || res.status >= 500) {
    await res?.body?.cancel().catch(() => {});
    return new Response(null, { status: 503, headers: { "cache-control": "no-store", "x-nt-rsc": "failed" } });
  }
  if (cacheable && res.status === 200 && /text\/x-component/.test(res.headers.get("content-type") ?? "")) {
    const body = await res.clone().arrayBuffer();
    const headers = RSC_KEEP.filter((k) => res.headers.has(k)).map((k) => [k, res.headers.get(k)!] as [string, string]);
    const cc = res.headers.get("cache-control") ?? "no-cache";
    headers.push(["cache-control", cc]);
    memPut(key, { body, headers, status: 200, exp: Date.now() + ttl * 1000 });
    const store = new Response(body.slice(0), { status: 200, headers: [...headers.filter(([k]) => k !== "cache-control"), ["cache-control", `public, max-age=${ttl}`], ["x-nt-cc", cc]] });
    ctx.waitUntil(edgeCache().put(`https://rsc-cache.naatrisai.internal/${encodeURIComponent(key)}`, store).catch(() => {}));
  }
  return res;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const secretOk = !!env.TASK_SECRET && request.headers.get("x-nt-secret") === env.TASK_SECRET;
    // maintenance endpoints (secret protected)
    if (url.pathname === "/__cron" && request.method === "POST") {
      if (!secretOk) return new Response("Not found", { status: 404 });
      const m = url.searchParams.get("minute");
      return Response.json(await runPlan(env, m ? +m : Math.floor(Date.now() / 60000)));
    }
    if (url.pathname === "/favicon.ico" && (request.method === "GET" || request.method === "HEAD")) return Response.redirect(new URL("/icon.svg", url).toString(), 301);
    const path = norm(url.pathname);
    const isRender = secretOk && request.headers.get("x-nt-render") === "1";
    // Next.js client-side requests (link prefetch, router.refresh, soft navigation) ask for the React Flight payload
    // with an `RSC: 1` header / `_rsc` query. They must never get the stored HTML page: the router would treat the HTML
    // as a foreign response and fall back to a full-page reload (this caused the language-switch reload loop).
    const isRsc = request.headers.get("rsc") === "1" || url.searchParams.has("_rsc") || request.headers.has("next-router-prefetch") || request.headers.has("next-router-state-tree");
    if (!isRender && !isRsc && (request.method === "GET" || request.method === "HEAD") && isStoredPath(path)) {
      const key = `${ver(env)}|${path}`;
      const row = await env.SNAP_DB.prepare("SELECT body,ct FROM page WHERE k=?").bind(key).first<{ body: string; ct: string }>().catch(() => null);
      if (row) return new Response(request.method === "HEAD" ? null : row.body, { headers: { "content-type": row.ct, "cache-control": CC, "x-nt": "blob" } });
      // Not rendered for this deploy yet (e.g. right after a deploy, before the cron has re-rendered every state /
      // district page): serve the newest copy left by an earlier deploy instead of rendering on demand, and refresh
      // the current version in the background. Document requests only, never RSC (stored HTML breaks the router).
      const prev = await env.SNAP_DB.prepare("SELECT body,ct,k FROM page WHERE substr(k,10)=? ORDER BY t DESC LIMIT 1").bind(path).first<{ body: string; ct: string; k: string }>().catch(() => null);
      if (prev) {
        if (env.TASK_SECRET) ctx.waitUntil(refreshCurrent(env, url.origin, path));
        return new Response(request.method === "HEAD" ? null : prev.body, { headers: { "content-type": prev.ct, "cache-control": CC, "x-nt": "blob-prev" } });
      }
    }
    // everything else (and blob misses) runs the Next app against snapshots only: no upstream fetches on request paths
    const run = () => (openNext as { fetch: (r: Request, e: Env, c: ExecutionContext) => Promise<Response> }).fetch(request, env, ctx);
    const isTask = isTask0(url);
    if (isRsc && !isRender && request.method === "GET" && !isTask0(url)) return serveRsc(request, env, ctx, url, run);
    const res = await als.run({ offline: !isTask, cache: new Map() }, run);
    if (isRender) {
      if (res.status !== 200) return Response.json({ ok: false, note: `render ${res.status}` }, { status: 502 });
      return Response.json({ ok: true, bytes: await storePage(env, path, res) });
    }
    if (!isRsc && res.status === 200 && request.method === "GET" && isStoredPath(path) && /html|xml|json/.test(res.headers.get("content-type") ?? "")) {
      const copy = res.clone();
      ctx.waitUntil(storePage(env, path, copy).catch(() => 0)); // first visit to an unseen /story/<id> etc. is remembered
    }
    return res;
  },
  async scheduled(ev: ScheduledController, env: Env, ctx: ExecutionContext) {
    const minute = Math.floor(ev.scheduledTime / 60000);
    ctx.waitUntil(runPlan(env, minute).then(async () => {
      if (minute % PRUNE_EVERY_MIN === 0) await prune(env).catch((e) => console.log(JSON.stringify({ prune: "error", note: String(e).slice(0, 120) })));
    }));
  },
};
