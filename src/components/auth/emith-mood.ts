import { createContext, useContext, useEffect } from "react";

/** Emith's poses, cut from her sprite sheet (the same files as the home page's Emith card). */
export const EMITH_POSES = [
  "wave",
  "idea",
  "teach",
  "think",
  "laptop",
  "listen",
  "cheer",
  "stand",
] as const;
export type EmithPose = (typeof EMITH_POSES)[number];

/**
 * How a form tells Emith what is happening: waving on sign-in, thinking over a mistake, at her
 * laptop while the server answers, cheering when an email is on its way. The frame owns the pose;
 * a panel only says which one fits its moment.
 */
const MoodContext = createContext<(pose: EmithPose) => void>(() => {});
export const EmithMoodProvider = MoodContext.Provider;

export function useEmithMood(pose: EmithPose) {
  const set = useContext(MoodContext);
  useEffect(() => {
    set(pose);
  }, [pose, set]);
}
