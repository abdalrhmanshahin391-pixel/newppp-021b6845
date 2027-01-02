// The few marks of Shadowing, drawn for it: solid shapes with round corners, all of one weight.
// Everything else on its buttons is a word.

export const PlayMark = () => (
  <svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
    <path d="M10 7.6c0-1.9 2-3 3.6-2.1l13 8.1c1.5 1 1.5 3.2 0 4.2l-13 8.1c-1.6 1-3.6-.2-3.6-2z" />
  </svg>
);
export const PauseMark = () => (
  <svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
    <rect x="7" y="5.5" width="6.4" height="21" rx="2.6" />
    <rect x="18.6" y="5.5" width="6.4" height="21" rx="2.6" />
  </svg>
);
/** The learner's voice, while it is heard: five strokes that move. */
export const VoiceMark = () => (
  <span className="sh-voice" aria-hidden="true">
    <i />
    <i />
    <i />
    <i />
    <i />
  </span>
);
