import type { CSSProperties } from "react";
import { phases as P } from "./hyperspectral-plant-monitoring.timing";
import s from "./hyperspectral-plant-monitoring.module.css";

const d = (sec: number, duration: number): CSSProperties =>
  ({
    "--d": `${sec.toFixed(3)}s`,
    "--duration": `${duration.toFixed(3)}s`,
  }) as CSSProperties;

const asset = "/projects/hyperspectral-plant-monitoring/hs-scene-lettuce.jpg";
const sourceSize = 800;
const photo = { x: 16, y: 46, width: 428, height: 428 };
const photoRight = photo.x + photo.width;
const photoBottom = photo.y + photo.height;
const sourcePixel = { x: 574, y: 382 };
const sample = {
  x: photo.x + photo.width * sourcePixel.x / sourceSize,
  y: photo.y + photo.height * sourcePixel.y / sourceSize,
};
const railY = photo.y + photo.height * 49 / sourceSize;
const lensY = railY + 22;

const carriageDuration = P.disperse.start + P.disperse.reposition - P.scan.start;
const scanEnd = 100 * P.scan.dur / carriageDuration;
const motion = `
  @keyframes hyperspectral-carriage {
    from { transform: translateX(${photo.x}px); }
    ${scanEnd}% {
      transform: translateX(${photoRight}px);
      animation-timing-function: ease-out;
    }
    to { transform: translateX(${sample.x}px); }
  }
  [data-state] .${s.carriage} {
    animation: hyperspectral-carriage var(--duration) linear var(--d) both paused;
  }
`;

const strip = { x: 172, y: 506, width: 272, height: 16 };
const tones = [s.toneLow, s.toneMid, s.toneHigh];
const bands = [0, 1, 0, 0, 1, 2, 2, 2, 2];
const sliceOffsets = [-48, -24, 0, 24, 48];
const slice = { width: 156, height: 48, depth: 36, rise: 32, pitch: 9 };

const layouts = {
  wide: {
    cube: { x: 16, y: 607, labelY: 586 },
    plot: { x: 224, y: 568, width: 220, height: 144 },
    resultY: 742,
  },
  phone: {
    cube: { x: 190, y: 571, labelY: 602 },
    plot: { x: 16, y: 664, width: 428, height: 170 },
    resultY: 867,
  },
};

function ImageCube({ x, y, labelY }: (typeof layouts)["wide"]["cube"]) {
  const { width, height, depth, rise, pitch } = slice;
  return (
    <g>
      <text x="16" y={labelY} className={`${s.label} ${s.reveal}`} style={d(P.stack.start, P.stack.label)}>
        Image cube
      </text>
      {sliceOffsets.map((offset, i) => {
        const top = y + (sliceOffsets.length - 1 - i) * pitch;
        const fromX = photo.x + photo.width * (sourcePixel.x + offset) / sourceSize;
        const fromY = sample.y + 24;
        const delay = P.stack.start + P.stack.spread * i / (sliceOffsets.length - 1);
        return (
          <g
            key={offset}
            className={s.slice}
            style={{
              ...d(delay, P.stack.slice),
              "--from-x": `${fromX - x - (width + depth) / 2}px`,
              "--from-y": `${fromY - top - rise / 2}px`,
            } as CSSProperties}
          >
            <g transform={`matrix(1 0 ${-depth / height} ${rise / height} ${x + depth} ${top})`}>
              <svg width={width} height={height} viewBox={`${sourcePixel.x + offset - 92} 208 184 416`} preserveAspectRatio="none">
                <image width={sourceSize} height={sourceSize} href={asset} />
              </svg>
              <rect width={width} height={height} className={s.sliceTint} />
            </g>
          </g>
        );
      })}
    </g>
  );
}

function Analysis({ layout }: { layout: keyof typeof layouts }) {
  const { cube, plot, resultY } = layouts[layout];
  const left = plot.x + 18;
  const right = plot.x + plot.width - 18;
  const bottom = plot.y + plot.height - 38;
  const crest = plot.y + 54;
  const low = bottom - 10;
  const edge = left + (right - left) * (200 / 450);
  const bump = left + (edge - left) * .44;
  const rise = (right - left) * .07;
  const plateau = edge + (right - edge) * .53;
  const curve = `M${left} ${low}Q${bump - 8} ${low} ${bump} ${low - 5}Q${bump + 8} ${low - 8} ${edge - rise} ${low}Q${edge + 6} ${low} ${edge + rise} ${(crest + low) / 2}T${plateau} ${crest}H${right}`;
  const leader = `M${sample.x + 7} ${sample.y}L452 ${sample.y + 32}V${crest}H${right}`;
  const ticks = [
    { x: left, label: "500", align: "start" },
    { x: edge, label: "700", align: "middle" },
    { x: right, label: "950 nm", align: "end" },
  ] as const;
  const results = [
    { x: 16, label: "Chlorophyll" },
    { x: 220, label: "Nitrogen status" },
  ];
  const [firstMark, lastMark] = results.map(({ x }) => x + 4);
  const forkY = resultY - 16;
  const resultLeader =
    `M${plot.x + plot.width / 2} ${plot.y + plot.height}V${forkY}H${firstMark}v12M${lastMark} ${forkY}v12`;
  const curveStart = P.spectrum.start + P.spectrum.marker;

  return (
    <g className={layout === "wide" ? s.wide : s.phone}>
      <ImageCube {...cube} />
      {/* The empty chart frame is there from the start, so the card never shows a void below the photo. */}
      <rect {...plot} rx="8" className={s.plot} />
      <path d={`M${left} ${crest}V${bottom}H${right}`} className={s.guide} />
      <g className={s.reveal} style={d(P.spectrum.start, P.spectrum.marker)}>
        <text x={plot.x + plot.width / 2} y={plot.y + 25} textAnchor="middle" className={s.label}>
          Typical leaf shape
        </text>
        {ticks.map(({ x, label, align }) => (
          <g key={label}>
            <path d={`M${x} ${bottom}v5`} className={s.guide} />
            <text x={x} y={bottom + 27} textAnchor={align} className={s.label}>{label}</text>
          </g>
        ))}
      </g>
      <g className={s.reveal} style={d(P.spectrum.start, P.spectrum.marker)}>
        <path d={leader} className={s.leaderCase} />
        <path d={leader} className={s.sampleLeader} />
      </g>
      <path d={curve} pathLength={1} className={`${s.curve} ${s.draw}`} style={d(curveStart, P.spectrum.curve)} />
      <path
        d={resultLeader} pathLength={1} className={`${s.resultLeader} ${s.draw}`}
        style={d(P.read.start, P.read.leader)}
      />
      <g className={`${s.result} ${s.reveal}`} style={d(P.read.start + P.read.leader, P.read.dur)}>
        {results.map(({ x, label }) => (
          <g key={label}>
            <rect x={x} y={resultY - 4} width="8" height="8" />
            <text x={x + 16} y={resultY} dominantBaseline="central">{label}</text>
          </g>
        ))}
      </g>
    </g>
  );
}

export function HyperspectralVisual() {
  const fanStart = P.disperse.start + P.disperse.reposition;
  const labelsStart = fanStart + P.disperse.fan;

  return (
    <svg viewBox="0 0 460 900" preserveAspectRatio="xMinYMin slice" aria-hidden="true" focusable="false" className={s.scene}>
      <style>{motion}</style>
      <text x="16" y="26" dominantBaseline="central" className={`${s.label} ${s.kicker}`}>PLANNED DESIGN</text>
      <image {...photo} href={asset} className={s.unscanned} />
      <image {...photo} href={asset} className={s.scanned} style={d(P.scan.start, P.scan.dur)} />
      <g className={s.carriage} transform={`translate(${sample.x} 0)`} style={d(P.scan.start, carriageDuration)}>
        <g className={s.slit} style={d(P.stack.start, P.stack.slitFade)}>
          <path d={`M0 ${lensY}V${photoBottom}`} className={s.leaderCase} />
          <path d={`M0 ${lensY}V${photoBottom}`} className={s.slitLine} />
        </g>
        <rect x="-14" y={railY - 8} width="28" height="15" rx="3" className={s.carriageMount} />
        <rect x="-10" y={railY + 6} width="20" height="16" rx="3" className={s.camera} />
        <path d={`M-4 ${railY + 15}h8`} className={s.lens} />
      </g>

      <g className={s.reveal} style={d(fanStart, P.disperse.fan)}>
        <g
          className={s.dispersion}
          style={{ ...d(fanStart, P.disperse.fan), transformOrigin: `${sample.x - strip.x}px top` }}
        >
          <path d={`M${sample.x} ${photoBottom}L${strip.x} ${strip.y}h${strip.width}Z`} className={s.fan} />
          {bands.map((tone, i) => (
            <rect
              key={i} x={strip.x + i * strip.width / bands.length} y={strip.y}
              width={strip.width / bands.length} height={strip.height} className={tones[tone]}
            />
          ))}
          <rect {...strip} className={s.stripOutline} />
        </g>
      </g>
      <g className={s.reveal} style={d(labelsStart, P.disperse.labels)}>
        <text x="16" y={strip.y + strip.height / 2} dominantBaseline="central" className={s.label}>Dispersed line</text>
        <path d={`M${strip.x} ${strip.y + strip.height}v5M${photoRight} ${strip.y + strip.height}v5`} className={s.guide} />
        <text x={strip.x} y="546" className={s.label}>500</text>
        <text x={photoRight} y="546" textAnchor="end" className={s.label}>950 nm</text>
      </g>

      <Analysis layout="wide" />
      <Analysis layout="phone" />
      <circle cx={sample.x} cy={sample.y} r="7" className={`${s.sample} ${s.reveal}`} style={d(P.spectrum.start, P.spectrum.marker)} />
    </svg>
  );
}
