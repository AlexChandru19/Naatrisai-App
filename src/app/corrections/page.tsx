import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CORRECTIONS, CORRECTIONS_EMAIL } from "@/lib/corrections";
import { CONTACT } from "@/lib/site";
import { PageTitle } from "@/components/hero";
import { ReportError } from "@/components/report-error";

export const metadata: Metadata = { title: "திருத்தங்கள் & பிழை புகார் · Corrections & report an error", alternates: { canonical: "/corrections" } };
const link = "font-bold text-kumkum-700 underline dark:text-manjal-400";
export default function CorrectionsPage() {
  return (
    <>
      <PageTitle emoji="🛠️" ta="திருத்தங்கள் & பிழை புகார்" en="Corrections & report an error" subTa="நாற்றிசை செய்தித் தலைப்புகளை மாற்றுவதில்லை — எங்கள் தொகுப்பு, வகைப்படுத்தல், மொழிபெயர்ப்புப் பிழைகளை இங்கே பதிவு செய்கிறோம்" subEn="We never edit publishers' headlines — this log covers our own grouping, tagging and feature mistakes" />
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-ink-100 bg-white p-4 dark:border-white/10 dark:bg-ink-900">
          <h2 className="text-lg font-extrabold">🚩 {`பிழைகள் எங்கே போக வேண்டும் · Where errors go`}</h2>
          <ul className="mt-2 list-disc space-y-2 pl-5 text-sm">
            <li>{`செய்தியின் உள்ளடக்கத்தில் பிழை (தலைப்பு, உண்மைகள், படம்): அதை வெளியிட்ட ஊடகமே திருத்த முடியும். செய்தியைத் தட்டி மூலத் தளத்தைத் திறந்து, அந்த ஊடகத்தின் தொடர்பு வழியில் தெரிவியுங்கள்.`} <span className="opacity-80">· {`Errors in a story itself (headline, facts, photo) can only be fixed by its publisher: open the story on the original site and use that outlet's contact route.`}</span></li>
            <li>{`எங்கள் தொகுப்பில் பிழை (தவறான தொகுப்பு, மாவட்டம், தலைப்பு வகை): தொகுப்புகளையும் குறிச்சொற்களையும் தொடர்ந்து சரிபார்த்து, ஒவ்வொரு திருத்தத்தையும் கீழே பதிவு செய்கிறோம்.`} <span className="opacity-80">· {`Errors in how we grouped, tagged or showed a story: we review groupings and tags regularly and log every fix below.`}</span></li>
            <li>{`ஒரு செய்தி அல்லது ஊடகம் வேண்டாமெனில், செய்தியின் ⋯ மெனுவில் “மறை” — உங்கள் சாதனத்தில் உடனே.`} <span className="opacity-80">· {`To stop seeing a story or an outlet, use “Hide” in the story's ⋯ menu — it takes effect on your device straight away.`}</span></li>
          </ul>
          <p className="mt-3 text-sm"><Link href="/about" className={link}>{`எப்படி வேலை செய்கிறது · How it works`}</Link> · <Link href="/sources" className={link}>{`அனைத்து மூலங்கள் · All sources`}</Link></p>
          {CORRECTIONS_EMAIL && (
            <div className="mt-4 border-t border-ink-100 pt-3 dark:border-white/10">
              <h3 className="font-extrabold">✉️ {`பிழையைப் புகாரளி · Report an error`}{CONTACT.name ? ` — ${CONTACT.name}` : ""}</h3>
              <Suspense><ReportError email={CORRECTIONS_EMAIL} /></Suspense>
            </div>
          )}
        </section>
        <section className="rounded-2xl border border-ink-100 bg-white p-4 dark:border-white/10 dark:bg-ink-900">
          <h2 className="text-lg font-extrabold">📜 {`திருத்தப் பதிவு · Corrections log`}</h2>
          <ol className="mt-2 space-y-3">{CORRECTIONS.map((c, i) => <li key={i} className="border-l-4 border-manjal-400 pl-3 text-sm" data-correction><div className="text-xs font-bold opacity-75">{new Date(c.date + "T12:00:00+05:30").toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</div><p>{c.ta}</p><p className="opacity-80">{c.en}</p></li>)}</ol>
        </section>
      </div>
    </>
  );
}
