"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { site as cv } from "@/lib/site";
import { readPrefs, useStore } from "@/lib/store";
import { sfx } from "@/lib/audio";
import { timings } from "@/lib/timings";
import ui from "./ui.module.css";
import styles from "./Intro.module.css";

/** The home page opens straight onto the shelf: it enters on its own, and this cover only holds the screen while the
 *  scene loads (a progress line, then a way to the list if it is slow). Sound starts off for a first visit; a saved
 *  "sound on" plays once the visitor first clicks or presses a key, since browsers only unlock audio on a gesture. */
export function Intro() {
  const entered = useStore((s) => s.entered);
  const ready = useStore((s) => s.sceneReady || s.shelf.kind === "fallback");
  const progress = useStore((s) => s.loadProgress);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (useStore.getState().entered) return;
    const sound = readPrefs()?.sound ?? false;
    sfx.setEnabled(sound);
    useStore.getState().enter(sound);
    if (!sound) return;
    const unlock = () => sfx.unlock();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    if (ready) return;
    const id = window.setTimeout(() => setSlow(true), timings.introSlow);
    return () => window.clearTimeout(id);
  }, [ready]);

  const done = entered && ready;
  return (
    <section className={styles.intro} data-entered={done} inert={done} aria-labelledby="intro-name" aria-busy={!done}>
      <h1 id="intro-name" className="visually-hidden">
        {cv.name}, {cv.title.toLowerCase()}
      </h1>
      <div className={styles.loading}>
        <span className={styles.progress} aria-hidden="true">
          <span style={{ transform: `scaleX(${Math.max(0.04, progress / 100)})` }} />
        </span>
        <p className={styles.status} role="status">
          Loading the shelf
        </p>
        {slow && (
          <Link href="/projects" className={ui.textLink}>
            Open the list instead
          </Link>
        )}
        <noscript>
          <Link href="/projects" className={ui.textLink}>
            See the projects as a list
          </Link>
        </noscript>
      </div>
    </section>
  );
}
