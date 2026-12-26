// Emith top-ups on the pricing page (Dec 2026): Emith requests bought on top of a plan's monthly
// ones, for subscribers. Four packs from emith_packs (250 for $2, 500 for $3, 1,000 for $5, 2,000
// for $8), each with one service fee on top: every price here is what the buyer pays, and the line
// under the big one says what the fee is. The learner may buy again as often as they like. The card
// around it is TopUpCard's (TopUpShell), with Emith and her idea at the start. English or Arabic, as
// the site is.
import { useId, useState } from "react";
import { ArrowRight, Zap } from "lucide-react";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { packFeeParts, packPrice, packSaving, type EmithPack } from "@/lib/emith-packs";
import { TopUpShell, useCheer } from "./TopUpCard";

const count = (n: number) => n.toLocaleString("en-US");

const WORDS = {
  en: {
    audience: "For subscribers",
    name: "Emith top-up",
    line: "Ran out before the 1st? Pick a pack of Emith requests, and come back for another whenever you like.",
    facts: [
      "Used after your monthly requests",
      "Kept while you're subscribed",
      "Buy again any time",
    ],
    pick: "Pick a pack",
    head: "Bigger packs cost less per request",
    unit: "requests",
    save: (amount: string) => `Save ${amount}`,
    saveTold: (amount: string, small: string) => `${amount} less than buying ${small} at a time`,
    fee: (own: string, fee: string) => `${own} + ${fee} service fee. Paid once, never renews`,
    priceNote: "Paid once, never renews",
    cta: "Top up",
    ctaBlocked: "Choose a plan first",
    note: "You're on the free plan: top-ups open with any paid plan.",
  },
  ar: {
    audience: "للمشتركين",
    name: "شحن إيمث",
    line: "خلصت طلباتك قبل أول الشهر؟ اختار باقة طلبات إيمث، وارجع اشحن وقت ما بدك.",
    facts: ["بتنحسب بعد طلبات الشهر", "بتضل معك طول ما أنت مشترك", "بتقدر تشحن مرة ثانية أي وقت"],
    pick: "اختار باقة",
    head: "الباقة الأكبر طلبها أرخص",
    unit: "طلب",
    save: (amount: string) => `وفّر ${amount}`,
    saveTold: (amount: string, small: string) => `أقل بـ${amount} من شراء ${small} كل مرة`,
    fee: (own: string, fee: string) => `${own} + ${fee} رسوم خدمة. بتدفعها مرة وحدة وما بتتجدد`,
    priceNote: "بتدفعها مرة وحدة وما بتتجدد",
    cta: "اشحن",
    ctaBlocked: "اختار خطة أول",
    note: "أنت على الخطة المجانية: الشحن بيفتح مع أي خطة مدفوعة.",
  },
};

export function EmithTopUpCard({
  packs,
  blocked = false,
  onBuy,
}: {
  /** The packs on sale, smallest first (packsOnSale); at least one. */
  packs: EmithPack[];
  /** On the free plan: top-ups open with a paid plan, so the card says so. */
  blocked?: boolean;
  /** Buy one of this pack. */
  onBuy: (pack: EmithPack) => void;
}) {
  const w = WORDS[useUiLanguage()];
  const ids = useId();
  const [slug, setSlug] = useState("");
  const [cheer, startCheer] = useCheer();
  const chosen = packs.find((p) => p.slug === slug) ?? packs[0];
  if (!chosen) return null;
  /** "$3" saved against the smallest pack bought again and again; "" when nothing is. */
  const saved = (pack: EmithPack) => {
    const cents = packSaving(pack, packs);
    return cents > 0 ? packPrice({ price_cents: cents, currency: pack.currency }) : "";
  };
  const parts = packFeeParts(chosen);
  return (
    <TopUpShell
      pose="/media/home/emith/emith-idea.webp"
      icon={<Zap size={14} strokeWidth={1.75} aria-hidden="true" />}
      audience={w.audience}
      name={w.name}
      line={w.line}
      facts={w.facts}
      note={blocked ? w.note : undefined}
      cheer={cheer}
    >
      <p className="et-panel-head">
        <span id={`${ids}-pick`} dir="auto">
          {w.pick}
        </span>
        {saved(packs[packs.length - 1]) && <span dir="auto">{w.head}</span>}
      </p>
      <div className="et-packs" role="radiogroup" aria-labelledby={`${ids}-pick`}>
        {packs.map((pack) => (
          <label key={pack.slug} className="et-pack">
            <input
              type="radio"
              name={`${ids}-pack`}
              value={pack.slug}
              checked={pack.slug === chosen.slug}
              onChange={() => {
                setSlug(pack.slug);
                startCheer();
              }}
            />
            <span className="et-pack-dot" aria-hidden="true" />
            <span className="et-pack-size">
              <b>{count(pack.requests)}</b> {w.unit}
            </span>
            {saved(pack) && <span className="et-pack-save">{w.save(saved(pack))}</span>}
            <span className="et-pack-price">{packPrice(pack)}</span>
          </label>
        ))}
      </div>
      <div className="et-foot">
        <p className="et-price" aria-live="polite">
          <b>{packPrice(chosen)}</b>
          <span dir="auto">
            {parts
              ? w.fee(parts.own, parts.fee)
              : saved(chosen)
                ? w.saveTold(saved(chosen), count(packs[0].requests))
                : w.priceNote}
          </span>
        </p>
        <button type="button" className="et-buy" onClick={() => onBuy(chosen)}>
          {blocked ? w.ctaBlocked : w.cta}
          <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
    </TopUpShell>
  );
}
