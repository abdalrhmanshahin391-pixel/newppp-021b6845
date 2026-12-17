import type { CSSProperties } from "react";

/** The one picture every learner has: Uzywa's study partner cheering, hands up, on black. */
export const CHEER_AVATAR_SRC = "/media/home/emith/emith-cheer-avatar.webp";

export function CheerAvatar({
  size,
  className = "",
  label,
}: {
  size: number;
  className?: string;
  /** Spoken name for the picture; leave out where the person's name is already next to it. */
  label?: string;
}) {
  return (
    <span
      className={`uz-cheer-avatar ${className}`}
      style={{ width: size, height: size, background: "#0c0c10" } as CSSProperties}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <img
        src={CHEER_AVATAR_SRC}
        alt=""
        width={size}
        height={size}
        decoding="async"
        draggable={false}
      />
    </span>
  );
}
