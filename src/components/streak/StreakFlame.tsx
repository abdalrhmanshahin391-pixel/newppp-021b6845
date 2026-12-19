import { useId } from "react";

/**
 * The streak's flame, drawn here (no picture files): an outer flame and a light core. Lit, it is
 * orange and flickers (streak.css); unlit (no streak yet, or today not counted), it is a calm grey,
 * like the owner's reference.
 */
export function StreakFlame({
  lit,
  size = 20,
  className = "",
}: {
  lit: boolean;
  size?: number;
  className?: string;
}) {
  const id = useId().replace(/:/g, "");
  return (
    <svg
      className={`uz-flame ${lit ? "is-lit" : "is-out"} ${className}`}
      width={size}
      height={Math.round(size * 1.25)}
      viewBox="0 0 32 40"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${id}o`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={lit ? "#ffb347" : "#c9cacf"} />
          <stop offset="0.55" stopColor={lit ? "#ff7a1a" : "#a9aab0"} />
          <stop offset="1" stopColor={lit ? "#f2421b" : "#94959c"} />
        </linearGradient>
        <linearGradient id={`${id}i`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={lit ? "#fff3b0" : "#ffffff"} />
          <stop offset="1" stopColor={lit ? "#ffc53d" : "#e4e4e8"} />
        </linearGradient>
      </defs>
      <g className="uz-flame-outer">
        <path
          fill={`url(#${id}o)`}
          d="M16 1.5c1.6 6.4 7.3 10 9.8 15.6 2.6 5.8 2 13-2.6 17.6C20.8 37 18.4 38.5 16 38.5s-4.8-1.5-7.2-3.8C4.3 30.2 3.7 23 6.9 17.6c1 3.9 3 5.6 4.7 5.6-1.6-6.6 1-14 4.4-21.7Z"
        />
      </g>
      <g className="uz-flame-inner">
        <path
          fill={`url(#${id}i)`}
          d="M16 19.5c1.3 3.6 4.7 5.7 4.7 10.3 0 3.6-2.1 6.2-4.7 6.2s-4.7-2.6-4.7-5.9c0-3.7 3.1-6.2 4.7-10.6Z"
        />
      </g>
    </svg>
  );
}
