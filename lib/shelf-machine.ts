// Shelf state machine. Pure reducer, unit-tested.
export type ShelfState =
  | { kind: "idle" }
  | { kind: "selecting"; slug: string }
  | { kind: "loaded"; slug: string }
  | { kind: "swapping"; from: string; to: string }
  | { kind: "starting"; slug: string }
  | { kind: "playing"; slug: string }
  | { kind: "ejecting"; slug: string }
  | { kind: "fallback"; reason: string };

export type ShelfEvent =
  | { type: "PICK"; slug: string }
  | { type: "ANIMATION_DONE" }
  | { type: "START" }
  | { type: "EJECT" }
  | { type: "FALLBACK"; reason: string }
  | { type: "RETRY_3D" };

export const initialShelf: ShelfState = { kind: "idle" };

/** True while an animation runs: CD buttons are aria-disabled and clicks are ignored. */
export function isBusy(s: ShelfState): boolean {
  return s.kind === "selecting" || s.kind === "swapping" || s.kind === "starting" || s.kind === "ejecting";
}

/** The slug in (or headed to) the tray, if any. */
export function traySlug(s: ShelfState): string | undefined {
  if (s.kind === "swapping") return s.to;
  if ("slug" in s) return s.slug;
  return undefined;
}

export function shelfReducer(s: ShelfState, e: ShelfEvent): ShelfState {
  if (e.type === "FALLBACK") return { kind: "fallback", reason: e.reason };
  if (s.kind === "fallback") return e.type === "RETRY_3D" ? initialShelf : s;

  // Eject always works, even mid-animation (the timeline jumps to its end first).
  if (e.type === "EJECT") {
    const slug = traySlug(s);
    return slug ? { kind: "ejecting", slug } : s;
  }

  if (isBusy(s) && e.type !== "ANIMATION_DONE") return s; // ignore input while animating

  switch (s.kind) {
    case "idle":
      return e.type === "PICK" ? { kind: "selecting", slug: e.slug } : s;
    case "loaded":
      if (e.type === "PICK" && e.slug !== s.slug) return { kind: "swapping", from: s.slug, to: e.slug };
      if (e.type === "START") return { kind: "starting", slug: s.slug };
      return s;
    case "selecting":
      return { kind: "loaded", slug: s.slug };
    case "swapping":
      return { kind: "loaded", slug: s.to };
    case "starting":
      return { kind: "playing", slug: s.slug };
    case "ejecting":
      return initialShelf;
    case "playing":
      return s;
  }
}
