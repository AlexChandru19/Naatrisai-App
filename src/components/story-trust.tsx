"use client";
import type { Coverage } from "@/lib/news";
import { trustLabels, independence, istFull } from "@/lib/trust";
import { sourceKey } from "@/lib/types";
import { usePrefs } from "./providers";
import { LABEL_TEXT } from "./trust";
import { FollowStoryButton } from "./follow-story-button";

/** Provenance panel on the full-coverage page: times, original link, automatic labels, independent vs syndicated. */
export function StoryTrust({ data }: { data: Coverage }) {
  const { lang } = usePrefs(); const ta = lang === "ta";
  const lead = data.lead!;
  const vs = data.versions;
  const times = vs.map((v) => v.publishedAt).filter(Boolean).sort() as string[];
  const first = [lead.firstPublishedAt, times[0]].filter(Boolean).sort()[0] ?? lead.publishedAt;
  const newest = times.at(-1) ?? lead.publishedAt;
  const updated = lead.updatedAt ?? (first && newest && Date.parse(newest) - Date.parse(first) > 30 * 60_000 ? newest : null);
  const labels = trustLabels({ ...lead, cluster: vs.filter((v) => v.link !== lead.link) });
  const ind = independence(vs);
  const copySet = new Set(ind.copies);
  return (
    <section data-story-trust className="rounded-3xl border border-ink-100 bg-white p-5 text-sm dark:border-white/10 dark:bg-ink-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold">🧾 {ta ? "மூலம் & நேரம்" : "Source & timing"}</h2>
        <FollowStoryButton a={lead} compact />
      </div>
      {labels.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {labels.map((l) => <span key={l} title={ta ? LABEL_TEXT[l].hintTa : LABEL_TEXT[l].hintEn} className={"rounded-full px-2 py-0.5 text-xs font-bold " + LABEL_TEXT[l].cls}>{ta ? LABEL_TEXT[l].ta : LABEL_TEXT[l].en}</span>)}
        </div>
      )}
      <dl className="mt-3 grid gap-x-6 gap-y-1.5 sm:grid-cols-[auto_1fr]">
        <dt className="font-bold opacity-70">{ta ? "முதலில் வெளியிடப்பட்டது" : "First published"}</dt>
        <dd>{first ? <time dateTime={first}>{istFull(first, ta)}</time> : (ta ? "தெரியவில்லை" : "Unknown")}{times[0] && vs.find((v) => v.publishedAt === times[0]) ? " · " + vs.find((v) => v.publishedAt === times[0])!.source : ""}</dd>
        <dt className="font-bold opacity-70">{ta ? "கடைசியாகப் புதுப்பிக்கப்பட்டது" : "Last updated"}</dt>
        <dd>{updated ? <time dateTime={updated}>{istFull(updated, ta)}</time> : (ta ? "தெரியவில்லை (ஊடகம் புதுப்பிப்பு நேரத்தைத் தரவில்லை)" : "Not known (no outlet gave an update time)")}</dd>
        <dt className="font-bold opacity-70">{ta ? "மூலம்" : "Source"}</dt>
        <dd><b>{lead.source}</b> · <a href={lead.link} target="_blank" rel="noopener noreferrer" className="font-bold text-kumkum-600 underline dark:text-manjal-400">{ta ? "அசல் செய்தியைப் படிக்க" : "Read the original"} ↗</a></dd>
        {ind.total > 1 && (<>
          <dt className="font-bold opacity-70">{ta ? "ஊடகங்கள்" : "Publishers"}</dt>
          <dd>
            <b>{ind.independent}</b> {ta ? "சுயேச்சை ஊடகங்கள்" : "independent"} · <b>{ind.syndicated}</b> {ta ? "செய்தி நிறுவன / ஒரே மாதிரி நகல்கள்" : "syndicated or wire copies"}
            {ind.agencies.length > 0 && <span className="opacity-70"> ({ind.agencies.join(", ")})</span>}
            {ind.syndicated > 0 && <span className="mt-1 block text-xs opacity-70">{ta ? "நகல் எனக் கருதப்பட்டவை: " : "Counted as copies: "}{vs.filter((v) => copySet.has(sourceKey(v.source))).map((v) => v.source).filter((s, i, arr) => arr.indexOf(s) === i).join(", ")}</span>}
          </dd>
        </>)}
      </dl>
      <p className="mt-3 text-xs opacity-70">{ta ? "சிட்டைகளும் எண்ணிக்கைகளும் தலைப்புச் சொற்கள், ஊடகப் பெயர்கள், நேரங்களிலிருந்து தானாகக் கணக்கிடப்படுகின்றன. இவை செய்தி எப்படி வெளியானது என்பதைக் காட்டுகின்றன — உண்மையா என்பதற்கான மதிப்பெண் அல்ல." : "Labels and counts are worked out automatically from headline wording, outlet names and times. They describe how a story is reported — they are not a score of whether it is true."}</p>
    </section>
  );
}
