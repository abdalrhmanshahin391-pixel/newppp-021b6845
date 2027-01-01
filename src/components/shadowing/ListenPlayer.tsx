import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  MessageCircle,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { ShadowItem } from "@/lib/shadowing/cards";
import { shuffled, type Marks } from "@/lib/shadowing/progress";
import { isTicked } from "@/lib/shadowing/sets";
import { playQuiet, wakeAudio } from "@/lib/voice/audio";
import { prepareVoice, sayText } from "@/lib/voice/free-voice";
import { watchDownload } from "@/lib/voice/maker";
import { CardWords, plainText } from "./CardText";
import { bringing, noVoice, useStage } from "./ShadowSession";
import { TickMark } from "./Pages";

export type QueueItem = ShadowItem & {
  /** The subject and sub-subject it comes from. */
  from: string;
};

const PACES = [0.75, 1, 1.25];
const TIMES = [1, 2, 3];
const BETWEEN_MS = 700;
/** A card that nothing can say stays this long, and after so many in a row the player stops. */
const READ_MS = 2600;
const SILENT_CARDS = 3;
/** How many cards ahead get their voice ready. */
const AHEAD = 4;
/** The height of a line that is not being said; only what is in sight is drawn, so 2,000 are fine. */
const ROW = 76;
/** Where the line being said stands: this far down the screen, always. */
const EYE = 0.3;
/** After the learner moved the lines by hand, they are left alone for this long. */
const HANDS_OFF_MS = 3500;
const PLACE = "uzywa-listen-place";
const HOW = "uzywa-listen-how";

type How = { pace: number; times: number; say: boolean; loop: boolean };
const usual: How = { pace: 1, times: 1, say: false, loop: false };

function read<T>(key: string, fallback: T): T {
  try {
    return { ...fallback, ...(JSON.parse(localStorage.getItem(key) ?? "{}") as Partial<T>) };
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* full or blocked: it is only a convenience */
  }
}

/**
 * Plays every picked card one after the other, hands free: no microphone, no limit on how many.
 * Any card in the list can be tapped, and it starts again where the learner stopped.
 */
export function ListenPlayer({
  lang,
  scope,
  items,
  marks,
  onTick,
  onEnded,
  onQuit,
}: {
  lang: "en" | "ar";
  scope: string;
  items: QueueItem[];
  marks: Marks;
  onTick: (item: ShadowItem, on: boolean) => void;
  /** Told when the last card was heard; `more` when it starts over by itself. */
  onEnded?: (more: boolean) => void;
  onQuit: () => void;
}) {
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const [queue, setQueue] = useState(items);
  const [mixed, setMixed] = useState(false);
  const [at, setAt] = useState(() => {
    const { scope: before, key } = read(PLACE, { scope: "", key: "" });
    return before === scope
      ? Math.max(
          0,
          items.findIndex((item) => item.key === key),
        )
      : 0;
  });
  const [playing, setPlaying] = useState(true);
  const [mute, setMute] = useState(false);
  const [lit, setLit] = useState(0);
  /** Nothing on this device can say the card: it is passed over, and the card says why. */
  const [silent, setSilent] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [download, setDownload] = useState<number | null>(null);
  useEffect(() => watchDownload(setDownload), []);
  const [how, setHow] = useState<How>(() => read(HOW, usual));

  // What the running loop reads, so a change never has to start it over.
  const now = useRef({ queue, at, how });
  now.current = { queue, at, how };
  const ended = useRef(onEnded);
  ended.current = onEnded;
  const run = useRef<AbortController | null>(null);

  const stop = useCallback(() => {
    run.current?.abort();
    run.current = null;
    setPlaying(false);
  }, []);

  const play = useCallback(
    async (from: number) => {
      run.current?.abort();
      const abort = new AbortController();
      const { signal } = abort;
      run.current = abort;
      setPlaying(true);
      setMute(false);
      let passed = 0;
      for (let n = from; !signal.aborted;) {
        const list = now.current.queue;
        const item = list[n];
        setAt(n);
        setLit(0);
        setSilent(false);
        write(PLACE, { scope, key: item.key });
        for (let said = 0; said < now.current.how.times; said += 1) {
          let began = performance.now();
          setWaiting(true);
          const heard = await sayText(item.text, item.lang, {
            signal,
            pace: now.current.how.pace,
            onStart: () => {
              began = performance.now();
              setWaiting(false);
              list
                .slice(n + 1, n + 1 + AHEAD)
                .forEach((next) => void prepareVoice(next.text, next.lang));
            },
            onWord: setLit,
          });
          if (signal.aborted) return;
          setWaiting(false);
          setSilent(heard === "no-voice");
          passed = heard === "no-voice" ? passed + 1 : 0;
          // Card after card without a voice: going on would only flick through them.
          if (passed === SILENT_CARDS) return stop();
          if (heard === "no-voice") {
            await playQuiet(READ_MS, signal);
            break;
          }
          if (heard === "blocked") {
            stop();
            setMute(true);
            return;
          }
          // "Time to say it": as long as the card took, and a little more.
          const length = performance.now() - began;
          await playQuiet(now.current.how.say ? length * 1.25 + 500 : BETWEEN_MS, signal);
          if (signal.aborted) return;
        }
        // The list may have been shuffled meanwhile, so the place is read again.
        n = now.current.at + 1;
        if (n >= now.current.queue.length) {
          if (!now.current.how.loop) {
            stop();
            setAt(0);
            write(PLACE, { scope, key: "" });
            ended.current?.(false);
            return;
          }
          ended.current?.(true);
          n = 0;
        }
      }
    },
    [scope, stop],
  );

  const go = useCallback(
    (to: number) => {
      wakeAudio();
      const { length } = now.current.queue;
      void play((to + length) % length);
    },
    [play],
  );

  // It starts by itself: the tap on "Listen" opened the sound.
  useEffect(() => {
    void play(now.current.at);
    return () => run.current?.abort();
  }, [play]);
  useStage();

  const change = (next: Partial<How>, again = false) => {
    const all = { ...now.current.how, ...next };
    now.current.how = all;
    setHow(all);
    write(HOW, all);
    if (again && playing) go(now.current.at);
  };
  const shuffle = () => {
    const current = queue[at];
    const next = mixed
      ? items
      : [
          current,
          ...shuffled(
            items.filter((item) => item !== current),
            Math.random,
          ),
        ];
    setMixed(!mixed);
    setQueue(next);
    setAt(next.indexOf(current));
  };

  const item = queue[at];

  // The lock screen, the headphones' buttons and the keyboard's play key.
  useEffect(() => {
    if (!("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: plainText(item.text),
      artist: item.meaning,
      album: item.from,
    });
    navigator.mediaSession.playbackState = playing ? "playing" : "paused";
  }, [item, playing]);
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const keys: [MediaSessionAction, () => void][] = [
      ["play", () => go(now.current.at)],
      ["pause", stop],
      ["previoustrack", () => go(now.current.at - 1)],
      ["nexttrack", () => go(now.current.at + 1)],
    ];
    const set = (on: boolean) =>
      keys.forEach(([key, act]) => {
        try {
          navigator.mediaSession.setActionHandler(key, on ? act : null);
        } catch {
          /* a button this browser does not have */
        }
      });
    set(true);
    return () => {
      set(false);
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = "none";
    };
  }, [go, stop]);

  // The screen stays on while it plays.
  useEffect(() => {
    if (!playing || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let over = false;
    const hold = () => {
      if (document.hidden) return;
      navigator.wakeLock
        .request("screen")
        .then((got) => (over ? void got.release() : (lock = got)))
        .catch(() => undefined);
    };
    hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      over = true;
      document.removeEventListener("visibilitychange", hold);
      void lock?.release().catch(() => undefined);
    };
  }, [playing]);

  const [options, setOptions] = useState(false);

  return (
    <div
      className="sh sh-play"
      role="region"
      aria-label={scope}
      dir={lang === "ar" ? "rtl" : "ltr"}
      lang={lang}
    >
      <header className="sh-top">
        <button type="button" onClick={onQuit} aria-label={t("Stop listening", "وقّف الاستماع")}>
          <X aria-hidden="true" />
        </button>
        <span
          className="sh-track"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={queue.length}
          aria-valuenow={at + 1}
          aria-label={t("Card", "الكرت")}
        >
          <span style={{ transform: `scaleX(${(at + 1) / queue.length})` }} />
        </span>
        <p className="sh-count" dir="ltr">
          {at + 1}/{queue.length}
        </p>
      </header>

      <Queue
        queue={queue}
        at={at}
        lit={lit}
        marks={marks}
        label={t("All the cards", "كل الكروت")}
        tick={t("I know it", "بعرفه")}
        onPick={go}
        onTick={onTick}
        aside={
          silent
            ? noVoice(item.lang, t)
            : waiting && download !== null && download < 1
              ? bringing(download, t)
              : null
        }
      />

      <footer className="sh-dock">
        {options && (
          <>
            <button
              type="button"
              className="sh-away"
              tabIndex={-1}
              aria-hidden="true"
              onClick={() => setOptions(false)}
            />
            <div className="sh-how" role="group" aria-label={t("How to listen", "كيف تسمع")}>
              <Choose
                name={t("Speed", "السرعة")}
                options={PACES.map((pace) => [pace, <bdi dir="ltr">{pace}×</bdi>])}
                value={how.pace}
                onChoose={(pace) => change({ pace }, true)}
              />
              <Choose
                name={t("Say each card", "كل كرت")}
                options={TIMES.map((times) => [
                  times,
                  times === 1
                    ? t("Once", "مرة")
                    : times === 2
                      ? t("Twice", "مرتين")
                      : t("3 times", "3 مرات"),
                ])}
                value={how.times}
                onChoose={(times) => change({ times })}
              />
              <Switch name={t("Shuffle", "خلط الكروت")} on={mixed} onTurn={shuffle} />
              <Switch
                name={t("Start over at the end", "عيد من الأول لما تخلص")}
                on={how.loop}
                onTurn={() => change({ loop: !how.loop })}
              />
            </div>
          </>
        )}
        <p className="sh-label" role="status" data-tone={mute ? "warn" : undefined}>
          {mute ? t("Tap ▶ to hear it", "اضغط ▶ عشان تسمع") : ""}
        </p>
        <div
          className="sh-controls"
          dir="ltr"
          role="group"
          aria-label={t("Player controls", "تحكم المشغّل")}
        >
          <button
            type="button"
            className="sh-options"
            aria-expanded={options}
            onClick={() => setOptions(!options)}
          >
            <SlidersHorizontal aria-hidden="true" />
            <span>{t("Options", "خيارات")}</span>
          </button>
          <button
            type="button"
            onClick={() => go(at - 1)}
            aria-label={t("Card before", "الكرت اللي قبله")}
          >
            <SkipBack aria-hidden="true" />
            <span>{t("Back", "اللي قبله")}</span>
          </button>
          <button
            type="button"
            className="is-main"
            onClick={() => (playing ? stop() : go(at))}
            aria-label={playing ? t("Pause", "إيقاف") : t("Play", "تشغيل")}
          >
            {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
          </button>
          <button
            type="button"
            onClick={() => go(at + 1)}
            aria-label={t("Next card", "الكرت اللي بعده")}
          >
            <SkipForward aria-hidden="true" />
            <span>{t("Next", "اللي بعده")}</span>
          </button>
          <button
            type="button"
            className="sh-toggle"
            aria-pressed={how.say}
            onClick={() => change({ say: !how.say })}
          >
            <MessageCircle aria-hidden="true" />
            <span>{t("Time to say it", "وقت تقولها")}</span>
          </button>
        </div>
      </footer>
    </div>
  );
}

/** One of a few, side by side. */
function Choose({
  name,
  options,
  value,
  onChoose,
}: {
  name: string;
  options: [number, ReactNode][];
  value: number;
  onChoose: (value: number) => void;
}) {
  return (
    <div>
      <span>{name}</span>
      <span className="sh-kinds" role="group" aria-label={name}>
        {options.map(([one, label]) => (
          <button
            key={one}
            type="button"
            aria-pressed={one === value}
            onClick={() => onChoose(one)}
          >
            {label}
          </button>
        ))}
      </span>
    </div>
  );
}
function Switch({ name, on, onTurn }: { name: string; on: boolean; onTurn: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onTurn}>
      <span>{name}</span>
      <i aria-hidden="true" />
    </button>
  );
}

/**
 * The cards as lines one under the other: the one being said is big and always at the same height,
 * and the lines move past it. A tap on any line goes to it.
 */
function Queue({
  queue,
  at,
  lit,
  marks,
  label,
  tick,
  aside,
  onPick,
  onTick,
}: {
  queue: QueueItem[];
  at: number;
  /** How many words of the card have been said. */
  lit: number;
  marks: Marks;
  label: string;
  tick: string;
  /** Why the card is not heard yet, or cannot be. */
  aside: string | null;
  onPick: (at: number) => void;
  onTick: (item: ShadowItem, on: boolean) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const now = useRef<HTMLLIElement>(null);
  const [view, setView] = useState({ top: 0, height: 700 });
  /** The line being said is as tall as its words need. */
  const [tall, setTall] = useState(ROW * 2);
  const touched = useRef(0);
  useEffect(() => {
    const node = box.current;
    if (!node) return;
    const look = () => setView({ top: node.scrollTop, height: node.clientHeight });
    const byHand = () => void (touched.current = performance.now());
    look();
    const size = new ResizeObserver(look);
    size.observe(node);
    node.addEventListener("scroll", look, { passive: true });
    node.addEventListener("wheel", byHand, { passive: true });
    node.addEventListener("touchmove", byHand, { passive: true });
    return () => {
      size.disconnect();
      node.removeEventListener("scroll", look);
      node.removeEventListener("wheel", byHand);
      node.removeEventListener("touchmove", byHand);
    };
  }, []);
  useLayoutEffect(() => {
    const line = now.current;
    if (!line) return;
    const measure = () => setTall(Math.max(ROW, line.offsetHeight));
    measure();
    const size = new ResizeObserver(measure);
    size.observe(line);
    return () => size.disconnect();
  }, [at, queue]);
  // The line being said comes to its place, unless the learner is looking around. When the one
  // before it gets small again, the rest stays where it was: nothing jumps and no line lies on another.
  const before = useRef(-1);
  const was = useRef(tall);
  was.current = tall;
  useLayoutEffect(() => {
    const node = box.current;
    const last = before.current;
    before.current = at;
    if (!node || performance.now() - touched.current < HANDS_OFF_MS) return;
    const top = at * ROW;
    const near = last >= 0 && Math.abs(top - node.scrollTop) < ROW * 4;
    if (near && at === last + 1) node.scrollTop -= was.current - ROW;
    node.scrollTo({ top, behavior: near ? "smooth" : "auto" });
  }, [at, view.height]);

  const pad = Math.round(view.height * EYE);
  const first = Math.max(0, Math.floor((view.top - pad) / ROW) - 3);
  const last = Math.min(queue.length, Math.ceil((view.top + view.height - pad) / ROW) + 3);
  return (
    <div
      className="sh-queue"
      ref={box}
      role="group"
      aria-label={label}
      style={{ "--row": `${ROW}px` } as CSSProperties}
    >
      <ol style={{ height: pad + (queue.length - 1) * ROW + Math.max(tall, view.height - pad) }}>
        {queue.slice(first, last).map((item, i) => {
          const n = first + i;
          const on = n === at;
          const ticked = isTicked(marks[item.key]);
          return (
            <li
              key={n}
              ref={on ? now : undefined}
              dir="ltr"
              data-now={on || undefined}
              data-light={ticked ? "lit" : undefined}
              style={{ transform: `translateY(${pad + n * ROW + (n > at ? tall - ROW : 0)}px)` }}
            >
              <button type="button" aria-current={on || undefined} onClick={() => onPick(n)}>
                {on ? (
                  <span
                    className="sh-line"
                    lang={item.lang}
                    aria-label={plainText(item.text)}
                    data-long={item.text.length > 48 || undefined}
                  >
                    <CardWords text={item.text} look={(word) => (word < lit ? "on" : "")} />
                  </span>
                ) : (
                  <b lang={item.lang}>{plainText(item.text)}</b>
                )}
                {on && item.meaning && <bdi>{item.meaning}</bdi>}
                {on && aside && (
                  <span className="sh-aside" dir="auto">
                    {aside}
                  </span>
                )}
              </button>
              <button
                type="button"
                role="checkbox"
                aria-checked={ticked}
                aria-label={`${tick}: ${plainText(item.text)}`}
                onClick={() => onTick(item, !ticked)}
              >
                <TickMark />
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
