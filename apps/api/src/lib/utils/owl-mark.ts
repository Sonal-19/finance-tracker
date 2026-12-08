// The SpentOwl owl, drawn once: `brand/build.ts` makes every icon and logo from
// these shapes, and the web and iPhone apps animate the same parts for the
// splash and loaders ("Count it in": the coin eyes drop and spin into place,
// the head grows around them, the tally marks count 1-2-3, then a blink).
// Pure data, no imports, React Native-safe.

/** Artboard is 1024; this viewBox crops it to the owl alone. */
export const OWL_BOX = { x: 190, y: 230, w: 644, h: 690 } as const;
export const OWL_VIEWBOX = `${OWL_BOX.x} ${OWL_BOX.y} ${OWL_BOX.w} ${OWL_BOX.h}`;

/** Head with two ear tufts and a slight dip between them. */
export const OWL_HEAD =
  "M 226 262 C 290 290 340 318 380 350 Q 512 330 644 350 C 684 318 734 290 798 262 " +
  "C 806 400 812 548 772 664 C 724 796 620 850 512 850 " +
  "C 404 850 300 796 252 664 C 212 548 218 400 226 262 Z";
/** Facial disc: the heart-shaped lighter face around the eyes. */
export const OWL_FACE =
  "M 512 438 C 470 380 300 360 290 500 C 282 620 380 676 512 720 " +
  "C 644 676 742 620 734 500 C 724 360 554 380 512 438 Z";
/** Coin eyes: a coin with a rim and a square hole (an old cash coin) for the pupil. */
export const OWL_EYES = [
  { x: 406, y: 528 },
  { x: 618, y: 528 },
] as const;
export const OWL_EYE_R = 92;
/** Square hole side. */
export const OWL_HOLE = 52;
export const OWL_BEAK = "M 512 616 L 548 650 L 512 716 L 476 650 Z";
/** Three tally marks on the chest: spent, counted. */
export const OWL_TALLY_X = [448, 512, 576] as const;
export const OWL_TALLY = OWL_TALLY_X.map((x) => `M ${x} 764 L ${x} 806`);
export const OWL_TALLY_LEN = 42;
/** Two little feet (three toes each) under the body. */
export const OWL_FEET = [440, 584]
  .map(
    (x) =>
      `M ${x - 34} 842 Q ${x - 30} 884 ${x - 22} 892 M ${x} 846 L ${x} 898 M ${x + 34} 842 Q ${x + 30} 884 ${x + 22} 892`,
  )
  .join(" ");

/** Classic colours (white owl on teal), as in the default app icon. */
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

/** Animation timings (ms), shared so the web and iPhone versions move alike. */
export const OWL_MOTION = {
  /** Splash: coins drop and spin in. */
  dropMs: 620,
  /** Right coin lands this much after the left. */
  dropStaggerMs: 90,
  /** Head grows up around the eyes. */
  growAtMs: 300,
  growMs: 520,
  /** Beak pops. */
  beakAtMs: 760,
  /** Tally marks counted, one every `tallyStepMs`. */
  tallyAtMs: 880,
  tallyStepMs: 130,
  /** One blink once everything is in place. */
  blinkAtMs: 1340,
  blinkMs: 220,
  /** The whole splash, after which it fades away. */
  introMs: 1600,
  /** One loop of the loader (bob, eyes flip, tally counts). */
  loopMs: 1800,
} as const;
