// Figure 2 (#split-fig): the unified model and separate models play the hero's press on one clock.
// Both panels animate the same way: as the bodies make contact, the contact marker appears and the two lines draw out
// from it to the sim physics tile and the tactile signal tile; once both arrive, the unified panel draws the link
// between them ("same pressure") and the separate panel shows its absence ("not coupled"). The sim physics tile's arrows
// grow with the solver force. Unified: the section-cut contact frames and the touch map follow the press. Separate:
// the uncut frames, and a tactile map that lags the press and settles lower, as a stand-in for a separately computed map.

const fig = document.getElementById("split-fig");
const BASE = "assets/img/overview/anim/";
const V = "?v=2";
const PRESS = 20, FIRST_CONTACT = 3;
const pad2 = (k) => String(k).padStart(2, "0");
const contactUrl = (k) => `${BASE}frame_contact_${pad2(k)}.webp${V}`;
const wholeUrl = (k) => `${BASE}frame_whole_${pad2(k)}.webp${V}`;
const touchUrl = (k) => `${BASE}touch_${pad2(k)}.webp${V}`;

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (u) => u * u * (3 - 2 * u);
const REST = 0.5, DOWN = 1.4, HOLD = 1.2, UP = 1.1;
const TOTAL = REST + DOWN + HOLD + UP;
const LAG = 0.35, MAP_DEPTH = 0.7; // separate models: the map's delay (s) and how far it develops

function depth(t) {
  t = ((t % TOTAL) + TOTAL) % TOTAL;
  if (t < REST) return 0;
  t -= REST;
  if (t < DOWN) return ease(t / DOWN);
  t -= DOWN;
  if (t < HOLD) return 1;
  t -= HOLD;
  return 1 - ease(Math.min(1, t / UP));
}
const frameOf = (d) => Math.round(clamp01(d) * (PRESS - 1));
// Force grows once the bodies overlap, faster than linearly, as the overlap volume does.
const forceOf = (d) => Math.pow(clamp01((d * (PRESS - 1) - (FIRST_CONTACT - 1)) / (PRESS - FIRST_CONTACT)), 1.5);

// Line clip: from the contact marker (x = 70) to the tiles (x = 320). Link clip: from the top tile down (y = 94 to 172).
const LINE_X0 = 66, LINE_X1 = 320, CONN_H = 78;

function panel(root) {
  const q = (s) => root.querySelector(s);
  const lines = q(".sp-clip-lines"), conn = q(".sp-clip-conn"), svg = q("svg");
  const arrows = [["up", -1, 27], ["down", 1, 35]].map(([dir, sign, y0]) => [q(`.sp-f-${dir}`), q(`.sp-fh-${dir}`), sign, y0]);
  return {
    body: q(".sp-body-img"), touch: q(".sp-touch-img"),
    // p: the contact has formed (0..1); p2: both lines have arrived (0..1); f: solver force (0..1).
    draw(p, p2, f) {
      svg.style.setProperty("--sp-p", p.toFixed(3));
      svg.style.setProperty("--sp-p2", p2.toFixed(3));
      lines.setAttribute("width", (LINE_X0 + (LINE_X1 - LINE_X0) * p).toFixed(1));
      conn.setAttribute("height", (CONN_H * p2).toFixed(1));
      const L = f < 0.03 ? 0 : 3 + 14 * f; // the heads stay inside the 62 px tile
      for (const [line, head, sign, y0] of arrows) {
        const y = (y0 + sign * L).toFixed(1);
        line.setAttribute("y2", y);
        line.style.opacity = L ? 1 : 0; // a zero-length line would draw its round caps as dots
        head.setAttribute("transform", `translate(31 ${y})`);
        head.style.opacity = L ? 1 : 0;
      }
    },
  };
}

function main() {
  const U = panel(fig.querySelector(".sp-linked")), S = panel(fig.querySelector(".sp-split"));
  const set = (img, url) => { if (img.getAttribute("href") !== url) img.setAttribute("href", url); };

  const show = (t) => {
    const d = depth(t), k = frameOf(d), f = forceOf(d);
    const p = clamp01((k - FIRST_CONTACT + 1) / 4), p2 = clamp01((k - FIRST_CONTACT - 2) / 3);
    set(U.body, contactUrl(k));
    set(U.touch, touchUrl(k));
    U.draw(p, p2, f);
    set(S.body, wholeUrl(k));
    set(S.touch, touchUrl(frameOf(depth(t - LAG) * MAP_DEPTH)));
    S.draw(p, p2, f);
  };

  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { show(REST + DOWN + HOLD / 2); return; }
  [...Array(PRESS).keys()].flatMap((k) => [contactUrl(k), wholeUrl(k), touchUrl(k)]).forEach((u) => { const i = new Image(); i.src = u; });
  show(0);
  let visible = false, raf = 0, t0 = 0, elapsed = 0;
  const loop = (now) => { show(elapsed + Math.max(0, now - t0) / 1000); raf = visible ? requestAnimationFrame(loop) : 0; };
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !raf) { t0 = performance.now(); raf = requestAnimationFrame(loop); }
    else if (!visible && raf) { elapsed += (performance.now() - t0) / 1000; cancelAnimationFrame(raf); raf = 0; }
  }, { threshold: 0.2 }).observe(fig);
}

if (fig) main();
