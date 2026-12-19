// Emith top-ups on the pricing page (Dec 2026): Emith requests bought on top of a plan's monthly
// ones, for subscribers, in any amount and as often as the learner likes. Drawn by TopUpCard: Emith
// with her idea at the start, 250 requests a step on the meter.
import { Zap } from "lucide-react";
import { maxSteps, packPrice, stepsTotal, type EmithPack } from "@/lib/emith-packs";
import { TopUpCard } from "./TopUpCard";

const count = (n: number) => n.toLocaleString("en-US");

export function EmithTopUpCard({
  pack,
  cta,
  note,
  onBuy,
}: {
  pack: EmithPack;
  cta: string;
  /** A short line for who cannot buy yet (a free plan). */
  note?: string;
  /** Buy this many steps of the pack. */
  onBuy: (steps: number) => void;
}) {
  const most = maxSteps(pack);
  return (
    <TopUpCard
      pose="/media/home/emith/emith-idea.webp"
      icon={<Zap size={14} strokeWidth={1.75} aria-hidden="true" />}
      audience="For subscribers"
      name="Emith top-up"
      line="Ran out before the 1st? Add as many Emith requests as you need, and come back for more whenever you like."
      facts={[
        "Used after your monthly requests",
        "Kept while you're subscribed",
        "Buy again any time",
      ]}
      note={note}
      perStep={
        <>
          <b>{packPrice(pack)}</b> for every {count(pack.requests)}
        </>
      }
      most={most}
      amount={(steps) => count(stepsTotal(pack, steps).requests)}
      unit={() => "Emith requests"}
      scale={[count(pack.requests), count(pack.requests * most)]}
      price={(steps) => packPrice(stepsTotal(pack, steps))}
      priceNote="Each answer counts by its real length"
      fewer={`${count(pack.requests)} fewer`}
      more={`${count(pack.requests)} more`}
      cta={cta}
      onBuy={onBuy}
    />
  );
}
