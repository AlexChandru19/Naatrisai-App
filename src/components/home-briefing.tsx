"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Article } from "@/lib/types";
import { DISTRICTS } from "@/lib/geo";
import { ALink, usePrefs } from "./providers";
import { useAudio } from "./audio";
import { TimeAgo } from "./time-ago";

export type MarketLine = { gold22: number | null; goldCh: number | null; nifty: number | null; niftyPct: number | null };

const istHour = () => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hour12: false }).format(new Date()));

/** Compact daily briefing on the home page: morning / evening edition, top stories, pinned-district item, gold & market line, Listen. */
export function HomeBriefing({ top, local, market }: { top: Article[]; local: Article[]; market: MarketLine }) {
  const { lang, content, town, ready, isHidden } = usePrefs(); const ta = lang === "ta";
  const audio = useAudio();
  const [evening, setEvening] = useState(false);
  const [voices, setVoices] = useState<boolean | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEvening(istHour() >= 15);
    // Hidden only when the browser has no speech synthesis at all; the player itself falls back if a Tamil voice is missing.
    setVoices("speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined");
  }, []);

  const ok = (a: Article) => (content === "all" || a.lang === content) && !isHidden(a);
  const picks = top.filter(ok).slice(0, 5);
  const d = DISTRICTS.find((x) => x.slug === town);
  const districtItem = ready && d ? local.find((a) => a.districts.includes(d.slug) && ok(a) && !picks.some((p) => p.id === a.id)) : undefined;

  const line = useMemo(() => {
    const parts: string[] = [];
    if (market.gold22) parts.push((ta ? "22K தங்கம் ₹" : "22K gold ₹") + Math.round(market.gold22).toLocaleString("en-IN") + (ta ? "/கி" : "/g") + (market.goldCh ? " (" + (market.goldCh > 0 ? "+" : "−") + "₹" + Math.abs(Math.round(market.goldCh)) + ")" : ""));
    if (market.nifty) parts.push("NIFTY 50 " + Math.round(market.nifty).toLocaleString("en-IN") + (market.niftyPct != null ? " (" + (market.niftyPct > 0 ? "+" : "") + market.niftyPct.toFixed(2) + "%)" : ""));
    return parts.join(" · ");
  }, [market, ta]);

  const edition = evening ? (ta ? "மாலைச் சுருக்கம்" : "Evening briefing") : (ta ? "காலைச் சுருக்கம்" : "Morning briefing");
  const qid = "home-briefing";
  const playing = audio.qid === qid && audio.state !== "idle";
  const listen = () => {
    if (playing) { audio.toggle(); return; }
    const items: Article[] = [];
    const intro = (ta ? "நாற்றிசை " : "Naatrisai ") + edition + (line ? ". " + line : "") + ".";
    items.push({ id: "hb-intro", title: intro, summary: "", link: "", source: ta ? "நாற்றிசை" : "Naatrisai", lang: ta ? "ta" : "en", section: "tamilnadu", publishedAt: null, topics: [], districts: [], states: [], image: null });
    items.push(...picks);
    if (districtItem && d) items.push({ ...districtItem, title: (ta ? d.ta + " மாவட்டம்: " : d.en + " district: ") + districtItem.title });
    audio.playQueue(items, 0, { qid, label: edition });
  };
  if (!picks.length) return null;
  return (
    <section data-briefing aria-labelledby="hb-title" className="mt-4 rounded-2xl border border-manjal-400/50 bg-gradient-to-br from-manjal-300/20 to-transparent p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="hb-title" className="text-lg font-extrabold">{evening ? "🌆" : "☀️"} {edition}</h2>
        <div className="flex items-center gap-2">
          {voices && (
            <button data-listen onClick={listen} aria-pressed={playing && audio.state === "playing"} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-kumkum-600 px-3 py-1.5 text-sm font-bold text-white active:scale-95">
              {playing && audio.state === "playing" ? "⏸" : "🔊"} {playing && audio.state === "playing" ? (ta ? "இடைநிறுத்து" : "Pause") : (ta ? "கேளுங்கள்" : "Listen")}
            </button>
          )}
          <Link href="/briefing" className="text-sm font-bold text-kumkum-600 hover:underline dark:text-manjal-400">{ta ? "முழு சுருக்கம் →" : "Full briefing →"}</Link>
        </div>
      </div>
      <ol className="mt-2 space-y-1.5">
        {picks.map((a, i) => (
          <li key={a.id} className="flex gap-2 text-[15px] leading-relaxed">
            <span className="w-5 shrink-0 text-right font-black tabular-nums text-kumkum-700 dark:text-manjal-400">{i + 1}</span>
            <span className="min-w-0"><ALink a={a} className="font-semibold hover:underline">{a.title}</ALink> <span className="text-xs opacity-65">· {a.source} · <TimeAgo iso={a.publishedAt} /></span></span>
          </li>
        ))}
        {districtItem && d && (
          <li className="flex gap-2 text-[15px] leading-relaxed" data-district-item>
            <span className="w-5 shrink-0 text-right">📍</span>
            <span className="min-w-0"><Link href={"/tamilnadu/" + d.slug} className="font-bold text-peacock-600 dark:text-teal-300">{ta ? d.ta : d.en}:</Link> <ALink a={districtItem} className="font-semibold hover:underline">{districtItem.title}</ALink> <span className="text-xs opacity-65">· {districtItem.source}</span></span>
          </li>
        )}
      </ol>
      {line && <p className="mt-2 border-t border-manjal-400/40 pt-2 text-sm font-semibold"><Link href="/markets" className="hover:underline">💹 {line} →</Link></p>}
    </section>
  );
}
