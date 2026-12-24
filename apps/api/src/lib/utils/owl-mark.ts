export const OWL_BOX = { x: 190, y: 230, w: 644, h: 690 } as const;
export const OWL_VIEWBOX = `${OWL_BOX.x} ${OWL_BOX.y} ${OWL_BOX.w} ${OWL_BOX.h}`;

export const OWL_HEAD =
  "M 226 262 C 290 290 340 318 380 350 Q 512 330 644 350 C 684 318 734 290 798 262 " +
  "C 806 400 812 548 772 664 C 724 796 620 850 512 850 " +
  "C 404 850 300 796 252 664 C 212 548 218 400 226 262 Z";
export const OWL_FACE =
  "M 512 438 C 470 380 300 360 290 500 C 282 620 380 676 512 720 " +
  "C 644 676 742 620 734 500 C 724 360 554 380 512 438 Z";
export const OWL_EYES = [
  { x: 406, y: 528 },
  { x: 618, y: 528 },
] as const;
export const OWL_EYE_R = 92;
export const OWL_HOLE = 52;
export const OWL_BEAK = "M 512 616 L 548 650 L 512 716 L 476 650 Z";
export const OWL_TALLY_X = [448, 512, 576] as const;
export const OWL_TALLY = OWL_TALLY_X.map((x) => `M ${x} 764 L ${x} 806`);
export const OWL_TALLY_LEN = 42;
export const OWL_FEET = [440, 584]
  .map(
    (x) =>
      `M ${x - 34} 842 Q ${x - 30} 884 ${x - 22} 892 M ${x} 846 L ${x} 898 M ${x + 34} 842 Q ${x + 30} 884 ${x + 22} 892`,
  )
  .join(" ");

export const OWL_CLASSIC = {
  bg: ["#14b8a6", "#0f5f59"],
  head: "#ffffff",
  face: "#e6fffb",
  coin: ["#fde68a", "#f59e0b"],
  rim: "#b45309",
  hole: "#0f3d3a",
  beak: "#f97316",
  tally: "#99f6e4",
} as const;

export const OWL_MOTION = {
  dropMs: 620,
  dropStaggerMs: 90,
  growAtMs: 300,
  growMs: 520,
  beakAtMs: 760,
  tallyAtMs: 880,
  tallyStepMs: 130,
  blinkAtMs: 1340,
  blinkMs: 220,
  introMs: 1600,
  loopMs: 1800,
} as const;
