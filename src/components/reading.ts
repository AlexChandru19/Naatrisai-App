"use client";
import { useSyncExternalStore } from "react";

/** Reading & accessibility preferences, stored on this device only. */
export type LineSpacing = "standard" | "relaxed" | "wide";
export type Reading = { lh: LineSpacing; hc: boolean; rm: boolean };
const KEY = "ns-reading", EVT = "ns:reading-change";
const DEF: Reading = { lh: "standard", hc: false, rm: false };
let cache: { raw: string | null; v: Reading } = { raw: null, v: DEF };

export function readReading(): Reading {
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); } catch {}
  if (raw !== cache.raw) {
    let v: Partial<Reading> = {};
    try { v = raw ? JSON.parse(raw) : {}; } catch { v = {}; }
    if (typeof v === "string") { try { v = JSON.parse(v); } catch { v = {}; } }
    cache = { raw, v: { lh: v?.lh === "relaxed" || v?.lh === "wide" ? v.lh : "standard", hc: v?.hc === true, rm: v?.rm === true } };
  }
  return cache.v;
}

export function applyReading(r: Reading) {
  const d = document.documentElement;
  d.classList.toggle("lh-relaxed", r.lh === "relaxed");
  d.classList.toggle("lh-wide", r.lh === "wide");
  d.classList.toggle("hi-contrast", r.hc);
  d.classList.toggle("reduce-motion", r.rm);
}

export function setReading(patch: Partial<Reading>) {
  const v = { ...readReading(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {}
  applyReading(v);
  window.dispatchEvent(new Event(EVT));
}

const sub = (cb: () => void) => { window.addEventListener(EVT, cb); window.addEventListener("storage", cb); return () => { window.removeEventListener(EVT, cb); window.removeEventListener("storage", cb); }; };
export function useReading() { return useSyncExternalStore(sub, readReading, () => DEF); }

export const openReading = () => window.dispatchEvent(new Event("ns:reading"));
export const openBackup = () => window.dispatchEvent(new Event("ns:backup"));
