import { createContext, useContext, useEffect } from "react";

/**
 * Emith's poses on the sign-in pages (the home card's pictures). Never the backpack one: the
 * owner's rule. «cheer» (arms up) is the welcome page's and the finish line's.
 */
export const EMITH_POSES = [
  "cheer",
  "stand",
  "idea",
  "teach",
  "think",
  "laptop",
  "listen",
] as const;
export type EmithPose = (typeof EMITH_POSES)[number];

/**
 * How a form tells Emith what is happening: its own pose while all is calm, at her laptop while the
 * server answers, thinking over a mistake, arms up when it's done. The frame owns the pose; a panel
 * only says which one fits its moment.
 */
const MoodContext = createContext<(pose: EmithPose) => void>(() => {});
export const EmithMoodProvider = MoodContext.Provider;

export function useEmithMood(pose: EmithPose) {
  const set = useContext(MoodContext);
  useEffect(() => {
    set(pose);
  }, [pose, set]);
}
