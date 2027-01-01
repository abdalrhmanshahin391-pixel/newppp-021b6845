import { useEffect, useState } from "react";

/**
 * A language's flag as a circle, for the settings rows and the language window. Decoration only:
 * the name is always beside it. Small pictures of our own (public/flags/round, made from
 * flag-icons, MIT). A language with no flag, or one that does not load, shows its first letter.
 */
export function RoundFlag({ flag, name }: { flag: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [flag]);
  return (
    <span className="uz-flag" aria-hidden="true">
      {flag && !failed ? (
        <img
          src={`/flags/round/${flag}.webp`}
          alt=""
          width={40}
          height={40}
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setFailed(true)}
        />
      ) : (
        [...name][0]
      )}
    </span>
  );
}
