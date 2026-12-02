import { useId, type CSSProperties } from "react";
import { phases as P, timing } from "./accountie.timing";
import s from "./accountie.module.css";

type Crop = { x: number; y: number; width: number };
type Rect = Crop & { height: number };
type Shot = {
  label: string;
  target: Rect;
  phoneTargetWidth?: number;
  wide: Crop;
  phone: Crop;
};

const frame = { x: 0, y: 0, width: 742, height: 468 };
// The Chrome extension panel (420x704) stands right of the web app at the app's height; the last shot pans to it.
const extension = { x: 760, y: 0, width: 279, height: 468 };
const worldWidth = extension.x + extension.width;
// Continue the background beyond the bottom edge to clear the caption, and across the extension.
const shadeFrame = { ...frame, width: worldWidth, height: 560 };
const viewportWidth = 400;
const aspect = { wide: 4 / 3, phone: 1 };
const shots: Shot[] = [
  {
    label: "Receipt photo in",
    target: { x: 589, y: 51, width: 55, height: 34 },
    wide: { x: 585, y: 34, width: 156 },
    phone: { x: 588, y: 2, width: 156 }, // starts past the neighbouring control
  },
  {
    label: "Unreadable fields left blank",
    target: { x: 298, y: 249, width: 179, height: 31 },
    phoneTargetWidth: 172,
    wide: { x: 291, y: 192, width: 199 },
    phone: { x: 293, y: 192, width: 185 },
  },
  {
    label: "Account codes from the rule table",
    target: { x: 499, y: 350, width: 222, height: 115 },
    phoneTargetWidth: 158,
    wide: { x: 493, y: 303, width: 248 },
    phone: { x: 494, y: 327, width: 174 },
  },
  {
    label: "Checked, then approved",
    target: { x: 296, y: 92, width: 282, height: 58 },
    phoneTargetWidth: 209,
    wide: { x: 278, y: 80, width: 304 },
    phone: { x: 285, y: 86, width: 225 },
  },
  {
    label: "Into Luca via the extension",
    target: { x: 773, y: 43, width: 253, height: 137 }, // the approved receipts, marked as written to Luca
    wide: { x: 735, y: 0, width: 330 },
    phone: { x: 750, y: 0, width: 300 },
  },
];

const { total, beats } = timing;
const finalIndex = shots.length - 1;

const d = (start: number, exit?: number) => ({
  "--d": `${start.toFixed(3)}s`,
  ...(exit === undefined ? {} : { "--exit": `${exit.toFixed(3)}s` }),
}) as CSSProperties;

function cameraPose({ x, y, width }: Crop) {
  const scale = viewportWidth / width;
  return `translate(${-x * scale}px, ${-y * scale}px) scale(${scale})`;
}

function targetFor(shot: Shot, layout: keyof typeof aspect) {
  return { ...shot.target, width: layout === "phone" ? shot.phoneTargetWidth ?? shot.target.width : shot.target.width };
}

// Both targets fit when the spotlight hands off, even when their close-ups are far apart.
function handoff(from: Rect, to: Rect, ratio: number): Crop {
  const margin = 8;
  const left = Math.min(from.x, to.x) - margin;
  const right = Math.max(from.x + from.width, to.x + to.width) + margin;
  const top = Math.min(from.y, to.y) - margin;
  const bottom = Math.max(from.y + from.height, to.y + to.height) + margin;
  const areaAboveCaption = 0.85;
  const minimumWidth = (bottom - top) * ratio / areaAboveCaption;
  // Use the screenshot's column gutters as the left edge of the wider views.
  const x = [284, 148, 131].find((edge) => edge <= left && edge + minimumWidth <= worldWidth) ?? 0;
  const width = Math.max(right - x, minimumWidth);
  const height = width / ratio;
  return {
    x,
    y: Math.max(0, bottom - height * areaAboveCaption, Math.min(top, frame.height - height)),
    width,
  };
}

const frameAt = (time: number, crop: Crop) =>
  `${((time / total) * 100).toFixed(4)}% { transform: ${cameraPose(crop)}; }`;

function cameraFrames(layout: keyof typeof aspect) {
  const travel = beats.slice(1).flatMap(({ at }, index) => {
    const from = shots[index];
    const to = shots[index + 1];
    const middle = handoff(targetFor(from, layout), targetFor(to, layout), aspect[layout]);
    const switchAt = at + P.captionSwitch;
    return [
      frameAt(at, from[layout]),
      frameAt(switchAt - P.focusFade / 2, middle),
      frameAt(switchAt + P.focusFade / 2, middle),
      frameAt(at + P.move, to[layout]),
    ];
  });
  return `@keyframes accountie-camera-${layout} {
    ${frameAt(0, shots[0][layout])}
    ${travel.join("\n")}
    ${frameAt(total, shots[finalIndex][layout])}
  }`;
}

const cameraMotion = `${cameraFrames("wide")}\n${cameraFrames("phone")}`;

export function AccountieVisual() {
  const maskId = `accountie-spotlight-${useId()}`;
  const captionAt = (index: number) => beats[index].at + P.captionSwitch;
  const fadeAt = (index: number) => captionAt(index) - P.focusFade / 2;
  const spotlight = (shot: Shot, index: number) => {
    const isExport = index === finalIndex;
    return {
      className: `${s.focus}${isExport ? "" : ` ${s.transient}`}`,
      opacity: isExport ? 1 : 0,
      style: {
        ...d(index === 0 ? -P.focusFade : fadeAt(index), isExport ? undefined : fadeAt(index + 1)),
        "--wide-spot-width": `${shot.target.width}px`,
        "--phone-spot-width": `${shot.phoneTargetWidth ?? shot.target.width}px`,
      } as CSSProperties,
    };
  };
  return (
    <div className={s.scene} aria-hidden="true" style={{
      "--move": `${P.move}s`,
      "--focus-fade": `${P.focusFade}s`,
    } as CSSProperties}>
      <style>{cameraMotion}</style>
      <svg viewBox={`0 0 ${viewportWidth} ${viewportWidth}`} preserveAspectRatio="xMinYMin slice" focusable="false">
        <defs>
          <mask id={maskId} {...shadeFrame} maskUnits="userSpaceOnUse">
            <rect {...shadeFrame} fill="white" />
            {shots.map((shot, index) => (
              <g key={shot.label} {...spotlight(shot, index)}>
                <rect {...shot.target} rx="7" className={s.target} fill="black" />
              </g>
            ))}
          </mask>
        </defs>

        <g className={s.camera} style={{
          ...d(beats[0].at),
          "--wide-end": cameraPose(shots[finalIndex].wide),
          "--phone-end": cameraPose(shots[finalIndex].phone),
        } as CSSProperties}>
          <image {...frame} href="/projects/accountie/fis-listesi-ui.png" />
          <image {...extension} href="/projects/accountie/luca-ya-yaz-ui.png" />
          <rect {...shadeFrame} className={s.shade} mask={`url("#${maskId}")`} style={d(beats[finalIndex].at)} />
          {shots.map((shot, index) => (
            <g key={shot.label} {...spotlight(shot, index)}>
              <rect {...shot.target} rx="7" className={`${s.target} ${s.outline}`} vectorEffect="non-scaling-stroke" />
            </g>
          ))}
        </g>
      </svg>

      {shots.map(({ label }, index) => (
        <span
          key={label}
          className={`${s.caption} ${index === finalIndex ? s.result : s.captionExit}`}
          style={d(index === 0 ? 0 : captionAt(index), index === finalIndex ? undefined : captionAt(index + 1))}
        >
          {label}
        </span>
      ))}
    </div>
  );
}
