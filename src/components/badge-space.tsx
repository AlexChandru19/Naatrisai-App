"use client";
import { useEffect } from "react";

/** Some free hosting plans inject a fixed badge at the bottom of every page (Netlify: #nl-badge-frame).
 *  When it appears, flag <html> so the mobile tab bar makes room for it. The badge itself is left untouched. */
export function BadgeSpace() {
  useEffect(() => {
    const root = document.documentElement;
    const has = () => !!document.getElementById("nl-badge-frame");
    if (has()) { root.classList.add("host-badge"); return; }
    const obs = new MutationObserver(() => { if (has()) { root.classList.add("host-badge"); obs.disconnect(); } });
    obs.observe(document.body, { childList: true });
    const stop = setTimeout(() => obs.disconnect(), 20_000);
    return () => { obs.disconnect(); clearTimeout(stop); };
  }, []);
  return null;
}
