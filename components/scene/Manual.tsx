"use client";

// The site's own CD booklet: a black booklet that opens like a book over a darkened room, with
// general notes on the site and how to use it. A page turn is a real leaf: the outgoing page on its front, the
// incoming one on its back, with a paper sound.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from "react";
import { site } from "@/lib/site";
import { projects } from "@/lib/content";
import { timings } from "@/lib/timings";
import { sfx } from "@/lib/audio";
import styles from "./scene.module.css";

export type ManualHandle = { open: () => void; close: () => void };

type Page = { title: string; body: ReactNode };

function pages(phone: boolean): Page[] {
  return [
    {
      title: "About this site",
      body: (
        <>
          <p>
            This site is {site.name}&apos;s portfolio, set up as a record shelf. Every project is a CD: {projects.length}{" "}
            of them stand on the shelf.
          </p>
          <p>Pick a CD and it goes into the player. Press Play and the project opens on the TV, then the TV becomes the page.</p>
        </>
      ),
    },
    {
      title: "How to play",
      body: (
        <ol>
          <li>{phone ? "Tap Choose a CD, browse the covers and load one." : "Click a CD spine: the CD goes into the player."}</li>
          <li>Press Play. The camera moves into the TV and the project page opens.</li>
          <li>Eject, or your browser&apos;s Back, puts the CD back on the shelf.</li>
          <li>Pick another CD at any time: the player swaps them.</li>
        </ol>
      ),
    },
    {
      title: "Shortcuts",
      body: (
        <dl>
          <dt>{phone ? "Turning pages" : "Keyboard"}</dt>
          <dd>
            {phone
              ? "Swipe left or right to turn these pages."
              : "Tab moves, Enter plays, Esc ejects. In here, arrows turn pages."}
          </dd>
          <dt>List</dt>
          <dd>Every project on a plain page.</dd>
          <dt>Sound and motion</dt>
          <dd>The two buttons in the corner.</dd>
        </dl>
      ),
    },
    {
      title: "Credits",
      body: (
        <>
          <p>Next.js, React Three Fiber, GSAP, Howler. Models made in Blender.</p>
          <p>Wall: Poly Haven (CC0). Sounds: CC0, the page sound made in code.</p>
          <p>
            CV and links are in the top menu. Contact: <a href={`mailto:${site.links.email}`}>{site.links.email}</a>
          </p>
          <p>
            <button type="button" className={styles.backToShelf} data-close>
              Back to the shelf
            </button>
          </p>
        </>
      ),
    },
  ];
}

function Sheet({ page, no, ids }: { page: Page; no: number; ids: boolean }) {
  return (
    <section className={styles.page} aria-labelledby={ids ? `manual-p${no}` : undefined}>
      <p className={styles.runningHead} aria-hidden="true">
        <span className={styles.runningDot} />
        Liner notes
      </p>
      <h3 id={ids ? `manual-p${no}` : undefined}>{page.title}</h3>
      {page.body}
      <span className={styles.folio} aria-hidden="true">
        {no}
      </span>
    </section>
  );
}

function Chevron({ dir }: { dir: 1 | -1 }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d={dir > 0 ? "M7 4l6 6-6 6" : "M13 4l-6 6 6 6"} />
    </svg>
  );
}

export const Manual = forwardRef<ManualHandle, { phone: boolean; reduced: boolean; onClosed: () => void }>(function Manual(
  { phone, reduced, onClosed },
  ref,
) {
  const dialog = useRef<HTMLDialogElement>(null);
  const timers = useRef<number[]>([]);
  const swipe = useRef<number | null>(null);
  const [index, setIndex] = useState(0); // first page shown (desktop shows two: a spread)
  // A turn in progress: from (the spread being left) and to (the spread arriving).
  const [turn, setTurn] = useState<null | { dir: 1 | -1; from: number; to: number }>(null);
  const [opening, setOpening] = useState(false);
  const list = pages(phone);
  const per = phone ? 1 : 2;
  const last = Math.max(0, list.length - per);

  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));

  useImperativeHandle(ref, () => ({
    close() {
      dialog.current?.close();
    },
    open() {
      clearTimers();
      setIndex(0);
      setTurn(null);
      dialog.current?.showModal();
      if (!reduced) {
        setOpening(true);
        sfx.page();
        // Ends on the cover's animationend: a busy 3D frame can hold the animation's start, and a fixed timer then cut
        // the swing short and left the cover shut. The timer is only a fallback if the animation never runs.
        later(() => setOpening(false), timings.manual.open * 3);
      }
    },
  }));

  const go = (dir: 1 | -1) => {
    const next = Math.min(last, Math.max(0, index + dir * per));
    if (next === index || turn) return;
    sfx.page();
    if (reduced) return setIndex(next);
    setTurn({ dir, from: index, to: next });
    later(() => {
      setIndex(next);
      setTurn(null);
    }, timings.manual.flip);
  };

  useEffect(() => {
    // On the document: a page button that just became disabled drops focus out of the dialog.
    const onKey = (e: KeyboardEvent) => {
      if (!dialog.current?.open) return;
      if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else return;
      e.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  // Keep focus inside: a page button that becomes disabled hands focus to its partner.
  useEffect(() => {
    const el = document.activeElement as HTMLButtonElement | null;
    if (el?.disabled && dialog.current?.contains(el)) {
      dialog.current.querySelector<HTMLButtonElement>("[data-nav]:not([disabled])")?.focus();
    }
  }, [index]);

  // What the two slots show: during a turn the old page stays on the side the leaf has not reached yet.
  const slots: number[] = [];
  if (per === 2) {
    if (turn?.dir === 1) slots.push(turn.from, turn.to + 1);
    else if (turn?.dir === -1) slots.push(turn.to, turn.from + 1);
    else slots.push(index, index + 1);
  } else slots.push(turn ? turn.to : index);
  // The leaf: front = the page it lifts, back = the page it lays down.
  const leaf = turn
    ? per === 2
      ? turn.dir === 1
        ? { front: turn.from + 1, back: turn.to }
        : { front: turn.from, back: turn.to + 1 }
      : { front: turn.from, back: -1 } // single page: the back of the lifting leaf is plain paper
    : null;

  const shownAt = turn ? turn.to : index;
  const where = per === 1 ? `Page ${shownAt + 1} of ${list.length}` : `Pages ${shownAt + 1} and ${shownAt + 2} of ${list.length}`;
  // Screen readers also hear the titles of the pages that just opened.
  const titles = per === 1 ? list[shownAt].title : `${list[shownAt].title}, ${list[shownAt + 1]?.title ?? ""}`;

  return (
    <dialog
      ref={dialog}
      className={styles.manual}
      aria-labelledby="manual-title"
      onClose={() => {
        clearTimers();
        setTurn(null);
        setOpening(false);
        onClosed();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget || (e.target as HTMLElement).closest("[data-close]")) dialog.current?.close();
      }}
      onPointerDown={(e) => void (swipe.current = e.pointerType === "touch" ? e.clientX : null)}
      onPointerUp={(e) => {
        if (swipe.current === null) return;
        const dx = e.clientX - swipe.current;
        swipe.current = null;
        if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
      }}
    >
      <h2 id="manual-title" className="visually-hidden">
        Liner notes: about this site
      </h2>
      <div
        className={styles.book}
        data-opening={opening || undefined}
        data-turn={turn ? (turn.dir > 0 ? "next" : "prev") : undefined}
        data-single={per === 1 || undefined}
        style={{ ["--flip" as string]: `${timings.manual.flip}ms`, ["--open" as string]: `${timings.manual.open}ms` }}
      >
        {slots.map((n, i) =>
          list[n] ? <Sheet key={`s${i}`} page={list[n]} no={n + 1} ids={!turn} /> : <div key={`s${i}`} className={styles.page} />,
        )}
        {leaf && (
          <div className={styles.leaf} aria-hidden="true">
            <div className={styles.leafFace}>{list[leaf.front] && <Sheet page={list[leaf.front]} no={leaf.front + 1} ids={false} />}</div>
            <div className={`${styles.leafFace} ${styles.leafBack}`}>
              {list[leaf.back] && <Sheet page={list[leaf.back]} no={leaf.back + 1} ids={false} />}
            </div>
          </div>
        )}
        <div className={styles.cover} aria-hidden="true" onAnimationEnd={() => setOpening(false)}>
          <div className={styles.coverFront}>
            <span className={styles.coverDisc} />
            <span className={styles.coverSub}>How this site works</span>
            <span className={styles.coverTitle}>Liner notes</span>
          </div>
          {per === 2 && (
            <div className={`${styles.leafFace} ${styles.leafBack}`}>
              <Sheet page={list[0]} no={1} ids={false} />
            </div>
          )}
        </div>
        <button type="button" className={styles.manualClose} aria-label="Close the booklet" onClick={() => dialog.current?.close()}>
          <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M5 5l10 10M15 5L5 15" />
          </svg>
        </button>
      </div>
      <div className={styles.manualNav}>
        <button type="button" data-nav onClick={() => go(-1)} disabled={index === 0} aria-label="Previous page" aria-keyshortcuts="ArrowLeft">
          <Chevron dir={-1} />
        </button>
        <p role="status">
          {where}
          <span className="visually-hidden">: {titles}</span>
        </p>
        <button type="button" data-nav onClick={() => go(1)} disabled={index >= last} aria-label="Next page" aria-keyshortcuts="ArrowRight">
          <Chevron dir={1} />
        </button>
      </div>
    </dialog>
  );
});
