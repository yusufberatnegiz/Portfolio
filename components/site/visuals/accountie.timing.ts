import type { SceneTiming } from "@/lib/project-visual-timings";

const photo = 0;
const read = 1.5;
const rules = 3.35;
const balance = 4.6;
const exportAt = 6.78;

export const timing = {
  total: 8.3,
  beats: [
    { label: "Photo", detail: "The workflow starts with a phone photo of a receipt.", at: photo },
    { label: "Read", detail: "Claude extracts receipt fields and leaves unreadable values blank for review.", at: read },
    { label: "Rules", detail: "A rule table assigns the account codes.", at: rules },
    { label: "Balance", detail: "Entries are checked; only balanced ones (debits equal credits, in integer kuruş) can be approved.", at: balance },
    { label: "Export", detail: "Approved entries export to an Excel file for Luca's Excel import screen.", at: exportAt },
  ],
} satisfies SceneTiming;

const move = 0.6;
export const phases = { move, captionSwitch: move / 2, focusFade: 0.12 };
