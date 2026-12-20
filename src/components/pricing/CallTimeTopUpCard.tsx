// Extra call time on the pricing page (Dec 2026): hours of calls with Uzywa bought on top of a
// plan's daily minutes, in any amount and as often as the learner likes, for plans with calls (not
// Books Reader or Uzywa Lite). The same card as the Emith top-up (TopUpCard), with Emith listening
// in her headphones and one hour a step on the meter. English or Arabic, as the site is.
import { Clock } from "lucide-react";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { maxSteps, packPrice } from "@/lib/emith-packs";
import { hoursFigure, timeStepsTotal, type CallTimePack } from "@/lib/call-time-packs";
import { TopUpCard } from "./TopUpCard";

/** Arabic counts: ساعة for 1 and 11 up, ساعات for 2 to 10. */
const arHours = (h: number) => (h >= 2 && h <= 10 ? "ساعات" : "ساعة");

const WORDS = {
  en: {
    audience: "For plans with calls",
    name: "Extra call time",
    line: "Want to keep talking after today's minutes? Add as many hours of calls with Uzywa as you like, and come back for more whenever you need.",
    facts: [
      "Used after your plan's daily minutes",
      "Free talk, path lessons and book study",
      "Kept while you're subscribed",
    ],
    every: (step: string) => (step === "1" ? "for every hour" : `for every ${step} hours`),
    unit: (h: number) => (h === 1 ? "hour of calls" : "hours of calls"),
    short: (h: string) => `${h} h`,
    priceNote: "Never expires, buy again any time",
    fewer: "One hour less",
    more: "One hour more",
    cta: "Add time",
    ctaBlocked: "Choose a plan with calls",
    note: "Extra call time opens with any plan that has calls. Books Reader and Uzywa Lite have no calls.",
  },
  ar: {
    audience: "للخطط اللي فيها مكالمات",
    name: "وقت مكالمات إضافي",
    line: "بدك تكمّل حكي بعد ما تخلص دقايق اليوم؟ زيد ساعات مكالمات مع يوزيوا قد ما بدك، وارجع زيد وقت ما بدك.",
    facts: [
      "بتنحسب بعد دقايق خطتك اليومية",
      "للحكي الحر ودروس المسار ودراسة الكتب",
      "بتضل معك طول ما أنت مشترك",
    ],
    every: (step: string) => (step === "1" ? "لكل ساعة" : `لكل ${step} ساعات`),
    unit: (h: number) => `${arHours(h)} مكالمات`,
    short: (h: string) => `${h} ${arHours(Number(h))}`,
    priceNote: "ما بتنتهي، وبتقدر تشتري مرة ثانية أي وقت",
    fewer: "ساعة أقل",
    more: "ساعة أكثر",
    cta: "زيد وقت",
    ctaBlocked: "اختار خطة فيها مكالمات",
    note: "وقت المكالمات الإضافي بيفتح مع أي خطة فيها مكالمات. قارئ الكتب ويوزيوا لايت ما فيهم مكالمات.",
  },
};

export function CallTimeTopUpCard({
  pack,
  blocked = false,
  onBuy,
}: {
  pack: CallTimePack;
  /** No plan with calls (none, Books Reader or Uzywa Lite): the card says why it can't be bought. */
  blocked?: boolean;
  /** Buy this many hours (steps of the pack). */
  onBuy: (steps: number) => void;
}) {
  const w = WORDS[useUiLanguage()];
  const most = maxSteps(pack);
  const step = hoursFigure(pack.seconds);
  return (
    <TopUpCard
      pose="/media/home/emith/emith-listen.webp"
      icon={<Clock size={14} strokeWidth={1.75} aria-hidden="true" />}
      audience={w.audience}
      name={w.name}
      line={w.line}
      facts={w.facts}
      note={blocked ? w.note : undefined}
      perStep={
        <>
          <b>{packPrice(pack)}</b> {w.every(step)}
        </>
      }
      most={most}
      amount={(steps) => hoursFigure(timeStepsTotal(pack, steps).seconds)}
      unit={(steps) => w.unit(timeStepsTotal(pack, steps).seconds / 3600)}
      scale={[w.short(step), w.short(hoursFigure(pack.seconds * most))]}
      price={(steps) => packPrice(timeStepsTotal(pack, steps))}
      priceNote={w.priceNote}
      fewer={w.fewer}
      more={w.more}
      cta={blocked ? w.ctaBlocked : w.cta}
      onBuy={onBuy}
    />
  );
}
