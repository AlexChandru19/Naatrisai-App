"use client";
import Link from "next/link";
import type { Version } from "@/lib/types";
import type { Bucket } from "@/lib/coverage";
import type { Direction } from "@/lib/directions";
import { storyUrl } from "@/lib/story-url";
import { usePrefs } from "./providers";
import { CoverageMeter, BUCKETS } from "./story-view";
import { TimeAgo } from "./time-ago";

const ORDER: Bucket[] = ["tamil", "national", "world"];
const OFFICIAL = [
  { href: "https://www.tn.gov.in/press_release.php", ta: "தமிழ்நாடு அரசு செய்திக் குறிப்புகள்", en: "Tamil Nadu Govt press releases" },
  { href: "https://pib.gov.in/allRel.aspx", ta: "PIB (மத்திய அரசு) செய்திக் குறிப்புகள்", en: "PIB (Union Govt) releases" },
];

function VersionList({ vs, ta }: { vs: Version[]; ta: boolean }) {
  return (
    <ul className="space-y-2">
      {vs.slice(0, 3).map((v) => (
        <li key={v.link} className="text-[13.5px] leading-snug">
          <span className="text-[11.5px]"><b>{v.source}</b> · <TimeAgo iso={v.publishedAt} /></span>
          <a href={v.link} target="_blank" rel="noopener noreferrer" className="block font-semibold hover:underline">{v.title} <span aria-hidden>↗</span><span className="sr-only">{ta ? " (புதிய தாவலில் திறக்கும்)" : " (opens in a new tab)"}</span></a>
        </li>
      ))}
      {vs.length > 3 && <li className="text-[12px] opacity-75">+{vs.length - 3} {ta ? "மேலும்" : "more"}</li>}
    </ul>
  );
}

export function DirectionCard({ d, checks }: { d: Direction; checks: Version[] }) {
  const { lang } = usePrefs();
  const ta = lang === "ta";
  const missing = ORDER.filter((k) => !d.c[k]);
  return (
    <article className="rounded-3xl border border-ink-100 bg-white p-4 sm:p-5 dark:border-white/10 dark:bg-ink-900" data-direction>
      <p className="text-[12px] font-bold text-ink-900/75 dark:text-white/70">{d.c.total} {ta ? "ஊடகங்கள்" : "outlets"} · {ta ? "கடைசிப் பதிவு" : "latest report"} <TimeAgo iso={d.newest} /></p>
      <h2 className="mt-1 text-lg font-extrabold leading-snug sm:text-xl"><Link href={storyUrl(d.a)} className="hover:underline">{d.a.title}</Link></h2>
      <div className="mt-3"><CoverageMeter c={d.c} /></div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {ORDER.map((k) => (
          <section key={k} className="rounded-2xl bg-ink-50 p-3 dark:bg-white/5">
            <h3 className="mb-2 flex items-center gap-2 text-sm font-extrabold"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: BUCKETS[k].c }} aria-hidden />{ta ? BUCKETS[k].ta : BUCKETS[k].en} ({d.by[k].length})</h3>
            {d.by[k].length ? <VersionList vs={d.by[k]} ta={ta} /> : <p className="text-[13px] text-ink-900/75 dark:text-white/70">{ta ? "நாங்கள் கண்காணிக்கும் ஊடகங்களில் இன்னும் இல்லை." : "Not yet carried by the outlets we track."}</p>}
          </section>
        ))}
        <section className="rounded-2xl bg-ink-50 p-3 dark:bg-white/5">
          <h3 className="mb-2 text-sm font-extrabold">🏛️ {ta ? "அதிகாரப்பூர்வம் & உண்மைச் சரிபார்ப்பு" : "Official record & fact-checks"}</h3>
          {checks.length ? <VersionList vs={checks} ta={ta} /> : <p className="text-[13px] text-ink-900/75 dark:text-white/70">{ta ? "இந்தச் செய்தி பற்றிய உண்மைச் சரிபார்ப்பு எதுவும் இதுவரை இல்லை. அதிகாரப்பூர்வ அறிவிப்புகளை நேரடியாகப் பாருங்கள்:" : "No fact-check on this story yet. Check official announcements directly:"}</p>}
          <ul className="mt-2 space-y-1 text-[12.5px]">{OFFICIAL.map((o) => <li key={o.href}><a href={o.href} target="_blank" rel="noopener noreferrer" className="inline-block min-h-6 py-0.5 font-bold text-kumkum-700 underline dark:text-manjal-400">{ta ? o.ta : o.en} <span aria-hidden>↗</span></a></li>)}</ul>
        </section>
      </div>
      {missing.length > 0 && missing.length < 3 && (
        <p className="mt-3 rounded-xl bg-manjal-400/15 px-3 py-2 text-[13px]">🔦 {ta ? `கண்மறைவு: ${missing.map((k) => BUCKETS[k].ta).join(", ")} இதை இன்னும் வெளியிடவில்லை (நாங்கள் கண்காணிப்பவற்றில்).` : `Blindspot: not yet carried by ${missing.map((k) => BUCKETS[k].en).join(", ")} (among the outlets we track).`}</p>
      )}
      <Link href={storyUrl(d.a)} className="mt-3 inline-block text-sm font-extrabold text-peacock-600 underline dark:text-teal-300">🧭 {ta ? "முழு கவரேஜ் & காலவரிசை →" : "Full coverage & timeline →"}</Link>
    </article>
  );
}

/** Home-page teaser: the top three stories with their coverage bars. */
export function DirectionsTeaser({ list }: { list: Direction[] }) {
  const { lang } = usePrefs();
  const ta = lang === "ta";
  if (!list.length) return null;
  return (
    <section className="mt-8" aria-labelledby="fd-teaser">
      <div className="mb-3 flex items-end justify-between gap-3">
        <h2 id="fd-teaser" className="text-xl font-extrabold sm:text-2xl">🧭 {ta ? "நாற்றிசைப் பார்வை" : "Four-Directions View"}</h2>
        <Link href="/four-directions" className="text-sm font-bold text-kumkum-700 hover:underline dark:text-manjal-400">{ta ? "அனைத்தும் →" : "See all →"}</Link>
      </div>
      <p className="mb-3 text-sm text-ink-900/75 dark:text-white/70">{ta ? "முக்கியத் தமிழ்நாட்டுச் செய்திகளைத் தமிழ், தேசிய ஆங்கில, சர்வதேச ஊடகங்கள் எப்படி வெளியிடுகின்றன." : "How Tamil, Indian-English and international media are covering today's top Tamil Nadu stories."}</p>
      <ul className="grid gap-3 md:grid-cols-3">
        {list.map((d) => (
          <li key={d.a.id} className="rounded-2xl border border-ink-100 bg-white p-3 dark:border-white/10 dark:bg-ink-900">
            <p className="text-[12px] font-bold text-ink-900/75 dark:text-white/70">{d.c.total} {ta ? "ஊடகங்கள்" : "outlets"} · <TimeAgo iso={d.newest} /></p>
            <Link href={storyUrl(d.a)} className="mt-1 block text-[15px] font-bold leading-snug hover:underline">{d.a.title}</Link>
            <div className="mt-2"><CoverageMeter c={d.c} compact /></div>
          </li>
        ))}
      </ul>
    </section>
  );
}
