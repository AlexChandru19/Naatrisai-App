"use client";
import Link from "next/link";
import { MORE } from "./header";
import { usePrefs } from "./providers";
import { PageTitle } from "./hero";
import { useFollowedStories } from "./follow-story";

const GROUPS: { ta: string; en: string; hrefs: string[] }[] = [
  { ta: "📰 செய்திப் பகுதிகள்", en: "📰 News sections", hrefs: ["/briefing", "/developing", "/four-directions", "/coverage", "/trending", "/topics", "/sports", "/photos", "/live", "/map"] },
  { ta: "🔔 உங்களுக்கானவை (இந்தச் சாதனத்தில்)", en: "🔔 Yours (on this device)", hrefs: ["/for-you", "/following", "/watchwords", "/saved"] },
  { ta: "💹 பணம் & சந்தை", en: "💹 Money & markets", hrefs: ["/markets", "/markets/news", "/markets/nifty50", "/markets/calculators", "/markets/mutual-funds", "/markets/ipo"] },
  { ta: "🧰 பயனுள்ள கருவிகள்", en: "🧰 Useful tools", hrefs: ["/jobs", "/exam-digest", "/alerts", "/factcheck", "/calendar", "/panchangam", "/bulletin"] },
  { ta: "ℹ️ நாற்றிசை பற்றி", en: "ℹ️ About Naatrisai", hrefs: ["/sources", "/rss", "/status", "/corrections", "/about"] },
];

export function DiscoverView() {
  const { lang } = usePrefs(); const ta = lang === "ta";
  const fs = useFollowedStories();
  const byHref = new Map(MORE.map((m) => [m.href, m]));
  const grouped = new Set(GROUPS.flatMap((g) => g.hrefs));
  const rest = MORE.filter((m) => !grouped.has(m.href) && m.href !== "/discover");
  const groups = rest.length ? [...GROUPS, { ta: "➕ மேலும்", en: "➕ More", hrefs: rest.map((m) => m.href) }] : GROUPS;
  return (
    <>
      <PageTitle emoji="✨" ta="கண்டறியுங்கள்" en="Discover" subTa="நாற்றிசையின் எல்லாப் பகுதிகளும் கருவிகளும் ஒரே இடத்தில்" subEn="Every Naatrisai section and utility in one place" />
      {groups.map((g) => {
        const items = g.hrefs.map((h) => byHref.get(h)).filter(Boolean) as typeof MORE;
        if (!items.length) return null;
        return (
          <section key={g.en} className="mt-6">
            <h2 className="mb-3 text-lg font-extrabold">{ta ? g.ta : g.en}</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {items.map((m) => (
                <Link key={m.href} href={m.href} className="flex min-h-14 items-center gap-3 rounded-2xl border border-ink-100 bg-white p-3 text-[14px] font-bold transition hover:-translate-y-0.5 hover:shadow-md dark:border-white/10 dark:bg-ink-900">
                  <span className="text-2xl" aria-hidden>{m.icon}</span>
                  <span className="leading-snug">{ta ? m.ta : m.en}{m.href === "/following" && fs.list.length > 0 && <span className="ml-1 rounded-full bg-manjal-400 px-1.5 text-[11px] text-ink-900">{fs.list.length}</span>}</span>
                </Link>
              ))}
            </div>
          </section>
        );
      })}
      <p className="mt-8 text-sm opacity-75">{ta ? "கண்காணிப்புச் சொற்கள் = சேமித்த தேடல்கள்; “உங்களுக்காக” பக்கத்தில் தலைப்புகள், மாவட்டங்கள், ஊடகங்களைப் பின்தொடரலாம்." : "Watchwords work as saved searches; follow topics, districts and outlets on the For You page."}</p>
    </>
  );
}
