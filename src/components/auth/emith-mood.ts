import { createContext, useContext, useEffect } from "react";

/**
 * Emith's poses on the sign-in pages: arms up in the round portal (the owner's pick), thinking when
 * something needs fixing. The pictures are the home card's (no backpack).
 */
export const EMITH_POSES = ["cheer", "think"] as const;
export type EmithPose = (typeof EMITH_POSES)[number];

/**
 * How a form tells Emith what is happening: arms up while all is well, thinking over a mistake.
 * The frame owns the pose; a panel only says which one fits its moment.
 */
const MoodContext = createContext<(pose: EmithPose) => void>(() => {});
export const EmithMoodProvider = MoodContext.Provider;

export function useEmithMood(pose: EmithPose) {
  const set = useContext(MoodContext);
  useEffect(() => {
    set(pose);
  }, [pose, set]);
}
