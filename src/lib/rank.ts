import type { Article } from "./types";
import { sourceCount, sourceKey } from "./types";
import { canonTa, runningStory } from "./tamil";

// ---- Source credibility (editorial track record / original reporting). Unknown outlets get 0.6.
const CRED: [RegExp, number][] = [
  [/^(BBC|The Hindu|Indian Express|The Indian Express|Reuters|Associated Press|AP News|Al Jazeera|PTI|Press Trust)/i, 1],
  [/^(BBC தமிழ்|தினமணி|Dinamani|இந்து தமிழ்|Hindu Tamil)/i, 1],
  [/^(Times of India|The Times of India|NDTV|Hindustan Times|Mint|Livemint|The Economic Times|Economic Times|Deccan Herald|The Print|ThePrint|Scroll|The Wire|DT Next|Business Standard|Moneycontrol|ESPNcricinfo|India Today)/i, 0.85],
  [/^(தினத்தந்தி|Daily Thanthi|Dailythanthi|புதிய தலைமுறை|Puthiya Thalaimurai|விகடன்|Vikatan|Ananda Vikatan|தினமலர்|Dinamalar|Dinakaran|தினகரன்|News18|Sun News|Polimer|Kalaignar|Thanthi TV|நக்கீரன்|Nakkheeran|மாலை மலர்|Maalaimalar)/i, 0.8],
  [/^(Oneindia|Asianet|கல்கி|Kalki|Samayam|Zee|ABP|Republic|Webdunia|Lokmat|Manorama|Mathrubhumi)/i, 0.65],
];
// Tamil authority tiers (21 Dec 2026): established Tamil dailies/broadcasters keep their tier; clickbait-heavy
// aggregators and lifestyle magazines sit lower, unknown outlets get 0.55.
const CRED_TA: [RegExp, number][] = [
  [/^(BBC தமிழ்|BBC Tamil|BBC News Tamil|தினமணி|Dinamani|DinaMani|இந்து தமிழ்|Hindu Tamil)/i, 1],
  [/^(Thanthi TV|News ?7|Dinakaran|தினகரன்)/i, 0.8],
  ...CRED,
];
export const credibility = (src: string) => CRED.find(([re]) => re.test(src.trim()))?.[1] ?? 0.6;
const credibilityTa = (src: string) => CRED_TA.find(([re]) => re.test(src.trim()))?.[1] ?? 0.55;
/** Editorial neutrality of an outlet's headlines, used to choose which version of a clustered story is shown. */
export function headlineTrust(src: string): number {
  const c = credibilityTa(src);
  // Asianet / Oneindia headlines often lead with an English label or a sensational quote; keep them below the dailies.
  return /^(asianet|oneindia)/i.test(src.trim()) ? c - 0.1 : c;
}

// ---- Topic importance: hard news up, soft news down.
const IMPORTANCE: Record<string, number> = { politics: 1, weather: 1, crime: 0.9, business: 0.85, education: 0.8, agriculture: 0.8, health: 0.75, science: 0.65, tech: 0.6, sports: 0.6, spiritual: 0.4, cinema: 0.4 };
const ALERT = /\b(cyclone|flood|floods|earthquake|landslide|tsunami|heavy rain|red alert|orange alert|evacuat\w*|death toll|killed|dead|died|explosion|blast|fire|collapse|derail\w*|crash|stampede|accident|curfew|strike|bandh|verdict|sentenced|supreme court|high court|government order|ordinance|bill passed|budget|repo rate|ceasefire|missile|war)\b|புயல்|வெள்ள|கனமழை|நிலநடுக்க|நிலச்சரிவு|எச்சரிக்கை|ரெட் அலர்ட்|ஆரஞ்சு அலர்ட்|உயிரிழ|பலி|விபத்து|தீ விபத்து|வெடி|கைது|தீர்ப்பு|உயர் நீதிமன்ற|உச்ச நீதிமன்ற|உயர்நீதிமன்ற|அரசாணை|சட்டப்பேரவை|சட்டமன்ற|வேலைநிறுத்த|மறியல்|அணை|குடிநீர்|தட்டுப்பாடு|வறட்சி|மழைக்கு வாய்ப்பு|இடிப்பு|ரத்து|உத்தரவு/i;

// ---- Soft / lifestyle / how-to / listicle / sponsored detection (title + URL path).
const SOFT_TITLE = /\b(recipes?|how to|tips|hacks?|horoscope|zodiac|astrology|tarot|numerology|gossip|in pics|in photos|photo gallery|web ?stor(y|ies)|viral video|goes viral|sponsored|partner content|advertorial|brand ?spotlight|discount|best .{0,40} under|top \d+ (\w+ )?(places|things|picks|cars|bikes|phones|smartphones|movies|films|songs|foods|destinations|ways|tips|stocks|apps|gadgets)|\d+ (ways|things|reasons|tips|foods|signs|habits|best)|weight loss|skin ?care|hair ?care|beauty|benefits of|lifestyle|fashion|celebrity|wordle|crossword|quiz)\b|ரெசிபி|சமையல்|செய்வது எப்படி|எப்படி செய்வது|இப்படி செய்து|இப்படி செஞ்சு|செஞ்சு பாருங்க|டிப்ஸ்|அழகு குறிப்பு|ராசி பலன்|ராசிபலன்|இன்றைய ராசி|ஜோதிட|பஞ்சாங்க|எடை குறைக்க|நன்மைகள்|வைரல்|கிசுகிசு|போட்டோஸ்|பிக் பாஸ்|டாப் \d+|ராசிக்கார|அதிர்ஷ்டம் பெறும்/i;
const SOFT_PATH = /\/(lifestyle|life-style|food|health-food|recipes?|astrology|horoscope|rasi-?palan|jothidam|photo-?gallery|photogallery|bigg-boss|auto|gadgets|web-?stories|webstories|visual-?stories|viral|trending|fashion|beauty|relationships?|brand-?(post|stories)|sponsored|spotlight|partner|shopping|deals|amp\/stories|religion\/astrology)(\/|$|-)/i;

// Celebrity gossip: entertainment items about weddings, romances, net worth, photo sets.
// Tamil clickbait / tips / gossip / reality-show / listicle patterns (checked on the normalised title).
const SOFT_TA = /எப்படி\s*\?|எப்படி பெறுவது|மாற்றுங்க|செய்யுங்க|பாருங்க|தெரியுமா\?|ரகசியம்|பிக்பாஸ்|பிக்\s?பாஸ்|ராஜயோகம்|அதிர்ஷ்ட|ராசிபலன்|பலன்|சந்தா|ஆஃபர்|டைரிக்குறிப்பு|உஷார்|மக்களே|நீங்கள் செய்ய|பராமரிப்பு|பலரும் அறிந்திடாத|ஒலிப்பதிவு|பாடலின்|படப்பிடிப்பில்|ரீரிலீ|ஃபர்ஸ்ட் லுக்|first look|box office|பாக்ஸ் ஆபீ|டீசர்|டிரைலர்|teaser|trailer|ட்விஸ்ட்|அப்டேட்|ஸ்பெஷல்|சிறந்த \d+|\d+ முக்கிய (விஷய|தகவல)|top \d+|\d+ tips|settings?|செட்டிங்|govt scheme|stock news/i;
const SOFT_PATH_TA = /asianetnews\.com\/gallery\/|\/gallery\/[^/]*(lifestyle|health|astrology|food|beauty|auto|tech-tips|cinema|bigg-boss|spirituality|home)|\/diary|\/column|\/(spirituals?|cinema|entertainment|lifestyle|astrology)\//i;

const GOSSIP = /\b(wedding|marriage|marries|engaged|divorce|dating|net worth|affair|photos|pics)\b|திருமண|கல்யாண|விவாகரத்து|காதல|மணந்தார்|மணம் முடி|கரம் பிடி|கரம்பிடி|சொத்து மதிப்பு|புகைப்பட|வசூல்/i;

export function isSoft(a: Pick<Article, "title" | "link"> & { topics?: string[]; lang?: string }) {
  let path = "";
  try { path = new URL(a.link).pathname; } catch {}
  if (SOFT_TITLE.test(a.title) || SOFT_PATH.test(path)) return true;
  const ent = a.topics?.includes("cinema") || /\/(cinema|entertainment|movies?)\//i.test(path);
  if (ent && GOSSIP.test(a.title)) return true;
  if (a.lang === "ta" || /[\u0B80-\u0BFF]/.test(a.title)) {
    const t = canonTa(a.title);
    if (SOFT_TA.test(t) || SOFT_PATH_TA.test(a.link)) return true;
    // Cinema is never "top news": treat Tamil cinema items as soft so they sink below hard news.
    if (ent) return true;
  }
  return false;
}
/**
 * Routine daily commodity / fuel price bulletins (gold, silver, petrol, diesel, vegetables). Several outlets publish
 * these every day, so cross-outlet coverage alone pushed them into the Tamil top 5 ahead of real news.
 * Genuine commodity news (smuggling, duty/tax, policy, tenders, raids…) is excluded from this rule.
 */
const PRICE_ITEM = /தங்கம்|தங்கத்தின்|வெள்ளி(?:யின்)?\s*விலை|பெட்ரோல்|டீசல்|எரிபொருள்|காய்கறி|தக்காளி|வெங்காயம்|\b(?:gold|silver|petrol|diesel|fuel|vegetable|onion|tomato)\b/i;
const PRICE_WORD = /விலை|விற்பனை|நிலவரம்|\b(?:prices?|rates?)\b/i;
const PRICE_ROUTINE = /குறைவு|அதிகரிப்பு|உயர்வு|சரிவு|ஏற்றம்|இறக்கம்|மாற்றமின்றி|மாற்றமில்லை|மாற்றம்|இன்று|இன்றைய|நிலவரம்|ரூ|\d|\b(?:today|daily|up|down|falls?|fell|rises?|rose|unchanged|stable|hike[ds]?|cut)\b|₹/i;
const PRICE_NEWS = /கடத்தல்|கடத்தி|கொள்ளை|திருட்டு|திருட|மோசடி|கைது|பறிமுதல்|சுங்க|வரி|இறக்குமதி|ஏற்றுமதி|கொள்முதல்|டெண்டர்|ஒப்பந்த|ஏலம்|கொள்கை|வங்கி|கடன்|நகைக்கடன்|விசாரணை|\b(?:smuggl\w*|theft|robber\w*|loot\w*|fraud|arrest\w*|seiz\w*|duty|tax|import\w*|export\w*|tender|auction|policy|loan)\b/i;
export function isRoutinePrice(title: string): boolean {
  const t = canonTa(title);
  return PRICE_ITEM.test(t) && PRICE_WORD.test(t) && PRICE_ROUTINE.test(t) && !PRICE_NEWS.test(t);
}

const isKalki = (a: Article) => [a.source, ...(a.cluster ?? []).map((c) => c.source)].every((s) => sourceKey(s) === "kalki");

const TN_CIVIC = /தமிழக|தமிழ்நாடு|சென்னை|முதல்வர்|அமைச்சர்|அரசு|சட்டப்பேரவை|உயர் ?நீதிமன்ற|அரசாணை|அணை|மேகதாது|குடிநீர்|மழை|வானிலை|விவசாயி|மின்|பேருந்து|ரயில்|பள்ளி|கல்லூரி|தேர்வு|திட்டம்|காவல்|போலீஸ்|மாவட்ட/;
const FEATURE = /களஆய்வு|ஏன்\?|என்ன\?|எப்படி|பின்னணி|விளக்கம்|பகுப்பாய்வு|நேர்காணல்|பேட்டி|வரலாறு|மர்மம்|ரகசிய|\?$|என்ன நடக்கிறது|\b(explainer|explained|analysis|opinion|interview|why|how)\b/i;

export function scoreArticle(a: Article, now = Date.now()): number {
  const ageH = a.publishedAt ? Math.max(0, (now - Date.parse(a.publishedAt)) / 3600e3) : 48;
  const n = sourceCount(a);
  if (a.lang === "ta") {
    // Tamil: corroboration across outlets matters more than minutes; gentler decay keeps this morning's big story up.
    const recency = Math.exp(-ageH / 14);
    const coverage = n > 1 ? Math.min(1, Math.log2(n) / 2.5) : 0; // 2 outlets .4, 3 .63, 6+ 1.0
    const cred = Math.max(credibilityTa(a.source), ...(a.cluster ?? []).map((c) => credibilityTa(c.source)));
    let imp = a.topics.length ? Math.max(...a.topics.map((t) => IMPORTANCE[t] ?? 0.5)) : 0.5;
    const title = canonTa(a.title);
    if (ALERT.test(title)) imp = Math.min(1, imp + 0.2);
    let s = 0.25 * recency + 0.35 * coverage + 0.15 * cred + 0.2 * imp + (TN_CIVIC.test(title) ? 0.1 : 0);
    if (FEATURE.test(title) && n < 3) s -= 0.06; // features/explainers below straight news unless widely covered
    if (isKalki(a)) s -= 0.1; // Kalki is mostly lifestyle/magazine content
    if (isRoutinePrice(a.title)) s -= 0.3; // daily gold/silver/fuel price bulletins are not top news
    if (a.soft) s *= 0.3;
    return Math.round(s * 1000) / 1000;
  }
  const recency = Math.exp(-ageH / 8); // ~8h decay; a day-old story keeps ~5%
  const coverage = Math.min(1, (n - 1) / 3); // 4+ outlets = full marks
  const cred = Math.max(credibility(a.source), ...(a.cluster ?? []).map((c) => credibility(c.source)));
  let imp = a.topics.length ? Math.max(...a.topics.map((t) => IMPORTANCE[t] ?? 0.5)) : 0.5;
  if (ALERT.test(a.title)) imp = Math.min(1, imp + 0.3);
  let s = 0.4 * recency + 0.25 * coverage + 0.15 * cred + 0.2 * imp;
  if (isRoutinePrice(a.title)) s -= 0.2;
  if (a.soft) s *= 0.35;
  return Math.round(s * 1000) / 1000;
}

/**
 * Rank by score, then re-order the top of the list for diversity: each additional story from the
 * same outlet / same primary topic / same section in the head is penalised. Tamil stories also get a
 * soft per-outlet cap and a penalty for repeating the same running story (e.g. two Mekedatu angles).
 */
export function rank(list: Article[], head = 90): Article[] {
  const now = Date.now();
  // Re-evaluate "soft" every time so items classified before a rule change are judged by the current rules.
  const scored = list.map((a) => ({ ...a, soft: isSoft(a) })).map((a) => ({ ...a, score: scoreArticle(a, now) }));
  scored.sort((x, y) => (y.score ?? 0) - (x.score ?? 0));
  const pool = scored.slice(0, Math.min(scored.length, head * 2));
  const rest = scored.slice(pool.length);
  const out: Article[] = [];
  const src: Record<string, number> = {}, top: Record<string, number> = {}, sec: Record<string, number> = {}, ev: Record<string, number> = {};
  const taSrc: Record<string, number> = {};
  while (pool.length && out.length < head) {
    let bi = 0, bv = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      const a = pool[i];
      const t = a.topics[0] ?? "none";
      let v = (a.score ?? 0) - 0.07 * (src[a.source] ?? 0) - 0.04 * (top[t] ?? 0) - 0.02 * (sec[a.section] ?? 0);
      if (a.lang === "ta") {
        const k = sourceKey(a.source);
        // soft cap on a 3rd story from one outlet near the top, but not for widely corroborated stories (3+ outlets)
        if ((taSrc[k] ?? 0) >= 2 && out.length < 12 && sourceCount(a) < 3) v -= 0.12;
        const e = runningStory(a.title);
        if (e && ev[e] && out.length < 15) v -= 0.15 * ev[e];
      }
      if (v > bv) { bv = v; bi = i; }
    }
    const a = pool.splice(bi, 1)[0];
    src[a.source] = (src[a.source] ?? 0) + 1;
    if (a.lang === "ta") {
      const k = sourceKey(a.source);
      taSrc[k] = (taSrc[k] ?? 0) + 1;
      const e = runningStory(a.title);
      if (e) ev[e] = (ev[e] ?? 0) + 1;
    }
    const t = a.topics[0] ?? "none";
    top[t] = (top[t] ?? 0) + 1;
    sec[a.section] = (sec[a.section] ?? 0) + 1;
    out.push(a);
  }
  return [...out, ...pool, ...rest];
}

/** Lead + side stories: never soft, must have an image; side stories from distinct outlets and sections. */
export function pickLeads(ranked: Article[], opts: { sides?: number; preferTamil?: boolean } = {}) {
  const n = opts.sides ?? 4;
  const withImg = ranked.filter((a) => !a.soft && a.image && !isRoutinePrice(a.title));
  // Leads should be hard news: skip entertainment/spiritual-led items when anything else is available.
  const hard = withImg.filter((a) => !["cinema", "spiritual"].includes(a.topics[0] ?? ""));
  const eligible = hard.length >= 3 ? hard : withImg;
  if (!eligible.length) return { lead: undefined, side: [] as Article[] };
  let lead = eligible[0];
  if (opts.preferTamil) {
    const ta = eligible.slice(0, 8).find((a) => a.lang === "ta" && (a.score ?? 0) >= (lead.score ?? 0) * 0.85);
    if (ta) lead = ta;
  }
  const side: Article[] = [];
  const usedSrc = new Set([lead.source]);
  const usedSec = new Set([lead.section]);
  const usedTopic = new Set([lead.topics[0]]);
  const cands = eligible.filter((a) => a.id !== lead.id).slice(0, 40);
  const take = (pred: (a: Article) => boolean) => {
    for (const a of cands) {
      if (side.length >= n) return;
      if (side.includes(a) || usedSrc.has(a.source) || !pred(a)) continue;
      side.push(a); usedSrc.add(a.source); usedSec.add(a.section); if (a.topics[0]) usedTopic.add(a.topics[0]);
    }
  };
  take((a) => !usedSec.has(a.section)); // cover other sections first
  take((a) => !a.topics[0] || !usedTopic.has(a.topics[0]));
  take(() => true);
  return { lead, side };
}
