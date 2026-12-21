/**
 * Tamil text normalisation shared by clustering (news.ts) and topic tagging (topics.ts).
 * Pure string helpers, safe on the client too.
 */

/** Dotted Tamil abbreviations: எம்.எல்.ஏ. -> எம்எல்ஏ, தி.மு.க -> திமுக, ரூ. -> ரூ */
export const undot = (s: string) =>
  s.replace(/([\u0B80-\u0BFF])\.(?=\s?[\u0B80-\u0BFF])/g, "$1").replace(/([\u0B80-\u0BFF])\.(?=\s|$|[^\u0B80-\u0BFF])/g, "$1");

// Spelling variants of the same name -> one canonical form.
const VARIANTS: [RegExp, string][] = [
  [/மே(?:க்)?(?:்)?(?:கே|க|கா)(?:தா|தாட|த்தா)?(?:ட்டு|து|ட்டை|த்தி|டா|ட்டா)(?=[\u0B80-\u0BFF]*)/g, "மேகதாது"],
  [/ராஜூ/g, "ராஜு"],
  [/உயர்நீதிமன்ற/g, "உயர் நீதிமன்ற"],
  [/அண்ணன்\s+சீர்/g, "அண்ணன்சீர்"],
  [/கூட்டத்\s+தொடர்/g, "கூட்டத்தொடர்"],
];

/** Canonical form: no zero-width chars, dotted abbreviations joined, known spelling variants unified. */
export function canonTa(s: string): string {
  let t = undot(s.replace(/[\u200b\u200c\u200d\ufeff]/g, ""));
  for (const [re, rep] of VARIANTS) t = t.replace(re, rep);
  return t;
}

export const TA_STOP = new Set(
  "மற்றும் ஒரு என்று என எனக் கூறி தெரிவித்து தெரிவித்தார் தெரிவித்த தெரிவிப்பு பேட்டி குறித்து பற்றி இன்று நேற்று நாளை இது அது இந்த அந்த என்ன ஏன் எப்படி யார் எங்கு எங்கே மீது பிறகு பின் மேலும் ஆனால் ஆக உள்ள உள்ளது உள்ளன இருந்து வரை போது தான் முதல் இல்லை இருக்கும் நடந்த செய்த மிக பெரிய புதிய முக்கிய வீடியோ படங்கள் லைவ் என்பதை என்பது ஆகிய அவர் அவரது தனது நான் நீங்கள் எனது நமது இப்போது ஏற்பட்ட ஆகியோர் பல சில உள்ளிட்ட தொடர்பாக விவகாரம் விவகாரத்தில்".split(" "),
);

// Longest first so "களுக்காக" is tried before "காக".
const SUFFIXES = [
  "க்களுக்காக", "களுக்காக", "க்களுக்கு", "களுக்கு", "க்களின்", "களின்", "யிலிருந்து", "ிலிருந்து", "க்களிடம்", "களிடம்",
  "யிடம்", "ிடம்", "க்காக", "காக", "யுடன்", "ுடன்", "யையும்", "ையும்", "களை", "க்களை", "யில்", "ில்", "க்கு", "யை", "ை",
  "யால்", "ால்", "யின்", "ின்", "யும்", "ும்", "கள்", "கள",
];
/** Strip one case/plural suffix (keeping a stem of >= 3 code points), then keep a 7-code-point stem. */
export function taStem(w: string): string {
  const cp = [...w];
  for (const suf of SUFFIXES) {
    if (w.endsWith(suf)) {
      const left = cp.length - [...suf].length;
      if (left >= 3) { w = cp.slice(0, left).join(""); break; }
    }
  }
  return [...w].slice(0, 7).join("");
}

/** Named running stories: headlines sharing one of these anchors are treated as the same story (within the 5-day window). */
const RUNNING: [string, RegExp][] = [
  ["mekedatu", /மேகதாது/],
  ["annanseer", /அண்ணன்சீர்/],
  ["kolathur", /கொளத்தூர்/],
  ["sellur", /செல்லூர்/],
  ["parandur", /பரந்தூர்/],
  ["mlafund", /எம்எல்ஏ.{0,40}(நிதி|லட்சம்)|(நிதி|லட்சம்).{0,40}எம்எல்ஏ/],
];
const RUN_CACHE = new Map<string, string | null>();
export function runningStory(title: string): string | null {
  const c = RUN_CACHE.get(title);
  if (c !== undefined) return c;
  const r = runningStoryOf(title);
  if (RUN_CACHE.size > 4000) RUN_CACHE.clear();
  RUN_CACHE.set(title, r);
  return r;
}
function runningStoryOf(title: string): string | null {
  const t = canonTa(title);
  for (const [k, re] of RUNNING) if (re.test(t)) return k;
  return null;
}
