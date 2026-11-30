// Plain SVG and CSS form the end frame. The player adds data-state to run the five beats.
import { useId, type CSSProperties } from "react";
import { sakaPhases as P } from "@/lib/project-visual-timings";
import {
  CELL,
  N,
  O,
  START,
  VIEW,
  cx,
  cy,
  explored,
  goalBox,
  grid,
  hatchPath,
  inflated,
  keyframes,
  routePath,
  startClearProgress,
  startHalfSize,
  surveyLanes,
  surveyPath,
  uavSamples,
  ugvSamples,
  vehicleScale,
} from "./saka-geometry";
import s from "./saka.module.css";

const d = (sec: number) => ({ "--d": `${sec.toFixed(3)}s` }) as CSSProperties;

const motion =
  keyframes("saka-uav", uavSamples) +
  keyframes("saka-ugv", ugvSamples) +
  `[data-state] .${s.uav}{animation:saka-uav var(--t-survey) linear var(--d) both paused}` +
  `[data-state] .${s.ugv}{animation:saka-ugv var(--t-drive) linear var(--d) both paused}`;

const fieldSize = N * CELL;
const bottom = O + fieldSize;
const artTop = 14;
const legendRow = 22; // the legend takes two rows: 17 px labels do not fit four keys across
const frame = { x: O, y: O, width: fieldSize, height: fieldSize };
const scanDuration = P.fuse.start - P.segment.start - P.segment.settle;
const targetTime = P.segment.start + ((goalBox.y - O) / fieldSize) * scanDuration;
const durations = Object.fromEntries(
  Object.entries({
    ...P.reveal,
    survey: P.survey.dur,
    trail: P.survey.trail,
    scan: scanDuration,
    fuse: P.fuse.dur,
    route: P.route.dur,
    drive: P.drive.dur,
  }).map(([name, seconds]) => [`--t-${name}`, `${seconds}s`]),
) as CSSProperties;

const assets = "/projects/teknofest-saka";
const rectPath = (x: number, y: number, width: number, height: number) =>
  `M${x} ${y}h${width}v${height}h${-width}z`;
const fieldPaths = grid.reduce(
  (paths, row, r) => {
    row.forEach((value, c) => {
      const x = O + c * CELL;
      const y = O + r * CELL;
      paths.cells[value] += rectPath(x, y, CELL, CELL);
      if (value === 1) paths.hatch += hatchPath(x, y, CELL);
    });
    return paths;
  },
  { cells: ["", "", ""], hatch: "" },
);
const marginRows = inflated.map((row) =>
  row.flat().map(({ x, y, width, height }) => rectPath(x, y, width, height)).join(""),
);
const gridLines = Array.from({ length: N + 1 }, (_, i) => {
  const p = O + i * CELL;
  return `M${p} ${O}V${bottom}M${O} ${p}H${bottom}`;
}).join("");
const end = ugvSamples.at(-1)!;

export function SakaVisual() {
  const surveyClipId = `saka-survey-${useId()}`;

  return (
    <svg
      viewBox={`0 ${artTop} ${VIEW} ${VIEW - artTop + legendRow}`}
      aria-hidden="true"
      focusable="false"
      className={s.scene}
      style={durations}
    >
      <style>{motion}</style>
      <defs>
        <clipPath id={surveyClipId}>
          {surveyLanes.map(({ y, reverse, start, span }) => (
            <rect
              key={y}
              x={O}
              y={y}
              width={fieldSize}
              height={fieldSize / surveyLanes.length}
              className={s.surveyLane}
              style={{
                ...d(P.survey.start + start * P.survey.dur),
                "--t-lane": `${span * P.survey.dur}s`,
                transformOrigin: reverse ? "right" : "left",
              } as CSSProperties}
            />
          ))}
        </clipPath>
      </defs>
      <g className={s.legend}>
        <g className={s.legendItem} style={d(P.segment.start)}>
          <rect x={O} y="17" width={CELL} height={CELL} rx="2" className={s.freeKey} />
          <rect x={O} y="17" width={CELL} height={CELL} rx="2" className={s.swatchOutline} />
          <text x={O + 24} y="25" dominantBaseline="central">Passable</text>
        </g>
        <g className={s.legendItem} style={d(P.segment.start)}>
          <rect x="167" y="17" width={CELL} height={CELL} rx="2" className={s.blocked} />
          <path d={hatchPath(167, 17, CELL)} className={`${s.hatch} ${s.hatchKey}`} />
          <rect x="167" y="17" width={CELL} height={CELL} rx="2" className={s.swatchOutline} />
          <text x="191" y="25" dominantBaseline="central">Blocked</text>
        </g>
        <g className={s.legendItem} style={d(P.inflate.start)}>
          <rect x="295" y="17" width={CELL} height={CELL} rx="2" className={s.margin} />
          <rect x="295" y="17" width={CELL} height={CELL} rx="2" className={s.swatchOutline} />
          <text x="319" y="25" dominantBaseline="central">Margin</text>
        </g>
        <g className={s.legendItem} style={d(P.route.start)}>
          <path d="M34 47h8" className={s.routeKey} />
          <rect x={O} y="39" width={CELL} height={CELL} rx="2" className={s.swatchOutline} />
          <text x={O + 24} y="47" dominantBaseline="central">Route</text>
        </g>
        <g className={s.legendItem} style={d(targetTime)}>
          <rect x="133" y="39" width={CELL} height={CELL} rx="2" className={s.targetBox} />
          <text x="157" y="47" dominantBaseline="central">Helipad</text>
        </g>
      </g>
      <svg
        x={O}
        y={O + 18 + legendRow}
        width={fieldSize}
        height={fieldSize}
        viewBox={`${O} ${O} ${fieldSize} ${fieldSize}`}
        className={s.field}
      >
        <rect {...frame} className={s.ground} />
        <g className={s.frames} style={d(P.fuse.start)}>
          <image {...frame} href={`${assets}/saka-scene-frame.jpg`} className={s.unscanned} />
          <g clipPath={`url("#${surveyClipId}")`}>
            <image {...frame} href={`${assets}/saka-scene-frame.jpg`} />
          </g>
          <g className={s.maskMix} style={d(P.fuse.start)}>
            <image
              {...frame}
              href={`${assets}/saka-scene-segmented.jpg`}
              className={s.mask}
              style={d(P.segment.start)}
            />
          </g>
        </g>
        <path
          d={`M${O} ${bottom}H${bottom}`}
          className={s.scanLine}
          style={d(P.segment.start)}
        />

        <g className={s.fusion} style={d(P.fuse.start)}>
          <path d={fieldPaths.cells[0]} className={s.free} />
          <path d={fieldPaths.cells[1]} className={s.blocked} />
          <path d={fieldPaths.cells[2]} className={s.outside} />
          <path d={fieldPaths.hatch} className={s.hatch} />
          {marginRows.map((path, r) => path && (
            <path
              key={r}
              d={path}
              className={`${s.margin} ${s.marginRow}`}
              style={d(P.inflate.start + (r / N) * P.inflate.spread)}
            />
          ))}
          <path d={gridLines} className={s.grid} />
        </g>

        {explored.map(({ c, r }, i) => (
          <rect
            key={i}
            x={O + c * CELL + 3}
            y={O + r * CELL + 3}
            width={CELL - 6}
            height={CELL - 6}
            rx={2}
            className={s.explored}
            style={d(P.explore.start + (i / explored.length) * P.explore.dur)}
          />
        ))}
        <path d={routePath} pathLength={1} className={s.routeCase} style={d(P.route.start)} />
        <path d={routePath} pathLength={1} className={s.route} style={d(P.route.start)} />

        <rect
          x={cx(START.c) - startHalfSize}
          y={cy(START.r) - startHalfSize}
          width={startHalfSize * 2}
          height={startHalfSize * 2}
          rx={4}
          className={s.startBox}
          style={d(P.drive.start + startClearProgress * P.drive.dur)}
        />
        <g className={s.target} style={d(targetTime)}>
          <rect
            x={goalBox.x - goalBox.halfSize}
            y={goalBox.y - goalBox.halfSize}
            width={goalBox.halfSize * 2}
            height={goalBox.halfSize * 2}
            rx={3}
            className={s.targetBox}
          />
          <text
            x={goalBox.x + goalBox.halfSize + 7}
            y={goalBox.y}
            dominantBaseline="central"
            className={s.targetLabel}
          >
            H
          </text>
        </g>

        <path d={surveyPath} pathLength={1} className={s.trail} style={d(P.survey.start)} />
        <g
          className={s.ugv}
          transform={`translate(${end.x} ${end.y}) rotate(${end.a})`}
          style={d(P.drive.start)}
        >
          <g transform={`scale(${vehicleScale})`}>
            <rect x={-9} y={-7} width={18} height={14} rx={3} className={s.ugvBody} />
            <rect x={-7} y={-9} width={5} height={3} rx={1} className={s.wheel} />
            <rect x={2} y={-9} width={5} height={3} rx={1} className={s.wheel} />
            <rect x={-7} y={6} width={5} height={3} rx={1} className={s.wheel} />
            <rect x={2} y={6} width={5} height={3} rx={1} className={s.wheel} />
            <circle cx={6} r={2.2} className={s.lamp} />
          </g>
        </g>
        <g className={s.uav} style={d(P.survey.start)}>
          <path
            d="M15 0 5 -2 3 -16 -1 -16 -3 -2 -11 -1.6 -13 -7 -16 -7 -15 0 -16 7 -13 7 -11 1.6 -3 2 -1 16 3 16 5 2Z"
            className={s.uavBody}
            style={d(P.survey.start)}
          />
        </g>
      </svg>
    </svg>
  );
}
