"use client";

// Lazy 3D chunk (three, R3F, drei, GSAP, detect-gpu, Howler). Loaded only by SceneHost on "/".
import { Component, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, useProgress } from "@react-three/drei";
import { gsap } from "gsap";
import { nextProject, projects } from "@/lib/content";
import { isBusy, traySlug, type ShelfState } from "@/lib/shelf-machine";
import { markShelfEntry, onShelfEntry, prefersReducedMotion, useStore } from "@/lib/store";
import { sfx } from "@/lib/audio";
import { timings } from "@/lib/timings";
import { FPS_WARMUP_MS, FPS_WINDOW_MS, decideFps, forced3D, probe, retry3D, type Capability } from "@/lib/capability";
import { CAMERA_FOV, applyVeils, ensureSlugs, makeLayout, poseFor, rig } from "./rig";
import { choreograph } from "./choreography";
import { Booklet, CameraRig, ShadowFlags, CdCase, Disc, Lights, OverlaySync, PickerBackdrop, Player, Shelf, Tv, TvSync, Wall, clearModels } from "./models";
import { ProjectView, previewBackClass } from "@/components/site/ProjectView";
import { EjectGlyph } from "@/components/site/icons";
import { Manual, type ManualHandle } from "./Manual";
import styles from "./scene.module.css";

const slugs = projects.map((p) => p.slug);
ensureSlugs(slugs);
const bySlug = Object.fromEntries(projects.map((p) => [p.slug, p]));
const label = (slug: string) => {
  const p = bySlug[slug];
  return p.year ? `${p.title}, ${p.year}` : p.title;
};

const subscribeResize = (cb: () => void) => {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
};
const aspectSnapshot = () => Math.round((window.innerWidth / window.innerHeight) * 100) / 100;
// Narrow screens (same breakpoint as the CSS): spines are too small to tap, so a tap on the shelf opens the CD picker.
const phoneSnapshot = () => window.matchMedia("(max-width: 47.99rem)").matches;

type Ref<T> = { current: T };
/** Another navigation started (links always work): drop the pending Start so it never pushes. */
function cancelPlay(pending: Ref<string | null>, fromPage: Ref<boolean>) {
  if (!pending.current) return;
  pending.current = null;
  const st = useStore.getState();
  if (st.shelf.kind === "starting") {
    fromPage.current = true; // no live message; the route change is the notice
    st.dispatch({ type: "EJECT" });
  }
}

function displayLines(s: ShelfState): [string, string] {
  const slug = traySlug(s);
  const p = slug ? bySlug[slug] : undefined;
  // The LCD holds about 13 characters on one line: the short name, and the year when it still fits.
  const name = p ? (p.year && p.spineTitle.length <= 7 ? `${p.spineTitle}  ${p.year}` : p.spineTitle) : "";
  switch (s.kind) {
    case "selecting":
    case "swapping":
    case "ejecting":
      return [s.kind === "ejecting" ? name : "", "OPEN"];
    case "loaded":
      return [name, "Ready"];
    case "starting":
    case "playing":
      return [name, "PLAY"];
    default:
      return ["", "Pick a CD"];
  }
}

export default function Stage({ onShelf, visible }: { onShelf: boolean; visible: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const shelf = useStore((s) => s.shelf);
  const prefs = useStore((s) => s.prefs);
  const dispatch = useStore((s) => s.dispatch);
  const aspect = useSyncExternalStore(subscribeResize, aspectSnapshot, () => 1.6);
  const phone = useSyncExternalStore(subscribeResize, phoneSnapshot, () => false);
  const sceneReady = useStore((s) => s.sceneReady);
  const plays = useStore((s) => s.plays);
  const L = useMemo(() => makeLayout(aspect, slugs.length), [aspect]);
  const reduced = prefersReducedMotion(prefs.motion);
  const [cap, setCap] = useState<Extract<Capability, { ok: true }> | null>(null);
  const [dpr, setDpr] = useState<number | null>(null);
  const [softwareGL, setSoftwareGL] = useState(false);
  const [live, setLive] = useState("");
  // label, WCAG 1.4.13: hover and focus tracked apart; the pointer may move onto the label; Esc dismisses it.
  const [hoverSlug, setHoverSlug] = useState<string | null>(null);
  const [focusSlug, setFocusSlug] = useState<string | null>(null);
  const [labelDismissed, setLabelDismissed] = useState(false);
  const unhoverTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const fromPageRef = useRef(false);
  /** Slug of the Start in flight; only that Start may push and focus its page. */
  const pendingPlay = useRef<string | null>(null);
  const ctxRef = useRef({ L, reduced });
  const progress = useProgress((s) => s.progress);
  useEffect(() => useStore.getState().setLoadProgress(progress), [progress]);
  // A new Stage (retry) starts unready; ReadySignal flips it after its first frame.
  useEffect(() => useStore.getState().setSceneReady(false), []);
  useEffect(() => {
    ctxRef.current = { L, reduced };
  });

  useEffect(() => {
    let alive = true;
    probe(forced3D() || retry3D.forced).then((c) => {
      if (!alive) return;
      if (c.ok) setCap(c);
      else useStore.getState().dispatch({ type: "FALLBACK", reason: c.reason });
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => sfx.setEnabled(useStore.getState().prefs.sound), []);

  // Snap to the current state's pose on mount and layout changes (unless a timeline is running).
  useEffect(() => {
    if (timelineRef.current) return;
    poseFor(useStore.getState().shelf, L);
    // On a project page the real page shows: a resize (a phone toolbar collapsing on scroll) must not bring its TV copy back.
    if (window.location.pathname !== "/" && rig.tv.on > 0) {
      rig.tv.on = 0;
      applyVeils();
    }
    rig.invalidate();
  }, [L, cap]);

  // One subscriber maps shelf transitions to timelines; only the current timeline may report ANIMATION_DONE.
  useEffect(
    () =>
      useStore.subscribe((s, prev) => {
        const next = s.shelf;
        const before = prev.shelf;
        if (next === before) return;
        const { L, reduced } = ctxRef.current;
        if (timelineRef.current) {
          timelineRef.current.kill();
          timelineRef.current = null;
          poseFor(before, L); // jump the interrupted animation to its end
        }
        if (next.kind === "ejecting" && fromPageRef.current && window.location.pathname === "/") {
          // Back from the page: the TV copy of the page covers the view before the canvas shows again.
          Object.assign(rig.cam, L.tvCover);
          rig.tv.on = 1;
        }
        const tl = choreograph(next, {
          L,
          reduced,
          repeat: s.plays > 0,
          fromPage: fromPageRef.current,
          invalidate: () => rig.invalidate(),
        });
        applyVeils(); // a from-page Eject covers the canvas from its first painted frame
        if (tl) {
          timelineRef.current = tl;
          tl.eventCallback("onComplete", () => {
            if (timelineRef.current !== tl) return;
            timelineRef.current = null;
            useStore.getState().dispatch({ type: "ANIMATION_DONE" });
          });
        }

        if (next.kind === "starting") {
          rig.pageTint = getComputedStyle(document.documentElement).getPropertyValue(`--band-${bySlug[next.slug].accent}`).trim() || rig.pageTint;
          pendingPlay.current = next.slug;
          router.prefetch(`/projects/${next.slug}`);
        }
        if (next.kind === "playing" && pendingPlay.current === next.slug) {
          const st = useStore.getState();
          st.setArrivedVia3D(true);
          st.countPlay();
          router.push(`/projects/${next.slug}`);
        }
        // Announcements. Route changes (Start, Back) skip the live region: moving focus is the notice.
        if (before.kind === "selecting" && next.kind === "loaded") setLive(`${bySlug[next.slug].title} loaded. Press Play.`);
        if (before.kind === "swapping" && next.kind === "loaded")
          setLive(`${bySlug[before.from].title} ejected, ${bySlug[before.to].title} loaded.`);
        if (before.kind === "ejecting" && next.kind === "idle") {
          if (!fromPageRef.current) setLive(`${bySlug[before.slug].title} ejected.`);
          fromPageRef.current = false;
          if (window.location.pathname === "/") (rig.buttons[`cd:${before.slug}`] ?? rig.buttons.choose)?.focus();
        }
      }),
    [router],
  );

  // Browser Back from a project page reached through 3D = Eject.
  useEffect(() => {
    const st = useStore.getState();
    if (pathname === "/" && st.shelf.kind === "playing") {
      fromPageRef.current = true;
      st.setArrivedVia3D(false);
      st.setShelfEntry(null);
      st.dispatch({ type: "EJECT" });
    }
    if (pendingPlay.current && pathname === `/projects/${pendingPlay.current}` && st.shelf.kind === "playing") {
      // Confirmed 3D arrival: tag this history entry for Eject and move focus to the h1.
      pendingPlay.current = null;
      markShelfEntry();
      document.getElementById("project-title")?.focus();
    } else if (pathname !== "/") cancelPlay(pendingPlay, fromPageRef);
    // Arrived on the project page: the real page is under its identical TV copy, which fades off it.
    if (pathname.startsWith("/projects/") && rig.tv.on > 0 && !timelineRef.current) {
      gsap.to(rig.tv, { on: 0, duration: timings.handoff / 1000, onUpdate: applyVeils, delay: 0.05 });
    }
  }, [pathname]);

  // Esc: on the shelf ejects a loaded CD; on a project page reached via 3D goes back.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("dialog[open]")) return;
      // Esc closes a rendered label (not one hidden by CSS on touch screens) before it ejects or leaves.
      if (Object.values(rig.labels).some((l) => l?.getClientRects().length)) return setLabelDismissed(true);
      const st = useStore.getState();
      if (window.location.pathname === "/" && traySlug(st.shelf) && st.shelf.kind !== "ejecting") st.dispatch({ type: "EJECT" });
      else if (window.location.pathname.startsWith("/projects/") && onShelfEntry()) window.history.back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // A link click or Back/Forward elsewhere cancels a pending Start before its push (finding: Start overriding navigation).
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!(a instanceof HTMLAnchorElement) || a.target || a.hasAttribute("download") || a.origin !== window.location.origin) return;
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; // opens elsewhere, this tab stays
      if (a.pathname !== window.location.pathname) cancelPlay(pendingPlay, fromPageRef);
    };
    const onPop = () => cancelPlay(pendingPlay, fromPageRef);
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPop);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPop);
    };
  }, []);

  const busy = isBusy(shelf);
  const inTray = traySlug(shelf);
  const [line1, line2] = phone && shelf.kind === "loaded" ? ["", ""] : displayLines(shelf); // phones: the Play row covers the display
  const ambience = onShelf && !reduced && (shelf.kind === "idle" || shelf.kind === "loaded");
  const tvSlug = shelf.kind === "starting" || shelf.kind === "playing" || shelf.kind === "ejecting" ? shelf.slug : null;
  const active = hoverSlug ?? focusSlug;
  // label: hover/focus, settled states only, not for the CD already in the tray.
  const labelSlug =
    !phone && !labelDismissed && shelf.kind === "idle" ? active : null; // never stale once a CD is in the player
  useEffect(() => rig.invalidate(), [labelSlug]); // demand frameloop: OverlaySync places the label next frame
  useEffect(() => {
    if (!active) return;
    hover(active, 1, reduced);
    return () => hover(active, 0, reduced);
  }, [active, reduced]);
  const pointerIn = (slug: string) => (e: PointerEvent) => {
    if (e.pointerType === "touch") return; // a tap selects, no label
    clearTimeout(unhoverTimer.current);
    if (hoverSlug !== slug) setLabelDismissed(false);
    setHoverSlug(slug);
  };
  // Grace period: the pointer crosses the gap between the CD and its label without closing it.
  const pointerOut = () => {
    clearTimeout(unhoverTimer.current);
    unhoverTimer.current = setTimeout(() => setHoverSlug(null), 150);
  };

  const pick = (slug: string) => {
    if (busy) return setLive("Please wait.");
    if (shelf.kind === "loaded" && shelf.slug === slug) return;
    dispatch({ type: "PICK", slug });
  };

  // Phone picker: the cases fly off the shelf into a row of front covers; arrows browse, a tap chooses.
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickIdx, setPickIdx] = useState(0);
  const pickerTl = useRef<gsap.core.Timeline | null>(null);
  const manualRef = useRef<ManualHandle>(null);
  const flyCases = (to: 0 | 1, done?: () => void) => {
    pickerTl.current?.kill();
    const d = reduced ? 0 : 1;
    const tl = gsap.timeline({ onUpdate: () => rig.invalidate(), onComplete: done });
    const order = to ? slugs : [...slugs].reverse();
    order.forEach((slug, i) => tl.to(rig.cases[slug], { pick: to, duration: 0.55 * d, ease: "power3.inOut" }, i * 0.05 * d));
    tl.to(rig.picker, { open: to, duration: 0.4 * d }, 0);
    pickerTl.current = tl;
  };
  const openPicker = () => {
    if (busy) return setLive("Please wait.");
    const i = inTray ? slugs.indexOf(inTray) : 0;
    gsap.set(rig.picker, { index: i });
    setPickIdx(i);
    setPickerOpen(true);
    flyCases(1);
  };
  const closePicker = (chosen?: string) => {
    setPickerOpen(false);
    flyCases(0, chosen ? () => (pick(chosen), focusSoon("play")) : undefined);
    if (!chosen) focusSoon("choose");
  };
  const browse = (i: number, moveFocus = false) => {
    const next = Math.max(0, Math.min(slugs.length - 1, i));
    setPickIdx(next);
    gsap.to(rig.picker, { index: next, duration: reduced ? 0 : 0.35, ease: "power2.out", onUpdate: () => rig.invalidate() });
    if (moveFocus) focusSoon(`pick:${slugs[next]}`);
  };
  // Swipe between covers: a mostly horizontal drag of 40 px or more browses one CD.
  const swipeFrom = useRef<{ x: number; y: number } | null>(null);
  const swipedAt = useRef(-Infinity); // the tap that ends a swipe never loads a cover
  useEffect(() => {
    if (pickerOpen) focusSoon(`pick:${slugs[Math.round(rig.picker.index)]}`);
  }, [pickerOpen]);
  // Modal picker, or the house lights down during Play: the dimmed header leaves the tab order and the accessibility tree.
  const headerAway = pickerOpen || shelf.kind === "starting";
  useEffect(() => {
    const header = document.querySelector("header");
    if (!header || !headerAway) return;
    header.inert = true;
    return () => void (header.inert = false);
  }, [headerAway]);

  // Leaving the shelf (browser Back, a link) with the picker or the booklet open closes them at once.
  useEffect(() => {
    if (onShelf) return;
    manualRef.current?.close();
    if (!pickerOpen) return;
    pickerTl.current?.kill();
    for (const slug of slugs) rig.cases[slug].pick = 0;
    rig.picker.open = 0;
    const id = requestAnimationFrame(() => setPickerOpen(false));
    return () => cancelAnimationFrame(id);
  }, [onShelf, pickerOpen]);

  useEffect(() => {
    gsap.to(rig, { ready: shelf.kind === "loaded" ? 1 : 0, duration: 0.3, onUpdate: () => rig.invalidate() });
  }, [shelf.kind]);

  // The TV glass plays a loaded CD on click (pointer only: the Play pill is the keyboard / screen reader control).
  useEffect(() => {
    rig.onTvClick = () => {
      if (useStore.getState().shelf.kind === "loaded") useStore.getState().dispatch({ type: "START" });
    };
    rig.tvHover = (on) => document.body.classList.toggle(styles.tvHover, on && useStore.getState().shelf.kind === "loaded");
    return () => {
      rig.onTvClick = () => {};
      rig.tvHover = () => {};
      document.body.classList.remove(styles.tvHover);
    };
  }, []);

  // Until the first pick, a slow wave runs along the spines now and then, so they read as things to take.
  useEffect(() => {
    if (!sceneReady || reduced || phone || shelf.kind !== "idle" || useStore.getState().plays > 0) return;
    const wave = () => {
      if (hoverSlug || focusSlug) return;
      const tl = gsap.timeline({ onUpdate: () => rig.invalidate() });
      slugs.forEach((slug, i) => tl.to(rig.cases[slug], { hover: 0.7, duration: 0.25, yoyo: true, repeat: 1, ease: "sine.inOut" }, i * 0.09));
    };
    const first = setTimeout(wave, 1200);
    const id = setInterval(wave, 7000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [sceneReady, reduced, phone, shelf.kind, hoverSlug, focusSlug]);

  // Rotating out of the phone layout closes the picker at once.
  useEffect(() => {
    if (phone || !pickerOpen) return;
    pickerTl.current?.kill();
    for (const slug of slugs) rig.cases[slug].pick = 0;
    rig.picker.open = 0;
    rig.invalidate();
    const id = requestAnimationFrame(() => setPickerOpen(false));
    return () => cancelAnimationFrame(id);
  }, [phone, pickerOpen]);

  return (
    <div className={styles.root} data-visible={visible} data-paused={!onShelf}>
      <div className={styles.canvas} aria-hidden="true">
        {cap && (
          <Canvas
            dpr={dpr ?? [1, cap.quality === "mobile" && !pickerOpen ? 1.5 : 2]} // the picker is nearly still: sharp covers
            frameloop={onShelf ? "demand" : "never"}
            camera={{ fov: CAMERA_FOV, near: 0.1, far: 100, position: [0, 1, 8] }}
            gl={{ antialias: true, powerPreference: "high-performance" }}
            shadows={cap.quality === "full" && !softwareGL}
            onCreated={({ invalidate, gl }) => {
              // Software rasterisers (SwiftShader, llvmpipe) take seconds to compile the transmission shader.
              const ctx = gl.getContext();
              const info = ctx.getExtension("WEBGL_debug_renderer_info");
              setSoftwareGL(/swiftshader|llvmpipe|software/i.test(info ? String(ctx.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ""));
              // ACES (R3F default) keeps the project colours saturated; a touch under 1 keeps the room dark.
              gl.toneMappingExposure = 0.92;
              rig.invalidate = invalidate;
              invalidate();
            }}
          >
            <color attach="background" args={["#100f0e"]} />
            <CameraRig ambience={ambience} />
            <Lights ambience={ambience} shadows={cap.quality === "full" && !softwareGL} L={L} />
            <ShadowFlags on={cap.quality === "full" && !softwareGL} />
            <Environment resolution={128} frames={1}>
              <Lightformer form="rect" intensity={2} position={[0, 4, 3]} scale={[8, 2, 1]} />
              <Lightformer form="rect" intensity={1} color="#f2a93b" position={[-5, 1, 2]} scale={[2, 4, 1]} />
              <Lightformer form="rect" intensity={1.2} position={[5, 1, -2]} scale={[2, 4, 1]} />
              {/* Broad, dim ceiling: metal and the disc read silver instead of black. */}
              <Lightformer form="rect" intensity={0.5} position={[0, 6, -1]} scale={[12, 8, 1]} />
              {/* Low strip behind the player: what the tray disc mirrors from the near-level camera. */}
              <Lightformer form="rect" intensity={1.2} position={[2, 0.4, -5]} scale={[8, 1.2, 1]} />
              {/* High back strips: rim reflections on top bevels, and bright bands the disc film colours. */}
              <Lightformer form="rect" intensity={4} position={[0, 3.5, -4]} scale={[10, 0.4, 1]} />
              <Lightformer form="rect" intensity={3} position={[-3, 5, 1]} scale={[0.5, 6, 1]} rotation={[0, Math.PI / 2, 0]} />
              {/* Low, wide and dim behind the camera: a soft sheen on the brushed faceplate. */}
              <Lightformer form="rect" intensity={0.6} position={[0, 0.3, 7]} scale={[10, 0.8, 1]} />
              {/* Wall layout key for reflections: soft, front-top-left, so case shells, shelf edges and the player top catch a line. */}
              <Lightformer form="rect" intensity={2.2} position={[-5, 5, 7]} scale={[7, 3, 1]} />
            </Environment>
            <LoadGuard>
              <Suspense fallback={null}>
                <Shelf L={L} count={slugs.length} />
                {projects.map((p, i) => (
                  <CdCase key={p.slug} project={p} index={i} L={L} />
                ))}
                {projects.map((p, i) => (
                  <Disc key={p.slug} project={p} index={i} L={L} quality={cap.quality} />
                ))}
                <Player L={L} line1={line1} line2={line2} />
                <Wall L={L} rich={cap.quality === "full" && !softwareGL} />
                {/* The TV idles (bouncing logo + hint) until Play, also while a CD waits in the player. */}
                <Tv
                  L={L}
                  reduced={reduced}
                  hint={
                    shelf.kind === "loaded"
                      ? phone
                        ? "Press Play below"
                        : "Press Play"
                      : "" // no idle hint on the TV
                  }
                />
                <Booklet L={L} />
                <PickerBackdrop L={L} />
                <ReadySignal />
                {/* Last subscriber: projects after every pose in this frame has been written. */}
                <OverlaySync />
                <TvSync L={L} />
              </Suspense>
            </LoadGuard>
            {ambience && <Ambience />}
            {onShelf && !forced3D() && !retry3D.forced && (
              <FpsSampler
                key={dpr ?? "auto"}
                onResult={(avg) => {
                  const d = decideFps(avg, dpr !== null);
                  if (d === "drop") setDpr(1);
                  if (d === "fallback") dispatch({ type: "FALLBACK", reason: "fps" });
                }}
              />
            )}
            <ContextWatch />
          </Canvas>
        )}
      </div>

      {/* Hidden and inert until the first frame is drawn: the intro owns the screen while loading. */}
      <div className={styles.overlay} inert={!onShelf || !sceneReady} data-tv={shelf.kind === "starting" || shelf.kind === "playing" || undefined}
        data-starting={shelf.kind === "starting" || undefined}
      >
        <div className={styles.topBlock} ref={(el) => void (rig.topBlockEl = phone ? null : el)}>
        <nav className={styles.toggle} aria-label="View">
          <Link href="/" aria-current="page" onClick={(e) => e.preventDefault()}>
            Shelf
          </Link>
          <span aria-hidden="true">•</span>
          <Link href="/projects" onClick={() => useStore.getState().setPrefs({ view: "list" })}>
            List
          </Link>
        </nav>
        </div>

        {cap && (
          <>
            {phone ? (
              <>
                <button
                  type="button"
                  className={styles.hit}
                  ref={(el) => void (rig.buttons.shelf = el)}
                  aria-hidden="true"
                  tabIndex={-1}
                  onClick={() => (pickerOpen ? undefined : openPicker())}
                />
                {/* Not during Play: the TV takes the screen. */}
                {shelf.kind !== "loaded" && shelf.kind !== "starting" && shelf.kind !== "playing" && !pickerOpen && (
                  <div className={styles.playRow}>
                    <button
                      type="button"
                      className={styles.primary}
                      ref={(el) => void (rig.buttons.choose = el)}
                      aria-haspopup="dialog"
                      aria-expanded={pickerOpen}
                      aria-disabled={busy || undefined}
                      onClick={() => openPicker()}
                    >
                      Choose a CD
                    </button>
                  </div>
                )}
                {pickerOpen && (
                  <div
                    className={styles.picker}
                    role="dialog"
                    aria-modal="true"
                    aria-label="Choose a CD"
                    onPointerDown={(e) => void (swipeFrom.current = { x: e.clientX, y: e.clientY })}
                    onPointerUp={(e) => {
                      const from = swipeFrom.current;
                      swipeFrom.current = null;
                      if (!from) return;
                      const dx = e.clientX - from.x;
                      if (Math.abs(dx) < 40 || Math.abs(dx) <= Math.abs(e.clientY - from.y)) return;
                      swipedAt.current = e.timeStamp;
                      browse(pickIdx + (dx < 0 ? 1 : -1));
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Tab") {
                        // Focus stays in the dialog: wrap between its first and last control.
                        const f = [...e.currentTarget.querySelectorAll<HTMLElement>("button:not([disabled]):not([tabindex='-1'])")];
                        const i = f.indexOf(document.activeElement as HTMLElement);
                        if (e.shiftKey && i <= 0) f[f.length - 1]?.focus();
                        else if (!e.shiftKey && i === f.length - 1) f[0]?.focus();
                        else return;
                        e.preventDefault();
                        return;
                      }
                      if (e.key === "ArrowRight" || e.key === "ArrowDown") browse(pickIdx + 1, true);
                      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") browse(pickIdx - 1, true);
                      else if (e.key === "Home") browse(0, true);
                      else if (e.key === "End") browse(slugs.length - 1, true);
                      else if (e.key === "Escape") closePicker();
                      else return;
                      e.preventDefault();
                    }}
                  >
                    <ul className={styles.cds} aria-label="Projects">
                      {slugs.map((slug, i) => (
                        <li key={slug} aria-hidden={i !== pickIdx || undefined}>
                          <button
                            type="button"
                            className={styles.hit}
                            ref={(el) => void (rig.buttons[`pick:${slug}`] = el)}
                            tabIndex={i === pickIdx ? 0 : -1}
                            onClick={(e) => {
                              if (e.timeStamp - swipedAt.current < 500) return;
                              if (i === pickIdx) closePicker(slug);
                              else browse(i);
                            }}
                          >
                            <span className="visually-hidden">
                              {label(slug)}
                              {inTray === slug ? ", in the player" : ""}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                    <h2 className={styles.pickerHeading} aria-hidden="true">
                      Choose a CD
                    </h2>
                    <button type="button" className={`${styles.round} ${styles.pickerClose}`} aria-label="Close" onClick={() => closePicker()}>
                      <CloseIcon />
                    </button>
                    <p className="visually-hidden" aria-live="polite">
                      {pickIdx + 1} of {slugs.length}, {bySlug[slugs[pickIdx]].title}
                    </p>
                    {/* Bottom up: pager under the cover, then the pitch, Load last (thumb zone). */}
                    <div className={styles.pickerCaption}>
                      <div className={styles.pickerNav}>
                        <button type="button" className={styles.round} aria-label="Previous CD" aria-disabled={pickIdx === 0 || undefined} onClick={() => pickIdx > 0 && browse(pickIdx - 1)}>
                          <ArrowIcon dir={-1} />
                        </button>
                        <span className={styles.pickerCount}>
                          {pickIdx + 1} / {slugs.length}
                        </span>
                        <button
                          type="button"
                          className={styles.round}
                          aria-label="Next CD"
                          aria-disabled={pickIdx === slugs.length - 1 || undefined}
                          onClick={() => pickIdx < slugs.length - 1 && browse(pickIdx + 1)}
                        >
                          <ArrowIcon dir={1} />
                        </button>
                      </div>
                      {/* Every pitch shares one grid cell: the panel keeps the tallest one's height while browsing. */}
                      <div className={styles.pickerPitch}>
                        {slugs.map((slug, i) => (
                          <div key={slug} aria-hidden={i !== pickIdx} data-current={i === pickIdx || undefined}>
                            <p>{bySlug[slug].oneLiner}</p>
                          </div>
                        ))}
                      </div>
                      {/* The cover already shows the name: the visible word is enough; the name stays in the accessible label. */}
                      <button type="button" className={styles.primary} aria-label={`Load ${bySlug[slugs[pickIdx]].title}`} onClick={() => closePicker(slugs[pickIdx])}>
                        Load
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <>
              {/* Idle cue until the first pick: ties the TV hint to the spines (OverlaySync places it over the row). */}
              <p className={styles.pickCue} aria-hidden="true" ref={(el) => void (rig.cueEl = el)}
                hidden={shelf.kind !== "idle" || !!labelSlug || plays > 0}
              >
                Pick one
              </p>
              <ul className={styles.cds} aria-label="Projects on the shelf">
                {slugs.map((slug) => (
                  <li key={slug}>
                    <button
                      type="button"
                      className={styles.hit}
                      ref={(el) => void (rig.buttons[`cd:${slug}`] = el)}
                      aria-disabled={busy || undefined}
                      aria-pressed={inTray === slug}
                      aria-describedby={`cd-label-${slug}`}
                      onClick={() => pick(slug)}
                      onPointerEnter={pointerIn(slug)}
                      onPointerLeave={pointerOut}
                      onFocus={() => {
                        setLabelDismissed(false);
                        setFocusSlug(slug);
                      }}
                      onBlur={() => setFocusSlug((f) => (f === slug ? null : f))}
                    >
                      <span className="visually-hidden">{label(slug)}</span>
                    </button>
                    {/* Hidden labels still describe the button (aria-describedby reads hidden content). */}
                    <div
                      id={`cd-label-${slug}`}
                      className={styles.cdLabel}
                      hidden={labelSlug !== slug}
                      ref={(el) => void (rig.labels[slug] = el)}
                      onPointerEnter={pointerIn(slug)}
                      onPointerLeave={pointerOut}
                    >
                      <p className={styles.cdTitle}>{bySlug[slug].title}</p>
                      <p>{bySlug[slug].oneLiner}</p>
                      <p className={styles.cdMeta}>
                        {bySlug[slug].tech.slice(0, 3).map((t, i, all) => (
                          <span key={t}>{i < all.length - 1 ? `${t},` : t}</span>
                        ))}
                        {bySlug[slug].featured && <span className={styles.featured}>Featured</span>}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
              </>
            )}
            {shelf.kind === "loaded" && (
              <div className={styles.playRow} ref={(el) => void (rig.playRowEl = phone ? null : el)}>
                {!phone && <p className={styles.playPitch}>{bySlug[shelf.slug].oneLiner}</p>}
                <button
                  type="button"
                  className={styles.primary}
                  ref={(el) => void (rig.buttons.play = el)}
                  aria-label={`Play ${bySlug[shelf.slug].title}`}
                  onClick={() => dispatch({ type: "START" })}
                >
                  <PlayIcon /> Play<span className={styles.playName}> {bySlug[shelf.slug].title}</span>
                  <span className={styles.playShort}> {bySlug[shelf.slug].spineTitle}</span>
                </button>
                <button
                  type="button"
                  className={styles.textButton}
                  aria-label={`Eject ${bySlug[shelf.slug].title}`}
                  onClick={() => dispatch({ type: "EJECT" })}
                >
                  <EjectIcon /> <span className={styles.ejectWord}>Eject</span>
                </button>
              </div>
            )}
            <button
              type="button"
              className={styles.hit}
              ref={(el) => void (rig.buttons.booklet = el)}
              aria-haspopup="dialog"
              onClick={() => manualRef.current?.open()}
            >
              <span className="visually-hidden">How it works: liner notes about this site</span>
            </button>
            <div role="group" aria-label="CD player" aria-hidden={phone || undefined}>
              <button
                type="button"
                className={styles.hit}
                ref={(el) => void (rig.buttons.start = el)}
                tabIndex={phone || shelf.kind === "loaded" ? -1 : undefined}
                aria-disabled={shelf.kind !== "loaded" || undefined}
                onClick={() => shelf.kind === "loaded" && dispatch({ type: "START" })}
              >
                <span className="visually-hidden">Play</span>
              </button>
              <button
                type="button"
                className={styles.hit}
                ref={(el) => void (rig.buttons.eject = el)}
                tabIndex={phone || shelf.kind === "loaded" ? -1 : undefined}
                aria-disabled={!inTray || shelf.kind === "ejecting" || undefined}
                onClick={() => inTray && shelf.kind !== "ejecting" && dispatch({ type: "EJECT" })}
              >
                <span className="visually-hidden">Eject</span>
              </button>
            </div>
          </>
        )}

        <div className={styles.controls}>
          <button
            type="button"
            className={styles.round}
            aria-label="Sound"
            title={prefs.sound ? "Sound on" : "Sound off"}
            aria-pressed={prefs.sound}
            onClick={() => {
              const on = !prefs.sound;
              useStore.getState().setPrefs({ sound: on });
              sfx.setEnabled(on);
              if (on) sfx.unlock();
            }}
          >
            <SpeakerIcon on={prefs.sound} />
            <span className={styles.ctlLabel} aria-hidden="true">
              Sound
            </span>
          </button>
          <button
            type="button"
            className={`${styles.round} ${styles.motion}`}
            aria-label="Reduce motion"
            title="Reduce motion"
            aria-pressed={reduced}
            onClick={() => useStore.getState().setPrefs({ motion: reduced ? "full" : "reduced" })}
          >
            <MotionIcon />
            <span className={styles.ctlLabel} aria-hidden="true">
              Reduce motion
            </span>
          </button>
        </div>

        <p className="visually-hidden" aria-live="polite">
          {live}
        </p>
        <Manual ref={manualRef} phone={phone} reduced={reduced} onClosed={() => rig.buttons.booklet?.focus()} />
      </div>

      {/* The project page on the TV screen: a decorative copy, never focusable. */}
      <div className={styles.preview} ref={(el) => void (rig.previewEl = el)} aria-hidden="true" inert>
        <div className={styles.previewPage}>
          <div className={styles.headerSpace} />
          {tvSlug && (
            <ProjectView
              preview
              project={bySlug[tvSlug]}
              next={nextProject(tvSlug)}
              back={
                <span className={previewBackClass}>
                  <EjectGlyph /> Eject
                </span>
              }
            />
          )}
        </div>
        {/* Screen glass: reflection always, dirt as it builds up; both fade as the screen fills the view. */}
        <div className={styles.glass} />
      </div>
      <div className={styles.veil} ref={(el) => void (rig.veilEl = el)} />
    </div>
  );
}

/** Focus an overlay button once OverlaySync has placed and shown it (a hidden button cannot take focus). */
function focusSoon(key: string) {
  let tries = 0;
  const attempt = () => {
    const el = rig.buttons[key];
    el?.focus();
    if (document.activeElement !== el && ++tries < 30) requestAnimationFrame(attempt);
  };
  rig.invalidate();
  requestAnimationFrame(attempt);
}

function hover(slug: string, v: number, reduced: boolean) {
  if (isBusy(useStore.getState().shelf)) return;
  gsap.to(rig.cases[slug], { hover: v, duration: reduced ? 0 : 0.15, onUpdate: () => rig.invalidate() });
}

/** webglcontextlost: one restore attempt, then the list. Unwatched before R3F disposes (it forces a context loss). */
function ContextWatch() {
  const canvas = useThree((s) => s.gl.domElement);
  useEffect(() => {
    let lost = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const fail = () => useStore.getState().dispatch({ type: "FALLBACK", reason: "context" });
    const arm = () => {
      if (document.hidden) document.addEventListener("visibilitychange", arm, { once: true });
      else timer = setTimeout(fail, 3000);
    };
    const onLost = (e: Event) => {
      e.preventDefault();
      lost += 1;
      if (lost > 1) return fail();
      arm();
    };
    const onRestored = () => {
      clearTimeout(timer);
      rig.invalidate();
      document.removeEventListener("visibilitychange", arm);
    };
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", arm);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
    };
  }, [canvas]);
  return null;
}

/** A model or font that fails to load sends the visitor to the list instead of the route error screen. */
class LoadGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    clearModels(); // otherwise "Try 3D again" rethrows the cached failure
    useStore.getState().dispatch({ type: "FALLBACK", reason: "load" });
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Sets sceneReady after the first frame drawn with everything in Suspense loaded (the intro waits for it). */
function ReadySignal() {
  const invalidate = useThree((s) => s.invalidate);
  const frames = useRef(0);
  useEffect(() => invalidate(), [invalidate]); // demand frameloop: make sure that frame happens
  useFrame(() => {
    frames.current += 1;
    if (frames.current === 1) invalidate();
    else if (frames.current === 2) useStore.getState().setSceneReady(true);
  });
  return null;
}

/** Idle ambience redraws at ~20 fps instead of a continuous loop (demand mode stays on). */
function Ambience() {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const id = setInterval(invalidate, 50);
    return () => clearInterval(id);
  }, [invalidate]);
  return null;
}

/** FPS sample: 2 s warm-up, 3 s window, continuous rendering, restarted while an animation runs. */
function FpsSampler({ onResult }: { onResult: (avg: number) => void }) {
  const invalidate = useThree((s) => s.invalidate);
  const frames = useRef(0);
  const done = useRef(onResult);
  useEffect(() => {
    done.current = onResult;
  });
  useFrame(() => {
    frames.current += 1;
  });
  useEffect(() => {
    let raf = 0;
    let phaseStart = performance.now();
    let windowStart = -1;
    let f0 = 0;
    // rAF stops while the tab is hidden, so restart warm-up and window when it shows again.
    const onVisibility = () => {
      phaseStart = performance.now();
      windowStart = -1;
    };
    document.addEventListener("visibilitychange", onVisibility);
    const loop = (now: number) => {
      if (isBusy(useStore.getState().shelf) || document.hidden) {
        phaseStart = now;
        windowStart = -1;
      } else if (windowStart < 0 && now - phaseStart >= FPS_WARMUP_MS) {
        windowStart = now;
        f0 = frames.current;
      } else if (windowStart >= 0 && now - windowStart >= FPS_WINDOW_MS) {
        done.current(((frames.current - f0) * 1000) / (now - windowStart));
        return;
      }
      invalidate();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [invalidate]);
  return null;
}

function SpeakerIcon({ on }: { on: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M3 8h3l4-3v10l-4-3H3z" fill="currentColor" stroke="none" />
      {on ? <path d="M13 7.5a3.5 3.5 0 0 1 0 5M15 5a7 7 0 0 1 0 10" /> : <path d="M13 8l4 4M17 8l-4 4" />}
    </svg>
  );
}

function ArrowIcon({ dir }: { dir: 1 | -1 }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d={dir > 0 ? "M7 4l6 6-6 6" : "M13 4l-6 6 6 6"} />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M5 5l10 10M15 5L5 15" />
    </svg>
  );
}

function MotionIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="10" cy="10" r="7.2" />
      <path d="M8 7v6M12 7v6" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" fill="currentColor">
      <path d="M3 1.5v11l9.5-5.5z" />
    </svg>
  );
}

function EjectIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" fill="currentColor">
      <path d="M7 2l5 6H2zM2 10h10v2H2z" />
    </svg>
  );
}
