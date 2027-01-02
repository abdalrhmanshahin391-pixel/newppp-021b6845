import type { ReactNode } from "react";
import { UZYRA_MARK_PATHS, UZYRA_MARK_VIEWBOX } from "@/lib/brand";

/**
 * The drawings on the game cards (/games and the home page). Flat shapes with a darker "lip" under
 * each one, like the white button below them; the Uzywa mark is the hero, never a character.
 * Decorative only: the card's link carries the name.
 */

const MARK_RATIO = 636 / 875;

function Mark({ x, y, h, fill }: { x: number; y: number; h: number; fill: string }) {
  return (
    <svg x={x} y={y} height={h} width={h * MARK_RATIO} viewBox={UZYRA_MARK_VIEWBOX}>
      <g fill={fill}>
        {UZYRA_MARK_PATHS.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </svg>
  );
}

function Shadow() {
  return <ellipse cx={180} cy={232} rx={120} ry={8} fill="#000" opacity={0.12} />;
}

/** A flat card with its lip, optionally tilted around its centre. */
function Card({
  x,
  y,
  w,
  h,
  fill,
  lip,
  tilt = 0,
  children,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
  lip: string;
  tilt?: number;
  children?: ReactNode;
}) {
  return (
    <g transform={tilt ? `rotate(${tilt} ${x + w / 2} ${y + h / 2})` : undefined}>
      <rect x={x} y={y + 7} width={w} height={h} rx={16} fill={lip} />
      <rect x={x} y={y} width={w} height={h} rx={16} fill={fill} />
      {children}
    </g>
  );
}

/**
 * Repeat: two sentence cards, one above the other. The top one is said (dark words, a green tick);
 * the bottom one is being said: its first words dark, the rest grey, Uzywa's mark speaking beside it.
 */
export function RepeatCardArt() {
  const bars = (x: number, y: number, dark: number, widths: number[]) => {
    let at = x;
    return widths.map((w, i) => {
      const bar = (
        <rect
          key={`${y}-${i}`}
          x={at}
          y={y}
          width={w}
          height={12}
          rx={6}
          fill={i < dark ? "#1d1640" : "#c9cedb"}
        />
      );
      at += w + 8;
      return bar;
    });
  };
  return (
    <svg
      viewBox="44 0 272 240"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      focusable="false"
    >
      <Shadow />
      <Card x={70} y={20} w={220} h={78} fill="#fff" lip="#d4e3f7">
        {bars(92, 53, 3, [30, 52, 64])}
      </Card>
      <circle cx={284} cy={24} r={20} fill="#3fae5c" />
      <circle cx={284} cy={20} r={20} fill="#62d27e" />
      <path
        d="M275 20l6 6 12-12"
        fill="none"
        stroke="#fff"
        strokeWidth={5.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Card x={70} y={116} w={220} h={78} fill="#fff" lip="#d4e3f7">
        {bars(92, 149, 2, [30, 52, 64])}
      </Card>
      <rect x={34 + 12} y={170} width={58} height={44} rx={22} fill="#ffd23f" />
      <path d="M62 210l-10 14 22-10z" fill="#ffd23f" />
      <Mark x={64} y={176} h={32} fill="#1d1640" />
    </svg>
  );
}

/** Pairs: two matching cards leaning together, a green tick above them. */
export function PairsCardArt() {
  return (
    <svg
      viewBox="44 0 272 240"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      focusable="false"
    >
      <Shadow />
      <Card x={68} y={44} w={116} h={146} fill="#fff" lip="#d4e3f7" tilt={-10}>
        <Mark x={99} y={64} h={78} fill="#2b73c7" />
      </Card>
      <Card x={176} y={44} w={116} h={146} fill="#ffd23f" lip="#e3b800" tilt={10}>
        <Mark x={207} y={64} h={78} fill="#fff" />
      </Card>
      <circle cx={180} cy={36} r={28} fill="#3fae5c" />
      <circle cx={180} cy={30} r={28} fill="#62d27e" />
      <path
        d="M167 30l9 9 17-18"
        fill="none"
        stroke="#fff"
        strokeWidth={7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const LETTER_FONT = "Inter Tight, Figtree, Helvetica, Arial, sans-serif";

/** Wordcraft: a letter board; a found word is green, the middle tile carries the mark. */
export function WordcraftCardArt() {
  const letters = ["W", "O", "R", "K", "", "D", "S", "A", "Y"];
  const found = new Set([0, 1, 2, 5]);
  return (
    <svg
      viewBox="58 0 244 240"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      focusable="false"
    >
      <Shadow />
      <g transform="rotate(-6 180 100)">
        <rect x={80} y={4} width={200} height={176} rx={24} fill="#f7d9a8" />
        {letters.map((letter, i) => {
          const x = 90 + (i % 3) * 62;
          const y = 14 + Math.floor(i / 3) * 54;
          const green = found.has(i);
          return (
            <Card
              key={i}
              x={x}
              y={y}
              w={56}
              h={44}
              fill={green ? "#62d27e" : "#fff"}
              lip={green ? "#3fae5c" : "#d4e3f7"}
            >
              {i === 4 ? (
                <Mark x={x + 14} y={y + 5} h={34} fill="#2b73c7" />
              ) : letter ? (
                <text
                  direction="ltr"
                  x={x + 28}
                  y={y + 31}
                  textAnchor="middle"
                  fontFamily={LETTER_FONT}
                  fontSize={26}
                  fontWeight={800}
                  fill={green ? "#fff" : "#1d1640"}
                >
                  {letter}
                </text>
              ) : null}
            </Card>
          );
        })}
      </g>
    </svg>
  );
}
