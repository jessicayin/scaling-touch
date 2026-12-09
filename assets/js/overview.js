// Figure 1: plays the contact and touch panels as rendered frame sequences.
// The loop starts from the section view, with each body's pressure field on its cut face and labelled: the ball presses
// in, the equal-pressure contact surface forms, the force arrows and the touch map grow; then it releases and rests.
// With reduced motion the figure holds the pressed state.

import { RIG_COUNT, RIG_MIN_GAP, rigAtGap, rigUrl } from "./rig.js?v=1";

const svg = document.querySelector(".overview-svg");
const BASE = "assets/img/overview/anim/";
const PRESS = 20; // frame count, as rendered
const V = "?v=2";

const ease = (u) => u * u * (3 - 2 * u);
// Timeline in seconds: [duration, contact frame at u, touch frame at u].
const press = (k) => `${BASE}frame_contact_${String(k).padStart(2, "0")}.webp${V}`;
const touch = (k) => `${BASE}touch_${String(k).padStart(2, "0")}.webp${V}`;
const idx = (u, n) => Math.min(n - 1, Math.max(0, Math.round(u * (n - 1))));
// Each step gives [contact frame, touch frame, press frame index or -1].
const P = (k) => [press(k), touch(k), k];
const STEPS = [
  [0.7, () => P(0)],                                                   // rest: the section view, bodies apart
  [1.5, (u) => P(idx(ease(u), PRESS))],                                // press
  [0.9, () => P(PRESS - 1)],                                           // hold
  [1.1, (u) => P(idx(1 - ease(u), PRESS))],                            // release
];
const FIRST_CONTACT = 3; // the first press frame where the ball overlaps the pad
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const TOTAL = STEPS.reduce((a, [d]) => a + d, 0);

function at(t) {
  t %= TOTAL;
  for (const [d, fn] of STEPS) {
    if (t < d) return fn(t / d);
    t -= d;
  }
  return STEPS[0][1](0);
}

// The calibration panel on the same clock: the rig's indenter presses in with the middle panel's press, holds, and
// releases back to a small gap while the middle panel rests (frames by gap: assets/js/rig.js).
// The consistency panel's three hands are static.
const RIG_REST_MM = 3; // the gap the indenter rests at between presses
const T_PRESS = 0.7, T_HOLD = 2.2, T_RELEASE = 3.1; // the middle panel's phase boundaries (STEPS)
function rigFrame(t) {
  const gap = (u) => RIG_REST_MM + (RIG_MIN_GAP - RIG_REST_MM) * ease(clamp01(u)); // u = 0 at rest, 1 pressed in
  if (t < T_PRESS) return rigAtGap(gap(0));
  if (t < T_HOLD) return rigAtGap(gap((t - T_PRESS) / (T_HOLD - T_PRESS)));
  if (t < T_RELEASE) return rigAtGap(gap(1));
  return rigAtGap(gap(1 - (t - T_RELEASE) / (TOTAL - T_RELEASE)));
}

async function preload(urls) {
  await Promise.all(urls.map((u) => new Promise((ok) => { const i = new Image(); i.onload = i.onerror = ok; i.src = u; })));
}

async function main() {
  const contact = svg.querySelector(".ov-contact-img");
  const tile = svg.querySelector(".ov-touch-img");
  if (!contact || !tile) return;
  const pulse = svg.querySelector(".ov-pulse");
  const rig = svg.querySelector(".ov-rig-img");
  // The force-pair tile, as in Figure 2 (splitfig.js): the arrows grow with the solver force once the bodies overlap.
  const arrows = [["up", -1, 27], ["down", 1, 35]].map(([dir, sign, y0]) =>
    [svg.querySelector(`.ov-f-${dir}`), svg.querySelector(`.ov-fh-${dir}`), sign, y0]);
  const drawForce = (f) => {
    const F = f < 0 ? 0 : Math.pow(clamp01((f - (FIRST_CONTACT - 1)) / (PRESS - FIRST_CONTACT)), 1.5);
    const L = F < 0.03 ? 0 : 3 + 14 * F;
    for (const [line, head, sign, y0] of arrows) {
      if (!line || !head) continue;
      const y = (y0 + sign * L).toFixed(1);
      line.setAttribute("y2", y);
      line.style.opacity = L ? 1 : 0; // a zero-length line would draw its round caps as dots
      head.setAttribute("transform", `translate(31 ${y})`);
      head.style.opacity = L ? 1 : 0;
    }
  };
  const sides = (t) => {
    t = ((t % TOTAL) + TOTAL) % TOTAL;
    if (rig) { const u = rigUrl(rigFrame(t)); if (rig.getAttribute("href") !== u) rig.setAttribute("href", u); }
  };
  let wasTouching = false;
  const show = ([c, k, f]) => {
    if (contact.getAttribute("href") !== c) contact.setAttribute("href", c);
    if (tile.getAttribute("href") !== k) tile.setAttribute("href", k);
    // The leaders draw out from the contact surface as it forms, and the "same pressure" note follows.
    const p = f < 0 ? 0 : clamp01((f - FIRST_CONTACT + 1) / 4);
    const p2 = f < 0 ? 0 : clamp01((f - FIRST_CONTACT - 2) / 3);
    svg.style.setProperty("--ov-p", p.toFixed(3));
    svg.style.setProperty("--ov-p2", p2.toFixed(3));
    drawForce(f);
    const touching = f >= FIRST_CONTACT;
    if (touching && !wasTouching && pulse) { pulse.classList.remove("on"); void pulse.getBBox(); pulse.classList.add("on"); }
    wasTouching = touching;
  };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { show(P(PRESS - 1)); sides(T_HOLD); return; }
  show(P(0));
  sides(0);
  const urls = [].concat([...Array(PRESS).keys()].flatMap((k) => [press(k), touch(k)]),
    [...Array(RIG_COUNT).keys()].filter((k) => k >= rigAtGap(RIG_REST_MM)).map(rigUrl));
  await preload(urls);
  let visible = false, raf = 0, t0 = 0, elapsed = 0;
  const loop = (now) => {
    const t = elapsed + (now - t0) / 1000;
    show(at(t));
    sides(t);
    raf = visible ? requestAnimationFrame(loop) : 0;
  };
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !raf) { t0 = performance.now(); raf = requestAnimationFrame(loop); }
    else if (!visible && raf) { elapsed += (performance.now() - t0) / 1000; cancelAnimationFrame(raf); raf = 0; }
  }, { threshold: 0.2 }).observe(svg);
}

if (svg) main().catch((err) => console.error("overview animation:", err));
