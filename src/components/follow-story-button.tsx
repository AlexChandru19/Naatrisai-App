"use client";
import type { Article } from "@/lib/types";
import { usePrefs } from "./providers";
import { useFollowedStories } from "./follow-story";

export function FollowStoryButton({ a, compact = false }: { a: Article; compact?: boolean }) {
  const { lang } = usePrefs(); const ta = lang === "ta";
  const f = useFollowedStories();
  const on = f.isFollowed(a);
  return (
    <button data-follow-story onClick={() => f.toggle(a)} aria-pressed={on} title={ta ? "இந்தச் சாதனத்தில் சேமிக்கப்படும் — உள்நுழைவு தேவையில்லை" : "Saved on this device — no login needed"}
      className={(compact ? "px-3 py-1.5 text-xs " : "px-4 py-2 text-sm ") + "rounded-full font-extrabold shadow-sm transition active:scale-95 " + (on ? "bg-peacock-600 text-white" : "border border-peacock-600 bg-white text-peacock-600 hover:bg-peacock-600/10 dark:bg-transparent dark:text-teal-300")}>
      {on ? (ta ? "✓ பின்தொடர்கிறீர்கள்" : "✓ Following story") : (ta ? "🔔 இந்தச் செய்தியைப் பின்தொடர்" : "🔔 Follow this story")}
    </button>
  );
}
