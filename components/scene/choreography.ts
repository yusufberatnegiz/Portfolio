import { gsap } from "gsap";
import { timings, total, type Beat } from "@/lib/timings";
import { sfx, type SfxName } from "@/lib/audio";
import type { ShelfState } from "@/lib/shelf-machine";
import { applyVeils, poseFor, rig, type Layout } from "./rig";

export type ChoreoCtx = {
  L: Layout;
  reduced: boolean;
  repeat: boolean;
  /** Eject triggered by browser Back: starts from the TV filling the view. */
  fromPage: boolean;
  invalidate: () => void;
};

const sec = (ms: number) => ms / 1000;
const dur = ([a, b]: Beat) => sec(b - a);

function timeline(ctx: ChoreoCtx) {
  return gsap.timeline({
    onUpdate: () => {
      applyVeils();
      ctx.invalidate();
    },
  });
}

function sound(tl: gsap.core.Timeline, name: SfxName, atMs: number) {
  tl.call(() => sfx.play(name), [], sec(atMs));
}

/** Reduced motion: a cut hidden by a 200 ms crossfade through the stage colour. */
function cut(next: ShelfState, ctx: ChoreoCtx, name: SfxName) {
  const half = sec(timings.reducedCrossfade) / 2;
  const tl = timeline(ctx);
  tl.to(rig, { veil: 1, duration: half, ease: "none" });
  tl.call(() => poseFor(next, ctx.L));
  sound(tl, name, timings.reducedCrossfade / 2);
  tl.to(rig, { veil: 0, duration: half, ease: "none" });
  return tl;
}

function trayCloseShake(tl: gsap.core.Timeline, atMs: number, ctx: ChoreoCtx) {
  // Tray close → 2 px shake (full motion only) + display flash (always).
  if (!ctx.reduced) tl.to(rig, { shake: 0.012, duration: 0.04, yoyo: true, repeat: 1 }, sec(atMs));
  tl.fromTo(rig, { flash: 1 }, { flash: 0, duration: 0.35, immediateRender: false }, sec(atMs));
}

function select(slug: string, ctx: ChoreoCtx, from = 0, b = ctx.repeat ? timings.select.repeat : timings.select.first) {
  const tl = timeline(ctx);
  const at = (beat: Beat) => sec(beat[0] + from);
  tl.to(rig.cases[slug], { pull: 1, duration: dur(b.pull), ease: "power2.out" }, at(b.pull));
  tl.to(rig.cam, { ...ctx.L.atPlayer, duration: dur(b.camera), ease: "power2.inOut" }, at(b.camera));
  tl.to(rig.tray, { out: 1, duration: dur(b.trayOpen), ease: "power1.inOut" }, at(b.trayOpen));
  tl.to(rig.discs[slug], { t: 1, duration: dur(b.discToTray), ease: "power2.inOut" }, at(b.discToTray));
  tl.to(rig.tray, { out: 0, duration: dur(b.trayClose), ease: "power2.in" }, at(b.trayClose));
  tl.to(rig.cases[slug], { lay: 1, duration: dur(b.lay), ease: "power2.inOut" }, at(b.lay));
  sound(tl, "pull", b.pull[0] + from);
  sound(tl, "trayOpen", b.trayOpen[0] + from);
  sound(tl, "seat", b.discToTray[1] + from);
  sound(tl, "trayClose", b.trayClose[1] + from);
  trayCloseShake(tl, b.trayClose[1] + from, ctx);
  tl.to(rig, { pulse: 1, duration: 0.18, yoyo: true, repeat: 1 }, sec(b.trayClose[1] + from) + 0.1); // Start pulses once
  return tl;
}

function ejectInto(tl: gsap.core.Timeline, slug: string, b = timings.eject, by = 0, closeTray = true) {
  tl.to(rig.cases[slug], { lay: 0, duration: dur(b.layBack), ease: "power2.inOut" }, Math.max(0, sec(b.layBack[0] + by)));
  tl.to(rig.tray, { out: 1, duration: dur(b.trayOpen), ease: "power1.inOut" }, sec(b.trayOpen[0] + by));
  tl.to(rig.discs[slug], { t: 0, spin: 0, duration: dur(b.discHome), ease: "power2.inOut" }, sec(b.discHome[0] + by));
  tl.to(rig.cases[slug], { pull: 0, duration: dur(b.discHome) / 2, ease: "power2.in" }, sec(b.discHome[1] + by) - dur(b.discHome) / 2);
  if (closeTray) tl.to(rig.tray, { out: 0, duration: dur(b.trayOpen), ease: "power2.in" }, sec(b.discHome[1] + by) - dur(b.trayOpen));
  sound(tl, "eject", b.trayOpen[0] + by);
}

function eject(slug: string, ctx: ChoreoCtx) {
  const tl = timeline(ctx);
  const b = timings.eject;
  tl.to(rig, { glow: 0, duration: dur(b.trayOpen) }, 0);
  tl.to(rig.cam, { ...ctx.L.overview, duration: dur(b.camera), ease: ctx.fromPage ? "power2.out" : "power2.inOut" }, sec(b.camera[0]));
  tl.to(rig.tv, { on: 0, duration: dur(b.tvOff), ease: "none" }, sec(b.tvOff[0]));
  ejectInto(tl, slug);
  return tl;
}

/** Swap: old disc goes home, new one goes in, one flow ≤ swapMax. Built from the eject + repeat-select beats. */
function swap(from: string, to: string, ctx: ChoreoCtx) {
  const tl = timeline(ctx);
  const e = timings.eject;
  const by = -e.trayOpen[0]; // start at the tray opening
  ejectInto(tl, from, e, by, false); // tray stays open for the new disc
  const s = timings.select.repeat;
  const offset = e.discHome[1] + by - s.discToTray[0]; // new disc leaves the case as the old one lands
  tl.add(select(to, ctx, offset, s), 0);
  if (offset + total(s) > timings.swapMax) console.warn("swap exceeds timings.swapMax");
  return tl;
}

function start(slug: string, ctx: ChoreoCtx) {
  const tl = timeline(ctx);
  const b = ctx.repeat ? timings.start.repeat : timings.start.first;
  sound(tl, "startClick", b.press[0]);
  tl.to(rig, { press: 1, duration: dur(b.press) / 2, yoyo: true, repeat: 1 }, sec(b.press[0]));
  if (ctx.reduced) {
    // No spin, no zoom: a cut through the stage colour to the TV filling the view.
    const half = sec(timings.reducedCrossfade) / 2;
    tl.to(rig, { veil: 1, duration: half, ease: "none" }, sec(b.press[1]));
    tl.call(() => {
      Object.assign(rig.cam, ctx.L.tvCover);
      rig.tv.on = 1;
    });
    tl.to(rig, { veil: 0, duration: half, ease: "none" });
    return tl;
  }
  sound(tl, "spinUp", b.spinUp[0]);
  tl.to(rig.discs[slug], { spin: 1, duration: dur(b.spinUp), ease: "power2.in" }, sec(b.spinUp[0]));
  tl.to(rig, { glow: 1, duration: dur(b.spinUp) }, sec(b.spinUp[0]));
  tl.to(rig.tv, { on: 1, duration: dur(b.tvOn), ease: "none" }, sec(b.tvOn[0]));
  tl.to(rig.cam, { ...ctx.L.tvCover, duration: dur(b.zoom), ease: "power2.inOut" }, sec(b.zoom[0]));
  return tl;
}

/** Timeline for a shelf transition, or null when the new state needs no animation. */
export function choreograph(next: ShelfState, ctx: ChoreoCtx): gsap.core.Timeline | null {
  if (next.kind === "selecting") return ctx.reduced ? cut(next, ctx, "trayClose") : select(next.slug, ctx);
  if (next.kind === "swapping") return ctx.reduced ? cut(next, ctx, "trayClose") : swap(next.from, next.to, ctx);
  if (next.kind === "starting") return start(next.slug, ctx);
  if (next.kind === "ejecting") {
    if (!ctx.reduced) return eject(next.slug, ctx);
    return cut(next, ctx, "eject");
  }
  return null;
}
