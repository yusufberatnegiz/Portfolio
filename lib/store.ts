"use client";

import { create } from "zustand";
import { initialShelf, shelfReducer, type ShelfEvent, type ShelfState } from "./shelf-machine";

// Shared contract between the HTML UI (components/site, app/*) and the 3D scene (components/scene).
export type Prefs = {
  sound: boolean;
  /** "full" | "reduced"; null = follow the OS setting. */
  motion: "full" | "reduced" | null;
  view: "shelf" | "list";
};

const PREFS_KEY = "portfolio.prefs.v1";
const defaultPrefs: Prefs = { sound: true, motion: null, view: "shelf" };

export function readPrefs(): Prefs | null {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    return raw ? { ...defaultPrefs, ...(JSON.parse(raw) as Partial<Prefs>) } : null;
  } catch {
    return null;
  }
}

function writePrefs(p: Prefs) {
  // The page-transition CSS reads the site's motion choice from <html data-motion> (globals.css).
  if (p.motion) document.documentElement.dataset.motion = p.motion;
  else delete document.documentElement.dataset.motion;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable: defaults still work */
  }
}

type Store = {
  prefs: Prefs;
  /** True once the home page has entered the shelf in this page session. */
  entered: boolean;
  /** True when the current project page was reached through the 3D flow (Eject = history.back()). */
  arrivedVia3D: boolean;
  /** The project page Start pushed (path + key in its history.state); Eject = history.back() only there. */
  shelfEntry: { path: string; key: string } | null;
  /** The route the visitor came from by a client-side navigation (null on a fresh load). */
  fromPath: string | null;
  /** Plays in this session; repeat plays use the shorter timings. */
  plays: number;
  shelf: ShelfState;
  /** The scene drew its first frame with the models loaded; the intro hides only then. */
  sceneReady: boolean;
  /** 3D asset loading, 0-100, for the intro's progress line. */
  loadProgress: number;
  enter: (sound: boolean) => void;
  setPrefs: (patch: Partial<Prefs>) => void;
  dispatch: (e: ShelfEvent) => void;
  setArrivedVia3D: (v: boolean) => void;
  setShelfEntry: (entry: Store["shelfEntry"]) => void;
  setFromPath: (path: string | null) => void;
  countPlay: () => void;
  setSceneReady: (v: boolean) => void;
  setLoadProgress: (p: number) => void;
};

export const useStore = create<Store>((set, get) => ({
  prefs: defaultPrefs,
  entered: false,
  arrivedVia3D: false,
  shelfEntry: null,
  fromPath: null,
  plays: 0,
  shelf: initialShelf,
  sceneReady: false,
  loadProgress: 0,
  enter: (sound) => {
    // Keep a stored motion choice; only sound and view change on entry.
    const prefs = { ...get().prefs, ...readPrefs(), sound, view: "shelf" as const };
    writePrefs(prefs);
    set({ entered: true, prefs });
  },
  setPrefs: (patch) => {
    const prefs = { ...get().prefs, ...patch };
    writePrefs(prefs);
    set({ prefs });
  },
  dispatch: (e) => set({ shelf: shelfReducer(get().shelf, e) }),
  setArrivedVia3D: (v) => set({ arrivedVia3D: v }),
  setShelfEntry: (shelfEntry) => set({ shelfEntry }),
  setFromPath: (fromPath) => set({ fromPath }),
  countPlay: () => set({ plays: get().plays + 1 }),
  setSceneReady: (sceneReady) => set({ sceneReady }),
  setLoadProgress: (loadProgress) => set({ loadProgress }),
}));

const ENTRY = "shelfEntry";

/** Tags the current history entry as the project page Start pushed (Back/Eject from it returns to the shelf). */
export function markShelfEntry() {
  const key = String(Date.now());
  window.history.replaceState({ ...window.history.state, [ENTRY]: key }, "");
  useStore.getState().setShelfEntry({ path: window.location.pathname, key });
}

/**
 * True when the current history entry is the one Start pushed in this page session.
 * `path` lets a render pass the incoming route (history still holds the previous entry until commit).
 */
export function onShelfEntry(path = window.location.pathname): boolean {
  const e = useStore.getState().shelfEntry;
  return e !== null && e.path === path && window.history.state?.[ENTRY] === e.key;
}

/** Reduced motion = explicit site choice wins, otherwise the OS setting. */
export function prefersReducedMotion(motion: Prefs["motion"]): boolean {
  if (motion) return motion === "reduced";
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
