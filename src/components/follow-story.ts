"use client";
import { useSyncExternalStore } from "react";
import type { Article } from "@/lib/types";
import { sourceKey } from "@/lib/types";

/** Followed stories (events), kept on this device only. */
export type FollowedStory = {
  id: string; title: string; link: string; source: string; lang: "ta" | "en";
  /** Links of every version known when followed / last checked, so new reports can be spotted. */
  links: string[]; sources: string[];
  followedAt: number;
  /** Distinct outlets when the reader last saw this story. */
  seenOutlets?: number;
  /** Latest report time (ISO) when the reader last saw this story. */
  seenLatest?: string | null;
  /** Last time the reader opened this story from the followed list. */
  seenAt: number;
};
const KEY = "ns-follow-stories", EVT = "ns:follow-stories";
let cache: { raw: string | null; v: FollowedStory[] } = { raw: null, v: [] };
const EMPTY: FollowedStory[] = [];
function read(): FollowedStory[] {
  const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(KEY);
  if (raw !== cache.raw) { try { const v = raw ? JSON.parse(raw) : []; cache = { raw, v: Array.isArray(v) ? v : [] }; } catch { cache = { raw, v: [] }; } }
  return cache.v;
}
function write(v: FollowedStory[]) { try { localStorage.setItem(KEY, JSON.stringify(v.slice(0, 50))); } catch {} window.dispatchEvent(new Event(EVT)); }
const sub = (cb: () => void) => { window.addEventListener(EVT, cb); window.addEventListener("storage", cb); return () => { window.removeEventListener(EVT, cb); window.removeEventListener("storage", cb); }; };

export const versionsLite = (a: Article) => [{ link: a.link, source: a.source }, ...(a.cluster ?? []).map((v) => ({ link: v.link, source: v.source }))];
const matches = (f: FollowedStory, a: Article) => { const ls = new Set(versionsLite(a).map((v) => v.link)); return f.id === a.id || ls.has(f.link) || f.links.some((l) => ls.has(l)); };

export function useFollowedStories() {
  const list = useSyncExternalStore(sub, read, () => EMPTY);
  return {
    list,
    isFollowed: (a: Article) => list.some((f) => matches(f, a)),
    toggle: (a: Article) => {
      const cur = read();
      const hit = cur.find((f) => matches(f, a));
      if (hit) { write(cur.filter((f) => f !== hit)); return false; }
      const vs = versionsLite(a);
      const times = [a.publishedAt, ...(a.cluster ?? []).map((v) => v.publishedAt)].filter((t): t is string => !!t).sort();
      write([{ id: a.id, title: a.title, link: a.link, source: a.source, lang: a.lang, links: vs.map((v) => v.link), sources: [...new Set(vs.map((v) => sourceKey(v.source)))], followedAt: Date.now(), seenAt: Date.now(), seenOutlets: new Set(vs.map((v) => sourceKey(v.source))).size, seenLatest: times.at(-1) ?? null }, ...cur]);
      return true;
    },
    update: (fn: (l: FollowedStory[]) => FollowedStory[]) => write(fn(read())),
  };
}
