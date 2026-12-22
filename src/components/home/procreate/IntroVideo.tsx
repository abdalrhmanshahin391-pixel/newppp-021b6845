import { useEffect, useRef, useState } from "react";
import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { cardScale, Glide, power2Out, power3Out, scrollProgress, SCROLL } from "./intro-scroll";
import "./intro-video.css";

/**
 * The owner's own film (English, 88 s, with sound), as it is: the wide cut for iPad and computer,
 * the tall one for a phone held upright. Each as MP4 (H.264) and WebM (VP9, for browsers without
 * H.264), and a poster frame. Paths without the extension.
 */
const FILM = {
  wide: "/home/videos/intro-wide",
  tall: "/home/videos/intro-tall",
} as const;
/** The same query as in intro-video.css, where it sets the card's shape. */
const TALL = "(max-width: 767px) and (orientation: portrait)";

const WORDS = {
  ar: {
    section: "فيديو تعريفي بيوزيوا",
    film: "فيديو تعريفي بيوزيوا، بالإنجليزي",
    listen: "شغّل الصوت",
    mute: "اكتم الصوت",
    pause: "وقّف الفيديو",
    play: "شغّل الفيديو",
  },
  en: {
    section: "Meet Uzywa, the video",
    film: "A short film that introduces Uzywa, in English",
    listen: "Play with sound",
    mute: "Turn sound off",
    pause: "Pause the video",
    play: "Play the video",
  },
} as const;

/**
 * Right under the home hero: the film that introduces Uzywa, in a card that grows as it scrolls
 * into view. It plays by itself, silent, while it is on screen (browsers allow no sound before a
 * press). Tapping the film, or the pill in its corner, turns the sound on; the first time, the film
 * goes back to its start so nothing said is missed. Another tap mutes it. The round button pauses.
 * On a mouse, the pointer becomes a "Play with sound" pill. When the film ends with its sound on,
 * it goes on silently from the start.
 *
 * Nothing is downloaded but the poster until the card is on screen (the video has no files before
 * that: not every browser keeps to `preload="none"`). Reduced motion (or Save-Data):
 * no growing and nothing plays by itself; the poster waits for a press.
 */
export function IntroVideo() {
  const lang = useUiLanguage();
  const words = WORDS[lang === "ar" ? "ar" : "en"];
  const section = useRef<HTMLElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const film = useRef<HTMLVideoElement>(null);
  const pill = useRef<HTMLDivElement>(null);
  /** What the visitor wants, whatever the scroll does: false after a press on pause. */
  const wanted = useRef(true);
  const inView = useRef(false);
  const heard = useRef(false);
  const [still, setStill] = useState(false);
  const [tall, setTall] = useState<boolean | null>(null);
  /** The card has come on screen: from here on the video has its files. */
  const [reached, setReached] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [sound, setSound] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const saveData = !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection
      ?.saveData;
    const update = () => setStill(media.matches || saveData);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  // Which cut: chosen here and not with `media` on the sources, which older browsers ignore.
  useEffect(() => {
    // React sets `muted` only as it creates the element, not when it takes over the server's.
    if (film.current) film.current.muted = true;
    const media = window.matchMedia(TALL);
    const update = () => setTall(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const run = useRef(() => {});
  run.current = () => {
    const video = film.current;
    if (!video?.childElementCount) return;
    if (!wanted.current || !inView.current || document.hidden) {
      video.pause();
      return;
    }
    const refused = (error: unknown) => {
      // A pause or a new file while it was starting: not a refusal.
      if (error instanceof DOMException && error.name === "AbortError") return;
      if (!video.muted) {
        video.muted = true;
        setSound(false);
        video.play().catch(refused);
        return;
      }
      // Low Power Mode on an iPhone: the poster stays, and the buttons start it.
      wanted.current = false;
      setPlaying(false);
    };
    video.play().catch(refused);
  };

  useEffect(() => {
    wanted.current = !still;
    setPlaying(!still);
  }, [still]);

  // Plays while it is on screen, and only then.
  useEffect(() => {
    const el = stage.current;
    const video = film.current;
    if (!el || !video || tall === null) return;
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setReached(true);
        const share = entry.intersectionRatio;
        const next = entry.isIntersecting && (inView.current ? share > 0.15 : share >= 0.35);
        if (next === inView.current) return;
        inView.current = next;
        run.current();
      },
      { threshold: [0, 0.15, 0.35, 0.5] },
    );
    seen.observe(el);
    const onHide = () => run.current();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      seen.disconnect();
      document.removeEventListener("visibilitychange", onHide);
      inView.current = false;
      video.pause();
    };
  }, [tall]);

  // The files are in: start, if the card is already far enough up the screen.
  useEffect(() => {
    if (reached) run.current();
  }, [reached]);

  // A phone turned on its side: the other cut carries on from the same moment.
  const loaded = useRef<boolean | null>(null);
  useEffect(() => {
    const video = film.current;
    if (!video || !reached || tall === null) return;
    const turned = loaded.current !== null && loaded.current !== tall;
    loaded.current = tall;
    if (!turned) return;
    const at = video.currentTime;
    setDrawn(false);
    video.load();
    if (at > 0) {
      video.addEventListener("loadedmetadata", () => (video.currentTime = at), { once: true });
    }
  }, [reached, tall]);

  // The card grows with the scroll and catches up over a second; the pointer's pill follows.
  useEffect(() => {
    const sectionEl = section.current;
    const cardEl = card.current;
    const stageEl = stage.current;
    const pillEl = pill.current;
    if (!sectionEl || !cardEl || !stageEl || !pillEl) return;
    sectionEl.dataset.film = still ? "still" : "on";
    if (still) return;

    const catchUp = new Glide(0, SCROLL.catchUp, power3Out);
    const target = () =>
      scrollProgress(
        sectionEl.getBoundingClientRect().top,
        window.innerHeight,
        window.innerWidth <= SCROLL.mobileMax,
      );
    let written = "";
    const placeCard = () => {
      const scale = `scale(${cardScale(catchUp.value, window.innerWidth <= SCROLL.mobileMax)})`;
      if (scale === written) return;
      written = scale;
      cardEl.style.transform = scale;
    };
    catchUp.jump(target());
    placeCard();

    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const px = new Glide(0, 0.35, power2Out);
    const py = new Glide(0, 0.35, power2Out);
    let pillShown = false;
    const showPill = (on: boolean) => {
      if (on === pillShown) return;
      pillShown = on;
      cardEl.toggleAttribute("data-pill", on);
    };
    const onPointer = (event: PointerEvent) => {
      const video = film.current;
      const over = event.target instanceof Node && stageEl.contains(event.target);
      if (!fine.matches || event.pointerType !== "mouse" || !over || !video?.muted) {
        showPill(false);
        return;
      }
      const rect = cardEl.getBoundingClientRect();
      const x = ((event.clientX - rect.left) * cardEl.offsetWidth) / Math.max(1, rect.width);
      const y = ((event.clientY - rect.top) * cardEl.offsetHeight) / Math.max(1, rect.height);
      if (pillShown) {
        px.set(x);
        py.set(y);
      } else {
        px.jump(x);
        py.jump(y);
        showPill(true);
      }
      wake();
    };
    const hidePill = () => showPill(false);

    let raf = 0;
    let last = 0;
    let scrolled = false;
    const tick = (now: number) => {
      raf = 0;
      // The card's place is read once a frame at most, and only after a scroll or a resize.
      if (scrolled) catchUp.set(target());
      scrolled = false;
      // Never backwards: the first frame after a wake can carry a timestamp from just before it.
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      catchUp.step(dt);
      placeCard();
      px.step(dt);
      py.step(dt);
      pillEl.style.transform = `translate3d(${px.value}px, ${py.value}px, 0)`;
      if (!catchUp.settled || !px.settled || !py.settled) raf = requestAnimationFrame(tick);
    };
    function wake() {
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
    // The scroll is read only while the section is near the screen: past it nothing can change.
    let near = true;
    const onScroll = () => {
      showPill(false);
      if (!near) return;
      scrolled = true;
      wake();
    };
    const nearby = new IntersectionObserver(
      ([entry]) => {
        near = entry.isIntersecting;
        onScroll();
      },
      { rootMargin: "50% 0px" },
    );
    nearby.observe(sectionEl);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    cardEl.addEventListener("pointermove", onPointer, { passive: true });
    cardEl.addEventListener("pointerleave", hidePill);
    // The press that turns the sound on also puts the pill away.
    cardEl.addEventListener("click", hidePill);
    return () => {
      cancelAnimationFrame(raf);
      nearby.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cardEl.removeEventListener("pointermove", onPointer);
      cardEl.removeEventListener("pointerleave", hidePill);
      cardEl.removeEventListener("click", hidePill);
      cardEl.removeAttribute("data-pill");
      cardEl.style.transform = "";
    };
  }, [still]);

  /** Sound on (and playing, if it was paused) or off. Runs inside the press, as browsers ask. */
  const flipSound = () => {
    const video = film.current;
    if (!video || failed) return;
    const on = video.muted || !wanted.current;
    video.muted = !on;
    setSound(on);
    if (!on) return;
    if (!heard.current) {
      heard.current = true;
      if (video.currentTime > 0) video.currentTime = 0;
    }
    wanted.current = true;
    inView.current = true;
    setPlaying(true);
    run.current();
  };

  const flipPlaying = () => {
    wanted.current = !wanted.current;
    setPlaying(wanted.current);
    if (wanted.current) inView.current = true;
    run.current();
  };

  const onEnded = () => {
    const video = film.current;
    if (!video) return;
    if (!video.muted) {
      video.muted = true;
      heard.current = false;
      setSound(false);
    }
    // Reduced motion: once is enough.
    if (still) {
      wanted.current = false;
      setPlaying(false);
      return;
    }
    video.currentTime = 0;
    run.current();
  };

  const on = sound && playing;
  const base = tall ? FILM.tall : FILM.wide;
  return (
    <section
      ref={section}
      className="uz-intro"
      dir={lang === "ar" ? "rtl" : "ltr"}
      lang={lang}
      aria-label={words.section}
    >
      <div ref={card} className="uz-intro-card">
        {/* The whole film is the target; the pill below does the same for the keyboard. */}
        <div ref={stage} className="uz-intro-stage" onClick={flipSound}>
          <picture>
            <source media={TALL} srcSet={`${FILM.tall}-poster.jpg`} />
            <img
              className="uz-intro-poster"
              src={`${FILM.wide}-poster.jpg`}
              alt=""
              loading="lazy"
              decoding="async"
            />
          </picture>
          <video
            ref={film}
            className="uz-intro-film"
            data-drawn={drawn || undefined}
            muted
            playsInline
            preload="none"
            disablePictureInPicture
            disableRemotePlayback
            tabIndex={-1}
            aria-label={words.film}
            onPlaying={() => setDrawn(true)}
            onEnded={onEnded}
          >
            {reached && tall !== null && (
              <>
                <source key={`${base}.mp4`} src={`${base}.mp4`} type="video/mp4" />
                <source
                  key={`${base}.webm`}
                  src={`${base}.webm`}
                  type="video/webm"
                  onError={() => setFailed(true)}
                />
              </>
            )}
          </video>
        </div>
        {!failed && (
          <>
            <button
              type="button"
              className="uz-intro-sound"
              data-on={on || undefined}
              aria-label={on ? words.mute : words.listen}
              onClick={flipSound}
            >
              {on ? (
                <Volume2 size={22} strokeWidth={2.2} aria-hidden="true" />
              ) : (
                <VolumeX size={22} strokeWidth={2.2} aria-hidden="true" />
              )}
              {!on && <span>{words.listen}</span>}
            </button>
            <button
              type="button"
              className="uz-intro-toggle"
              aria-label={playing ? words.pause : words.play}
              onClick={flipPlaying}
            >
              {playing ? (
                <Pause size={22} fill="currentColor" strokeWidth={0} aria-hidden="true" />
              ) : (
                <Play size={22} fill="currentColor" strokeWidth={0} aria-hidden="true" />
              )}
            </button>
          </>
        )}
        <div ref={pill} className="uz-intro-pill" aria-hidden="true">
          <div className="uz-intro-pill-body">
            <Volume2 size={24} strokeWidth={2} />
            <span>{words.listen}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
