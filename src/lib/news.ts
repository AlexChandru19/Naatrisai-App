import "server-only";
import { FEEDS, Lang, Section, SECTION_FEEDS, TOPIC_EXTRA_FEEDS, gnSearch, gnTopic } from "./sources";
import { DISTRICTS, STATES, WORLD_REGIONS } from "./geo";
import { TOPICS, classifyTopics } from "./topics";
import { tagDistricts, tagStates } from "./geotag";
import { rank, credibility, isSoft, headlineTrust } from "./rank";
import { canonTa, taStem, TA_STOP, runningStory } from "./tamil";
import { snap, snapPrime } from "./store";

export type { Article } from "./types";
import type { Article, Version } from "./types";

export const REVALIDATE = 300;

const ENT: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&apos;": "'", "&nbsp;": " ", "&#8217;": "’", "&#8216;": "‘", "&#8220;": "“", "&#8221;": "”", "&#8230;": "…", "&#8211;": "–", "&#8212;": "—" };
function decode(s: string) {
  return s.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m) => {
    if (ENT[m]) return ENT[m];
    if (m.startsWith("&#x")) return String.fromCodePoint(parseInt(m.slice(3, -1), 16));
    if (m.startsWith("&#")) return String.fromCodePoint(parseInt(m.slice(2, -1), 10));
    return m;
  });
}
const text = (v: unknown): string => {
  if (v == null) return "";
  if (typeof v === "string" || typeof v === "number") return String(v);
  if (Array.isArray(v)) return text(v[0]);
  if (typeof v === "object" && "#text" in (v as Record<string, unknown>)) return text((v as Record<string, unknown>)["#text"]);
  return "";
};
const strip = (html: string) => decode(decode(html).replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
const arr = <T,>(v: T | T[] | undefined): T[] => (v == null ? [] : Array.isArray(v) ? v : [v]);

function pickImage(it: Record<string, unknown>, rawDesc: string): string | null {
  const cands: unknown[] = [...arr(it["media:content"] as unknown), ...arr(it["media:thumbnail"] as unknown), ...arr(it["enclosure"] as unknown)];
  const group = it["media:group"] as Record<string, unknown> | undefined;
  if (group) cands.push(...arr(group["media:content"] as unknown), ...arr(group["media:thumbnail"] as unknown));
  let best: { url: string; w: number } | null = null;
  for (const c of cands) {
    if (!c || typeof c !== "object") continue;
    const o = c as Record<string, string>;
    const url = o["@_url"];
    if (!url) continue;
    const type = o["@_type"] || o["@_medium"] || "image";
    if (!/image|jpe?g|png|webp/i.test(type) && !/\.(jpe?g|png|webp)/i.test(url)) continue;
    const w = parseInt(o["@_width"] || "0", 10) || 0;
    if (!best || w > best.w) best = { url, w };
  }
  if (best) return upgrade(best.url);
  const m = decode(rawDesc).match(/<img[^>]+src=["']([^"']+)["']/i);
  return m ? upgrade(m[1]) : null;
}
// BBC serves 240px thumbs in RSS; the same path works at 800px.
const upgrade = (u: string) => u.replace(/^http:/, "https:").replace("/ace/ws/240/", "/ace/ws/800/").replace("/news/240/", "/news/800/");

function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

const isTamil = (s: string) => /[\u0B80-\u0BFF]/.test(s);

// ---- Fetch + parse one feed ----
// Free-plan build: a tiny indexOf-based RSS/Atom reader (fast-xml-parser parsed the whole 100–350 KB document and cost far more
// than the 10 ms CPU budget), and items already classified in the previous snapshot are carried over instead of re-tagged.
const unwrap = (s: string) => { const t = s.trim(); return t.startsWith("<![CDATA[") ? t.slice(9, t.lastIndexOf("]]>") < 0 ? undefined : t.lastIndexOf("]]>")) : decode(t); };
function tagText(b: string, n: string): string {
  const o = "<" + n; let i = 0;
  for (;;) {
    i = b.indexOf(o, i); if (i < 0) return "";
    const c = b.charCodeAt(i + o.length);
    if (c === 62 || c === 32 || c === 47 || c === 10 || c === 13 || c === 9) break;
    i += o.length;
  }
  const gt = b.indexOf(">", i); if (gt < 0 || b.charCodeAt(gt - 1) === 47) return "";
  const e = b.indexOf("</" + n + ">", gt); if (e < 0) return "";
  return unwrap(b.slice(gt + 1, e));
}
function openTags(b: string, n: string): Record<string, string>[] {
  const out: Record<string, string>[] = []; const o = "<" + n + " "; let i = 0;
  while ((i = b.indexOf(o, i)) >= 0) {
    const gt = b.indexOf(">", i); if (gt < 0) break;
    const at: Record<string, string> = {}; const raw = b.slice(i + o.length, gt);
    for (const m of raw.matchAll(/([\w:-]+)="([^"]*)"/g)) at[m[1]] = decode(m[2]);
    out.push(at); i = gt;
  }
  return out;
}
function itemBlocks(xml: string, max: number): string[] {
  const kind = xml.includes("<item") ? "item" : "entry"; const out: string[] = []; let i = 0;
  while (out.length < max) {
    i = xml.indexOf("<" + kind, i); if (i < 0) break;
    const c = xml.charCodeAt(i + kind.length + 1); if (c !== 62 && c !== 32 && c !== 10 && c !== 13) { i += kind.length + 1; continue; }
    const e = xml.indexOf("</" + kind + ">", i); if (e < 0) break;
    out.push(xml.slice(i, e)); i = e;
  }
  return out;
}
function pickImageMini(b: string, rawDesc: string): string | null {
  let best: { url: string; w: number } | null = null;
  for (const o of [...openTags(b, "media:content"), ...openTags(b, "media:thumbnail"), ...openTags(b, "enclosure")]) {
    const url = o.url; if (!url) continue;
    const type = o.type || o.medium || "image";
    if (!/image|jpe?g|png|webp/i.test(type) && !/\.(jpe?g|png|webp)/i.test(url)) continue;
    const w = parseInt(o.width || "0", 10) || 0;
    if (!best || w > best.w) best = { url, w };
  }
  if (best) return upgrade(best.url);
  const m = decode(rawDesc).match(/<img[^>]+src=["']([^"']+)["']/i);
  return m ? upgrade(m[1]) : null;
}
type Src = { url: string; source: string; lang: Lang; section: Section; id?: string; corroborate?: boolean };
const NEW_PER_RUN = 12; // items tagged per run; the rest of a cold feed fills in over the next runs
async function fetchFeedLive(f: Src): Promise<Article[]> {
  try {
    const res = await fetch(f.url, {
      next: { revalidate: REVALIDATE },
      headers: { "User-Agent": "Mozilla/5.0 (compatible; NaatrisaiBot/1.0; +https://naatrisai.in)", Accept: "application/rss+xml, application/xml, text/xml" },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const blocks = itemBlocks(xml, 40);
    const prev = new Map<string, Article>();
    for (const a of (await fetchFeed.prev(f)) ?? []) prev.set(a.id, a);
    const isGN = f.url.includes("news.google.com");
    const out: Article[] = []; let fresh = 0;
    for (const b of blocks) {
      let title = strip(tagText(b, "title"));
      let link = tagText(b, "link").trim();
      if (!link) { const l = openTags(b, "link").find((x) => !x.rel || x.rel === "alternate"); link = l?.href ?? ""; }
      link = decode(link);
      const id = hash(link || title);
      const old = prev.get(id);
      if (old) { out.push(old); continue; }
      if (fresh >= NEW_PER_RUN) continue;
      fresh++;
      let source = f.source;
      if (isGN) {
        const s = tagText(b, "source");
        if (s) { source = s; title = title.replace(new RegExp(`\\s+-\\s+${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`), ""); }
      }
      const rawDesc = (tagText(b, "description") || tagText(b, "content:encoded") || tagText(b, "summary")).slice(0, 2500);
      let summary = isGN ? "" : strip(rawDesc);
      if (summary.startsWith(title.slice(0, 40))) summary = summary.slice(title.length).trim();
      if (summary.length > 240) summary = summary.slice(0, 237).replace(/\s+\S*$/, "") + "…";
      const d = new Date(tagText(b, "pubDate") || tagText(b, "published") || tagText(b, "updated") || tagText(b, "dc:date"));
      const publishedAt = isNaN(d.getTime()) ? null : d.toISOString();
      // Update time only where the feed states one (atom:updated / <updated>) and it is > 5 min after publication.
      const ud = new Date(tagText(b, "atom:updated") || (tagText(b, "pubDate") ? tagText(b, "updated") : ""));
      const updatedAt = publishedAt && !isNaN(ud.getTime()) && ud.getTime() - d.getTime() > 5 * 60_000 && ud.getTime() <= Date.now() + 3600e3 ? ud.toISOString() : null;
      const body = `${summary} ${tagText(b, "media:keywords")} ${tagText(b, "category")}`;
      const a: Article = {
        id, title, summary, link,
        image: isGN ? null : pickImageMini(b, rawDesc),
        source, lang: f.lang, section: f.section, publishedAt, firstPublishedAt: publishedAt, updatedAt,
        topics: classifyTopics(title, body, link),
        soft: false,
        ...(f.corroborate ? { corrob: true } : {}),
        districts: tagDistricts(title, body, f.section),
        states: tagStates(title, body),
      };
      a.soft = isSoft(a);
      if (a.title && a.link.startsWith("http")) out.push(a);
    }
    return out;
  } catch {
    return [];
  }
}

/** Per-feed snapshot (written by the cron task `feed:*`; request paths only read it). */
export const fetchFeed = snap("feed", fetchFeedLive, (f: Src) => hash(f.url));

// ---- De-duplication + story clustering by headline similarity ----
const STOP = new Set("the a an of in on at to for and or is are was were be by with from as after over into its it this that says said will new amid how why what who".split(" "));
const isTaWord = (w: string) => /[\u0B80-\u0BFF]/.test(w);
/** Light normalisation so inflected forms match: Tamil words lose case suffixes and keep a 7-code-point stem
 *  (சென்னையில் / சென்னைக்கு / சென்னை → "சென்னை"), English drops a plural "s"/"es"/"'s". */
const norm = (w: string) => isTaWord(w) ? taStem(w) : w.length > 4 ? w.replace(/(?<=[^s])(es|s)$/, "") : w;
const splitWords = (s: string) => s.toLowerCase().replace(/[’']s\b/g, "").replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").split(/\s+/);
/** Legacy tokeniser (6-code-point Tamil prefix), kept for fact-check matching so its thresholds stay as tuned. */
const normOld = (w: string) => isTaWord(w) ? [...w].slice(0, 6).join("") : w.length > 4 ? w.replace(/(?<=[^s])(es|s)$/, "") : w;
const tokensOld = (s: string) => new Set(splitWords(s).filter((w) => w.length > 1 && !STOP.has(w)).map(normOld));
/** Clustering tokeniser: Tamil canonicalisation (dotted abbreviations, spelling variants) + Tamil stop words. */
const TOK_CACHE = new Map<string, Set<string>>();
const tokens = (s: string) => {
  let t = TOK_CACHE.get(s);
  if (!t) {
    t = new Set(splitWords(canonTa(s)).filter((w) => w.length > 1 && !STOP.has(w) && !TA_STOP.has(w)).map(norm));
    if (TOK_CACHE.size > 4000) TOK_CACHE.clear();
    TOK_CACHE.set(s, t);
  }
  return t;
};
function overlap(a: Set<string>, b: Set<string>) {
  let inter = 0;
  for (const w of a) if (b.has(w)) inter++;
  return { inter, sim: inter / Math.max(1, Math.min(a.size, b.size)) };
}
const nums = (t: Set<string>) => [...t].filter((w) => /^\d{2,}$/.test(w));
/** Distinctive tokens: numbers, longer stems, Latin names. */
const ENTS = new WeakMap<Set<string>, Set<string>>();
const cpLen = (w: string) => [...w.replace(/\u0BCD/g, "")].length; // letters only: the pulli sign doesn't make a word distinctive
const ents = (t: Set<string>) => { let e = ENTS.get(t); if (!e) { e = new Set([...t].filter((w) => /\d/.test(w) || (cpLen(w) >= 4 && !COMMON_TA.has(w)))); ENTS.set(t, e); } return e; };
// Frequent headline words that say little about WHICH story it is; ignored by the entity rule.
const COMMON_TA = new Set(["இஸ்ரேல்","பிரதமர்","நீதிமன்","நீதிபதி","விசாரண","உயர்","வானில","ஆய்வு","மையம","அமைச்ச","முதல்வ","தமிழக","தமிழ்ந","சென்ன","அரசு","அரசின","மக்கள","நாட்டி","இந்திய","காவல","போலீஸ","வழக்கு","உத்தர","அறிவி","திட்டம","நடவடி","மாவட","தலைவ","எதிர்க","கட்சி","கூட்ட","பேச்சு","விமர","கேள்வ","கோரிக்க","நடந்த","நடக்க","உள்ள","வரும்","இன்று","நாளை"].map(taStem));
type Sig = { t: Set<string>; ev: string | null; ta: boolean };
const SIGS = new WeakMap<Article, Sig>();
const sigOf = (a: Article): Sig => { let s = SIGS.get(a); if (!s) { s = { t: tokens(a.title), ev: a.lang === "ta" ? runningStory(a.title) : null, ta: a.lang === "ta" }; SIGS.set(a, s); } return s; };
const ANCHOR_MEKEDATU = taStem("மேகதாது");
function sameStorySig(x: Sig, y: Sig): boolean {
  const a = x.t, b = y.t;
  // different figures ("₹700 crore" vs "₹140 crore") mean different stories even when the wording matches
  const na = nums(a), nb = nums(b);
  if (na.length && nb.length && !na.some((n) => nb.includes(n)) && !(a.has(ANCHOR_MEKEDATU) && b.has(ANCHOR_MEKEDATU))) return false;
  const { inter, sim } = overlap(a, b);
  if (!x.ta && !y.ta) return (sim >= 0.6 && inter >= 3) || (sim >= 0.85 && inter >= 2);
  if ((sim >= 0.5 && inter >= 3) || (sim >= 0.75 && inter >= 2)) return true;
  if (x.ev && x.ev === y.ev) return true; // named running story (Mekedatu, Annan Seer, Kolathur…)
  const ea = ents(a), eb = ents(b);
  let ei = 0;
  for (const w of ea) if (eb.has(w) && !COMMON_TA.has(w)) ei++;
  // entity rule: >= 2 distinctive shared tokens covering >= 40% of the smaller headline
  return ei >= 2 && ei / Math.max(1, Math.min(ea.size, eb.size)) >= 0.4;
}
/** Two dated reports more than 5 days apart are never the same story (stops old feed items joining today's cluster). */
const STORY_GAP_MS = 5 * 86400e3;
const TS = new WeakMap<Article, number>();
const ts = (a: Article) => { let t = TS.get(a); if (t === undefined) { t = a.publishedAt ? Date.parse(a.publishedAt) : NaN; TS.set(a, t); } return t; };
const near = (a: Article, b: Article) => { const x = ts(a), y = ts(b); return !(Math.abs(x - y) > STORY_GAP_MS); };
/** Headline similarity for callers outside this module (e.g. matching fact-checks to a story). */
export const similarTitles = (a: string, b: string) => { const { inter, sim } = overlap(tokensOld(a), tokensOld(b)); return (sim >= 0.5 && inter >= 3) || (sim >= 0.8 && inter >= 2); };
const version = (a: Article): Version => ({ source: a.source, title: a.title, link: a.link, lang: a.lang, publishedAt: a.publishedAt, ...(a.corrob ? { corrob: true } : {}) });
const quality = (a: Article) => (a.image ? 2 : 0) + credibility(a.source) + Math.min(1, a.summary.length / 200);

// Sensational / clickbait headline markers: exclamation pile-ups, "…", teaser phrasing, English label prefixes on Tamil headlines.
const SENSATIONAL = /!|‼|\.\.|…|பரபரப்பு|அதிர்ச்சி|பகீர்|ஷாக்|அதிரடி|வைரல்|கலக்கல்|மாஸ்|செம|இணையத்தை|நெட்டிசன்|ரசிகர்கள்|என்ன தெரியுமா|\?\?/;
/** Headline ends by attributing a statement/reaction to a person or party: "… - அன்புமணி எச்சரிக்கை", "… அண்ணாமலை கேள்வி". */
const REACTION_TAIL = /\s[-\u2013\u2014]\s*[^-\u2013\u2014"]{1,40}$/;
/** How good a version is as the displayed headline of a multi-outlet story: credible, neutral outlets first. */
function displayScore(a: Article): number {
  let q = headlineTrust(a.source) * 3;
  if (a.corrob || /news\.google\.com/.test(a.link)) q -= 3; // never show a Google News redirect when an outlet's own page exists
  if (SENSATIONAL.test(a.title)) q -= 1.2;
  if (/^[A-Za-z][A-Za-z0-9 .'"-]{1,40}:/.test(a.title)) q -= 1; // "Udhayanidhi Stalin: …" / "Govt Scheme: …"
  if (/["“”]/.test(a.title)) q -= 0.3;
  // Rhetorical questions and quoted statements / reactions ("… தேவையா? - அன்புமணி எச்சரிக்கை", "“…“ - அண்ணாமலை")
  // are weaker display headlines than a straight news report of the same story.
  if (/[?？]/.test(a.title)) q -= 0.6;
  if (/^\s*["“‘']/.test(a.title)) q -= 0.4;
  if (REACTION_TAIL.test(a.title)) q -= 0.5;
  if (a.title.length > 120) q -= 0.3;
  if (a.image) q += 0.35;
  q += Math.min(0.3, a.summary.length / 600);
  return q;
}
/** Pick the displayed version among all versions of a cluster (called after clustering, when every member is known). */
function chooseDisplay(members: Article[]): Article {
  let best = members[0], bv = -Infinity;
  for (const m of members) { const v = displayScore(m); if (v > bv) { bv = v; best = m; } }
  return best;
}

function merge(x: Article, y: Article): Article {
  const [keep, other] = quality(y) > quality(x) ? [y, x] : [x, y];
  const seen = new Set([keep.link]);
  const cluster: Version[] = [];
  for (const v of [version(other), ...(other.cluster ?? []), ...(keep.cluster ?? [])]) {
    if (seen.has(v.link)) continue;
    seen.add(v.link); cluster.push(v);
  }
  const times = [keep.publishedAt, other.publishedAt].filter(Boolean) as string[];
  const firsts = [keep.firstPublishedAt ?? keep.publishedAt, other.firstPublishedAt ?? other.publishedAt].filter(Boolean) as string[];
  const upds = [keep.updatedAt, other.updatedAt].filter(Boolean) as string[];
  const topics = keep.topics.length ? keep.topics : other.topics;
  return {
    ...keep,
    cluster: cluster.slice(0, 12),
    topics,
    districts: [...new Set([...keep.districts, ...other.districts])].slice(0, 3),
    states: [...new Set([...keep.states, ...other.states])].slice(0, 3),
    // the displayed version decides, judged with the cluster's topics
    soft: keep.soft || isSoft({ title: keep.title, link: keep.link, topics, lang: keep.lang }),
    image: keep.image ?? other.image,
    corrob: keep.corrob && other.corrob ? true : undefined,
    // a cluster is as fresh as its newest report
    publishedAt: times.length ? times.sort().at(-1)! : keep.publishedAt,
    firstPublishedAt: firsts.length ? firsts.sort()[0] : keep.firstPublishedAt,
    updatedAt: upds.length ? upds.sort().at(-1)! : null,
  };
}
type Cl = { a: Article; s: Sig; members: Article[] };
/** Merge cluster j into cluster i (members kept so the displayed headline can be re-chosen later). */
function joinClusters(out: Cl[], i: number, j: number) {
  out[i].members.push(...out[j].members);
  out[i].a = merge(out[i].a, out[j].a);
  out[j].members = [];
}
export function dedupe(list: Article[]): Article[] {
  const out: Cl[] = [];
  const byId = new Map<string, number>();
  // Inverted index (token -> story indexes) so each article is only compared with stories sharing words.
  // Very common words are ignored for candidate lookup.
  const post = new Map<string, number[]>();
  const addPost = (s: Sig, idx: number) => { for (const w of s.t) { const p = post.get(w); if (p) p.push(idx); else post.set(w, [idx]); } };
  for (const a of list) {
    const known = byId.get(a.id);
    if (known !== undefined) { out[known].a = merge(out[known].a, a); out[known].members.push(a); continue; }
    const s = sigOf(a);
    const hits = new Map<number, number>();
    for (const w of s.t) { const p = post.get(w); if (!p || p.length > 120) continue; for (const j of p) hits.set(j, (hits.get(j) ?? 0) + 1); }
    let i = -1;
    for (const j of [...hits.keys()].sort((x, y) => x - y)) {
      if (!out[j].members.length || !near(out[j].a, a)) continue;
      const shared = hits.get(j)!;
      const anchor = !!s.ev && s.ev === out[j].s.ev;
      if ((shared >= 2 || anchor) && sameStorySig(out[j].s, s)) { i = j; break; }
    }
    // running-story anchor may share no stemmed token (e.g. different spellings) — check anchors directly
    if (i < 0 && s.ev) i = out.findIndex((c) => c.members.length && c.s.ev === s.ev && near(c.a, a));
    if (i >= 0) { out[i].a = merge(out[i].a, a); out[i].members.push(a); byId.set(a.id, i); continue; }
    byId.set(a.id, out.length);
    addPost(s, out.length);
    out.push({ a, s, members: [a] });
  }
  // Second pass: join clusters that split because the first match was greedy (same running story or same-story headlines).
  // Candidates come from an inverted index over ALL member headlines of each cluster, so this stays near-linear.
  const alive = (i: number) => out[i].members.length > 0;
  const idx = new Map<string, number[]>();
  const byEv = new Map<string, number[]>();
  const memberToks: Set<string>[] = out.map((c) => { const u = new Set<string>(); for (const m of c.members) for (const w of tokens(m.title)) u.add(w); return u; });
  out.forEach((c, i) => {
    for (const w of memberToks[i]) { const p = idx.get(w); if (p) p.push(i); else idx.set(w, [i]); }
    if (c.s.ev) { const p = byEv.get(c.s.ev); if (p) p.push(i); else byEv.set(c.s.ev, [i]); }
  });
  for (let i = 0; i < out.length; i++) {
    if (!alive(i)) continue;
    const cands = new Set<number>();
    for (const w of memberToks[i]) { const p = idx.get(w); if (!p || p.length > 120) continue; for (const j of p) if (j > i) cands.add(j); }
    const ev = out[i].s.ev;
    if (ev) for (const j of byEv.get(ev) ?? []) if (j > i) cands.add(j);
    for (const j of [...cands].sort((x, y) => x - y)) {
      if (!alive(i) || !alive(j)) continue;
      const A = out[i], B = out[j];
      if (A.a.lang !== B.a.lang || !near(A.a, B.a)) continue;
      const anchor = !!A.s.ev && A.s.ev === B.s.ev;
      let same = anchor;
      if (!same && A.a.lang === "ta") {
        // compare any member headline pair (cheap: token sets are cached)
        outer: for (const ma of A.members) {
          const sa = sigOf(ma);
          for (const mb of B.members) if (sameStorySig(sa, sigOf(mb))) { same = true; break outer; }
        }
      }
      if (same) {
        joinClusters(out, i, j);
        for (const w of memberToks[j]) memberToks[i].add(w);
      }
    }
  }
  const res: Article[] = [];
  for (const c of out) {
    if (!c.members.length) continue;
    let a = c.a;
    const real = c.members.filter((m) => !m.corrob);
    if (!real.length) continue; // corroboration-only story: no outlet page to show
    if (c.members.length > 1 && a.lang === "ta") {
      const pick = chooseDisplay(real);
      if (pick.link !== a.link) {
        // Re-base the cluster on the most credible, neutral version, keeping merged metadata.
        const others = [version(a), ...(a.cluster ?? [])].filter((v) => v.link !== pick.link);
        const seen = new Set<string>();
        a = { ...pick, cluster: others.filter((v) => !seen.has(v.link) && seen.add(v.link)).slice(0, 12), topics: pick.topics.length ? pick.topics : a.topics,
          districts: a.districts, states: a.states, publishedAt: a.publishedAt, firstPublishedAt: a.firstPublishedAt, updatedAt: a.updatedAt,
          image: pick.image ?? a.image, corrob: undefined };
        a.soft = isSoft(a);
      } else if (a.corrob) a = { ...a, corrob: undefined };
    } else if (a.corrob) {
      const pick = real[0];
      a = { ...pick, cluster: a.cluster, publishedAt: a.publishedAt };
    }
    if (a.corrob) a = { ...a, corrob: undefined };
    res.push(a);
  }
  return res;
}
const interleave = (list: Article[]) => rank(list);

/** News older than this is dropped at ingest, so stale feed items can't resurface in live lists. */
export const MAX_AGE_H = 96;
async function gather(srcs: Src[], maxAgeH = MAX_AGE_H) {
  await snapPrime(srcs.map((x) => fetchFeed.key(x)));
  const results = await Promise.all(srcs.map(fetchFeed));
  const ok = srcs.map((s, i) => ({ source: s.source, url: s.url, count: results[i].length }));
  const cutoff = Date.now() - maxAgeH * 3600e3;
  const fresh = results.flatMap((r) => r.slice(0, 25)).filter((a) => !a.publishedAt || Date.parse(a.publishedAt) >= cutoff)
    // Feed snapshots carry items classified on earlier runs; re-tag from the stored text so rule changes apply at once.
    .map((a) => ({ ...a, topics: classifyTopics(a.title, a.summary, a.link) }));
  return { articles: interleave(dedupe(fresh)), status: ok };
}

export type FeedResult = { articles: Article[]; status: { source: string; url: string; count: number }[]; fetchedAt: string };
const wrapLive = async (srcs: Src[], maxAgeH = MAX_AGE_H): Promise<FeedResult> => { const g = await gather(srcs, maxAgeH); return { ...g, articles: g.articles.slice(0, 450), fetchedAt: new Date().toISOString() }; };
/** Merged + deduped + ranked result for a list of feeds; precomputed by cron (`grp:*`), read-only on request paths. */
export const wrap = snap("grp", wrapLive, (srcs: Src[], _maxAgeH?: number) => hash(srcs.map((x) => x.url).join("|")));

export const getAll = () => wrap(FEEDS);
export const getSection = (s: Section) => wrap(SECTION_FEEDS(s));

export async function getDistrict(slug: string): Promise<FeedResult> {
  const d = DISTRICTS.find((x) => x.slug === slug);
  if (!d) return getSection("tamilnadu");
  const [pool, extra] = await Promise.all([
    getSection("tamilnadu"),
    wrap([
      { url: gnSearch(d.ta, "ta"), source: "Google செய்திகள்", lang: "ta", section: "tamilnadu" },
      { url: gnSearch(`${d.en} Tamil Nadu`, "en"), source: "Google News", lang: "en", section: "tamilnadu" },
    ]),
  ]);
  const local = pool.articles.filter((a) => a.districts.includes(slug));
  const gn = extra.articles.map((a) => ({ ...a, districts: a.districts.includes(slug) ? a.districts : [slug, ...a.districts] }));
  return { articles: interleave(dedupe([...local, ...gn])), status: [...extra.status], fetchedAt: extra.fetchedAt };
}

export async function getState(slug: string): Promise<FeedResult> {
  const s = STATES.find((x) => x.slug === slug);
  if (!s) return getSection("india");
  const [pool, extra] = await Promise.all([
    getSection("india"),
    wrap([
      { url: gnSearch(s.en === "Delhi" ? "Delhi news" : s.en, "en"), source: "Google News", lang: "en", section: "india" },
      { url: gnSearch(s.ta, "ta"), source: "Google செய்திகள்", lang: "ta", section: "india" },
    ]),
  ]);
  const local = pool.articles.filter((a) => a.states.includes(slug));
  const gn = extra.articles.map((a) => ({ ...a, states: a.states.includes(slug) ? a.states : [slug, ...a.states] }));
  return { articles: interleave(dedupe([...local, ...gn])), status: extra.status, fetchedAt: extra.fetchedAt };
}

export async function getRegion(slug: string): Promise<FeedResult> {
  const r = WORLD_REGIONS.find((x) => x.slug === slug);
  if (!r) return getSection("world");
  const srcs: Src[] = r.feeds.map((url) => ({ url, source: "BBC News", lang: "en" as Lang, section: "world" as Section }));
  if (r.gnQuery) srcs.push({ url: gnSearch(r.gnQuery, "en"), source: "Google News", lang: "en", section: "world" });
  if (r.gnQueryTa) srcs.push({ url: gnSearch(r.gnQueryTa, "ta"), source: "Google செய்திகள்", lang: "ta", section: "world" });
  if (!r.gnQueryTa) srcs.push({ url: gnSearch(r.ta, "ta"), source: "Google செய்திகள்", lang: "ta", section: "world" });
  return wrap(srcs);
}

export async function getTopic(slug: string): Promise<FeedResult> {
  const t = TOPICS.find((x) => x.slug === slug);
  if (!t) return getAll();
  const srcs: Src[] = [];
  if (t.gnTopic) srcs.push({ url: gnTopic(t.gnTopic, "ta"), source: "Google செய்திகள்", lang: "ta", section: "india" }, { url: gnTopic(t.gnTopic, "en"), source: "Google News", lang: "en", section: "india" });
  if (t.gnQueryTa) srcs.push({ url: gnSearch(t.gnQueryTa, "ta"), source: "Google செய்திகள்", lang: "ta", section: "tamilnadu" });
  if (t.gnQuery) srcs.push({ url: gnSearch(t.gnQuery, "en"), source: "Google News", lang: "en", section: "india" });
  for (const e of TOPIC_EXTRA_FEEDS[slug] ?? []) srcs.push({ ...e, section: "india" });
  const [pool, extra] = await Promise.all([getAll(), wrap(srcs)]);
  const tagged = pool.articles.filter((a) => a.topics.includes(slug));
  const ex = extra.articles.map((a) => ({ ...a, topics: a.topics.includes(slug) ? a.topics : [slug, ...a.topics] }));
  return { articles: interleave(dedupe([...tagged, ...ex])), status: extra.status, fetchedAt: extra.fetchedAt };
}

export type SearchAlias = { kind: "district" | "state" | "topic"; slug: string; ta: string; en: string; other: string };
const nk = (x: string) => x.toLowerCase().replace(/[^a-z\u0b80-\u0bff]/g, "");
/** Is the query exactly a district, state or topic name (in either language)? */
export function searchAlias(q: string): SearchAlias | null {
  const k = nk(q); if (k.length < 3) return null;
  const ta = isTamil(q);
  for (const [kind, list] of [["district", DISTRICTS], ["state", STATES], ["topic", TOPICS]] as const) {
    for (const x of list as readonly { slug: string; ta: string; en: string; alt?: string[] }[]) {
      if ([x.en, x.ta, ...(x.alt ?? [])].some((n) => nk(n) === k)) return { kind, slug: x.slug, ta: x.ta, en: x.en, other: ta ? x.en : x.ta };
    }
  }
  return null;
}

export async function search(q: string): Promise<FeedResult & { alias?: SearchAlias | null }> {
  const query = q.trim().slice(0, 100);
  if (!query) return { articles: [], status: [], fetchedAt: new Date().toISOString() };
  const ta = isTamil(query);
  const srcs: Src[] = [
    { url: gnSearch(query, "ta"), source: "Google செய்திகள்", lang: "ta", section: "tamilnadu" },
    { url: gnSearch(query, "en"), source: "Google News", lang: "en", section: "india" },
  ];
  // Cross-language expansion for place and topic names: "Madurai" also searches "மதுரை", and vice versa.
  const alias = searchAlias(query);
  if (alias && alias.other !== query) srcs.push({ url: gnSearch(alias.other, ta ? "en" : "ta"), source: ta ? "Google News" : "Google செய்திகள்", lang: ta ? "en" : "ta", section: ta ? "india" : "tamilnadu" });
  const [pool, extra] = await Promise.all([getAll(), wrap(ta ? srcs : [srcs[1], srcs[0], ...srcs.slice(2)])]);
  const needle = query.toLowerCase();
  const local = pool.articles.filter((a) => `${a.title} ${a.summary}`.toLowerCase().includes(needle) || (alias?.kind === "district" && a.districts.includes(alias.slug)) || (alias?.kind === "state" && a.states.includes(alias.slug)) || (alias?.kind === "topic" && a.topics.includes(alias.slug)));
  return { articles: rank(dedupe([...local, ...extra.articles])), status: extra.status, fetchedAt: extra.fetchedAt, alias };
}

// ---- Full coverage for one story: every outlet's version + a timeline ----
export type Coverage = { lead: Article | null; versions: (Version & { image?: string | null; summary?: string })[]; related: Article[]; more?: Article[]; fetchedAt: string };
const STORY_WINDOW_MS = 7 * 86400e3;
const keyQuery = (title: string) => [...tokens(title)].filter((w) => !/^\d+$/.test(w)).slice(0, 8).join(" ");

export async function getStory(id: string, hint?: { title: string; link: string; source: string; lang: "ta" | "en" }): Promise<Coverage> {
  const pool = await getAll();
  let lead = pool.articles.find((a) => a.id === id || (a.cluster ?? []).some((v) => hash(v.link) === id)) ?? null;
  if (!lead && hint?.title && /^https?:\/\//.test(hint.link)) {
    lead = { id, title: hint.title, summary: "", link: hint.link, image: null, source: hint.source || "—", lang: hint.lang, section: "india", publishedAt: null, topics: classifyTopics(hint.title), districts: [], states: [] };
  }
  if (!lead) return { lead: null, versions: [], related: [], fetchedAt: pool.fetchedAt };
  const lt = tokens(lead.title);
  const q = keyQuery(lead.title);
  const more = q ? await wrap([
    { url: gnSearch(q, "ta"), source: "Google செய்திகள்", lang: "ta", section: lead.section },
    { url: gnSearch(q, "en"), source: "Google News", lang: "en", section: lead.section },
  ]) : { articles: [] as Article[] };
  // Looser match than clustering: this page is about one story, so 50% shared key words is enough.
  const close = (t: string) => { const { inter, sim } = overlap(lt, tokens(t)); return (sim >= 0.5 && inter >= 2) || sim >= 0.8; };
  const all = new Map<string, Coverage["versions"][number]>();
  const push = (v: Coverage["versions"][number]) => { if (!all.has(v.link)) all.set(v.link, v); };
  push({ ...version(lead), image: lead.image, summary: lead.summary });
  // Only reports within a week of this story count: search results can surface years-old items with similar words.
  const anchor = lead.publishedAt ? Date.parse(lead.publishedAt) : Date.now();
  const inWindow = (v: { publishedAt: string | null }) => !!v.publishedAt && Math.abs(Date.parse(v.publishedAt) - anchor) <= STORY_WINDOW_MS;
  for (const v of lead.cluster ?? []) if (!v.publishedAt || inWindow(v)) push(v);
  const flat = [...pool.articles, ...more.articles].flatMap((a) => [{ ...version(a), image: a.image, summary: a.summary }, ...(a.cluster ?? [])]);
  for (const v of flat) if (inWindow(v) && close(v.title)) push(v);
  const versions = [...all.values()].sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "")).slice(0, 40);
  const topic = lead.topics[0];
  const related = pool.articles.filter((a) => a.id !== lead!.id && !all.has(a.link) && !a.soft && (
    (topic && a.topics[0] === topic) || a.districts.some((d) => lead!.districts.includes(d)) || a.states.some((s) => lead!.states.includes(s))
  )).slice(0, 9);
  // "Continue reading": the strongest other stories right now, so a reader never hits a dead end.
  const skip = new Set([lead.id, ...related.map((a) => a.id)]);
  const moreTop = pool.articles.filter((a) => !skip.has(a.id) && !a.soft && !all.has(a.link)).slice(0, 12);
  return { lead, versions, related, more: moreTop, fetchedAt: pool.fetchedAt };
}

// ---- Jobs, exams & results news (Google News search over Indian outlets) ----
const JOB_WORDS = /recruit|vacanc|notification|exam|result|admit card|hall ticket|answer key|counsel|tnpsc|upsc|ssc|rrb|ibps|trb|tnusrb|neet|jee|cuet|gate|வேலைவாய்ப்பு|பணியிட|தேர்வு|முடிவு|ஹால் டிக்கெட்|விண்ணப்ப|டி\.?என்\.?பி\.?எஸ்\.?சி|காலிப்பணி|நியமன/i;
export const JOBS_SRCS: Src[] = [
    { url: gnSearch("TNPSC OR TRB OR TNUSRB OR வேலைவாய்ப்பு OR தேர்வு முடிவு", "ta"), source: "Google செய்திகள்", lang: "ta", section: "tamilnadu" },
    { url: gnSearch("TNPSC OR UPSC OR SSC OR RRB OR IBPS recruitment OR exam result OR admit card", "en"), source: "Google News", lang: "en", section: "india" },
  ];
export async function getJobsNews(): Promise<FeedResult> {
  const res = await wrap(JOBS_SRCS, 10 * 24);
  return { ...res, articles: res.articles.filter((a) => JOB_WORDS.test(a.title) && (!a.publishedAt || Date.now() - Date.parse(a.publishedAt) < 10 * 86400e3)).map((a) => ({ ...a, topics: a.topics.includes("education") ? a.topics : [...a.topics, "education"] })) };
}

/** Fact-check roundup from Indian fact-checking organisations' own RSS feeds, newest first. */
export { FACTCHECKERS } from "./sources";
import { FACTCHECKERS } from "./sources";
export const FACT_SRCS: Src[] = FACTCHECKERS.map((f) => ({ url: f.url, source: f.source, lang: f.lang as Lang, section: (f.lang === "ta" ? "tamilnadu" : "india") as Section }));
export async function getFactChecks(): Promise<FeedResult> {
  const res = await wrap(FACT_SRCS, 21 * 24);
  const fresh = res.articles.filter((a) => !a.publishedAt || Date.now() - Date.parse(a.publishedAt) < 21 * 86400e3);
  fresh.sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
  return { ...res, articles: fresh };
}

/** Fetch + dedupe + rank any list of RSS sources (used by the markets news hub). */
export const fetchSources = (srcs: { url: string; source: string; lang: Lang; section: Section }[]) => wrap(srcs);

/**
 * Related fact-checks for a story: fact-check items that share the story's key words/entities
 * (matched across any of the story's outlet versions). Deterministic keyword matching, not AI.
 */
const FC_GENERIC = new Set(["video", "viral", "photo", "image", "claim", "claims", "share", "shared", "show", "shows", "truth", "fact", "check", "false", "fake", "old", "news", "post", "social", "media", "report", "india", "indian", "tamil", "வைரல்", "வீடிய", "புகைப", "உண்மை", "பரவும்", "காட்சி", "என்று", "பதிவு", "செய்த", "தமிழ்", "இந்தி", "பகிரப"]);
export function matchFactChecks(titles: string[], checks: Article[], limit = 4): Version[] {
  // Compare each fact-check with each single story headline (not the union of all versions),
  // counting only distinctive shared words, so generic fact-check wording ("viral video", "truth") can't create matches.
  const storyToks = titles.map((t) => tokensOld(t)).filter((t) => t.size >= 2);
  if (!storyToks.length) return [];
  const scored: { f: Article; n: number; strong: boolean }[] = [];
  for (const f of checks) {
    const ft = tokensOld(f.title);
    let best = 0, strong = false;
    for (const st of storyToks) {
      let n = 0;
      for (const w of ft) if (st.has(w) && !FC_GENERIC.has(w)) n++;
      if (n > best) best = n;
      if (similarTitles([...st].join(" "), f.title) && n >= 2) strong = true;
    }
    const denom = Math.max(1, [...ft].filter((w) => !FC_GENERIC.has(w)).length);
    if (strong || (best >= 3 && best / denom >= 0.34)) scored.push({ f, n: best, strong });
  }
  scored.sort((a, b) => Number(b.strong) - Number(a.strong) || b.n - a.n || (b.f.publishedAt ?? "").localeCompare(a.f.publishedAt ?? ""));
  const seen = new Set<string>();
  return scored.filter((x) => !seen.has(x.f.link) && seen.add(x.f.link)).slice(0, limit)
    .map(({ f }) => ({ source: f.source, title: f.title, link: f.link, lang: f.lang, publishedAt: f.publishedAt }));
}
