// Shelf and TV motion timings. Milliseconds; [start, end] relative to the click.
export type Beat = readonly [number, number];

export const timings = {
  select: {
    // The camera holds still (atPlayer = overview); the empty case is laid on the player once the disc is in
    // (the case is put down on the player).
    first: {
      pull: [0, 350],
      camera: [0, 300],
      trayOpen: [250, 550],
      discToTray: [300, 800],
      trayClose: [800, 1050],
      lay: [750, 1300],
    },
    // Repeat plays in the same session: open+insert+close merged and shortened.
    repeat: {
      pull: [0, 200],
      camera: [0, 200],
      trayOpen: [150, 350],
      discToTray: [200, 500],
      trayClose: [500, 650],
      lay: [450, 800],
    },
  },
  start: {
    // The project page comes on the TV, then the camera closes in until the screen fills the view.
    first: { press: [0, 120], spinUp: [120, 700], tvOn: [120, 300], zoom: [380, 1200] },
    repeat: { press: [0, 120], spinUp: [120, 600], tvOn: [100, 250], zoom: [300, 1000] },
  },
  /** Arrived on the page: the TV copy fades off the identical real page. */
  handoff: 150,
  // From a project page (Back), `camera` is the zoom out of the TV; the screen goes dark once it is framed.
  // The case comes back off the player first, then the disc goes home into it.
  eject: { camera: [0, 700], tvOff: [700, 900], layBack: [0, 450], trayOpen: [300, 600], discHome: [600, 1100] },
  swapMax: 1600,
  /** The booklet (manual): the cover opens, a page leaf turns. */
  manual: { open: 1000, flip: 620 },
  reducedCrossfade: 200,
  listCrossfade: 300,
  introButtonsBy: 1200,
  /** Loading after the click for this long offers the list instead. */
  introSlow: 8000,
} as const;

export function total(beats: Record<string, Beat>): number {
  return Math.max(...Object.values(beats).map(([, end]) => end));
}
