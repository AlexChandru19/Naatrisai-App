"use client";
import { useEffect, useRef, useState } from "react";
import { usePrefs } from "./providers";
import { applyReading, readReading } from "./reading";

/** Preference backup (no accounts): a versioned JSON file of this device's Naatrisai preferences. */
export const BACKUP_VERSION = 2;
const MAX_BYTES = 2_000_000;

type Backup = { app: "naatrisai"; kind?: string; v: number; at?: string; data: Record<string, string> };

const parse = (s: string | undefined): unknown => { if (s == null) return undefined; try { return JSON.parse(s); } catch { return s; } };
const len = (x: unknown) => (Array.isArray(x) ? x.length : x && typeof x === "object" ? Object.keys(x).length : 0);

export function summarise(data: Record<string, string>) {
  const follows = (parse(data["ns-follows"]) ?? {}) as { topics?: unknown; districts?: unknown; states?: unknown; sources?: unknown };
  const reading = parse(data["ns-reading"]) as { lh?: string; hc?: boolean; rm?: boolean } | undefined;
  return {
    districts: len(follows.districts),
    topics: len(follows.topics),
    sources: len(follows.sources),
    followedStories: len(parse(data["ns-follow-stories"])),
    saved: len(parse(data["ns-saved"])),
    size: String(parse(data["ns-size"]) ?? "m"),
    lineSpacing: reading?.lh ?? "standard",
    highContrast: reading?.hc === true,
    reducedMotion: reading?.rm === true,
    lang: String(data["ns-lang"] ?? "ta").replace(/"/g, ""),
    theme: String(parse(data["ns-theme"]) ?? "auto"),
    keys: Object.keys(data).length,
  };
}
type Summary = ReturnType<typeof summarise>;

export function collectBackup(): Backup {
  const data: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (k.startsWith("ns-")) data[k] = localStorage.getItem(k)!; }
  return { app: "naatrisai", kind: "preferences", v: BACKUP_VERSION, at: new Date().toISOString(), data };
}

/** Validate a backup file's text. Returns the backup or an error code. */
export function validateBackup(text: string, ta: boolean): { ok: true; b: Backup } | { ok: false; msg: string } {
  const E = (t: string, e: string) => ({ ok: false as const, msg: ta ? t : e });
  if (text.length > MAX_BYTES) return E("கோப்பு மிகப் பெரியது.", "This file is too large to be a Naatrisai backup.");
  let j: unknown;
  try { j = JSON.parse(text); } catch { return E("இது சரியான JSON கோப்பு அல்ல.", "This isn't a valid JSON file."); }
  if (!j || typeof j !== "object" || Array.isArray(j)) return E("இது நாற்றிசை காப்புக் கோப்பு அல்ல.", "This isn't a Naatrisai backup file.");
  const o = j as Record<string, unknown>;
  if (o.app !== "naatrisai") return E("இது நாற்றிசை காப்புக் கோப்பு அல்ல.", "This isn't a Naatrisai backup file.");
  if (typeof o.v !== "number" || o.v < 1) return E("காப்புக் கோப்பின் பதிப்பு தெரியவில்லை.", "The backup's version is missing or invalid.");
  if (o.v > BACKUP_VERSION) return E("இந்தக் காப்பு புதிய பதிப்பில் உருவாக்கப்பட்டது. தளத்தைப் புதுப்பித்து மீண்டும் முயலுங்கள்.", "This backup was made by a newer version of Naatrisai.");
  if (!o.data || typeof o.data !== "object" || Array.isArray(o.data)) return E("காப்புக் கோப்பில் தரவு இல்லை.", "The backup file has no preferences in it.");
  const data: Record<string, string> = {};
  for (const [k, v] of Object.entries(o.data as Record<string, unknown>)) {
    if (!/^ns-[a-z0-9-]{1,40}$/.test(k)) continue;
    if (typeof v !== "string" || v.length > 500_000) return E("காப்புக் கோப்பில் தவறான மதிப்பு உள்ளது.", "The backup contains an invalid value.");
    data[k] = v;
  }
  if (!Object.keys(data).length) return E("காப்புக் கோப்பில் விருப்பத்தேர்வுகள் இல்லை.", "The backup file contains no Naatrisai preferences.");
  return { ok: true, b: { app: "naatrisai", v: o.v, at: typeof o.at === "string" ? o.at : undefined, data } };
}

export function BackupPanel({ inline = false }: { inline?: boolean }) {
  const { lang } = usePrefs(); const ta = lang === "ta";
  const [open, setOpen] = useState(inline);
  const file = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ b: Backup; s: Summary } | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  useEffect(() => {
    if (inline) return;
    const on = () => { setOpen(true); setMsg(null); setPending(null); };
    window.addEventListener("ns:backup", on);
    return () => window.removeEventListener("ns:backup", on);
  }, [inline]);
  useEffect(() => {
    if (!open || inline) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [open, inline]);

  const doExport = () => {
    const b = collectBackup();
    const url = URL.createObjectURL(new Blob([JSON.stringify(b, null, 1)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = "naatrisai-preferences-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
    setMsg({ kind: "ok", text: ta ? "காப்புக் கோப்பு பதிவிறக்கப்பட்டது (" + Object.keys(b.data).length + " விருப்பங்கள்)." : "Backup downloaded (" + Object.keys(b.data).length + " preferences)." });
  };
  const onFile = async (f: File) => {
    setMsg(null); setPending(null);
    if (f.size > MAX_BYTES) { setMsg({ kind: "err", text: ta ? "கோப்பு மிகப் பெரியது." : "This file is too large to be a Naatrisai backup." }); return; }
    let text = "";
    try { text = await f.text(); } catch { setMsg({ kind: "err", text: ta ? "கோப்பைப் படிக்க முடியவில்லை." : "Couldn't read that file." }); return; }
    const r = validateBackup(text, ta);
    if (!r.ok) { setMsg({ kind: "err", text: r.msg }); return; }
    setPending({ b: r.b, s: summarise(r.b.data) });
  };
  const apply = () => {
    if (!pending) return;
    try {
      // Replace this device's preferences with the backup's (only ns-* keys).
      Object.keys(localStorage).filter((k) => k.startsWith("ns-")).forEach((k) => { if (!(k in pending.b.data)) localStorage.removeItem(k); });
      for (const [k, v] of Object.entries(pending.b.data)) localStorage.setItem(k, v);
      applyReading(readReading());
    } catch { setMsg({ kind: "err", text: ta ? "சேமிக்க முடியவில்லை — சாதன சேமிப்பகம் நிரம்பி இருக்கலாம்." : "Couldn't save — this device's storage may be full or blocked." }); return; }
    location.reload();
  };
  const summary = (s: Summary) => (
    <ul data-backup-summary className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
      <li>{ta ? "மாவட்டங்கள்" : "Districts"}: <b>{s.districts}</b></li>
      <li>{ta ? "தலைப்புகள்" : "Topics"}: <b>{s.topics}</b></li>
      <li>{ta ? "நம்பக மூலங்கள்" : "Trusted sources"}: <b>{s.sources}</b></li>
      <li>{ta ? "பின்தொடரும் செய்திகள்" : "Followed stories"}: <b>{s.followedStories}</b></li>
      <li>{ta ? "சேமித்தவை" : "Saved stories"}: <b>{s.saved}</b></li>
      <li>{ta ? "எழுத்து அளவு" : "Font size"}: <b>{s.size}</b></li>
      <li>{ta ? "வரி இடைவெளி" : "Line spacing"}: <b>{s.lineSpacing}</b></li>
      <li>{ta ? "மொழி" : "Language"}: <b>{s.lang}</b></li>
      <li>{ta ? "தீம்" : "Theme"}: <b>{s.theme}</b></li>
      <li>{ta ? "அதிக மாறுபாடு" : "High contrast"}: <b>{s.highContrast ? (ta ? "ஆம்" : "On") : (ta ? "இல்லை" : "Off")}</b></li>
    </ul>
  );
  if (!open) return null;
  const body = (
    <div data-backup-panel className={inline ? "rounded-3xl border border-ink-100 bg-white p-4 dark:border-white/10 dark:bg-ink-900" : "fade-up max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-ink-900 shadow-2xl sm:rounded-3xl dark:bg-ink-900 dark:text-white"}
      role={inline ? "region" : "dialog"} aria-modal={inline ? undefined : true} aria-label={ta ? "விருப்பத்தேர்வு காப்பு" : "Preference backup"}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold">💾 {ta ? "விருப்பத்தேர்வு காப்பு" : "Preference backup"}</h2>
        {!inline && <button onClick={() => setOpen(false)} aria-label={ta ? "மூடு" : "Close"} className="grid h-9 w-9 place-items-center rounded-full hover:bg-ink-100 dark:hover:bg-white/10">✕</button>}
      </div>
      <p className="mt-1 text-xs opacity-75">{ta ? "கணக்கு தேவையில்லை. உங்கள் மாவட்டங்கள், தலைப்புகள், மூலங்கள், பின்தொடர்வுகள், சேமித்தவை, வாசிப்பு அமைப்புகள், மொழி, தீம் ஆகியவை இந்தச் சாதனத்தில் மட்டுமே உள்ளன. கோப்பாக ஏற்றுமதி செய்து வேறு சாதனத்தில் இறக்குமதி செய்யலாம்." : "No account needed. Your districts, topics, sources, follows, saved stories, reading settings, language and theme live only on this device. Export them as a file and import it on another device."}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button data-backup-export onClick={doExport} className="rounded-full bg-kumkum-600 px-4 py-2 text-sm font-bold text-white">⬇️ {ta ? "காப்பை ஏற்றுமதி செய்" : "Export backup"}</button>
        <button data-backup-import onClick={() => file.current?.click()} className="rounded-full border border-ink-100 px-4 py-2 text-sm font-bold dark:border-white/15">⬆️ {ta ? "காப்பை இறக்குமதி செய்" : "Import backup"}</button>
        <input ref={file} data-backup-file type="file" accept="application/json,.json" className="hidden" aria-label={ta ? "காப்புக் கோப்பைத் தேர்ந்தெடு" : "Choose backup file"} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onFile(f); }} />
      </div>
      {pending && (
        <div data-backup-confirm className="mt-3 rounded-2xl border border-manjal-500/50 bg-manjal-300/20 p-3">
          <p className="text-sm font-bold">{ta ? "இந்தக் காப்பை இறக்குமதி செய்யவா? இந்தச் சாதனத்தின் தற்போதைய விருப்பங்கள் மாற்றப்படும்." : "Import this backup? It will replace the current preferences on this device."} <span className="font-normal opacity-70">(v{pending.b.v}{pending.b.at ? " · " + new Date(pending.b.at).toLocaleString(ta ? "ta-IN" : "en-IN") : ""})</span></p>
          {summary(pending.s)}
          <div className="mt-3 flex gap-2">
            <button data-backup-apply onClick={apply} className="rounded-full bg-peacock-600 px-4 py-1.5 text-sm font-bold text-white">{ta ? "இறக்குமதி செய்" : "Import"}</button>
            <button onClick={() => setPending(null)} className="rounded-full border border-ink-100 px-4 py-1.5 text-sm font-bold dark:border-white/15">{ta ? "ரத்து" : "Cancel"}</button>
          </div>
        </div>
      )}
      {msg && <p role={msg.kind === "err" ? "alert" : "status"} data-backup-msg className={"mt-3 text-sm font-bold " + (msg.kind === "err" ? "text-kumkum-700 dark:text-manjal-300" : "")}>{msg.kind === "err" ? "⚠️ " : "✅ "}{msg.text}</p>}
    </div>
  );
  if (inline) return body;
  return <div className="fixed inset-0 z-[60] grid place-items-end bg-black/40 sm:place-items-center" onClick={() => setOpen(false)}>{<div onClick={(e) => e.stopPropagation()} className="contents sm:contents">{body}</div>}</div>;
}
