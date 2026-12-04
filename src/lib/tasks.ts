import "server-only";
import { FEEDS, SECTION_FEEDS, type Section } from "./sources";
import { MARKET_SRCS } from "./market-news";
import { fetchFeed, wrap, JOBS_SRCS, FACT_SRCS, type Article } from "./news";
import { getMarkets, getMovers } from "./markets";
import { getBullion } from "./bullion";
import { getFuel } from "./fuel";
import { getCricket } from "./cricket";
import { getSports } from "./sports";
import { getVideos, getLiveInfo } from "./youtube";
import { getHolidays, getOnThisDay } from "./calendar";
import { getAlerts } from "./alerts";
import { getTnpsc } from "./jobs";
import { getNavs } from "./amfi";
import { wikiList, getNifty50Board, getSectorBoard, getDetail, getGlobal } from "./stocks";
import { snapPut, snapGet } from "./store";

type R = { n?: number; ok: boolean; note?: string };
const cnt = (v: unknown): number => (Array.isArray(v) ? v.length : v && typeof v === "object" ? Object.values(v as object).reduce((a: number, x) => a + (Array.isArray(x) ? x.length : 0), 0) : v ? 1 : 0);
const done = (v: unknown): R => { const n = cnt(v); return { ok: n > 0 || (v != null && typeof v === "object" && !Array.isArray(v)), n }; };

/** Runs one cron data task in "live" mode (the only code path allowed to touch upstream sites). */
export async function runTask(id: string): Promise<R> {
  const [kind, ...rest] = id.split(":"); const arg = rest.join(":");
  if (kind === "feed") {
    const f = FEEDS.find((x) => x.id === arg) ?? (/^mf\d+$/.test(arg) ? MARKET_SRCS[+arg.slice(2)] : /^fc\d+$/.test(arg) ? FACT_SRCS[+arg.slice(2)] : arg === "jn0" ? JOBS_SRCS[0] : arg === "jn1" ? JOBS_SRCS[1] : null);
    if (!f) return { ok: false, note: "unknown feed" };
    return done(await fetchFeed.refresh(f));
  }
  if (kind === "grp") {
    const srcs = arg === "all" ? FEEDS : ["tamilnadu", "india", "world"].includes(arg) ? SECTION_FEEDS(arg as Section) : arg === "market" ? MARKET_SRCS : arg === "fact" ? FACT_SRCS : arg === "jobs" ? JOBS_SRCS : null;
    if (!srcs) return { ok: false, note: "unknown group" };
    const res = await wrap.refresh(srcs);
    if (arg === "all" && res?.articles?.length) {
      const top = (res.articles as Article[]).filter((a) => !a.soft).slice(0, 30).map((a) => a.id);
      await snapPut("meta:stories", top);
    }
    return done(res);
  }
  if (kind === "m") {
    if (arg === "markets") return done(await getMarkets.refresh());
    if (arg === "movers") return done(await getMovers.refresh());
    if (arg === "global") return done(await getGlobal.refresh());
    if (arg === "nifty50list" || arg === "next50list") {
      const page = arg === "nifty50list" ? "NIFTY_50" : "NIFTY_Next_50";
      const l = await wikiList.refresh(page);
      if (l?.length && page === "NIFTY_50") await snapPut("meta:stocks", l.map((x) => x.sym));
      return done(l);
    }
    if (arg === "board50") return done(await getNifty50Board.refresh());
    if (arg.startsWith("sector:")) return done(await getSectorBoard.refresh(arg.slice(7)));
    if (arg.startsWith("detail:")) return done(await getDetail.refresh(arg.slice(7)));
    if (arg === "bullion") return done(await getBullion.refresh());
    if (arg === "fuel") return done(await getFuel.refresh());
    if (arg === "cricket") return done(await getCricket.refresh());
    if (arg === "sports") return done(await getSports.refresh());
    if (arg === "videos") return done(await getVideos.refresh());
    if (arg === "live") { const v = await getVideos(); return done(await getLiveInfo.refresh(v)); }
    if (arg === "alerts") { await getAlerts.refresh(); return { ok: true }; }
    if (arg === "holidays") return done(await getHolidays.refresh());
    if (arg === "otd") return done(await getOnThisDay.refresh());
    if (arg === "tnpsc") return done(await getTnpsc.refresh());
    if (arg === "navs") return done(await getNavs.refresh());
  }
  void snapGet;
  return { ok: false, note: "unknown task" };
}
