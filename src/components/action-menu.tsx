"use client";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";

export type MenuItem = { k: string; t: string; f: () => void };

/**
 * The story "⋯" options menu. Rendered in a portal on <body>, so no ancestor's overflow:hidden can clip it and
 * no ancestor's text colour (e.g. the hero's white-button rule) can recolour it.
 * Phone (< 640px): a bottom sheet above the tab bar, with room left for the Netlify badge.
 * Larger screens: a popover anchored to the ⋯ button that flips above/below and stays inside the viewport.
 * Both have a max-height and scroll (wheel, keyboard, touch).
 */
export function ActionMenu({ anchor, items, title, closeLabel, onClose }: { anchor: RefObject<HTMLElement | null>; items: MenuItem[]; title: string; closeLabel: string; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<React.CSSProperties>({ visibility: "hidden" });
  const [sheet, setSheet] = useState(false);

  useLayoutEffect(() => {
    const place = () => {
      const vw = window.innerWidth, vh = window.innerHeight;
      const isSheet = vw < 640;
      setSheet(isSheet);
      if (isSheet) {
        const badge = document.documentElement.classList.contains("host-badge");
        const bar = document.querySelector("nav[data-tabbar]");
        const barVisible = bar && getComputedStyle(bar).display !== "none";
        const barH = barVisible ? Math.max(0, vh - bar.getBoundingClientRect().top) : 0;
        // Keep the sheet's bottom above the tab bar, and leave the badge band (about 64px) free when the badge is shown.
        const bottom = Math.max(barH, badge ? 68 : 0);
        setStyle({ position: "fixed", left: 0, right: 0, bottom, maxHeight: Math.max(160, vh - bottom - 72) });
        return;
      }
      const a = anchor.current?.getBoundingClientRect();
      if (!a) return;
      const W = 272, gap = 6, edge = 8;
      const header = document.querySelector("header");
      const topLimit = Math.max(edge, header ? header.getBoundingClientRect().bottom + 4 : edge);
      const spaceBelow = vh - a.bottom - gap - edge;
      const spaceAbove = a.top - gap - topLimit;
      const want = ref.current?.scrollHeight ?? 480;
      const below = spaceBelow >= Math.min(want, 320) || spaceBelow >= spaceAbove;
      const maxHeight = Math.max(140, below ? spaceBelow : spaceAbove);
      const left = Math.min(Math.max(edge, a.right - W), vw - W - edge);
      setStyle(below
        ? { position: "fixed", left, top: a.bottom + gap, width: W, maxHeight }
        : { position: "fixed", left, bottom: vh - a.top + gap, width: W, maxHeight });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [anchor]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { onClose(); anchor.current?.focus(); } };
    const onDown = (e: PointerEvent) => { const t = e.target as Node; if (ref.current && !ref.current.contains(t) && !anchor.current?.contains(t)) onClose(); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown, true);
    ref.current?.querySelector("button")?.focus({ preventScroll: true });
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDown, true); };
  }, [anchor, onClose]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <>
      {sheet && <div className="fixed inset-0 z-[54] bg-black/40" aria-hidden onClick={onClose} />}
      <div ref={ref} data-action-menu aria-label={title} style={{ ...style, zIndex: 55, overflowY: "auto", WebkitOverflowScrolling: "touch", overscrollBehavior: "contain", touchAction: "pan-y" }}
        className={"fade-up border border-ink-100 bg-white p-1.5 text-left text-sm text-ink-900 shadow-2xl dark:border-white/15 dark:bg-ink-800 dark:text-white " + (sheet ? "rounded-t-3xl px-3 pt-2 pb-3" : "rounded-2xl")}>
        <div className="flex items-center justify-between gap-2 px-2 pb-1 pt-1">
          <span className="line-clamp-1 text-xs font-bold text-ink-900/70 dark:text-white/70">{title}</span>
          <button onClick={onClose} aria-label={closeLabel} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-900 hover:bg-ink-100 dark:text-white dark:hover:bg-white/10">✕</button>
        </div>
        {items.map((o) => (
          <button key={o.k} onClick={() => { onClose(); o.f(); }} className="block min-h-10 w-full rounded-xl px-3 py-2 text-left text-ink-900 hover:bg-ink-100 focus-visible:bg-ink-100 dark:text-white dark:hover:bg-white/10 dark:focus-visible:bg-white/10">{o.t}</button>
        ))}
      </div>
    </>,
    document.body,
  );
}
