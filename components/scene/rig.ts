import type { Object3D } from "three";
import type { ShelfState } from "@/lib/shelf-machine";
import { traySlug } from "@/lib/shelf-machine";

// Real sizes (blender/export_parts.py), in world units of 10 cm: the GLB (metres) is drawn at GLB_SCALE.
export const GLB_SCALE = 10;
export const PLAYER = { w: 2.4, h: 0.74, d: 2.3 };
/** CD digipak, 13 mm card; spine faces +z, front cover +x. */
export const CASE = { thick: 0.13, h: 1.25, d: 1.42, spacing: 0.138 };
/** Two equal wall shelves: CDs on the upper one, the player on the lower one. */
export const BOARD = { w: 3.0, d: 2.5, t: 0.08 };
/** Upright at each end of a board (U shape): thickness and height above each board. */
export const UPRIGHT = { t: 0.08, h: [PLAYER.h + 0.25, CASE.h + 0.2] as const };
/** The last case leans against its neighbour (radians). */
const LEAN = 0.2;
export const DISC_R = 0.6;
export const DISC_T = 0.012;
/** Closed tray top surface under the disc centre, relative to the player origin (footprint centre on the floor). */
export const TRAY = { x: -0.38, y: 0.67, z: 0.49 };
export const TRAY_OUT = 1.28;

/** Wall TV: screen size in world units; the frame adds a bezel. Screen plane faces +z. */
export const TV = { w: 6.4, h: 3.6, bezel: 0.09, depth: 0.16 };
export const TV_ASPECT = TV.w / TV.h;

export type CamPose = { x: number; y: number; z: number; lx: number; ly: number; lz: number };
type V = { x: number; y: number; z: number };

export type Layout = {
  stacked: boolean;
  /** Top-surface centres of the lower and upper shelf boards. */
  boards: [V, V];
  player: V;
  /** Centre of the TV screen surface, and the screen size (smaller on portrait phones so the shelf can be bigger). */
  tv: V;
  tvW: number;
  tvH: number;
  /** Resting pose of a case: centre, and its lean about z. */
  caseHome: (i: number) => V & { rz: number };
  /** Disc centre on the tray at tray position `out` (0 closed, 1 open). */
  trayDisc: (out: number) => V;
  overview: CamPose;
  atPlayer: CamPose;
  /** Straight at the screen, just close enough that it covers the whole view. */
  tvCover: CamPose;
  /** Where the empty case lies on the player while its disc plays: centre, front cover up. */
  caseOnPlayer: V;
  /** CD picker: centre of the front row, case scale there, and the step between neighbours. */
  picker: V & { scale: number; step: number };
};

const FOV = 28; // narrow: the U-shelf sides do not flare
const TAN = Math.tan(((FOV / 2) * Math.PI) / 180);

function fit(w: number, h: number, aspect: number, margin: number): number {
  return Math.max(h / (2 * TAN), w / (2 * TAN * aspect)) * margin;
}

export const CAMERA_FOV = FOV;

/** Desktop and landscape: TV left, the two shelves on the right. Portrait phones: TV on top, the shelves below. */
export function makeLayout(aspect: number, n: number): Layout {
  const stacked = aspect < 0.8;
  // Wall plane: the TV hangs on it; the shelves stand out from it.
  const wallZ = -BOARD.d / 2;
  const upperY = PLAYER.h + 0.6;
  const tvW = stacked ? TV.w * 0.55 : TV.w;
  const tvH = tvW / TV_ASPECT;
  const colX = stacked ? 0 : tvW / 2 + 0.7 + BOARD.w / 2;
  const boards: [V, V] = [
    { x: colX, y: 0, z: 0 },
    { x: colX, y: upperY, z: 0 },
  ];
  const player: V = { x: colX, y: 0, z: 0 };
  const colTop = upperY + UPRIGHT.h[1];
  const tv: V = stacked
    ? { x: 0, y: colTop + 0.25 + TV.bezel + tvH / 2, z: wallZ }
    : { x: 0, y: colTop / 2, z: wallZ };
  const caseZ = BOARD.d / 2 - CASE.d / 2 - 0.12;
  // Cases stand packed against the left upright; the last one leans on its neighbour (pivot: its bottom-left edge).
  const firstX = colX - BOARD.w / 2 + UPRIGHT.t + 0.01 + CASE.thick / 2;
  const caseHome = (i: number): V & { rz: number } => {
    if (i < n - 1 || n < 3) return { x: firstX + i * CASE.spacing, y: upperY + CASE.h / 2, z: caseZ, rz: 0 };
    const xr = firstX + (i - 1) * CASE.spacing + CASE.thick / 2; // neighbour's right face
    const xb = xr + CASE.h * Math.sin(LEAN);
    return {
      x: xb + (CASE.thick / 2) * Math.cos(LEAN) - (CASE.h / 2) * Math.sin(LEAN),
      y: upperY + (CASE.thick / 2) * Math.sin(LEAN) + (CASE.h / 2) * Math.cos(LEAN),
      z: caseZ,
      rz: LEAN,
    };
  };
  const trayDisc = (out: number): V => ({
    x: player.x + TRAY.x,
    y: player.y + TRAY.y + DISC_T / 2,
    z: player.z + TRAY.z + out * TRAY_OUT,
  });

  const fw = tvW / 2 + TV.bezel;
  const left = Math.min(tv.x - fw, colX - BOARD.w / 2) - (stacked ? 0 : 0.1);
  // + a margin: the uprights' front edges stand out toward the camera and project wider than the board.
  const right = Math.max(tv.x + fw, colX + BOARD.w / 2 + (stacked ? 0 : 0.95));
  const bottom = Math.min(tv.y - tvH / 2 - TV.bezel, -BOARD.t) - 0.1;
  const top = Math.max(tv.y + tvH / 2 + TV.bezel, colTop) + 0.1;
  const cx = (left + right) / 2;
  const cy = (bottom + top) / 2;
  const dist = fit(right - left, top - bottom, aspect, stacked ? 1.08 : 1.06);
  // Nearly level with the TV centre, so the screen reads square (no accidental keystone).
  // The header and the Shelf/List toggle take the top of the view: aim higher so the scene sits lower and the
  // desktop stack (role line, scene, controls) fills the fold without a dead band under the shelves.
  const lift = 2 * dist * TAN * (stacked ? 0.055 : 0.07);
  // One room, one camera (desktop): standing a little left of centre and turned toward the scene, so the TV and
  // the shelves share one perspective instead of a frontal TV beside a shelf seen from the side.
  const yaw = stacked ? 0 : dist * 0.13;
  const overview: CamPose = { x: cx - yaw, y: cy + lift + dist * 0.04, z: dist, lx: cx, ly: cy + lift, lz: 0 };

  // The camera holds still when a CD loads: attention moves with light and the Play button instead.
  const atPlayer: CamPose = { ...overview };

  // Cover: the view's height <= screen height and its width <= screen width.
  const d = Math.min(tvH / (2 * TAN), tvW / (2 * TAN * aspect)) * 0.9995;
  const tvCover: CamPose = { x: tv.x, y: tv.y, z: tv.z + d, lx: tv.x, ly: tv.y, lz: tv.z };

  // Picker row (phones) in front of everything: the centred front cover takes ~60% of the view width,
  // its neighbours peek in at the edges.
  const pz = BOARD.d / 2 + 1.5;
  const viewH = 2 * (dist - pz) * TAN;
  const scale = Math.min((0.5 * viewH) / CASE.h, (0.72 * viewH * aspect) / CASE.d);
  const picker = { x: cx, y: cy + viewH * 0.16, z: pz, scale, step: CASE.d * scale * 1.12 };

  // Right part of the player's top, over the vents: the tray window stays mostly visible.
  const caseOnPlayer: V = { x: colX + 0.42, y: PLAYER.h + CASE.thick / 2 + 0.01, z: 0.05 };
  return { stacked, boards, player, tv, tvW, tvH, caseOnPlayer, caseHome, trayDisc, overview, atPlayer, tvCover, picker };
}

// Mutable animation state shared by the GSAP timelines (writers) and the meshes' useFrame (readers).
// Module scope keeps it out of React's render cycle; there is one scene per page.
/** pull: nudged out of the shelf; lay: 0 on the shelf, 1 lying on the player; hover: highlight; pick: phone picker row. */
export type CaseState = { pull: number; lay: number; hover: number; pick: number };
export type DiscState = { t: number; spin: number; angle: number };

export const rig = {
  cam: { x: 0, y: 1, z: 8, lx: 0, ly: 0.5, lz: 0 } as CamPose,
  shake: 0,
  cases: {} as Record<string, CaseState>,
  discs: {} as Record<string, DiscState>,
  tray: { out: 0 },
  press: 0,
  glow: 0,
  flash: 0,
  pulse: 0,
  /** 1 while a CD waits in the player: the PLAY key glows. */
  ready: 0,
  /** TV screen: 0 dark, 1 showing the project page. */
  tv: { on: 0 },
  /** TV dirt, 0 clean to 1 (builds up over time: easter egg 1, not wired yet). */
  dirt: 0,
  /** CD picker: `index` is the (animated) centred CD; `open` fades the backdrop. */
  picker: { index: 0, open: 0 },
  veil: 0,
  /** 3D objects and the HTML buttons laid over them, keyed "cd:<slug>" (shelf), "shelf" and "pick:<slug>" (phone picker), "start", "eject". */
  anchors: {} as Record<string, Object3D | null>,
  buttons: {} as Record<string, HTMLElement | null>,
  /** Hover/focus labels per CD slug (desktop); OverlaySync places the one that isn't hidden. */
  labels: {} as Record<string, HTMLElement | null>,
  /** The page preview laid over the TV screen. */
  previewEl: null as HTMLElement | null,
  veilEl: null as HTMLElement | null,
  /** Colour the TV throws on the room (the logo's, or the project band's while the page is on). */
  tvTint: "#eaad5e",
  /** The playing project's band colour: the screen's light on the room while the page is on. */
  pageTint: "#eaad5e",
  /** Desktop: the role line + Shelf/List block, placed just above the TV by OverlaySync. */
  topBlockEl: null as HTMLElement | null,
  /** Desktop: the Play / Eject row, placed under the TV by OverlaySync. */
  playRowEl: null as HTMLElement | null,
  /** Desktop: the idle "Pick one" cue, placed over the CD row by OverlaySync. */
  cueEl: null as HTMLElement | null,
  /** Pointer over the booklet: it lifts a little off the upright. */
  bookletHover: 0,
  /** TV glass click / hover (Play while a CD is loaded); set by the Stage. */
  onTvClick: () => {},
  tvHover: ((on: boolean) => void on) as (on: boolean) => void,
  /** R3F invalidate (demand frameloop); set when the canvas is created. */
  invalidate: () => {},
};

export function ensureSlugs(slugs: string[]) {
  for (const s of slugs) {
    rig.cases[s] ??= { pull: 0, lay: 0, hover: 0, pick: 0 };
    rig.discs[s] ??= { t: 0, spin: 0, angle: 0 };
  }
}

export function applyVeils() {
  if (rig.previewEl) {
    rig.previewEl.style.opacity = String(rig.tv.on);
    rig.previewEl.style.visibility = rig.tv.on > 0 ? "visible" : "hidden";
  }
  if (rig.veilEl) rig.veilEl.style.opacity = String(rig.veil);
}

/** The resting pose a state ends in: jump-to-end on interrupt, reduced-motion cuts and remounts. */
export function poseFor(s: ShelfState, L: Layout) {
  const inTray = s.kind === "ejecting" || s.kind === "idle" || s.kind === "fallback" ? undefined : traySlug(s);
  const playing = s.kind === "starting" || s.kind === "playing";
  for (const slug of Object.keys(rig.cases)) {
    const here = slug === inTray;
    rig.cases[slug].pull = here ? 1 : 0;
    rig.cases[slug].lay = here ? 1 : 0;
    rig.discs[slug].t = here ? 1 : 0;
    rig.discs[slug].spin = here && playing ? 1 : 0;
  }
  rig.tray.out = 0;
  rig.press = 0;
  rig.glow = playing ? 1 : 0;
  rig.tv.on = playing ? 1 : 0;
  rig.veil = 0;
  rig.shake = 0;
  Object.assign(rig.cam, inTray ? (playing ? L.tvCover : L.atPlayer) : L.overview);
  applyVeils();
}
