// The animated owl ("Count it in"): the splash (`intro`) and every page loader
// (`loop`). One SVG string and one stylesheet, so the boot splash that
// `vite.config.ts` writes into index.html (before any JS runs) and
// <OwlLoader> are the same drawing. Shapes and timings come from the shared
// owl module, which also draws the app icons.
//
// Relative import: vite.config.ts loads this file, and its bundler has no `$/` alias.
import {
  OWL_MOTION as M,
  OWL_BEAK,
  OWL_CLASSIC,
  OWL_EYE_R,
  OWL_EYES,
  OWL_FACE,
  OWL_FEET,
  OWL_HEAD,
  OWL_HOLE,
  OWL_TALLY,
  OWL_TALLY_LEN,
  OWL_VIEWBOX,
} from "../../../api/src/lib/utils/owl-mark";

export type OwlMode = "intro" | "loop";
/** `brand`: the classic white owl (on teal). `theme`: drawn in the theme's accent, for pages. */
export type OwlTone = "brand" | "theme";

export function owlSvg({
  mode = "loop",
  tone = "theme",
  uid = "owl",
}: {
  mode?: OwlMode;
  tone?: OwlTone;
  /** Unique per drawing on the page (gradient id). */
  uid?: string;
} = {}): string {
  const coin = `${uid}-coin`;
  const eyes = OWL_EYES.map(
    ({ x, y }, i) => `
    <g class="owl-drop owl-drop-${i}"><g class="owl-blink"><g class="owl-spin owl-spin-${i}">
      <circle cx="${x}" cy="${y}" r="${OWL_EYE_R}" fill="url(#${coin})" stroke="${OWL_CLASSIC.rim}" stroke-width="10"/>
      <circle cx="${x}" cy="${y}" r="${OWL_EYE_R - 22}" fill="none" stroke="${OWL_CLASSIC.rim}" stroke-width="6" opacity="0.45"/>
      <rect class="owl-hole" x="${x - OWL_HOLE / 2}" y="${y - OWL_HOLE / 2}" width="${OWL_HOLE}" height="${OWL_HOLE}" rx="10"/>
    </g></g></g>`,
  ).join("");
  const tallies = OWL_TALLY.map(
    (d, i) => `<path class="owl-tally owl-tally-${i}" d="${d}"/>`,
  ).join("");
  return `<svg class="owl owl--${mode} owl--${tone}" viewBox="${OWL_VIEWBOX}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs><linearGradient id="${coin}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${OWL_CLASSIC.coin[0]}"/><stop offset="1" stop-color="${OWL_CLASSIC.coin[1]}"/></linearGradient></defs>
  <g class="owl-bob">
    <g class="owl-body">
      <path class="owl-feet" d="${OWL_FEET}"/>
      <path class="owl-head" d="${OWL_HEAD}"/>
      <path class="owl-face" d="${OWL_FACE}"/>
      ${tallies}
    </g>${eyes}
    <path class="owl-beak" d="${OWL_BEAK}"/>
  </g>
</svg>`;
}

const ms = (n: number) => `${Math.round(n)}ms`;
const pct = (n: number) => `${+(n * 100).toFixed(2)}%`;

/** Loop: the tally marks count 1-2-3, hold, then clear together. */
const loopTally = OWL_TALLY.map((_, i) => {
  const a = 0.06 + i * 0.12;
  return `@keyframes owl-loop-tally-${i}{0%,${pct(a)}{stroke-dashoffset:${OWL_TALLY_LEN};opacity:1}${pct(a + 0.1)},78%{stroke-dashoffset:0;opacity:1}92%,100%{stroke-dashoffset:0;opacity:0}}`;
}).join("");

export const OWL_CSS = `
.owl{display:block;width:100%;height:100%;overflow:visible}
.owl *{transform-box:fill-box;transform-origin:center}
.owl--brand{--owl-head:${OWL_CLASSIC.head};--owl-face:${OWL_CLASSIC.face};--owl-beak:${OWL_CLASSIC.beak};--owl-tally:${OWL_CLASSIC.tally};--owl-hole:${OWL_CLASSIC.hole}}
.owl--theme{--owl-head:var(--primary);--owl-face:color-mix(in oklab,var(--primary) 40%,var(--card));--owl-beak:var(--chart-expense);--owl-tally:var(--primary-foreground);--owl-hole:${OWL_CLASSIC.hole}}
.owl-head{fill:var(--owl-head)}
.owl-face{fill:var(--owl-face)}
.owl-hole{fill:var(--owl-hole)}
.owl-beak{fill:var(--owl-beak);stroke:var(--owl-beak);stroke-width:8;stroke-linejoin:round}
.owl-feet{fill:none;stroke:var(--owl-beak);stroke-width:16;stroke-linecap:round}
.owl-tally{stroke:var(--owl-tally);stroke-width:18;stroke-linecap:round;stroke-dasharray:${OWL_TALLY_LEN} 80;stroke-dashoffset:0}
.owl-body{transform-origin:50% 100%}

/* Intro: coins drop in spinning, the head grows round them, beak pops, tallies count, blink. */
.owl--intro .owl-drop{animation:owl-drop ${ms(M.dropMs)} cubic-bezier(.5,0,.75,0) both}
.owl--intro .owl-drop-1{animation-delay:${ms(M.dropStaggerMs)}}
.owl--intro .owl-spin{animation:owl-spin-in ${ms(M.dropMs)} linear both}
.owl--intro .owl-spin-1{animation-delay:${ms(M.dropStaggerMs)}}
.owl--intro .owl-hole{animation:owl-twist 260ms ${ms(M.dropMs - 40)} cubic-bezier(.3,1.6,.6,1) both}
.owl--intro .owl-body{animation:owl-grow ${ms(M.growMs)} ${ms(M.growAtMs)} cubic-bezier(.3,1.4,.5,1) both}
.owl--intro .owl-beak{animation:owl-pop 300ms ${ms(M.beakAtMs)} cubic-bezier(.3,1.8,.5,1) both}
${OWL_TALLY.map((_, i) => `.owl--intro .owl-tally-${i}{animation:owl-draw 170ms ${ms(M.tallyAtMs + i * M.tallyStepMs)} ease-out both}`).join("\n")}
.owl--intro .owl-blink{animation:owl-blink ${ms(M.blinkMs)} ${ms(M.blinkAtMs)} ease-in-out both}
@keyframes owl-drop{0%{transform:translateY(-560px);opacity:0}15%{opacity:1}70%{transform:translateY(0)}82%{transform:translateY(-34px);animation-timing-function:ease-in}100%{transform:translateY(0)}}
@keyframes owl-spin-in{0%,25%,50%,75%,100%{transform:scaleX(1)}12.5%,37.5%,62.5%{transform:scaleX(.06)}}
@keyframes owl-twist{from{transform:rotate(-90deg)}to{transform:rotate(0)}}
@keyframes owl-grow{0%{transform:scale(.25);opacity:0}40%{opacity:1}100%{transform:scale(1);opacity:1}}
@keyframes owl-pop{from{transform:scale(0)}to{transform:scale(1)}}
@keyframes owl-draw{from{stroke-dashoffset:${OWL_TALLY_LEN}}to{stroke-dashoffset:0}}
@keyframes owl-blink{0%,100%{transform:scaleY(1)}50%{transform:scaleY(.08)}}

/* Loop: a gentle bob, the coin eyes flip one after the other, tallies count, a blink. */
.owl--loop .owl-bob{animation:owl-bob ${ms(M.loopMs)} ease-in-out infinite}
.owl--loop .owl-spin{animation:owl-flip ${ms(M.loopMs)} ease-in-out infinite}
.owl--loop .owl-spin-1{animation-delay:${ms(M.loopMs * 0.12)}}
.owl--loop .owl-blink{animation:owl-loop-blink ${ms(M.loopMs)} ease-in-out infinite}
${OWL_TALLY.map((_, i) => `.owl--loop .owl-tally-${i}{animation:owl-loop-tally-${i} ${ms(M.loopMs)} ease-out infinite}`).join("\n")}
@keyframes owl-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-16px)}}
@keyframes owl-flip{0%,4%{transform:scaleX(1)}14%{transform:scaleX(.05)}24%,100%{transform:scaleX(1)}}
@keyframes owl-loop-blink{0%,62%,72%,100%{transform:scaleY(1)}67%{transform:scaleY(.08)}}
${loopTally}

@media (prefers-reduced-motion:reduce){
  .owl *{animation:none!important}
  .owl--loop{animation:owl-breathe 1.4s ease-in-out infinite alternate}
}
@keyframes owl-breathe{from{opacity:1}to{opacity:.55}}

/* Boot splash (index.html): brand teal, the intro, the wordmark, then it fades away. */
#owl-splash{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;background:linear-gradient(135deg,${OWL_CLASSIC.bg[0]},${OWL_CLASSIC.bg[1]});transition:opacity 320ms ease,visibility 320ms}
#owl-splash .owl-splash-in{display:flex;flex-direction:column;align-items:center;gap:22px;transition:transform 320ms cubic-bezier(.4,0,.2,1)}
#owl-splash .owl-splash-mark{width:132px;height:142px;filter:drop-shadow(0 10px 18px rgb(0 0 0/.18))}
#owl-splash .owl-splash-word{font:800 30px/1 "Plus Jakarta Sans",system-ui,sans-serif;letter-spacing:-.5px;color:#fff;animation:owl-word 420ms ${ms(M.tallyAtMs)} cubic-bezier(.2,.8,.2,1) both}
#owl-splash .owl-splash-word span{color:${OWL_CLASSIC.coin[0]}}
#owl-splash.is-out{opacity:0;visibility:hidden}
#owl-splash.is-out .owl-splash-in{transform:scale(1.12)}
@keyframes owl-word{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
`;

/** Markup of the boot splash. */
export const OWL_SPLASH_HTML = `<div id="owl-splash" role="status" aria-label="Opening SpentOwl"><div class="owl-splash-in"><div class="owl-splash-mark">${owlSvg({ mode: "intro", tone: "brand", uid: "splash" })}</div><div class="owl-splash-word">Spent<span>Owl</span></div></div></div>`;

/** Runs first thing in <body>: shows the splash on a cold start of the signed-in app
 * (not on the landing page, share links or with reduced motion), then fades it out
 * once the intro has played. The app renders underneath meanwhile, so it costs no time. */
export const OWL_SPLASH_SCRIPT = `(() => {
  try {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (/^\\/(s|p)\\//.test(location.pathname)) return;
    if (!JSON.parse(localStorage.getItem("ft-user") || "{}").state?.user) return;
    document.body.insertAdjacentHTML("afterbegin", ${JSON.stringify(OWL_SPLASH_HTML)});
    const el = document.getElementById("owl-splash");
    setTimeout(() => {
      el.classList.add("is-out");
      setTimeout(() => el.remove(), 360);
    }, ${M.introMs});
  } catch {}
})();`;
