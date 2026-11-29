import type { CSSProperties } from "react";
import { phases as P } from "./talkd.timing";
import s from "./talkd.module.css";

type Phase = { start: number; dur: number };

const d = ({ start, dur }: Phase): CSSProperties =>
  ({ "--d": `${start.toFixed(3)}s`, "--span": `${dur.toFixed(3)}s` }) as CSSProperties;

const travel = (phase: Phase, x: number, y = 0): CSSProperties =>
  ({ ...d(phase), "--dx": `${x}px`, "--dy": `${y}px` }) as CSSProperties;

const layouts = {
  wide: {
    width: 460, height: 440, speaker: 88, listener: 372, phoneHalf: 76,
    tagY: 62, top: 108, dialX: 230, dialY: 214, gateX: 230, gateY: 292,
    messageY: 292, clearedY: 330, bottom: 410,
  },
  phone: {
    width: 400, height: 612, speaker: 98, listener: 302, phoneHalf: 92,
    tagY: 78, top: 124, dialX: 78, dialY: 500, gateX: 234, gateY: 491,
    messageY: 344, clearedY: 305, bottom: 433,
  },
};

type Layout = (typeof layouts)[keyof typeof layouts];

const shieldHalf = 36;
const dialRadius = 42;
const tick = "M-5 0l3.5 3.5L5-4";
const star = "M0-7l2.2 4.5 5 .7-3.6 3.5.8 5L0 4.3l-4.4 2.4.8-5-3.6-3.5 5-.7Z";
const bubble = "M-16-17H16q8 0 8 8V5q0 8-8 8H-5l-10 6v-6h-1q-8 0-8-8V-9q0-8 8-8Z";
const shield = `M-${shieldHalf}-19Q-15-20 0-30Q15-20 ${shieldHalf}-19V3Q${shieldHalf} 24 0 36Q-${shieldHalf} 24-${shieldHalf} 3Z`;

const depart = P.message.start + P.message.dur;
const toGate = { start: depart, dur: P.check.start - depart };
const sent = { start: P.relay.start + P.relay.dur, dur: P.message.dur };

function Message() {
  return (
    <g className={s.liveBubble} style={d(P.end)} textAnchor="middle">
      <path d={bubble} className={s.bubble} />
      <text y="-2">Hi</text>
    </g>
  );
}

function Phone({ x, role, top, messageY, clearedY, bottom, phoneHalf, phone }: Pick<Layout, "top" | "messageY" | "clearedY" | "bottom" | "phoneHalf"> & {
  x: number;
  role: "Talk" | "Listen";
  phone: boolean;
}) {
  const talks = role === "Talk";
  const height = bottom - top;
  const message = messageY - top;
  const starY = height - 27;
  const screenShoulder = phoneHalf - 17;
  const roleY = phone ? 132 : 111;

  return (
    <g transform={`translate(${x} ${top})`} textAnchor="middle">
      <g className={s.converge} style={travel(P.converge, talks ? -3 : 3)}>
        <rect x={-phoneHalf} y="0" width={phoneHalf * 2} height={height} rx="20" className={s.device} />
        <path
          d={`M${-screenShoulder} 8H-23v3q0 7 7 7h32q7 0 7-7V8H${screenShoulder}
            q12 0 12 12v${height - 40}q0 12-12 12H${-screenShoulder}q-12 0-12-12V20q0-12 12-12Z`}
          className={s.screen}
        />
        <path
          d={`M-8 9h12m6 0h1M${-phoneHalf} 50v20m0 8v12M${phoneHalf} 57v26M-13 ${height - 5}h26`}
          className={s.hardware}
        />
        <text y={phone ? 48 : 40} className={s.reveal} style={d(P.participantLabels)}>Anonymous</text>
        <g className={s.reveal} style={d(P.converge)} transform={`translate(0 ${phone ? 89 : 77})`}>
          <circle r={phone ? 16 : 20} className={s.avatarRing} />
          <circle cy="-6" r="5" className={s.avatar} />
          <path d="M-11 10a11 9 0 0 1 22 0Z" className={s.avatar} />
        </g>
        <text y={roleY} className={talks ? undefined : s.muted}>{role}</text>
        {talks && (
          <path d={tick} transform={`translate(${phoneHalf - 42} ${roleY})`} className={`${s.active} ${s.reveal}`} style={d(P.role)} />
        )}

        <path d={`M-49 ${phone ? 155 : 133}h98`} className={s.rule} />
        {talks && (
          <g transform={`translate(0 ${message})`}>
            <g className={s.reveal} style={d(sent)}>
              <Message />
            </g>
          </g>
        )}
        <text y={clearedY - top} className={`${s.muted} ${s.reveal}`} style={d(P.end)}>
          Cleared at end
        </text>
        <g className={s.reveal} style={d(P.end)}>
          <text y={starY - 24} className={s.muted}>Rate this chat</text>
          {[-44, -22, 0, 22, 44].map((starX) => (
            <path key={starX} d={star} transform={`translate(${starX} ${starY})`} className={s.star} />
          ))}
        </g>
      </g>
    </g>
  );
}

function Topic({ width, tagY, top, speaker, listener, phone }: Pick<Layout, "width" | "tagY" | "top" | "speaker" | "listener"> & { phone: boolean }) {
  const center = width / 2;
  const half = phone ? 110 : 96;
  const halfHeight = phone ? 25 : 17;
  const junction = (tagY + halfHeight + 1 + top) / 2;
  const routes = [speaker, listener].map((x) => `M${center} ${junction}H${x}V${top}`);
  const tag = `M${13 - half} ${-halfHeight}H${half - 5}q5 0 5 5v${2 * halfHeight - 10}q0 5-5 5H${5 - half}q-5 0-5-5V${13 - halfHeight}Z`;

  return (
    <>
      <text x={center} y="28" textAnchor="middle" className={s.muted}>Sample session</text>
      <path
        d={`M${center} ${tagY + halfHeight}V${junction}`}
        className={`${s.link} ${s.reveal}`} style={d(P.topicLink)}
      />
      {routes.map((route) => (
        <g key={route}>
          <path d={route} className={`${s.link} ${s.reveal}`} style={d(P.connect)} />
          <path d={route} pathLength={1} className={s.pulse} style={d(P.pulse)} />
        </g>
      ))}
      <g transform={`translate(${center} ${junction})`}>
        <path d="M0-5l5 5-5 5-5-5Z" className={`${s.junction} ${s.reveal}`} style={d(P.matched)} />
        <path d="M0-7l7 7-7 7-7-7Z" className={s.focus} style={d(P.matchOutline)} />
      </g>
      <g transform={`translate(${center} ${tagY})`}>
        <path d={tag} className={s.tag} />
        <path d={`M${13 - half} ${-halfHeight}v13h-13`} className={s.hardware} />
        <path d={tag} className={s.focus} style={d(P.pickOutline)} />
        <text textAnchor="middle">Sample topic</text>
        <path d={tick} transform={`translate(${half - 14} 0)`} className={`${s.active} ${s.reveal}`} style={d(P.topic)} />
      </g>
    </>
  );
}

function Dial({ x, y, phone }: { x: number; y: number; phone: boolean }) {
  const radius = phone ? 47 : dialRadius;
  return (
    <g transform={`translate(${x} ${y})`} className={`${s.dial} ${s.reveal}`} style={d(P.dial)} textAnchor="middle">
      <circle r={radius} className={s.track} />
      <path d="M0-35v4M0 35v-4" className={s.hardware} />
      <path d="M35 0h-4m-66 0h4" className={`${s.hardware} ${s.dialTicks}`} style={d(P.end)} />
      <circle
        r={radius} transform="rotate(-90)" pathLength={1}
        className={s.remaining} style={d(P.drain)}
      />
      {P.countdown.map(({ value, start, dur }) => (
        <text
          key={value} className={s.countdown}
          style={{ ...d({ start, dur }), "--fade": `${100 * P.end.dur / dur}%` } as CSSProperties}
        >
          {value}
        </text>
      ))}
      <text className={`${s.ended} ${s.reveal}`} style={d(P.end)}>Ended</text>
    </g>
  );
}

function Moderation({ speaker, listener, phoneHalf, messageY, bottom, gateX, gateY, phone }: Layout & { phone: boolean }) {
  const link = (x: number, side: number) => {
    if (!phone) return `M${x - side * phoneHalf} ${gateY}H${gateX + side * shieldHalf}`;

    const atY = (y: number) => x + (gateX - x) * (y - messageY) / (gateY - messageY);
    // Continue each bubble's path where it emerges from the bottom of the phone.
    return `M${atY(bottom)} ${bottom}L${atY(gateY - 19)} ${gateY - 19}`;
  };
  const checkedY = phone ? 96 : 78;
  return (
    <>
      <path
        d={link(speaker, -1)}
        className={`${s.link} ${s.reveal}`} style={d(P.gateLink)}
      />
      <path
        d={link(listener, 1)}
        className={`${s.link} ${s.reveal}`} style={d(P.relay)}
      />
      <g transform={`translate(${gateX} ${gateY})`}>
        <g className={s.reveal} style={d(P.gate)}>
          <path d={shield} className={s.shield} />
          <path d="M-13-5h26m-18 10h10" className={s.hardware} />
          <path d={shield} className={s.focus} style={d(P.gateOutline)} />
          <text y={phone ? 60 : 52} textAnchor="middle">Moderation</text>
          <g className={s.reveal} style={d(P.checked)}>
            <text x={phone ? 36 : 35} y={checkedY} textAnchor="end" className={s.checked}>Checked</text>
            <path
              d={tick} transform={`translate(${phone ? 56 : 47} ${checkedY})`} pathLength={1}
              className={`${s.active} ${s.draw}`} style={d(P.check)}
            />
          </g>
        </g>
        {/* The bubble pauses on the shield while the stamp draws. */}
        <g className={s.toReceiver} style={travel(P.relay, listener - gateX, messageY - gateY)}>
          <g className={s.toGate} style={travel(toGate, speaker - gateX, messageY - gateY)}>
            <g className={s.reveal} style={d(P.message)}>
              <Message />
            </g>
          </g>
        </g>
      </g>
    </>
  );
}

function Scene({ name }: { name: keyof typeof layouts }) {
  const layout = layouts[name];
  const phone = name === "phone";

  return (
    <svg
      viewBox={`0 0 ${layout.width} ${layout.height}`} preserveAspectRatio="xMinYMin meet"
      aria-hidden="true" focusable="false" className={`${s.scene} ${s[name]}`}
    >
      <Topic {...layout} phone={phone} />
      <Phone {...layout} x={layout.speaker} role="Talk" phone={phone} />
      <Phone {...layout} x={layout.listener} role="Listen" phone={phone} />
      <Dial x={layout.dialX} y={layout.dialY} phone={phone} />
      <Moderation {...layout} phone={phone} />
    </svg>
  );
}

export function TalkdVisual() {
  return (
    <>
      <Scene name="wide" />
      <Scene name="phone" />
    </>
  );
}
