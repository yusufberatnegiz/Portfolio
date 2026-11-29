"use client";

// The case-study scene player. One finite run when the scene comes into
// view, then the end frame holds. Pause, Replay and the step list (each step seeks) stay available.
// States: none = end frame (reduced motion, no JS) | armed = start frame, paused | playing | paused | done.
// The TV preview renders `still`: armed and never played, which is exactly what the page shows at t = 0.
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { sceneSpeed, type SceneTiming } from "@/lib/project-visual-timings";
import { prefersReducedMotion, readPrefs } from "@/lib/store";
import styles from "./stage.module.css";

type State = "none" | "armed" | "playing" | "paused" | "done";

// Runs while the HTML is parsed (cold loads), before first paint: arm the stage unless motion is reduced, so the end
// frame never flashes before the run. Client navigations arm in a layout effect instead.
const ARM = `(function(s){try{var p=JSON.parse(localStorage.getItem("portfolio.prefs.v1")||"{}").motion;var r=p?p==="reduced":matchMedia("(prefers-reduced-motion: reduce)").matches;if(!r)s.setAttribute("data-state","armed")}catch(e){s.setAttribute("data-state","armed")}})(document.currentScript.parentElement)`;

const useIsoLayout =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

export function Stage({
  timing,
  title,
  description,
  note,
  still = false,
  children,
}: {
  timing: SceneTiming;
  title: string;
  description: string;
  note: string;
  still?: boolean;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const anims = useRef<Animation[]>([]);
  const clock = useRef<Animation | null>(null);
  const clockEl = useRef<HTMLSpanElement>(null);
  const userPaused = useRef(false);
  const stopAt = useRef<number | null>(null);
  const [state, setState] = useState<State>(still ? "armed" : "none");
  // The plain step list replaces the controls only once motion is known to be off; until then (server HTML,
  // first paint) the interactive layout renders, so the panel does not change shape at hydration.
  const [motionOff, setMotionOff] = useState(false);
  const stillList = state === "none" && motionOff;
  const [beat, setBeat] = useState(timing.beats.length - 1);
  const titleId = useId();

  const collect = () => {
    const el = root.current;
    if (!el) return;
    anims.current = el.getAnimations({ subtree: true });
    anims.current.forEach((a) => (a.playbackRate = sceneSpeed));
    clock.current =
      anims.current.find(
        (a) => (a.effect as KeyframeEffect | null)?.target === clockEl.current,
      ) ?? null;
  };

  // Arm on mount (client navigation), unless motion is reduced.
  useIsoLayout(() => {
    if (still) return;
    if (prefersReducedMotion(readPrefs()?.motion ?? null)) {
      root.current?.removeAttribute("data-state");
      setMotionOff(true);
      return setState("none");
    }
    setState("armed");
    setBeat(0);
  }, [still]);

  // Collect the animations once armed; play when the scene is in view; pause off screen or in a hidden tab.
  useEffect(() => {
    if (still || state === "none") return;
    const el = root.current!;
    if (!anims.current.length) collect();
    // Nothing to run (the CSS reduce rule wins over a stored "full" choice): show the end frame instead.
    if (!anims.current.length) {
      el.removeAttribute("data-state");
      setMotionOff(true);
      setState("none");
      setBeat(timing.beats.length - 1);
      return;
    }
    // Start when a third of the art is in view; pause only once the art has left the screen entirely, so reaching
    // the controls below it never pauses the run under the pointer.
    const io = new IntersectionObserver(
      ([e]) => {
        const s = el.dataset.state;
        if (
          e.intersectionRatio >= 0.35 &&
          document.visibilityState === "visible"
        ) {
          if (s === "armed" || (s === "paused" && !userPaused.current)) play();
        } else if (!e.isIntersecting && s === "playing") pause(false);
      },
      { threshold: [0, 0.35] },
    );
    io.observe(el);
    const onVis = () => {
      if (
        document.visibilityState === "hidden" &&
        el.dataset.state === "playing"
      )
        pause(false);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still, state === "none"]);

  // Step highlight follows the clock while playing.
  useEffect(() => {
    if (state !== "playing") return;
    let raf = 0;
    const tick = () => {
      const ms = Number(clock.current?.currentTime ?? 0);
      if (stopAt.current !== null && ms >= stopAt.current) {
        anims.current.forEach((a) => {
          a.pause();
          a.currentTime = stopAt.current!;
        });
        stopAt.current = null;
        userPaused.current = true;
        return setState("paused");
      }
      const t = ms / 1000;
      let i = 0;
      timing.beats.forEach((b, j) => t >= b.at && (i = j));
      setBeat(i);
      if (clock.current?.playState === "finished") {
        setBeat(timing.beats.length - 1);
        return setState("done");
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [state, timing.beats]);

  // Live reduced-motion change: drop to the end frame.
  useEffect(() => {
    if (still) return;
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => {
      if (mq.matches) {
        anims.current.forEach((a) => a.finish());
        setMotionOff(true);
        setState("none");
        setBeat(timing.beats.length - 1);
      }
    };
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [still, timing.beats.length]);

  function play() {
    stopAt.current = null;
    if (!anims.current.length) collect();
    if (clock.current?.playState === "finished") {
      anims.current.forEach((a) => (a.currentTime = 0));
      anims.current.forEach((a) => a.play());
    } else {
      // Resume after a seek: an animation that has already ended stays ended (play() would rewind it to 0).
      anims.current.forEach((a) => {
        const end = Number(a.effect?.getComputedTiming().endTime ?? 0);
        if (Number(a.currentTime ?? 0) < end) a.play();
      });
    }
    userPaused.current = false;
    setState("playing");
  }
  function pause(byUser: boolean) {
    anims.current.forEach((a) => a.pause());
    userPaused.current = byUser;
    setState("paused");
  }
  // A step click plays that beat from its start and holds at its end (just before the next beat).
  function seek(i: number) {
    if (!anims.current.length) collect();
    if (!anims.current.length) return;
    const from = timing.beats[i].at * 1000;
    stopAt.current = (timing.beats[i + 1]?.at ?? timing.total) * 1000 - 40;
    anims.current.forEach((a) => {
      a.pause();
      a.currentTime = from;
    });
    anims.current.forEach((a) => {
      const end = Number(a.effect?.getComputedTiming().endTime ?? 0);
      if (from < end) a.play();
    });
    userPaused.current = false;
    setBeat(i);
    setState("playing");
  }

  const control =
    state === "playing"
      ? { label: "Pause", act: () => pause(true) }
      : state === "done"
        ? { label: "Replay", act: play }
        : { label: "Play", act: play };

  return (
    <figure
      className={styles.stage}
      aria-labelledby={still ? undefined : titleId}
    >
      <div
        ref={root}
        className={styles.art}
        data-stage
        data-state={state === "none" ? undefined : state}
        suppressHydrationWarning
        role="img"
        aria-label={description}
        style={{ ["--total" as string]: `${timing.total}s` }}
      >
        {children}
        <span ref={clockEl} className={styles.clock} aria-hidden="true" />
        {!still && <script dangerouslySetInnerHTML={{ __html: ARM }} />}
      </div>
      <figcaption className={styles.caption}>
        {/* A heading on the project page; the TV preview's still frame is not a page section. */}
        {still ? (
          <p className={styles.sceneTitle}>{title}</p>
        ) : (
          <h2 className={styles.sceneTitle} id={titleId}>
            {title}
          </h2>
        )}
        {/* Pause comes before the steps, so keyboard users reach it first while the scene runs (WCAG 2.2.2). */}
        {!stillList && (
          <div className={styles.controls} data-js-only>
            <button
              type="button"
              className={styles.control}
              onClick={control.act}
              tabIndex={still ? -1 : undefined}
            >
              {control.label}
              <span className="visually-hidden"> the illustration</span>
            </button>
          </div>
        )}
        {stillList ? (
          // Reduced motion or no script: the steps as plain text beside the end frame.
          <ol className={styles.steps} data-static>
            {timing.beats.map((b) => (
              <li key={b.label} className={styles.step}>
                <span className={styles.stepLabel}>{b.label}</span>
                <span className={styles.stepDetail}>{b.detail}</span>
              </li>
            ))}
          </ol>
        ) : (
          <ol className={styles.steps} data-js-only>
            {timing.beats.map((b, i) => (
              <li key={b.label}>
                <button
                  type="button"
                  className={styles.step}
                  aria-current={i === beat ? "step" : undefined}
                  onClick={() => seek(i)}
                  tabIndex={still ? -1 : undefined}
                  aria-describedby={still ? undefined : `${titleId}-d${i}`}
                >
                  <span className={styles.stepLabel}>{b.label}</span>
                </button>
              </li>
            ))}
          </ol>
        )}
        {!stillList && (
          // Every sentence sits in one grid cell; only the current one is visible, so the panel never changes height.
          <div className={styles.details} data-js-only>
            {timing.beats.map((b, i) => (
              <p
                key={b.label}
                id={still ? undefined : `${titleId}-d${i}`}
                className={styles.stepDetail}
                data-on={i === beat || undefined}
                aria-hidden={i !== beat || undefined}
              >
                {b.detail}
              </p>
            ))}
          </div>
        )}
        {!still && (
          // Without scripts: no controls, every step as plain text (the art shows its end frame).
          <noscript>
            <style>{"[data-js-only]{display:none!important}"}</style>
            <ol className={styles.steps} data-static>
              {timing.beats.map((b) => (
                <li key={b.label} className={styles.step}>
                  <span className={styles.stepLabel}>{b.label}</span>
                  <span className={styles.stepDetail}>{b.detail}</span>
                </li>
              ))}
            </ol>
          </noscript>
        )}
        <p className={styles.note}>{note}</p>
      </figcaption>
    </figure>
  );
}
