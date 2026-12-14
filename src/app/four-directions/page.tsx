import type { Metadata } from "next";
import Link from "next/link";
import { getAll, getSection, getFactChecks, dedupe, similarTitles } from "@/lib/news";
import { fourDirections, directionSummary, isTamilNadu } from "@/lib/directions";
import type { Version } from "@/lib/types";
import { PageTitle } from "@/components/hero";
import { L } from "@/components/providers";
import { DirectionCard } from "@/components/four-directions";

export const revalidate = 300;
export const metadata: Metadata = {
  title: "நாற்றிசைப் பார்வை · Four-Directions View",
  description: "Today's top Tamil Nadu stories seen from four directions: Tamil media, Indian-English media, international media, and the official record / fact-checks.",
  alternates: { canonical: "/four-directions" },
};

export default async function FourDirectionsPage() {
  const [tn, all, fc] = await Promise.all([getSection("tamilnadu"), getAll(), getFactChecks().catch(() => ({ articles: [] }))]);
  const pool = dedupe([...tn.articles, ...all.articles.filter(isTamilNadu)]);
  const list = fourDirections(pool, 10);
  const checksFor = (titles: string[]): Version[] =>
    fc.articles.filter((f) => titles.some((t) => similarTitles(t, f.title))).slice(0, 3).map((f) => ({ source: f.source, title: f.title, link: f.link, lang: f.lang, publishedAt: f.publishedAt }));
  const s = directionSummary(list);
  return (
    <>
      <PageTitle emoji="🧭" ta="நாற்றிசைப் பார்வை" en="Four-Directions View" subTa="முக்கியத் தமிழ்நாட்டுச் செய்திகள் — தமிழ் ஊடகங்கள், தேசிய ஆங்கில ஊடகங்கள், சர்வதேச ஊடகங்கள், அதிகாரப்பூர்வப் பதிவு" subEn="Today's top Tamil Nadu stories — from Tamil media, Indian-English media, international media and the official record" />
      <div className="mt-4 space-y-2 rounded-2xl border border-ink-100 bg-white p-4 text-sm dark:border-white/10 dark:bg-ink-900">
        <p><L ta="ஒவ்வொரு திசையிலும் அந்த ஊடகங்களின் சொந்தத் தலைப்புகள் மட்டுமே — நாற்றிசை எதையும் எழுதுவதோ மாற்றுவதோ இல்லை. எண்ணிக்கை ஊடகங்களின் மொழி/வகையைக் காட்டுகிறது; அரசியல் சார்பு மதிப்பீடு அல்ல." en="Each direction shows only those outlets' own headlines — Naatrisai writes and changes nothing. Counts show the language and type of outlet, not a political-bias rating." /></p>
        {list.length > 0 && <p className="font-bold"><L ta={`இன்றைய ${list.length} முக்கியச் செய்திகளில்: மூன்று தரப்பும் வெளியிட்டவை ${s.all} · தமிழ் ஊடகங்கள் மட்டும் ${s.tamilOnly} · தமிழ் ஊடகங்களில் இல்லாதவை ${s.noTamil}`} en={`Of today's top ${list.length}: carried by all three media types ${s.all} · Tamil media only ${s.tamilOnly} · not in Tamil media ${s.noTamil}`} /></p>}
        <p className="text-[12.5px] opacity-80"><L ta="கடந்த 48 மணி நேரத்தில் குறைந்தது 2 ஊடகங்கள் வெளியிட்டவை; 72 மணி நேரத்துக்கு மேல் பழைய பதிவுகள் சேர்க்கப்படுவதில்லை." en="Stories reported by at least 2 outlets in the last 48 hours; reports more than 72 hours older than the newest are left out." /> <Link href="/about" className="font-bold underline"><L ta="எப்படி வேலை செய்கிறது" en="How it works" /></Link> · <Link href="/corrections" className="font-bold underline"><L ta="திருத்தங்கள்" en="Corrections" /></Link></p>
      </div>
      {list.length === 0
        ? <p className="mt-6 text-sm opacity-80"><L ta="இப்போது பல ஊடகங்கள் வெளியிட்ட தமிழ்நாட்டுச் செய்திகள் இல்லை — சில நிமிடங்களில் மீண்டும் பாருங்கள்." en="No multi-outlet Tamil Nadu stories right now — check back in a few minutes." /></p>
        : <div className="mt-5 space-y-5">{list.map((d) => <DirectionCard key={d.a.id} d={d} checks={checksFor(d.versions.map((v) => v.title))} />)}</div>}
    </>
  );
}
