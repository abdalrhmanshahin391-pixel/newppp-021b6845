// Extra call time on the pricing page (Dec 2026): hours of calls with Uzywa bought on top of a
// plan's daily minutes, in any amount and as often as the learner likes, for plans with calls (not
// Books Reader or Uzywa Lite). The same card as the Emith top-up (TopUpCard), with Emith listening
// in her headphones and one hour a step on the meter.
import { Clock } from "lucide-react";
import { maxSteps, packPrice } from "@/lib/emith-packs";
import { hoursFigure, timeStepsTotal, type CallTimePack } from "@/lib/call-time-packs";
import { TopUpCard } from "./TopUpCard";

export function CallTimeTopUpCard({
  pack,
  cta,
  note,
  onBuy,
}: {
  pack: CallTimePack;
  cta: string;
  /** A short line for who cannot buy yet (no plan, or a plan without calls). */
  note?: string;
  /** Buy this many hours (steps of the pack). */
  onBuy: (steps: number) => void;
}) {
  const most = maxSteps(pack);
  const step = hoursFigure(pack.seconds);
  const stepWords = pack.seconds === 3600 ? "hour" : `${step} hours`;
  return (
    <TopUpCard
      pose="/media/home/emith/emith-listen.webp"
      icon={<Clock size={14} strokeWidth={1.75} aria-hidden="true" />}
      audience="For plans with calls"
      name="Extra call time"
      line="Want to keep talking after today's minutes? Add as many hours of calls with Uzywa as you like, and come back for more whenever you need."
      facts={[
        "Used after your plan's daily minutes",
        "Free talk, path lessons and book study",
        "Kept while you're subscribed",
      ]}
      note={note}
      perStep={
        <>
          <b>{packPrice(pack)}</b> for every {stepWords}
        </>
      }
      most={most}
      amount={(steps) => hoursFigure(timeStepsTotal(pack, steps).seconds)}
      unit={(steps) =>
        timeStepsTotal(pack, steps).seconds === 3600 ? "hour of calls" : "hours of calls"
      }
      scale={[`${step} h`, `${hoursFigure(pack.seconds * most)} h`]}
      price={(steps) => packPrice(timeStepsTotal(pack, steps))}
      priceNote="Never expires, buy again any time"
      fewer={`One ${stepWords} less`}
      more={`One ${stepWords} more`}
      cta={cta}
      onBuy={onBuy}
    />
  );
}
