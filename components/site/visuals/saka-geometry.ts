// S.A.K.A scene geometry, computed once from the mask of Unity sample frame 958.
import field from "./saka-field.json";

export const N = 25; // cells per side
export const CELL = 16; // user units per cell
export const O = 30; // field origin in the 460 x 460 viewBox
export const VIEW = 460;

export const { grid, start: START, goal: GOAL } = field;
export const startHalfSize = 10;
export const goalBox = { x: O + 230, y: O + 365, halfSize: 16 };
export const vehicleScale = 0.5;
export const clearance = 7;

/** Cell centre in viewBox units. */
export const cx = (c: number) => O + c * CELL + CELL / 2;
export const cy = (r: number) => O + r * CELL + CELL / 2;

/** Expand blocked and outside cells by the vehicle's footprint and some clearance.
 *  Full-cell inflation closes the real passage, so keep the expanded area within each free cell. */
function inflate() {
  return grid.map((row, r) =>
    row.map((v, c) => {
      const margins: { x: number; y: number; width: number; height: number }[] = [];
      if (v !== 0) return margins;
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) {
          if (grid[r + dr]?.[c + dc] === 0) continue;
          margins.push({
            x: O + c * CELL + (dc > 0 ? CELL - clearance : 0),
            y: O + r * CELL + (dr > 0 ? CELL - clearance : 0),
            width: dc === 0 ? CELL : clearance,
            height: dr === 0 ? CELL : clearance,
          });
        }
      return margins;
    }),
  );
}

export const inflated = inflate();

export function isClear(x: number, y: number) {
  const c = Math.floor((x - O) / CELL);
  const r = Math.floor((y - O) / CELL);
  return grid[r]?.[c] === 0 && !inflated[r][c].some((m) =>
    x >= m.x && x <= m.x + m.width && y >= m.y && y <= m.y + m.height,
  );
}

/** 8-connected A* with an octile heuristic and no corner cutting. Returns the closed-set order and the path. */
function astar(goal: typeof GOAL) {
  const key = (c: number, r: number) => r * N + c;
  // Centre-to-centre moves with no corner cutting stay at least half a cell from obstacles.
  const free = (c: number, r: number) => isClear(cx(c), cy(r));
  const h = (c: number, r: number) => {
    const dx = Math.abs(c - goal.c);
    const dy = Math.abs(r - goal.r);
    return dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy);
  };
  const gS = new Map<number, number>([[key(START.c, START.r), 0]]);
  const from = new Map<number, number>();
  const open = new Set<number>([key(START.c, START.r)]);
  const closed: number[] = [];
  const seen = new Set<number>();
  while (open.size) {
    let best = -1;
    let bestF = Infinity;
    for (const k of open) {
      const f = gS.get(k)! + h(k % N, Math.floor(k / N));
      if (f < bestF - 1e-9) [best, bestF] = [k, f];
    }
    open.delete(best);
    if (seen.has(best)) continue;
    seen.add(best);
    closed.push(best);
    const bc = best % N;
    const br = Math.floor(best / N);
    if (bc === goal.c && br === goal.r) break;
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const c = bc + dc;
        const r = br + dr;
        if (c < 0 || r < 0 || c >= N || r >= N || !free(c, r)) continue;
        if (dr && dc && (!free(bc + dc, br) || !free(bc, br + dr))) continue;
        const k = key(c, r);
        const cost = gS.get(best)! + (dr && dc ? Math.SQRT2 : 1);
        if (cost < (gS.get(k) ?? Infinity)) {
          gS.set(k, cost);
          from.set(k, best);
          open.add(k);
        }
      }
  }
  const path: { c: number; r: number }[] = [];
  let k: number | undefined = key(goal.c, goal.r);
  if (!seen.has(k)) return { closed, path };
  while (k !== undefined) {
    path.unshift({ c: k % N, r: Math.floor(k / N) });
    k = from.get(k);
  }
  return { closed, path };
}

const { closed } = astar(GOAL);
export const explored = closed.map((k) => ({
  c: k % N,
  r: Math.floor(k / N),
}));

/** The cell and its legend swatch use the same three diagonal strokes. */
export function hatchPath(x: number, y: number, size: number) {
  const half = size / 2;
  return `M${x} ${y + size}l${size} ${-size}M${x} ${y + half}l${half} ${-half}M${x + half} ${y + size}l${half} ${-half}`;
}

// --- Motion paths, sampled at constant speed into keyframes ---

type Pt = { x: number; y: number; a: number; progress: number };

function polySamples(points: { x: number; y: number }[], n: number, keepCorners = false): Pt[] {
  let total = 0;
  const seg = points
    .slice(1)
    .map((b, i) => {
      const a = points[i];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const start = total;
      total += len;
      return { a, b, len, start, end: total };
    });
  const distances = Array.from({ length: n + 1 }, (_, i) => (i / n) * total);
  if (keepCorners) {
    // Include every corner so interpolation between samples follows the planned cells.
    distances.push(...seg.slice(0, -1).map((s) => s.end));
    distances.sort((a, b) => a - b);
  }
  return distances.map((distance) => {
    const s = seg.find((s) => distance <= s.end)!;
    const t = (distance - s.start) / s.len;
    return {
      x: s.a.x + (s.b.x - s.a.x) * t,
      y: s.a.y + (s.b.y - s.a.y) * t,
      a: (Math.atan2(s.b.y - s.a.y, s.b.x - s.a.x) * 180) / Math.PI,
      progress: distance / total,
    };
  });
}

/** The survey: four lanes with turns outside the field (lawnmower pattern). */
const lanes = [80, 180, 280, 380];
export const surveyPath =
  "M 20 80 L 410 80 A 50 50 0 0 1 410 180 L 50 180 A 50 50 0 0 0 50 280 L 410 280 A 50 50 0 0 1 410 380 L 20 380";

function surveySamples(): Pt[] {
  const pts: { x: number; y: number }[] = [];
  const arc = (x0: number, y0: number, right: boolean) => {
    for (let i = 1; i < 12; i++) {
      const t = (i / 12) * Math.PI;
      pts.push({
        x: x0 + (right ? 1 : -1) * 50 * Math.sin(t),
        y: y0 + 50 - 50 * Math.cos(t),
      });
    }
  };
  pts.push({ x: 20, y: 80 }, { x: 410, y: 80 });
  arc(410, 80, true);
  pts.push({ x: 410, y: 180 }, { x: 50, y: 180 });
  arc(50, 180, false);
  pts.push({ x: 50, y: 280 }, { x: 410, y: 280 });
  arc(410, 280, true);
  pts.push({ x: 410, y: 380 }, { x: 20, y: 380 });
  return polySamples(pts, 80);
}

export const uavSamples = surveySamples();

/** Survey coverage follows the four straight passes. The turns add no new strips. */
export const surveyLanes = (() => {
  const straights = [390, 360, 360, 390];
  const turn = 24 * 50 * Math.sin(Math.PI / 24); // 12 chords per half-circle
  const total = straights.reduce((sum, length) => sum + length, 3 * turn);
  let start = 0;
  return lanes.map((y, i) => {
    const length = straights[i];
    const entering = i === 0 ? O - 20 : 0;
    const leaving = i === lanes.length - 1 ? O - 20 : 0;
    const lane = {
      y: y - 50,
      reverse: i % 2 === 1,
      start: (start + entering) / total,
      span: (length - entering - leaving) / total,
    };
    start += length + turn;
    return lane;
  });
})();

// Use the nearest cell on the left of the detection box with room for the whole vehicle.
const vehicleRadius = Math.hypot(9, 9) * vehicleScale;
const stopDistance = 1 + vehicleRadius + 4;
const stopX = goalBox.x - goalBox.halfSize - stopDistance;
const stop = { c: Math.floor((stopX - O - CELL / 2) / CELL), r: GOAL.r };
export const { path: route } = astar(stop);
export const ugvSamples = polySamples(
  route.map((p) => ({ x: cx(p.c), y: cy(p.r) })),
  60,
  true,
);

// Allow the whole vehicle (including its wheels) to clear the start box.
const lastInsideStart = ugvSamples.findLastIndex(({ x, y }) =>
  Math.hypot(
    Math.max(0, Math.abs(x - cx(START.c)) - startHalfSize),
    Math.max(0, Math.abs(y - cy(START.r)) - startHalfSize),
  ) <= vehicleRadius,
);
export const startClearProgress = ugvSamples[lastInsideStart + 1].progress;

export const routePath = route
  .map((p, i) => `${i ? "L" : "M"} ${cx(p.c)} ${cy(p.r)}`)
  .join(" ");

export function keyframes(name: string, samples: Pt[]) {
  let heading = samples[0].a;
  return `@keyframes ${name}{${samples
    .map((p) => {
      // Take the short turn even when the angle crosses ±180°.
      heading += ((((p.a - heading + 180) % 360) + 360) % 360) - 180;
      return `${(p.progress * 100).toFixed(5)}%{transform:translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) rotate(${heading.toFixed(1)}deg)}`;
    })
    .join("")}}`;
}
