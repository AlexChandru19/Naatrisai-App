"use client";
import { useEffect, useRef, useState } from "react";
import { usePrefs, type TextSize } from "./providers";
import { setReading, useReading, type LineSpacing } from "./reading";

/** Compact Reading settings sheet: font size, line spacing, high contrast, reduced motion. */
export function ReadingPanel() {
  const p = usePrefs(); const ta = p.lang === "ta";
  const r = useReading();
  const [open, setOpen] = useState(false);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener("ns:reading", on);
    return () => window.removeEventListener("ns:reading", on);
  }, []);
  useEffect(() => {
    if (!open) return;
    close.current?.focus({ preventScroll: true });
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [open]);
  if (!open) return null;
  const seg = "rounded-full border px-3 py-1.5 text-sm font-bold transition";
  const on = "border-kumkum-600 bg-kumkum-600 text-white", off = "border-ink-100 hover:bg-ink-100 dark:border-white/15 dark:hover:bg-white/10";
  const sizes: { v: TextSize; ta: string; en: string }[] = [{ v: "s", ta: "சிறியது", en: "Small" }, { v: "m", ta: "இயல்பு", en: "Default" }, { v: "l", ta: "பெரியது", en: "Large" }, { v: "xl", ta: "மிகப் பெரியது", en: "XL" }];
  const lhs: { v: LineSpacing; ta: string; en: string }[] = [{ v: "standard", ta: "இயல்பு", en: "Standard" }, { v: "relaxed", ta: "தளர்வானது", en: "Relaxed" }, { v: "wide", ta: "அகலமானது", en: "Wide" }];
  const toggle = (v: boolean, f: () => void, label: string, key: string) => (
    <button data-reading={key} role="switch" aria-checked={v} onClick={f} className="flex w-full items-center justify-between gap-3 py-3 text-left font-bold">
      <span>{label}</span>
      <span aria-hidden="true" className={"relative h-7 w-12 shrink-0 rounded-full transition " + (v ? "bg-kumkum-600" : "bg-ink-100 dark:bg-white/15")}><span className={"absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition " + (v ? "left-[22px]" : "left-0.5")} /></span>
    </button>
  );
  return (
    <div className="fixed inset-0 z-[60] grid place-items-end bg-black/40 sm:place-items-center" onClick={() => setOpen(false)}>
      <div data-reading-panel role="dialog" aria-modal="true" aria-label={ta ? "வாசிப்பு அமைப்புகள்" : "Reading settings"} onClick={(e) => e.stopPropagation()}
        className="fade-up max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-ink-900 shadow-2xl sm:rounded-3xl dark:bg-ink-900 dark:text-white">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold">🔡 {ta ? "வாசிப்பு அமைப்புகள்" : "Reading settings"}</h2>
          <button ref={close} onClick={() => setOpen(false)} aria-label={ta ? "மூடு" : "Close"} className="grid h-9 w-9 place-items-center rounded-full hover:bg-ink-100 dark:hover:bg-white/10">✕</button>
        </div>
        <p className="mt-1 text-xs opacity-70">{ta ? "இந்தச் சாதனத்தில் மட்டுமே சேமிக்கப்படும்." : "Saved on this device only."}</p>
        <fieldset className="mt-4">
          <legend className="text-sm font-extrabold">{ta ? "எழுத்து அளவு" : "Font size"}</legend>
          <div className="mt-2 flex flex-wrap gap-2">{sizes.map((s) => <button key={s.v} data-size={s.v} aria-pressed={p.textSize === s.v || (s.v === "xl" && p.textSize === "xxl")} onClick={() => p.setTextSize(s.v)} className={seg + " " + (p.textSize === s.v || (s.v === "xl" && p.textSize === "xxl") ? on : off)}>{ta ? s.ta : s.en}</button>)}</div>
        </fieldset>
        <fieldset className="mt-4">
          <legend className="text-sm font-extrabold">{ta ? "வரி இடைவெளி" : "Line spacing"}</legend>
          <div className="mt-2 flex flex-wrap gap-2">{lhs.map((s) => <button key={s.v} data-lh={s.v} aria-pressed={r.lh === s.v} onClick={() => setReading({ lh: s.v })} className={seg + " " + (r.lh === s.v ? on : off)}>{ta ? s.ta : s.en}</button>)}</div>
        </fieldset>
        <div className="mt-3 divide-y divide-ink-100 dark:divide-white/10">
          {toggle(r.hc, () => setReading({ hc: !r.hc }), ta ? "◐ அதிக மாறுபாடு (High contrast)" : "◐ High contrast", "hc")}
          {toggle(r.rm, () => setReading({ rm: !r.rm }), ta ? "🎞️ அசைவுகளைக் குறை" : "🎞️ Reduce motion", "rm")}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button data-reading-reset onClick={() => { p.setTextSize("m"); setReading({ lh: "standard", hc: false, rm: false }); }} className="rounded-full border border-ink-100 px-3 py-1.5 text-sm font-bold dark:border-white/15">{ta ? "இயல்புக்கு மீட்டமை" : "Reset to defaults"}</button>
          <button onClick={() => setOpen(false)} className="ml-auto rounded-full bg-kumkum-600 px-4 py-1.5 text-sm font-bold text-white">{ta ? "முடிந்தது" : "Done"}</button>
        </div>
      </div>
    </div>
  );
}
