"use client";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import type { Article } from "@/lib/types";
import { DISTRICTS } from "@/lib/geo";
import { ALink, usePrefs } from "./providers";
import { TimeAgo } from "./time-ago";

/** Preferred cities/districts besides the pinned one — device only. */
const KEY = "ns-cities", EVT = "ns:cities";
let cache: { raw: string | null; v: string[] } = { raw: null, v: [] };
const EMPTY: string[] = [];
const read = () => { const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(KEY); if (raw !== cache.raw) { try { const v = raw ? JSON.parse(raw) : []; cache = { raw, v: Array.isArray(v) ? v.filter((x) => typeof x === "string") : [] }; } catch { cache = { raw, v: [] }; } } return cache.v; };
const sub = (cb: () => void) => { window.addEventListener(EVT, cb); window.addEventListener("storage", cb); return () => { window.removeEventListener(EVT, cb); window.removeEventListener("storage", cb); }; };
export function useCities() {
  const list = useSyncExternalStore(sub, read, () => EMPTY);
  const write = (v: string[]) => { try { localStorage.setItem(KEY, JSON.stringify(v.slice(0, 5))); } catch {} window.dispatchEvent(new Event(EVT)); };
  return { list, add: (s: string) => { if (!read().includes(s)) write([...read(), s]); }, remove: (s: string) => write(read().filter((x) => x !== s)) };
}

/** Home-page slot for the pinned district (the existing "My town" setting) plus preferred cities. */
export function MyDistrict({ items }: { items: Article[] }) {
  const { lang, town, setTown, ready, content } = usePrefs(); const ta = lang === "ta";
  const cities = useCities();
  const [edit, setEdit] = useState(false);
  if (!ready) return null;
  const d = DISTRICTS.find((x) => x.slug === town);
  if (!d) return null;
  const ok = (a: Article) => content === "all" || a.lang === content;
  const news = items.filter((a) => a.districts.includes(d.slug) && ok(a)).slice(0, 4);
  const extra = cities.list.filter((s) => s !== d.slug).map((s) => DISTRICTS.find((x) => x.slug === s)).filter(Boolean) as typeof DISTRICTS;
  return (
    <section data-my-district aria-labelledby="myd-title" className="mt-4 rounded-2xl border border-peacock-600/30 bg-gradient-to-br from-peacock-600/10 to-transparent p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="myd-title" className="text-lg font-extrabold">📍 {ta ? "என் மாவட்டம்: " + d.ta : "My district: " + d.en}</h2>
        <div className="flex items-center gap-2 text-xs font-bold">
          <button onClick={() => setEdit(!edit)} aria-expanded={edit} className="min-h-8 rounded-full border border-peacock-600/50 px-3">{edit ? (ta ? "முடிந்தது" : "Done") : (ta ? "மாற்று" : "Change")}</button>
          <Link href={"/tamilnadu/" + d.slug} className="text-kumkum-600 dark:text-manjal-400">{ta ? "அனைத்தும் →" : "See all →"}</Link>
        </div>
      </div>
      {edit && (
        <div className="mt-3 space-y-2 rounded-xl bg-white/70 p-3 text-sm dark:bg-white/5">
          <label className="flex flex-wrap items-center gap-2"><span className="font-bold">{ta ? "பின் செய்த மாவட்டம்" : "Pinned district"}</span>
            <select value={d.slug} onChange={(e) => setTown(e.target.value)} className="min-h-9 rounded-full border border-ink-100 bg-white px-3 dark:border-white/10 dark:bg-ink-900">
              {DISTRICTS.map((x) => <option key={x.slug} value={x.slug}>{ta ? x.ta : x.en}</option>)}
            </select>
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold">{ta ? "விருப்ப நகரங்கள் / மாவட்டங்கள்" : "Preferred cities / districts"}</span>
            {extra.map((x) => <button key={x.slug} onClick={() => cities.remove(x.slug)} className="min-h-8 rounded-full bg-peacock-600/15 px-3 text-xs font-bold" aria-label={(ta ? "நீக்கு: " : "Remove ") + (ta ? x.ta : x.en)}>{ta ? x.ta : x.en} ✕</button>)}
            {extra.length < 5 && (
              <select value="" onChange={(e) => e.target.value && cities.add(e.target.value)} aria-label={ta ? "நகரம் சேர்" : "Add a city"} className="min-h-9 rounded-full border border-ink-100 bg-white px-3 text-xs dark:border-white/10 dark:bg-ink-900">
                <option value="">{ta ? "＋ சேர்…" : "＋ Add…"}</option>
                {DISTRICTS.filter((x) => x.slug !== d.slug && !cities.list.includes(x.slug)).map((x) => <option key={x.slug} value={x.slug}>{ta ? x.ta : x.en}</option>)}
              </select>
            )}
          </div>
        </div>
      )}
      {news.length ? (
        <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
          {news.map((a) => <li key={a.id} className="text-[15px] leading-relaxed"><ALink a={a} className="font-semibold hover:underline">{a.title}</ALink> <span className="text-xs opacity-65">· {a.source} · <TimeAgo iso={a.publishedAt} /></span></li>)}
        </ul>
      ) : <p className="mt-2 text-sm opacity-70">{ta ? "இப்போது இந்த மாவட்டத்திற்குப் புதிய செய்திகள் இல்லை." : "No new stories for this district right now."}</p>}
      {extra.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-peacock-600/20 pt-2 text-sm">
          {extra.map((x) => { const n = items.filter((a) => a.districts.includes(x.slug) && ok(a)).length; return <Link key={x.slug} href={"/tamilnadu/" + x.slug} className="inline-flex min-h-8 items-center rounded-full border border-peacock-600/40 bg-white px-3 font-semibold dark:bg-ink-900">📍 {ta ? x.ta : x.en}{n ? " · " + n : ""}</Link>; })}
        </div>
      )}
    </section>
  );
}
