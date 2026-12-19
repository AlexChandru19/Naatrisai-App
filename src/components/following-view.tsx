"use client";
import Link from "next/link";
import type { Article, Version } from "@/lib/types";
import { storyUrl } from "@/lib/story-url";
import { independence } from "@/lib/trust";
import { usePrefs } from "./providers";
import { useFollowedStories, type FollowedStory } from "./follow-story";
import { hasUpdate } from "./follow-updates";
import { sourceKey } from "@/lib/types";
import { TimeAgo } from "./time-ago";
import { PageTitle } from "./hero";

type Live = { link: string; title: string; source: string; publishedAt: string | null };
const norm = (t: string) => new Set(t.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w.length > 2));
function alike(a: string, b: string) { const x = norm(a), y = norm(b); let i = 0; for (const w of x) if (y.has(w)) i++; return i >= 3 && i / Math.max(1, Math.min(x.size, y.size)) >= 0.6; }

/** Match a followed story to the live pool: shared version links first, then a similar headline within 5 days. */
function findLive(f: FollowedStory, pool: Article[]): { lead: Article; vs: Live[] } | null {
  const links = new Set([f.link, ...f.links]);
  let lead = pool.find((a) => a.id === f.id || links.has(a.link) || (a.cluster ?? []).some((v) => links.has(v.link))) ?? null;
  if (!lead) lead = pool.find((a) => alike(a.title, f.title) && (!a.publishedAt || Math.abs(Date.parse(a.publishedAt) - f.followedAt) < 5 * 86400e3)) ?? null;
  if (!lead) return null;
  const vs: Live[] = [{ link: lead.link, title: lead.title, source: lead.source, publishedAt: lead.firstPublishedAt ?? lead.publishedAt }, ...(lead.cluster ?? []).map((v: Version) => ({ link: v.link, title: v.title, source: v.source, publishedAt: v.publishedAt }))];
  return { lead, vs };
}

export function FollowingView({ pool }: { pool: Article[] }) {
  const { lang, ready } = usePrefs(); const ta = lang === "ta";
  const f = useFollowedStories();
  const rows = f.list.map((s) => {
    const live = findLive(s, pool);
    const known = new Set(s.links);
    const fresh = live ? live.vs.filter((v) => !known.has(v.link)) : [];
    const lite = live ? { id: live.lead.id, link: live.lead.link, links: live.vs.map((v) => v.link), outlets: new Set(live.vs.map((v) => sourceKey(v.source))).size, latest: live.vs.map((v) => v.publishedAt).filter((t): t is string => !!t).sort().at(-1) ?? null } : null;
    const upd = lite && s.seenOutlets != null ? hasUpdate(s, lite) : { updated: fresh.length > 0, count: fresh.length };
    return { s, live, fresh, upd, outlets: lite?.outlets ?? null, latest: lite?.latest ?? null };
  }).sort((a, b) => b.fresh.length - a.fresh.length);
  const totalNew = rows.reduce((n, r) => n + r.fresh.length, 0);
  const updatedStories = rows.filter((r) => r.fresh.length > 0 || r.upd.updated).length;
  const markSeen = (s: FollowedStory, live: { vs: Live[] } | null) => f.update((l) => l.map((x) => x.id === s.id ? { ...x, seenAt: Date.now(), links: [...new Set([...x.links, ...(live?.vs.map((v) => v.link) ?? [])])].slice(-60), seenOutlets: live ? new Set(live.vs.map((v) => sourceKey(v.source))).size : x.seenOutlets, seenLatest: live ? (live.vs.map((v) => v.publishedAt).filter((t): t is string => !!t).sort().at(-1) ?? x.seenLatest ?? null) : x.seenLatest } : x));

  return (
    <>
      <PageTitle emoji="🔔" ta="பின்தொடரும் செய்திகள்" en="Followed stories" subTa="ஒரு நிகழ்வை முழுவதுமாகப் பின்தொடருங்கள் — உங்கள் கடைசி வருகைக்குப் பிறகு வந்த புதிய பதிவுகள் முன்னிலைப்படுத்தப்படும். இந்தச் சாதனத்தில் மட்டும் சேமிக்கப்படும்." subEn="Follow a whole event, not single articles — new reports since your last visit are highlighted. Stored on this device only." />
      {!ready ? null : rows.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-ink-100 p-8 text-center text-sm dark:border-white/10">
          <p>{ta ? "இன்னும் எந்தச் செய்தியையும் பின்தொடரவில்லை." : "You aren't following any stories yet."}</p>
          <p className="mt-2 opacity-75">{ta ? "எந்தச் செய்தியின் ⋯ மெனுவிலோ அல்லது “முழு கவரேஜ்” பக்கத்திலோ “இந்தச் செய்தியைப் பின்தொடர்” என்பதை அழுத்துங்கள்." : "Tap “Follow this story” in any story's ⋯ menu or on its full-coverage page."}</p>
          <Link href="/developing" className="mt-4 inline-block rounded-full bg-kumkum-600 px-4 py-2 font-bold text-white">{ta ? "வளரும் செய்திகளைப் பார்க்க →" : "See developing stories →"}</Link>
        </div>
      ) : (
        <>
          <p className="mt-4 text-sm font-bold" role="status">{totalNew ? (ta ? "🆕 உங்கள் கடைசி வருகைக்குப் பிறகு " + totalNew + " புதிய பதிவுகள்" : "🆕 " + totalNew + " new reports since your last visit") : updatedStories ? (ta ? "🆕 " + updatedStories + " பின்தொடரும் செய்திகளில் புதிய தகவல்" : "🆕 " + updatedStories + (updatedStories === 1 ? " followed story has" : " followed stories have") + " newer coverage") : (ta ? "கடைசி வருகைக்குப் பிறகு புதிய பதிவுகள் இல்லை" : "No new reports since your last visit")}</p>
          <div className="mt-3 grid gap-4 lg:grid-cols-2">
            {rows.map(({ s, live, fresh, upd }) => {
              const ind = live ? independence(live.vs.map((v) => ({ ...v, lang: s.lang }))) : null;
              const freshLinks = new Set(fresh.map((v) => v.link));
              return (
                <section key={s.id} data-followed className={"rounded-2xl border bg-white p-4 dark:bg-ink-900 " + (fresh.length || upd.updated ? "border-kumkum-600/60 ring-2 ring-kumkum-500/20" : "border-ink-100 dark:border-white/10")}>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {fresh.length > 0 ? <span data-updated-badge className="rounded-full bg-kumkum-600 px-2 py-0.5 font-extrabold text-white">🆕 {fresh.length} {ta ? "புதியவை" : "new"}</span> : upd.updated ? <span data-updated-badge className="rounded-full bg-kumkum-600 px-2 py-0.5 font-extrabold text-white">🆕 {ta ? "புதிய தகவல்" : "Updated"}{upd.count > 0 ? " · " + upd.count : ""}</span> : null}
                    {ind && ind.total > 1 && <span className="rounded-full bg-ink-100 px-2 py-0.5 font-bold dark:bg-white/10">{ind.independent} {ta ? "சுயேச்சை" : "independent"}{ind.syndicated ? " · " + ind.syndicated + " " + (ta ? "நகல்" : "copies") : ""}</span>}
                    <span className="opacity-60">{ta ? "பின்தொடர்ந்தது" : "Followed"} <TimeAgo iso={new Date(s.followedAt).toISOString()} /></span>
                  </div>
                  <h2 className="mt-1.5 text-[17px] font-extrabold leading-snug">{live?.lead.title ?? s.title}</h2>
                  {live ? (
                    <ol className="mt-3 space-y-1.5">
                      {[...live.vs].sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "")).slice(0, 6).map((v) => (
                        <li key={v.link} className={"rounded-xl px-2 py-1.5 text-sm " + (freshLinks.has(v.link) ? "bg-manjal-300/30 dark:bg-manjal-300/10" : "")}>
                          <a href={v.link} target="_blank" rel="noopener noreferrer" className="block hover:underline">
                            <span className="flex flex-wrap items-center gap-2 text-xs"><b className="text-kumkum-700 dark:text-manjal-400">{v.source}</b><span className="opacity-60"><TimeAgo iso={v.publishedAt} /></span>{freshLinks.has(v.link) && <span className="font-bold text-kumkum-700 dark:text-manjal-300">🆕 {ta ? "புதியது" : "new"}</span>}</span>
                            <span className="line-clamp-2 font-semibold leading-snug">{v.title}</span>
                          </a>
                        </li>
                      ))}
                    </ol>
                  ) : <p className="mt-2 text-sm opacity-70">{ta ? "இந்தச் செய்தி இப்போது நேரலைத் தொகுப்பில் இல்லை." : "This story has left the live feed."} <a href={s.link} target="_blank" rel="noopener noreferrer" className="font-bold underline">{ta ? "அசல் செய்தி" : "Original"} ↗</a></p>}
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-bold">
                    {live && <Link href={storyUrl(live.lead)} onClick={() => markSeen(s, live)} className="rounded-full bg-peacock-600 px-3 py-1.5 text-white">🧭 {ta ? "முழு கவரேஜ்" : "Full coverage"}</Link>}
                    {(fresh.length > 0 || upd.updated) && <button onClick={() => markSeen(s, live)} className="rounded-full border border-ink-100 px-3 py-1.5 dark:border-white/10">{ta ? "பார்த்ததாகக் குறி" : "Mark as seen"}</button>}
                    <button onClick={() => f.update((l) => l.filter((x) => x.id !== s.id))} className="rounded-full border border-ink-100 px-3 py-1.5 dark:border-white/10">{ta ? "பின்தொடர்வதை நிறுத்து" : "Unfollow"}</button>
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}
