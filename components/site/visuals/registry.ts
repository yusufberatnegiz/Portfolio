import type { ComponentType } from "react";
import { sceneTimings, type SceneTiming } from "@/lib/project-visual-timings";
import { SakaVisual } from "./SakaVisual";
import { AccountieVisual } from "./AccountieVisual";
import { ExaiVisual } from "./ExaiVisual";
import { HyperspectralVisual } from "./HyperspectralVisual";
import { TalkdVisual } from "./TalkdVisual";
import { timing as accountieTiming } from "./accountie.timing";
import { timing as exaiTiming } from "./exai.timing";
import { timing as hyperTiming } from "./hyperspectral-plant-monitoring.timing";
import { timing as talkdTiming } from "./talkd.timing";

/** Signature scene per project slug (scene data stays in code: content/projects.json ships to the browser).
 *  Beat tables live next to each scene (<slug>.timing.ts) or in lib/project-visual-timings.ts. */
export type Scene = { timing: SceneTiming; title: string; description: string; note: string; Art: ComponentType };

export const scenes: Record<string, Scene> = {
  "teknofest-saka": {
    timing: sceneTimings["teknofest-saka"],
    title: "How the drone finds a route for the ground vehicle",
    description:
      "A drone flies lanes over a Unity disaster field and its camera frame appears. The frame is segmented into drivable and blocked ground and the H target is found. The mask becomes a grid, obstacles grow by the vehicle's size, A* searches the free cells, and the ground vehicle drives the route to the H.",
    note: "A Unity simulation frame and its segmentation mask; the grid and route here are recomputed from that mask.",
    Art: SakaVisual,
  },
  accountie: {
    timing: accountieTiming,
    title: "How a receipt photo becomes a journal entry",
    description:
      "A tour of the real Accountie web app with sample data: the receipt photo button, a receipt read into a draft with one field flagged for review, the expense accounts assigned by rules, the checked and approved counts, and the Chrome extension panel that writes the approved receipts into Luca.",
    note: "The real Accountie web app and Chrome extension with sample data.",
    Art: AccountieVisual,
  },
  exai: {
    timing: exaiTiming,
    title: "How Exai turns course material into exam practice",
    description:
      "A past exam and course notes are uploaded. The exam's style is profiled, a new question is generated in that style with references to its source and style, three checks reject copies, duplicates and malformed output, and a sample answer is graded with a weak topic flagged for follow-up practice.",
    note: "The Exai practice screen, rebuilt from the app's own code; sample course and question.",
    Art: ExaiVisual,
  },
  "hyperspectral-plant-monitoring": {
    timing: hyperTiming,
    title: "How the planned system will read a plant",
    description:
      "On a real lab photo of potted lettuce, a camera carriage will move along the rail and its scan line brings the plants into colour. A diffraction grating will spread each scanned line into wavelengths from 500 to 950 nanometres, the lines will stack into an image, and a leaf's spectrum will be read to estimate chlorophyll and nitrogen status. Planned design, not measured data.",
    note: "A real lab photo; the scan is the planned design. The curve is a typical leaf shape, not a measurement.",
    Art: HyperspectralVisual,
  },
  talkd: {
    timing: talkdTiming,
    title: "How a Talkd conversation works",
    description:
      "A user picks a topic and chooses to talk or listen, and is matched with an anonymous stranger. A 15-minute session starts, each message passes a moderation check before it is relayed, the app clears the messages when the session ends, and the session closes with a rating.",
    note: "Schematic. The 15 minutes are shown compressed.",
    Art: TalkdVisual,
  },
};
