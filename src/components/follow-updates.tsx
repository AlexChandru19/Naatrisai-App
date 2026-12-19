"use client";
import { useEffect } from "react";
import type { Article } from "@/lib/types";
import { sourceKey } from "@/lib/types";
import { useFollowedStories, versionsLite, type FollowedStory } from "./follow-story";

type Lite = { id: string; link: string; links: string[]; outlets: number; latest: string | null };

function liteOf(a: Article): Lite {
  const vs = versionsLite(a);
  const times = [a.publishedAt, a.firstPublishedAt, ...(a.cluster ?? []).map((v) => v.publishedAt)].filter((t): t is string => !!t).sort();
  return { id: a.id, link: a.link, links: vs.map((v) => v.link), outlets: new Set(vs.map((v) => sourceKey(v.source))).size, latest: times.at(-1) ?? null };
}

export function matchesLite(f: FollowedStory, l: Lite) {
  const ls = new Set(l.links);
  return f.id === l.id || ls.has(f.link) || f.links.some((x) => ls.has(x));
}

/** True when the live story has more outlets or a newer report than when the reader last saw it. */
export function hasUpdate(f: FollowedStory, l: Lite) {
  const known = new Set(f.links);
  const newLinks = l.links.filter((x) => !known.has(x)).length;
  const moreOutlets = f.seenOutlets != null && l.outlets > f.seenOutlets;
  const newer = !!f.seenLatest && !!l.latest && l.latest > f.seenLatest;
  return { updated: newLinks > 0 || moreOutlets || newer, count: newLinks || (moreOutlets ? l.outlets - (f.seenOutlets ?? 0) : newer ? 1 : 0) };
}

/** On a story (full-coverage) page: if the reader follows this story, record what they have now seen. */
export function MarkStorySeen({ a }: { a: Article }) {
  const f = useFollowedStories();
  const id = a.id;
  useEffect(() => {
    const cur = f.list.find((x) => matchesLite(x, liteOf(a)));
    if (!cur) return;
    const l = liteOf(a);
    const links = [...new Set([...cur.links, ...l.links])].slice(-60);
    if (cur.seenOutlets === l.outlets && cur.seenLatest === l.latest && links.length === cur.links.length) return;
    f.update((list) => list.map((x) => (x === cur || x.id === cur.id ? { ...x, links, seenAt: Date.now(), seenOutlets: l.outlets, seenLatest: l.latest } : x)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, f.list.length]);
  return null;
}

/** Home: subtle indicator on the "Followed stories" quick link when followed stories have newer coverage. */
export function FollowedUpdateBadge({ pool }: { pool: Article[] }) {
  const { list } = useFollowedStories();
  if (!list.length) return null;
  const lites = pool.map(liteOf);
  let n = 0;
  for (const f of list) {
    const l = lites.find((x) => matchesLite(f, x));
    if (l && hasUpdate(f, l).updated) n++;
  }
  if (!n) return null;
  return (
    <span data-followed-updates={n} className="ml-1.5 inline-flex items-center gap-1 rounded-full bg-kumkum-600 px-1.5 py-0.5 text-[11px] font-extrabold text-white" aria-label={n + " followed stories updated"}>
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-white" />{n}
    </span>
  );
}
