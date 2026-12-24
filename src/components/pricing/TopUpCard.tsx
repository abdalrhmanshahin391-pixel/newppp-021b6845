// An add-on on the pricing page, bought on top of a plan as often as the learner likes: the Emith
// top-up (packs of requests) and extra call time (hours). A grey card in the plans' colour
// (TopUpShell): Emith (the home page's pixel-art study partner) stands at the start in a pose that
// fits the add-on, the text in the middle, and a white panel at the end where the learner chooses.
// Emith cheers on hover and when the choice changes. Tablets: Emith peeks over the top end corner;
// phones: the panel drops under the text. The words come in the site's language.
// TopUpCard's panel sells any amount in steps (call time): − / + around the amount, a meter of steps
// (tap, drag or use the keys), the price that follows it, and the ink pill. The Emith packs have a
// panel of their own (EmithTopUpCard).
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowRight, Check, Minus, Plus } from "lucide-react";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import "./emith-top-up-card.css";

/** The card's own two words, in English and Arabic. */
const OWN = {
  addOn: { en: "Add-on", ar: "إضافة" },
  howMany: { en: "How many?", ar: "قديش؟" },
};

/** Emith's cheer: on for a moment after every change of the choice. */
export function useCheer(): [boolean, () => void] {
  const [cheer, setCheer] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const start = () => {
    setCheer(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCheer(false), 900);
  };
  return [cheer, start];
}

type ShellProps = {
  /** Emith's pose at rest; she switches to the cheer pose on hover and when the amount changes. */
  pose: string;
  /** The small icon in the "Add-on" pill. */
  icon: ReactNode;
  /** Who may buy it, beside the pill ("For subscribers"). */
  audience: string;
  name: string;
  line: string;
  facts: string[];
  /** A short line for who cannot buy yet. */
  note?: string;
};

export type TopUpCardProps = ShellProps & {
  /** What one step costs, for the panel's head: "$3 for every hour". */
  perStep: ReactNode;
  /** The most steps in one payment. */
  most: number;
  /** The big figure for `steps` steps ("3"). */
  amount: (steps: number) => string;
  /** The words under the big figure ("hours of calls"). */
  unit: (steps: number) => string;
  /** The meter's two ends. */
  scale: [string, string];
  /** The price of `steps` steps ("$12"). */
  price: (steps: number) => string;
  /** The quiet line under the price. */
  priceNote: string;
  /** The − and + buttons' names for screen readers. */
  fewer: string;
  more: string;
  cta: string;
  /** Buy this many steps. */
  onBuy: (steps: number) => void;
};

/** The card around the panel: Emith, the text, and the panel (`children`) at the end. */
export function TopUpShell({
  pose,
  icon,
  audience,
  name,
  line,
  facts,
  note,
  cheer,
  children,
}: ShellProps & { cheer: boolean; children: ReactNode }) {
  const lang = useUiLanguage();
  const nameId = `${useId()}-name`;
  return (
    <section className="et" aria-labelledby={nameId} data-cheer={cheer}>
      <span className="et-emith" aria-hidden="true">
        <img
          className="et-emith-idea"
          src={pose}
          alt=""
          width={568}
          height={694}
          loading="lazy"
          decoding="async"
        />
        <img
          className="et-emith-cheer"
          src="/media/home/emith/emith-cheer.webp"
          alt=""
          width={568}
          height={694}
          loading="lazy"
          decoding="async"
        />
      </span>

      <div className="et-text">
        <p className="et-kicker">
          <span className="et-pill">
            {icon}
            {OWN.addOn[lang]}
          </span>
          <span className="et-quiet">{audience}</span>
        </p>
        <h2 id={nameId} className="et-name">
          {name}
        </h2>
        <p className="et-line" dir="auto">
          {line}
        </p>
        <ul className="et-facts">
          {facts.map((fact) => (
            <li key={fact} dir="auto">
              <Check strokeWidth={2.4} aria-hidden="true" />
              {fact}
            </li>
          ))}
        </ul>
        {note && <p className="et-note">{note}</p>}
      </div>

      <div className="et-panel">{children}</div>
    </section>
  );
}

export function TopUpCard({
  perStep,
  most,
  amount,
  unit,
  scale,
  price,
  priceNote,
  fewer,
  more,
  cta,
  onBuy,
  ...shell
}: TopUpCardProps) {
  const lang = useUiLanguage();
  const howId = `${useId()}-how`;
  const [steps, setSteps] = useState(1);
  const [cheer, startCheer] = useCheer();

  // A function of the current amount, so quick taps each count.
  const choose = (next: (current: number) => number) => {
    setSteps((current) => Math.min(most, Math.max(1, Math.floor(next(current)) || 1)));
    startCheer();
  };

  return (
    <TopUpShell {...shell} cheer={cheer}>
      <p className="et-panel-head">
        <span id={howId} dir="auto">
          {OWN.howMany[lang]}
        </span>
        <span dir="auto">{perStep}</span>
      </p>
      <div className="et-step">
        <button
          type="button"
          className="et-step-btn"
          aria-label={fewer}
          disabled={steps <= 1}
          onClick={() => choose((n) => n - 1)}
        >
          <Minus size={18} strokeWidth={2} aria-hidden="true" />
        </button>
        <p className="et-amount" aria-live="polite">
          <b>{amount(steps)}</b>
          <span dir="auto">{unit(steps)}</span>
        </p>
        <button
          type="button"
          className="et-step-btn"
          aria-label={more}
          disabled={steps >= most}
          onClick={() => choose((n) => n + 1)}
        >
          <Plus size={18} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
      <div className="et-meter">
        <input
          className="et-range"
          type="range"
          min={1}
          max={most}
          step={1}
          value={steps}
          aria-labelledby={howId}
          aria-valuetext={`${amount(steps)} ${unit(steps)}, ${price(steps)}`}
          onChange={(e) => {
            const value = Number(e.currentTarget.value);
            choose(() => value);
          }}
        />
        <div className="et-bars" style={{ "--et-steps": most } as CSSProperties}>
          {Array.from({ length: most }, (_, i) => (
            <i key={i} data-on={i < steps} />
          ))}
        </div>
      </div>
      <p className="et-scale" aria-hidden="true">
        {/* A figure and its unit ("1 h", "20 ساعة") keep their order on either side. */}
        <span dir="auto">{scale[0]}</span>
        <span dir="auto">{scale[1]}</span>
      </p>
      <div className="et-foot">
        <p className="et-price">
          <b>{price(steps)}</b>
          <span dir="auto">{priceNote}</span>
        </p>
        <button type="button" className="et-buy" onClick={() => onBuy(steps)}>
          {cta}
          <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
    </TopUpShell>
  );
}
