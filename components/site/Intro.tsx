"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { site as cv } from "@/lib/site";
import { readPrefs, useStore, type Prefs } from "@/lib/store";
import { sfx } from "@/lib/audio";
import { timings } from "@/lib/timings";
import { CV_HREF, contactLinks } from "./contact";
import ui from "./ui.module.css";
import styles from "./Intro.module.css";

const noSubscribe = () => () => {};
// String snapshot: readPrefs() returns a new object on every call.
const savedPrefsSnapshot = () => JSON.stringify(readPrefs());

export function Intro() {
  const entered = useStore((s) => s.entered);
  // After the click the intro stays (pressed button loading) until the scene drew its first frame.
  const ready = useStore((s) => s.sceneReady || s.shelf.kind === "fallback");
  const progress = useStore((s) => s.loadProgress);
  const loading = entered && !ready;
  const [pressed, setPressed] = useState<"primary" | "silent">("primary");
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!loading) return;
    const id = window.setTimeout(() => setSlow(true), timings.introSlow);
    return () => window.clearTimeout(id);
  }, [loading]);
  const label = (key: typeof pressed, text: string) => (loading && pressed === key ? "Loading…" : text);
  const savedRaw = useSyncExternalStore(noSubscribe, savedPrefsSnapshot, () => "null");
  const saved = JSON.parse(savedRaw) as Prefs | null;
  const [changing, setChanging] = useState(false);

  const words = cv.name.split(" ");
  const lines = [words.slice(0, -1).join(" "), words[words.length - 1]].filter(Boolean);

  function enter(sound: boolean, prefs?: Prefs) {
    if (loading) return;
    setPressed(sound || prefs ? "primary" : "silent");
    if (!prefs) setChanging(true); // entry writes prefs; keep the Enter buttons on screen while loading
    sfx.setEnabled(sound); // before unlock, so a silent entry loads nothing
    sfx.unlock();
    // enter() rebuilds prefs from the store defaults, so restore the saved ones first.
    if (prefs) useStore.getState().setPrefs(prefs);
    useStore.getState().enter(sound);
  }

  return (
    <section
      className={styles.intro}
      data-entered={entered && ready}
      inert={entered && ready}
      aria-labelledby="intro-name"
    >
      <h1 id="intro-name" className={styles.name}>
        {lines.map((line, i) => (
          <span key={line} className={styles.mask}>
            <span className={styles.line} style={{ animationDelay: `${i * 90}ms` }}>
              {line}
            </span>
          </span>
        ))}
      </h1>

      <div className={styles.foot}>
        <p className={styles.lead}>
          {cv.title} building web and mobile products, AI agents and computer vision systems.
        </p>

        <div className={styles.actions} aria-busy={loading || undefined}>
          {loading && (
            <span className={styles.progress} aria-hidden="true">
              <span style={{ transform: `scaleX(${progress / 100})` }} />
            </span>
          )}
          {saved && !changing ? (
            <>
              {saved.view === "list" ? (
                <Link href="/projects" className={ui.pill}>
                  Continue to the list •
                </Link>
              ) : (
                <button type="button" className={ui.pill} aria-disabled={loading || undefined} onClick={() => enter(saved.sound, saved)}>
                  {label("primary", `Continue ${saved.sound ? "with" : "without"} sound •`)}
                </button>
              )}
              <button type="button" className={ui.textLink} onClick={() => setChanging(true)}>
                Change settings
              </button>
            </>
          ) : (
            <>
              <button type="button" className={ui.pill} aria-disabled={loading || undefined} onClick={() => enter(true)}>
                {label("primary", "Enter with sound •")}
              </button>
              <button type="button" className={ui.textLink} aria-disabled={loading || undefined} onClick={() => enter(false)}>
                {label("silent", "Enter without sound")}
              </button>
            </>
          )}
          {loading && slow && (
            <Link href="/projects" className={ui.textLink}>
              Open the list instead
            </Link>
          )}
        </div>

        <ul className={styles.links} aria-label="Quick links">
          <li>
            <a href={CV_HREF} download className={ui.textLink}>
              CV
            </a>
          </li>
          {contactLinks.map((l) => (
            <li key={l.label}>
              <a href={l.href} className={ui.textLink}>
                {l.label}
              </a>
            </li>
          ))}
          <li>
            <Link href="/projects" className={ui.textLink}>
              Projects as a list
            </Link>
          </li>
        </ul>
      </div>
    </section>
  );
}
