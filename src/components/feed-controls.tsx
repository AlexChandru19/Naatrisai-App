"use client";
import { usePrefs, type ContentLang } from "./providers";

/** Feed language (Tamil only / English only / both) and the optional cleaner reading mode — both stored on this device. */
export function FeedControls() {
  const { lang, content, setContent, clean, setClean } = usePrefs(); const ta = lang === "ta";
  const opts: { v: ContentLang; ta: string; en: string }[] = [
    { v: "ta", ta: "தமிழ் மட்டும்", en: "Tamil only" },
    { v: "en", ta: "ஆங்கிலம் மட்டும்", en: "English only" },
    { v: "all", ta: "இரண்டும்", en: "Both languages" },
  ];
  return (
    <div data-feed-controls className="mt-3 flex flex-wrap items-center gap-2 text-sm">
      <span id="feed-lang-label" className="text-xs font-bold opacity-70">{ta ? "செய்தி மொழி:" : "Feed language:"}</span>
      <div role="group" aria-labelledby="feed-lang-label" className="flex rounded-full border border-ink-100 bg-white p-0.5 dark:border-white/10 dark:bg-ink-900">
        {opts.map((o) => (
          <button key={o.v} onClick={() => setContent(o.v)} aria-pressed={content === o.v} className={"min-h-8 whitespace-nowrap rounded-full px-3 py-1 text-[13px] font-bold transition " + (content === o.v ? "bg-kumkum-600 text-white" : "opacity-75")}>{ta ? o.ta : o.en}</button>
        ))}
      </div>
      <button onClick={() => setClean(!clean)} aria-pressed={clean} className={"ml-auto inline-flex min-h-8 items-center gap-1 rounded-full border px-3 py-1 text-[13px] font-bold " + (clean ? "border-peacock-600 bg-peacock-600 text-white" : "border-ink-100 bg-white dark:border-white/10 dark:bg-ink-900")} title={ta ? "டிக்கர், சில்லறைப் பகுதிகள் இல்லாமல் செய்திகள் மட்டும்" : "Just the news: hides the ticker and secondary sections"}>
        {clean ? "✓ " : ""}📖 {ta ? "எளிய வாசிப்பு" : "Clean reading"}
      </button>
    </div>
  );
}
