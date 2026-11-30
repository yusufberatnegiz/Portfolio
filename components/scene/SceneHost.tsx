"use client";

import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { FALLBACK_TEXT, LOAD_FAILED_TEXT, retry3D } from "@/lib/capability";
import styles from "./scene.module.css";

// Contract: never import three/R3F (or anything that pulls them in) statically from here.
// HTML routes must not download the 3D bundle; the scene chunk is fetched only from "/".
const loadScene = () => import("./Scene");

export function SceneHost() {
  const pathname = usePathname();
  const router = useRouter();
  const entered = useStore((s) => s.entered);
  const shelf = useStore((s) => s.shelf);
  const arrivedVia3D = useStore((s) => s.arrivedVia3D);
  const [mounted, setMounted] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  // lazy() keeps a rejected import forever, so each retry gets a fresh one.
  const [Scene, setScene] = useState(() => lazy(loadScene));
  const onShelf = pathname === "/";

  // The layout's one persistent client component also notes where each route was reached from (Back to projects).
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current === pathname) return;
    useStore.getState().setFromPath(lastPath.current);
    lastPath.current = pathname;
  }, [pathname]);

  // Preload the chunk when the intro is idle. A failure here is retried by lazy() on entry.
  useEffect(() => {
    if (!onShelf) return;
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 200));
    idle(() => void loadScene().catch(() => {}));
  }, [onShelf]);

  // Fallback: switch to the list with a notice. Lives here so it survives the route change and a failed chunk.
  useEffect(
    () =>
      useStore.subscribe((s, prev) => {
        if (s.shelf.kind !== "fallback" || prev.shelf.kind === "fallback") return;
        const p = window.location.pathname;
        // The failed canvas owned this page: the shelf, or the paused project page it opened.
        const owned = p === "/" || (p.startsWith("/projects/") && s.arrivedVia3D);
        s.setArrivedVia3D(false);
        s.setShelfEntry(null);
        if (owned) router.push("/projects");
      }),
    [router],
  );

  // Mount after the visitor enters; once mounted it stays (paused on project pages).
  if (onShelf && entered && !mounted) setMounted(true);
  if (!mounted) return null;

  if (shelf.kind === "fallback") {
    if (dismissed) return null;
    return (
      <div className={styles.notice} role="alert" tabIndex={-1} ref={(el) => el?.focus()}>
        <p>{shelf.reason === "load" ? LOAD_FAILED_TEXT : FALLBACK_TEXT}</p>
        <div className={styles.noticeActions}>
          <button
            type="button"
            className={styles.pill}
            onClick={() => {
              retry3D.forced = true;
              setScene(() => lazy(loadScene));
              useStore.getState().dispatch({ type: "RETRY_3D" });
              router.push("/");
            }}
          >
            Try 3D again •
          </button>
          <button type="button" className={styles.textButton} onClick={() => setDismissed(true)}>
            Close
          </button>
        </div>
      </div>
    );
  }

  const visible = onShelf || (pathname.startsWith("/projects/") && arrivedVia3D);
  return (
    <SceneGuard>
      <Suspense fallback={null}>
        <Scene onShelf={onShelf} visible={visible} />
      </Suspense>
    </SceneGuard>
  );
}

/** A failed chunk, canvas or model sends the visitor to the list, never a black screen or a stuck intro. */
class SceneGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    useStore.getState().dispatch({ type: "FALLBACK", reason: "load" });
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
