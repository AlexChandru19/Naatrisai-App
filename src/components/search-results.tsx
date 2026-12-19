"use client";
import { useMemo, useState } from "react";
import type { Article } from "@/lib/types";
import { sourceKey, sourceCount } from "@/lib/types";
import { DISTRICTS } from "@/lib/geo";
import { bucket } from "@/lib/coverage";
import { isOfficial } from "@/lib/trust";
import { usePrefs } from "./providers";
import { ArticleCard } from "./article-card";

type Lang = "all" | "ta" | "en";
type SrcType = "all" | "tamil" | "national" | "international" | "official";
type Window = "any" | "24" | "48" | "96";
type Sort = "relevance" | "newest" | "coverage";
const PAGE = 24;

const versions = (a: Article) => [{ source: a.source, lang: a.lang, link: a.link, title: a.title, publishedAt: a.publishedAt }, ...(a.cluster ?? [])];
const latestOf = (a: Article) => Math.max(a.publishedAt ? Date.parse(a.publishedAt) : 0, ...(a.cluster ?? []).map((v) => (v.publishedAt ? Date.parse(v.publishedAt) : 0)));

/** Search results with client-side filters (language, region/district, source type, date window) and sorting. */
export function SearchResults({ articles }: { articles: Article[] }) {
  const { lang } = usePrefs(); const ta = lang === "ta";
  const [lg, setLg] = useState<Lang>("all");
  const [region, setRegion] = useState("all");
  const [src, setSrc] = useState<SrcType>("all");
  const [win, setWin] = useState<Window>("any");
  const [sort, setSort] = useState<Sort>("relevance");
  const [limit, setLimit] = useState(PAGE);
  const [now] = useState(() => Date.now());

  const filtered = useMemo(() => {
    const order = new Map(articles.map((a, i) => [a.id, i]));
    const f = articles.filter((a) => {
      const vs = versions(a);
      if (lg !== "all" && !vs.some((v) => v.lang === lg)) return false;
      if (region === "india" && a.section !== "india") return false;
      if (region === "world" && a.section !== "world") return false;
      if (region.startsWith("d:") && !(a.districts ?? []).includes(region.slice(2))) return false;
      if (src === "tamil" && !vs.some((v) => bucket(v) === "tamil")) return false;
      if (src === "national" && !vs.some((v) => bucket(v) === "national")) return false;
      if (src === "international" && !vs.some((v) => bucket(v) === "world")) return false;
      if (src === "official" && !vs.some((v) => isOfficial(v))) return false;
      if (win !== "any") { const t = latestOf(a); if (!t || now - t > Number(win) * 3600e3) return false; }
      return true;
    });
    if (sort === "newest") return [...f].sort((a, b) => latestOf(b) - latestOf(a));
    if (sort === "coverage") return [...f].sort((a, b) => new Set(versions(b).map((v) => sourceKey(v.source))).size - new Set(versions(a).map((v) => sourceKey(v.source))).size || (order.get(a.id)! - order.get(b.id)!));
    return f;
  }, [articles, lg, region, src, win, sort, now]);

  const active = (lg !== "all" ? 1 : 0) + (region !== "all" ? 1 : 0) + (src !== "all" ? 1 : 0) + (win !== "any" ? 1 : 0) + (sort !== "relevance" ? 1 : 0);
  const reset = () => { setLg("all"); setRegion("all"); setSrc("all"); setWin("any"); setSort("relevance"); setLimit(PAGE); };
  const sel = "rounded-full border border-ink-100 bg-white px-3 py-1.5 text-[13px] font-bold dark:border-white/10 dark:bg-ink-900";
  const districts = [...DISTRICTS].sort((a, b) => a.en.localeCompare(b.en));

  return (
    <div data-search-results>
      <div data-search-filters className="rounded-2xl border border-ink-100 bg-white/70 p-3 dark:border-white/10 dark:bg-ink-900/60">
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-xs font-bold">{ta ? "மொழி" : "Language"}
            <select data-filter="lang" value={lg} onChange={(e) => { setLg(e.target.value as Lang); setLimit(PAGE); }} className={sel}>
              <option value="all">{ta ? "அனைத்தும்" : "All"}</option><option value="ta">{ta ? "தமிழ்" : "Tamil"}</option><option value="en">{ta ? "ஆங்கிலம்" : "English"}</option>
            </select></label>
          <label className="flex flex-col gap-1 text-xs font-bold">{ta ? "பகுதி / மாவட்டம்" : "Region / district"}
            <select data-filter="region" value={region} onChange={(e) => { setRegion(e.target.value); setLimit(PAGE); }} className={sel + " max-w-[11rem]"}>
              <option value="all">{ta ? "அனைத்தும்" : "All"}</option>
              <option value="india">{ta ? "இந்தியா" : "India"}</option>
              <option value="world">{ta ? "உலகம்" : "World"}</option>
              <optgroup label={ta ? "தமிழ்நாடு மாவட்டங்கள்" : "Tamil Nadu districts"}>{districts.map((d) => <option key={d.slug} value={"d:" + d.slug}>{ta ? d.ta : d.en}</option>)}</optgroup>
            </select></label>
          <label className="flex flex-col gap-1 text-xs font-bold">{ta ? "மூல வகை" : "Source type"}
            <select data-filter="source" value={src} onChange={(e) => { setSrc(e.target.value as SrcType); setLimit(PAGE); }} className={sel}>
              <option value="all">{ta ? "அனைத்தும்" : "All"}</option><option value="tamil">{ta ? "தமிழ் ஊடகங்கள்" : "Tamil media"}</option><option value="national">{ta ? "தேசிய ஊடகங்கள்" : "National"}</option><option value="international">{ta ? "சர்வதேச ஊடகங்கள்" : "International"}</option><option value="official">{ta ? "அதிகாரப்பூர்வ" : "Official"}</option>
            </select></label>
          <label className="flex flex-col gap-1 text-xs font-bold">{ta ? "காலம்" : "Date window"}
            <select data-filter="window" value={win} onChange={(e) => { setWin(e.target.value as Window); setLimit(PAGE); }} className={sel}>
              <option value="any">{ta ? "எப்போதும்" : "Any time"}</option><option value="24">{ta ? "கடந்த 24 மணி" : "Last 24h"}</option><option value="48">{ta ? "கடந்த 48 மணி" : "Last 48h"}</option><option value="96">{ta ? "கடந்த 96 மணி" : "Last 96h"}</option>
            </select></label>
          <label className="flex flex-col gap-1 text-xs font-bold">{ta ? "வரிசை" : "Sort"}
            <select data-filter="sort" value={sort} onChange={(e) => { setSort(e.target.value as Sort); setLimit(PAGE); }} className={sel}>
              <option value="relevance">{ta ? "பொருத்தம்" : "Relevance"}</option><option value="newest">{ta ? "புதியவை முதலில்" : "Newest"}</option><option value="coverage">{ta ? "கவரேஜ் வலிமை (அதிக சுயேச்சை ஊடகங்கள்)" : "Coverage strength (most outlets)"}</option>
            </select></label>
          {active > 0 && <button data-filter-reset onClick={reset} className="rounded-full bg-kumkum-600 px-3 py-1.5 text-[13px] font-bold text-white">✕ {ta ? "வடிகட்டிகளை அழி (" + active + ")" : "Clear filters (" + active + ")"}</button>}
        </div>
        <p data-search-count className="mt-2 text-xs font-bold opacity-75" role="status">{ta ? filtered.length + " முடிவுகள்" + (filtered.length !== articles.length ? " (" + articles.length + "-இல்)" : "") : filtered.length + " result" + (filtered.length === 1 ? "" : "s") + (filtered.length !== articles.length ? " (of " + articles.length + ")" : "")}</p>
      </div>
      {filtered.length === 0 ? (
        <div data-search-empty className="mt-4 rounded-2xl border border-dashed border-ink-100 p-10 text-center text-sm dark:border-white/10">
          <p className="text-3xl">🔍</p>
          <p className="mt-2 font-bold">{ta ? "இந்த வடிகட்டிகளுக்கு முடிவுகள் இல்லை." : "No results match these filters."}</p>
          <p className="mt-1 opacity-75">{ta ? "வடிகட்டிகளை அழித்து மீண்டும் பாருங்கள், அல்லது வேறு சொல்லில் தேடுங்கள்." : "Clear the filters to see all results, or try another search word."}</p>
          {active > 0 && <button onClick={reset} className="mt-4 rounded-full bg-kumkum-600 px-4 py-2 font-bold text-white">{ta ? "வடிகட்டிகளை அழி" : "Clear filters"}</button>}
        </div>
      ) : (
        <>
          <div data-grid data-search-grid className="mt-4 grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
            {filtered.slice(0, limit).map((a, i) => (
              <div key={a.id} data-result data-outlets={sourceCount(a)} data-latest={latestOf(a) || ""} className="relative">
                {sort === "coverage" && sourceCount(a) > 1 && <span className="absolute right-2 top-2 z-10 rounded-full bg-peacock-600 px-2 py-0.5 text-[11px] font-extrabold text-white shadow">{sourceCount(a)} {ta ? "ஊடகங்கள்" : "outlets"}</span>}
                <ArticleCard a={a} i={i % PAGE} />
              </div>
            ))}
          </div>
          {limit < filtered.length && <div className="mt-6 text-center"><button onClick={() => setLimit((l) => l + PAGE)} className="rounded-full bg-kumkum-600 px-6 py-2.5 font-bold text-white">{ta ? "மேலும் (" + (filtered.length - limit) + ")" : "Load more (" + (filtered.length - limit) + ")"}</button></div>}
        </>
      )}
    </div>
  );
}
