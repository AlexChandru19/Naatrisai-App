"use client";
import type { Article } from "@/lib/types";
import { trustLabels, istFull, independence, versionsOfA, type TrustLabel } from "@/lib/trust";
import { usePrefs } from "./providers";

export const LABEL_TEXT: Record<TrustLabel, { ta: string; en: string; cls: string; hintTa: string; hintEn: string }> = {
  developing: { ta: "🔴 வளரும் செய்தி", en: "🔴 Developing", cls: "bg-kumkum-600/10 text-kumkum-700 dark:bg-kumkum-500/20 dark:text-red-300", hintTa: "கடந்த 24 மணி நேரத்தில் 3+ ஊடகங்கள் வெளியிட்ட செய்தி", hintEn: "Reported by 3+ outlets in the last 24 hours" },
  official: { ta: "🏛️ அதிகாரப்பூர்வ ஆவணம்", en: "🏛️ Official", cls: "bg-peacock-600/10 text-peacock-600 dark:bg-peacock-500/20 dark:text-teal-300", hintTa: "அரசு / PIB வெளியீடு அடங்கிய செய்தி", hintEn: "Includes a government / PIB release" },
  factcheck: { ta: "🔍 உண்மைச் சரிபார்ப்பு", en: "🔍 Fact-check", cls: "bg-indigo-600/10 text-indigo-700 dark:bg-indigo-400/20 dark:text-indigo-300", hintTa: "சரிபார்ப்பு நிறுவனத்தின் பதிவு", hintEn: "From a fact-checking organisation" },
  corrected: { ta: "🛠️ திருத்தம்", en: "🛠️ Correction", cls: "bg-orange-500/15 text-orange-800 dark:text-orange-300", hintTa: "தலைப்பில் திருத்தம்/விளக்கம் குறிப்பிடப்பட்டுள்ளது", hintEn: "Headline mentions a correction or clarification" },
  allegation: { ta: "🗣️ குற்றச்சாட்டு", en: "🗣️ Allegation", cls: "bg-amber-500/15 text-amber-800 dark:text-amber-300", hintTa: "தானியங்கி: தலைப்பில் “குற்றச்சாட்டு / கூறுகிறார்” போன்ற சொற்கள் உள்ளன — உண்மை மதிப்பீடு அல்ல", hintEn: "Automatic: the headline uses words like “alleges” or “claims” — not a truth rating" },
  statement: { ta: "📢 அதிகாரப்பூர்வ கூற்று", en: "📢 Official statement", cls: "bg-sky-600/10 text-sky-800 dark:bg-sky-400/20 dark:text-sky-300", hintTa: "தானியங்கி: அரசு/அதிகாரி கூறியதாகத் தலைப்பு கூறுகிறது — உண்மை மதிப்பீடு அல்ல", hintEn: "Automatic: the headline attributes a statement to a government or official — not a truth rating" },
};

/** Automatic labels on list items. */
export function TrustChips({ a, max = 2, dark = false }: { a: Article; max?: number; dark?: boolean }) {
  const { lang } = usePrefs(); const ta = lang === "ta";
  const ls = trustLabels(a).slice(0, max);
  if (!ls.length) return null;
  return (
    <span className="contents" data-trust>
      {ls.map((l) => (
        <span key={l} title={ta ? LABEL_TEXT[l].hintTa : LABEL_TEXT[l].hintEn} className={"inline-flex items-center rounded-full px-1.5 py-0.5 text-[10.5px] font-bold leading-tight " + (dark ? "bg-white/20 text-white" : LABEL_TEXT[l].cls)}>
          {ta ? LABEL_TEXT[l].ta : LABEL_TEXT[l].en}
        </span>
      ))}
    </span>
  );
}

/** "3 independent · 1 wire copy" for clustered list items. */
export function IndependenceChip({ a, dark = false }: { a: Article; dark?: boolean }) {
  const { lang } = usePrefs(); const ta = lang === "ta";
  if (!a.cluster?.length) return null;
  const ind = independence(versionsOfA(a));
  return (
    <span data-indep className={"inline-flex items-center rounded-full px-1.5 py-0.5 text-[10.5px] font-bold leading-tight " + (dark ? "bg-white/20 text-white" : "bg-ink-100 text-ink-900/80 dark:bg-white/10 dark:text-white/80")} title={ta ? "செய்தி நிறுவன நகல்களும் கிட்டத்தட்ட ஒரே தலைப்பு கொண்ட பதிப்புகளும் சுயேச்சை ஊடகங்களிலிருந்து தனியாக எண்ணப்படுகின்றன" : "Agency copies and near-identical headlines are counted separately from independent publishers"}>
      {ind.syndicated ? (ta ? ind.independent + " சுயேச்சை · " + ind.syndicated + " நகல்" : ind.independent + " independent · " + ind.syndicated + (ind.syndicated > 1 ? " copies" : " copy")) : (ta ? ind.independent + " சுயேச்சை ஊடகங்கள்" : ind.independent + " independent")}
    </span>
  );
}

/** "Updated …" next to the relative time, when an update is known. */
export function UpdatedMark({ a }: { a: Article }) {
  const { lang } = usePrefs(); const ta = lang === "ta";
  const first = a.firstPublishedAt ?? null;
  const upd = a.updatedAt ?? (first && a.publishedAt && Date.parse(a.publishedAt) - Date.parse(first) > 30 * 60_000 ? a.publishedAt : null);
  if (!upd) return null;
  const old = !first || Math.abs(Date.parse(upd) - Date.parse(first)) > 20 * 3600e3 || upd.slice(0, 10) !== (first ?? "").slice(0, 10);
  const t = new Intl.DateTimeFormat(ta ? "ta-IN" : "en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true, ...(old ? { day: "numeric", month: "short" } : {}) }).format(new Date(upd));
  return <span data-updated title={(ta ? "புதுப்பிக்கப்பட்டது " : "Updated ") + istFull(upd, ta)} className="whitespace-nowrap">↻ {ta ? "புதுப்பிப்பு" : "upd."} {t}</span>;
}
