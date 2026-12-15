import type { Article, Version } from "./types";
import { sourceKey } from "./types";

/**
 * Trust layer — provenance facts and automatic headline labels.
 * Everything here comes from feed data and headline wording only. Labels describe HOW something is reported
 * (an outlet quoting an allegation, a government release); they never judge whether it is true.
 */
export type TrustLabel = "developing" | "official" | "factcheck" | "corrected" | "allegation" | "statement";
type V = Pick<Version, "source" | "title" | "link" | "lang" | "publishedAt">;

export const versionsOfA = (a: Article): V[] => [{ source: a.source, title: a.title, link: a.link, lang: a.lang, publishedAt: a.publishedAt }, ...(a.cluster ?? [])];

const OFFICIAL_SRC = /press information bureau|\bpib\b|pib\.gov|government of|\bgovt\b|tndipr|dipr|அரசு செய்தி|தகவல் மக்கள் தொடர்பு|raj bhavan|reserve bank|election commission/i;
const OFFICIAL_LINK = /^https?:\/\/([^/]*\.)?gov\.in\b/i;
const FACTCHECK_SRC = /fact.?check|factcrescendo|alt ?news|newschecker|factly|vishvas|boom live|\bboom\b|youturn|news meter/i;
const FACTCHECK_CUE = /fact.?check|உண்மைச் சரிபார்ப்பு|சரிபார்ப்பு:/i;
const CORRECTED = /\b(correction|corrected|clarification|clarifies)\b|திருத்தம்|திருத்தப்பட்ட/i;
const ALLEGES = /\b(allege[sdly]*|accus\w*|claim(s|ed)?|purported(ly)?)\b|குற்றச்சாட்டு|குற்றம் ?சாட்|குற்றம்சாட்|குற்றம் சுமத்|கூறப்படும்|கூறப்படுவதாக/i;
const OFFICIAL_CUE = /\b(government|govt|minister|ministry|officials?|court|police|pmo|cabinet|collector|chief minister|rbi|eci)\b.{0,60}\b(says?|said|announce[sd]?|clarifie[sd]|states?|confirms?|informs?|tells?|orders?)\b|\bofficial(ly)?\b|அரசு (தெரிவி|அறிவி|கூறு)|அமைச்சர் .{0,30}(தெரிவி|கூறி|அறிவி)|அறிவிப்பு|உத்தரவு|அதிகாரப்பூர்வ/i;

export const isOfficial = (v: V) => OFFICIAL_SRC.test(v.source) || OFFICIAL_LINK.test(v.link);
export const isFactCheck = (v: V) => FACTCHECK_SRC.test(v.source) || FACTCHECK_CUE.test(v.title);

/** Automatic labels for a story (any version can trigger one). Order = display order. */
export function trustLabels(a: Article, now = Date.now()): TrustLabel[] {
  const vs = versionsOfA(a);
  const out: TrustLabel[] = [];
  const recent = vs.filter((v) => v.publishedAt && now - Date.parse(v.publishedAt) < 24 * 3600e3);
  if (new Set(recent.map((v) => sourceKey(v.source))).size >= 3) out.push("developing");
  if (vs.some(isOfficial)) out.push("official");
  if (vs.some(isFactCheck)) out.push("factcheck");
  if (vs.some((v) => CORRECTED.test(v.title))) out.push("corrected");
  if (ALLEGES.test(a.title)) out.push("allegation");
  else if (!out.includes("official") && OFFICIAL_CUE.test(a.title)) out.push("statement");
  return out;
}

/** News agencies whose copy is republished by many outlets. */
const AGENCY = /\b(PTI|ANI|IANS|UNI|Reuters|AFP)\b|பி\.?டி\.?ஐ|பிடிஐ|ஏ\.?என்\.?ஐ/;
export const agencyOf = (v: V): string | null => {
  const m = v.title.match(AGENCY);
  if (m) return m[0].toUpperCase().replace(/[.\s]/g, "");
  return /^(pti|ani|ians|uni|reuters|afp)$/i.test(v.source.trim()) ? v.source.trim().toUpperCase() : null;
};

const normTitle = (t: string) => t.toLowerCase().replace(/\s+[-|–]\s+[^-|–]{2,30}$/, "").replace(AGENCY, " ").replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
const toks = (t: string) => new Set(normTitle(t).split(" ").filter((w) => w.length > 1));
function nearIdentical(a: string, b: string) {
  if (normTitle(a) === normTitle(b)) return true;
  const x = toks(a), y = toks(b);
  if (!x.size || !y.size) return false;
  let inter = 0; for (const w of x) if (y.has(w)) inter++;
  return inter / (x.size + y.size - inter) >= 0.85; // Jaccard
}

export type Independence = { independent: number; syndicated: number; total: number; agencies: string[]; copies: string[] };
/**
 * Split the outlets on a story into independent publishers and syndicated / wire copies.
 * A version is a copy when it carries an agency credit (PTI/ANI/IANS/UNI/Reuters/AFP) or repeats an earlier
 * outlet's headline almost word for word. The earliest version of each near-identical group stays independent
 * unless it is itself agency-credited.
 */
export function independence(vs: V[]): Independence {
  const byOutlet = new Map<string, V>();
  for (const v of [...vs].sort((a, b) => (a.publishedAt ?? "9").localeCompare(b.publishedAt ?? "9"))) { const k = sourceKey(v.source); if (!byOutlet.has(k)) byOutlet.set(k, v); }
  const list = [...byOutlet.values()];
  const copies = new Set<string>();
  const agencies = new Set<string>();
  list.forEach((v, i) => {
    const k = sourceKey(v.source);
    const ag = agencyOf(v);
    if (ag) { copies.add(k); agencies.add(ag); return; }
    for (let j = 0; j < i; j++) if (nearIdentical(v.title, list[j].title)) { copies.add(k); break; }
  });
  // A lone agency-credited report is still the only report; don't call it a copy of nothing.
  if (list.length === 1) copies.clear();
  return { independent: list.length - copies.size, syndicated: copies.size, total: list.length, agencies: [...agencies], copies: [...copies] };
}

export const istFull = (iso: string | null | undefined, ta: boolean) => iso ? new Intl.DateTimeFormat(ta ? "ta-IN" : "en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso)) + " IST" : "";
