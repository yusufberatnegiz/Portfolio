import type { SceneTiming } from "@/lib/project-visual-timings";

const pick = 0;
const choose = 0.24;
const match = 0.95;
const converged = match + 0.82;
const linked = match + 1.14;
const talk = match + 1.5;
const moderate = talk + 1.3;
const end = moderate + 3.1;
const messageStart = moderate + 0.12;
const delivered = moderate + 2.68;
const leaveGate = moderate + 1.44;
const timerStep = (end - talk) / 3;
const timerFade = 0.2;

export const timing = {
  total: end + 1.2,
  beats: [
    { label: "Pick", detail: "Choose a topic and a talk or listen role.", at: pick },
    { label: "Match", detail: "Two anonymous users match by topic.", at: match },
    { label: "Talk", detail: "The session lasts 15 minutes, shown compressed here.", at: talk },
    { label: "Moderate", detail: "An Edge Function checks each message before it is relayed.", at: moderate },
    { label: "End", detail: "The session ends, the app clears the messages and a rating prompt appears.", at: end },
  ],
} satisfies SceneTiming;

export const phases = {
  pickOutline: { start: pick, dur: match },
  topic: { start: choose, dur: 0.2 },
  role: { start: 0.62, dur: 0.24 },
  converge: { start: match, dur: converged - match },
  topicLink: { start: match, dur: linked - match },
  participantLabels: { start: converged, dur: 0.2 },
  connect: { start: converged, dur: linked - converged },
  matched: { start: linked, dur: 0.2 },
  matchOutline: { start: match, dur: talk - match },
  dial: { start: talk, dur: 0.2 },
  drain: { start: talk, dur: end - talk },
  pulse: { start: talk + 0.1, dur: 0.6 },
  countdown: ["15:00", "10:00", "5:00"].map((value, i) => ({
    value, start: talk + i * timerStep, dur: timerStep + timerFade,
  })),
  gateLink: { start: moderate + 0.12, dur: 0.16 },
  gate: { start: moderate + 0.1, dur: 0.2 },
  gateOutline: { start: moderate, dur: end - moderate },
  message: { start: messageStart, dur: 0.16 },
  relay: { start: leaveGate, dur: delivered - leaveGate },
  check: { start: moderate + 1.06, dur: 0.24 },
  checked: { start: moderate + 1.06, dur: 0.16 },
  end: { start: end, dur: timerFade },
};
