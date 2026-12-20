// «Not every Emith answer takes a whole request» (owner's request, Dec 2026): at the top of the
// pricing page, under the voice switch. Since Emith answers are counted by their real length
// (20261219140000_emith_token_metering.sql), one answer usually takes part of a request. The box
// shows it twice: one request split between a few everyday answers, and a line per tool against a
// full request. The shares are rounded from real answers measured on 19 Dec 2026 at $0.001 a
// request; they are words like «about half», never exact figures, because admins can change the
// prices and a longer page takes more. Arabic or English with the site's language.
import { Sparkles } from "lucide-react";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import "./emith-request-cost.css";

type Words = { ar: string; en: string };

/** A tool's usual share of one request: [from, to] (a request = 1) and the words for it. */
const TOOLS: { name: Words; from: number; to: number; share: Words; voice?: boolean }[] = [
  {
    name: { ar: "لوح بالمكالمة", en: "A board in a call" },
    from: 0.08,
    to: 0.15,
    share: { ar: "حوالي عُشر طلب", en: "about a tenth" },
    voice: true,
  },
  {
    name: { ar: "بطاقات من الدرس أو الكتاب", en: "Flashcards from a lesson or book" },
    from: 0.25,
    to: 0.35,
    share: { ar: "حوالي ثلث طلب", en: "about a third" },
  },
  {
    name: { ar: "تصحيح جملة", en: "Checking a sentence" },
    from: 0.35,
    to: 0.45,
    share: { ar: "أقل من نص طلب", en: "under half" },
  },
  {
    name: { ar: "ترجم الصفحة", en: "Translate the page" },
    from: 0.4,
    to: 0.5,
    share: { ar: "حوالي نص طلب", en: "about half" },
  },
  {
    name: { ar: "فهّمني الصفحة", en: "Explain the page" },
    from: 0.6,
    to: 0.72,
    share: { ar: "حوالي ثلثين طلب", en: "about two thirds" },
  },
  {
    name: { ar: "جولة لعبة كلمات", en: "A word game round" },
    from: 0.6,
    to: 1,
    share: { ar: "من نص لطلب تقريباً", en: "half to about one" },
  },
];

/** One request, split between everyday answers (with voice: a board in a call too). */
const SPLIT: { name: Words; part: number; voice?: boolean; withoutVoice?: boolean }[] = [
  { name: { ar: "ترجمة صفحة", en: "A page's translation" }, part: 0.45, voice: true },
  { name: { ar: "شرح صفحة", en: "A page explained" }, part: 0.62, withoutVoice: true },
  { name: { ar: "بطاقات", en: "Flashcards" }, part: 0.3 },
  { name: { ar: "لوح بمكالمة", en: "A board in a call" }, part: 0.12, voice: true },
];

const COPY = {
  kicker: { ar: "طلبات إيمث", en: "Emith requests" },
  title: {
    ar: "مش كل سؤال لإيمث بياخد طلب كامل",
    en: "Not every Emith answer takes a whole request",
  },
  lead: {
    ar: "إيمث بتحسب كل جواب حسب طوله الحقيقي. الجواب القصير بياخد جزء صغير من الطلب، والطويل بياخد أكثر شوي، وأغلب الأجوبة بتاخد أقل من طلب.",
    en: "Emith counts each answer by its real length. A short answer takes a small part of a request, a long one a little more, and most answers take less than one.",
  },
  split: {
    ar: "طلب واحد ممكن يكفي لهدول مع بعض",
    en: "One request can cover all of these together",
  },
  tools: { ar: "قديش بياخد كل جواب تقريباً", en: "About how much each answer takes" },
  scale: {
    ar: ["0", "نص طلب", "طلب كامل"],
    en: ["0", "Half", "1 request"],
  },
  note: {
    ar: "أرقام تقريبية من أجوبة حقيقية، والصفحة أو السؤال الأطول بياخد أكثر. الجواب اللي ما بيوصلك ما بينحسب.",
    en: "Approximate, from real answers; a longer page or question takes more. An answer that doesn't reach you costs nothing.",
  },
  callNote: {
    ar: "والحكي بالمكالمة ما بياخد طلبات أبداً.",
    en: "Talking in a call never uses requests.",
  },
};

const pct = (n: number) => `${Math.min(100, Math.max(0, n * 100))}%`;

export function EmithRequestCost({ voice }: { voice: boolean }) {
  const lang = useUiLanguage();
  const t = (w: Words) => w[lang];
  const tools = TOOLS.filter((tool) => voice || !tool.voice);
  const split = SPLIT.filter((s) => (voice ? !s.withoutVoice : !s.voice));
  const splitLabel = `${t(COPY.split)}: ${split.map((s) => t(s.name)).join(lang === "ar" ? "، " : ", ")}`;
  return (
    <section
      className="pr-ec mt-8 rounded-[24px]"
      aria-labelledby="emith-cost-title"
      lang={lang}
      dir={lang === "ar" ? "rtl" : "ltr"}
      data-voice={voice ? "with" : "without"}
    >
      <div className="pr-ec-text">
        <span className="pr-ec-kicker">
          <Sparkles size={16} strokeWidth={1.75} aria-hidden="true" />
          {t(COPY.kicker)}
        </span>
        <h2
          id="emith-cost-title"
          className="mt-3 text-[24px] font-[450] leading-[1.15] tracking-[-0.025em] md:text-[28px]"
        >
          {t(COPY.title)}
        </h2>
        <p className="mt-3 max-w-[32rem] text-[14.5px] leading-[1.6] text-white/60">
          {t(COPY.lead)}
        </p>

        <div className="pr-ec-split mt-6">
          <p className="text-[13.5px] font-medium text-white/80">{t(COPY.split)}</p>
          <div className="pr-ec-request" role="img" aria-label={splitLabel}>
            {split.map((s, i) => (
              <span key={s.name.en} data-part={i} style={{ width: pct(s.part) }} />
            ))}
          </div>
          <ul className="pr-ec-legend">
            {split.map((s, i) => (
              <li key={s.name.en} data-part={i}>
                {t(s.name)}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="pr-ec-tools">
        <h3 className="text-[13.5px] font-medium text-white/80">{t(COPY.tools)}</h3>
        <ul className="mt-4 grid gap-3.5">
          {tools.map((tool) => (
            <li key={tool.name.en} className="pr-ec-row">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[14px] leading-[1.4] text-white">{t(tool.name)}</span>
                <span className="pr-ec-share">{t(tool.share)}</span>
              </div>
              <span className="pr-ec-track" aria-hidden="true">
                <span className="pr-ec-range" style={{ width: pct(tool.to) }} />
                <span className="pr-ec-fill" style={{ width: pct(tool.from) }} />
              </span>
            </li>
          ))}
        </ul>
        <div className="pr-ec-scale" aria-hidden="true">
          {COPY.scale[lang].map((s) => (
            <span key={s}>{s}</span>
          ))}
        </div>
        <p className="mt-4 text-[13px] leading-[1.55] text-white/45">
          {t(COPY.note)}
          {voice ? ` ${t(COPY.callNote)}` : ""}
        </p>
      </div>
    </section>
  );
}
