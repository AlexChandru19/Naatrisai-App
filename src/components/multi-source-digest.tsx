"use client";
import type { Coverage } from "@/lib/news";
import { coverage } from "@/lib/coverage";
import { independence, istFull } from "@/lib/trust";
import { sourceKey } from "@/lib/types";
import { usePrefs } from "./providers";

type V = Coverage["versions"][number];

/**
 * Non-AI "Multi-source digest": compiled deterministically from the outlets' own headlines and summaries,
 * outlet counts, language/region spread and publication times. Shown on story pages when no AI service is configured.
 */
export function MultiSourceDigest({ data }: { data: Coverage }) {
  const { lang } = usePrefs(); const ta = lang === "ta";
  const lead = data.lead!;
  const vs: V[] = data.versions.length ? data.versions : [{ source: lead.source, title: lead.title, link: lead.link, lang: lead.lang, publishedAt: lead.publishedAt, summary: lead.summary }];
  const c = coverage(vs);
  const ind = independence(vs);
  const langByOutlet = new Map<string, string>();
  for (const v of vs) if (!langByOutlet.has(sourceKey(v.source))) langByOutlet.set(sourceKey(v.source), v.lang);
  const nTa = [...langByOutlet.values()].filter((x) => x === "ta").length, nEn = langByOutlet.size - nTa;
  const timed = vs.filter((v) => v.publishedAt).sort((a, b) => a.publishedAt!.localeCompare(b.publishedAt!));
  const first = timed[0], last = timed.at(-1);
  const seenSrc = new Set<string>(), seenTitle = new Set<string>();
  const lines: V[] = [];
  for (const v of [...timed, ...vs.filter((v) => !v.publishedAt)]) {
    const k = sourceKey(v.source), t = v.title.trim().toLowerCase();
    if (seenSrc.has(k) || seenTitle.has(t)) continue;
    seenSrc.add(k); seenTitle.add(t); lines.push(v);
    if (lines.length >= 6) break;
  }
  const span = first && last && first !== last ? Math.round((Date.parse(last.publishedAt!) - Date.parse(first.publishedAt!)) / 3600e3) : 0;
  const copies = ind.syndicated ? (ta ? ", " + ind.syndicated + " நிறுவன/ஒரே மாதிரி நகல்" : ", " + ind.syndicated + " wire or near-identical " + (ind.syndicated === 1 ? "copy" : "copies")) : "";
  const overview = ta
    ? c.total + (c.total === 1 ? " ஊடகம் இந்தச் செய்தியை வெளியிட்டுள்ளது (" : " ஊடகங்கள் இந்தச் செய்தியை வெளியிட்டுள்ளன (") + ind.independent + " சுயேச்சை" + copies + ") — தமிழ் ஊடகங்கள் " + c.tamil + ", தேசிய ஆங்கில ஊடகங்கள் " + c.national + ", சர்வதேச ஊடகங்கள் " + c.world + ". மொழி: தமிழ் " + nTa + " · ஆங்கிலம் " + nEn + "."
    : c.total + " outlet" + (c.total === 1 ? "" : "s") + " reported this story (" + ind.independent + " independent" + copies + ") — Tamil media " + c.tamil + ", Indian-English media " + c.national + ", international media " + c.world + ". Language: Tamil " + nTa + " · English " + nEn + ".";
  return (
    <section data-digest className="rounded-3xl border border-peacock-600/25 bg-gradient-to-br from-peacock-600/10 to-transparent p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-extrabold">🗞️ {ta ? "பல மூலச் சுருக்கம்" : "Multi-source digest"}</h2>
        <span className="rounded-full bg-peacock-600/10 px-2 py-0.5 text-[11px] font-bold text-peacock-600 dark:text-teal-300">{ta ? "AI அல்ல · மூலத் தலைப்புகளிலிருந்து தொகுக்கப்பட்டது" : "Not AI · compiled from source headlines"}</span>
      </div>
      <p className="mt-2 text-[15px] leading-relaxed">
        {overview}
        {first && <> {ta ? "முதல் பதிவு: " + first.source + ", " + istFull(first.publishedAt, true) + "." : "First report: " + first.source + ", " + istFull(first.publishedAt, false) + "."}</>}
        {last && first && last !== first && <> {ta ? "சமீபத்திய பதிவு: " + last.source + ", " + istFull(last.publishedAt, true) + (span ? " (" + span + " மணி நேரம் கழித்து)" : "") + "." : "Latest report: " + last.source + ", " + istFull(last.publishedAt, false) + (span ? " (" + span + " h later)" : "") + "."}</>}
      </p>
      {lines.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {lines.map((v) => (
            <li key={v.link} className="text-[15px] leading-relaxed">
              <a href={v.link} target="_blank" rel="noopener noreferrer" className="hover:underline"><b className="text-kumkum-700 dark:text-manjal-400">{v.source}:</b> <span lang={v.lang}>{v.title}</span></a>
              {v.summary && v.summary.length > 30 && <span className="block text-sm text-ink-900/75 dark:text-white/70" lang={v.lang}>{v.summary.slice(0, 200)}{v.summary.length > 200 ? "…" : ""}</span>}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs opacity-70">{ta ? "ஒவ்வொரு வரியும் அந்த ஊடகத்தின் சொந்தத் தலைப்பு/சுருக்கம்; நாற்றிசை எதையும் எழுதவில்லை, உண்மைத்தன்மையை மதிப்பிடவில்லை." : "Each line is that outlet's own headline or summary; Naatrisai hasn't written or verified any of it."}</p>
    </section>
  );
}
