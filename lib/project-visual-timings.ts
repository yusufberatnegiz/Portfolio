/** Case-study scenes on /projects/*. Seconds from the start of a run.
 *  Each beat is one step caption; scenes read their keyframe delays from here, never from hand-typed numbers. */
/** All scenes play at this rate, so each step's sentence can be read while its beat is on screen (1 = authored speed). */
export const sceneSpeed = 0.62;

export type SceneBeat = { label: string; detail: string; at: number };
export type SceneTiming = { total: number; beats: SceneBeat[] };

const segmentAt = 1.1;

export const sceneTimings = {
  "teknofest-saka": {
    total: 8.4,
    beats: [
      { label: "Survey", detail: "The drone flies lanes over the 50 by 50 m field and keeps keyframes.", at: 0 },
      { label: "Segment", detail: "SegFormer‑B0 splits passable from blocked ground. YOLOv8n finds the helipad.", at: segmentAt },
      { label: "Fuse", detail: "Views merge into a grid; obstacles grow by the vehicle's footprint.", at: 3.6 },
      { label: "Plan", detail: "A* searches the free cells. A route that is not continuous is never released.", at: 4.6 },
      { label: "Drive", detail: "The ground vehicle follows the route onto the helipad.", at: 6.6 },
    ],
  },
} satisfies Record<string, SceneTiming>;

/** S.A.K.A scene phases (seconds). */
export const sakaPhases = {
  survey: { start: 0.2, dur: 2.6, trail: 3.4 },
  segment: { start: segmentAt, settle: 0.15 },
  fuse: { start: 3.6, dur: 0.6 },
  inflate: { start: 4.0, spread: 0.3 },
  explore: { start: 4.6, dur: 1.3 },
  route: { start: 5.9, dur: 0.7 },
  drive: { start: 6.6, dur: 1.6 },
  /** Durations of the per-element reveals. */
  reveal: { inflate: 0.5, probe: 0.6, target: 0.5, legend: 0.24, startBox: 0.28 },
};
