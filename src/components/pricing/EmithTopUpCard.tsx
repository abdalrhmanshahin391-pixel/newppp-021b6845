// Emith top-ups on the pricing page (Dec 2026): Emith requests bought on top of a plan's monthly
// ones, for subscribers, in any amount and as often as the learner likes. Drawn by TopUpCard: Emith
// with her idea at the start, 250 requests a step on the meter. English or Arabic, as the site is.
import { Zap } from "lucide-react";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { maxSteps, packPrice, stepsTotal, type EmithPack } from "@/lib/emith-packs";
import { TopUpCard } from "./TopUpCard";

const count = (n: number) => n.toLocaleString("en-US");

const WORDS = {
  en: {
    audience: "For subscribers",
    name: "Emith top-up",
    line: "Ran out before the 1st? Add as many Emith requests as you need, and come back for more whenever you like.",
    facts: [
      "Used after your monthly requests",
      "Kept while you're subscribed",
      "Buy again any time",
    ],
    every: "for every",
    unit: "Emith requests",
    priceNote: "Each answer counts by its real length",
    fewer: "fewer",
    more: "more",
    cta: "Top up",
    ctaBlocked: "Choose a plan first",
    note: "You're on the free plan: top-ups open with any paid plan.",
  },
  ar: {
    audience: "للمشتركين",
    name: "شحن إيمث",
    line: "خلصت طلباتك قبل أول الشهر؟ زيد طلبات إيمث قد ما بدك، وارجع اشحن وقت ما بدك.",
    facts: ["بتنحسب بعد طلبات الشهر", "بتضل معك طول ما أنت مشترك", "بتقدر تشحن مرة ثانية أي وقت"],
    every: "لكل",
    unit: "طلب إيمث",
    priceNote: "كل جواب بينحسب حسب طوله الحقيقي",
    fewer: "أقل",
    more: "أكثر",
    cta: "اشحن",
    ctaBlocked: "اختار خطة أول",
    note: "أنت على الخطة المجانية: الشحن بيفتح مع أي خطة مدفوعة.",
  },
};

export function EmithTopUpCard({
  pack,
  blocked = false,
  onBuy,
}: {
  pack: EmithPack;
  /** On the free plan: top-ups open with a paid plan, so the card says so. */
  blocked?: boolean;
  /** Buy this many steps of the pack. */
  onBuy: (steps: number) => void;
}) {
  const w = WORDS[useUiLanguage()];
  const most = maxSteps(pack);
  return (
    <TopUpCard
      pose="/media/home/emith/emith-idea.webp"
      icon={<Zap size={14} strokeWidth={1.75} aria-hidden="true" />}
      audience={w.audience}
      name={w.name}
      line={w.line}
      facts={w.facts}
      note={blocked ? w.note : undefined}
      perStep={
        <>
          <b>{packPrice(pack)}</b> {w.every} {count(pack.requests)}
        </>
      }
      most={most}
      amount={(steps) => count(stepsTotal(pack, steps).requests)}
      unit={() => w.unit}
      scale={[count(pack.requests), count(pack.requests * most)]}
      price={(steps) => packPrice(stepsTotal(pack, steps))}
      priceNote={w.priceNote}
      fewer={`${count(pack.requests)} ${w.fewer}`}
      more={`${count(pack.requests)} ${w.more}`}
      cta={blocked ? w.ctaBlocked : w.cta}
      onBuy={onBuy}
    />
  );
}
