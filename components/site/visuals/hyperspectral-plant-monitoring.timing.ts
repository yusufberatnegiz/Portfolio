import type { SceneTiming } from "@/lib/project-visual-timings";

/** Seconds from the start of the planned pushbroom scan. */
export const phases = {
  scan: { start: 0, dur: 2 },
  disperse: { start: 2, reposition: 0.18, fan: 0.44, labels: 0.16 },
  stack: { start: 2.8, label: 0.24, spread: 1.15, slice: 0.55, slitFade: 0.2 },
  spectrum: { start: 4.65, marker: 0.26, curve: 1.15 },
  read: { start: 6.35, leader: 0.25, dur: 0.3 },
};

export const timing = {
  total: 8,
  beats: [
    {
      label: "Scan",
      detail: "The carriage will scan lettuce and pepper one line at a time along a 1.5 m rail.",
      at: phases.scan.start,
    },
    {
      label: "Disperse",
      detail: "A 300 lines/mm grating will split each scanned line into wavelengths from 500 to 950 nm.",
      at: phases.disperse.start,
    },
    {
      label: "Stack",
      detail: "Successive lines will stack into a cube with two spatial axes and one wavelength axis.",
      at: phases.stack.start,
    },
    {
      label: "Spectrum",
      detail: "A leaf pixel will yield a spectrum that rises near 700 nm (a typical curve is shown).",
      at: phases.spectrum.start,
    },
    {
      label: "Read",
      detail: "Spectral indices and PLSR will estimate chlorophyll and nitrogen status.",
      at: phases.read.start,
    },
  ],
} satisfies SceneTiming;
