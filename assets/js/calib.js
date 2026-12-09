// Figure 9 (#calib-fig): the rig render plays the indenter approaching and pressing in, while the measured
// force traces draw out step by step and the rig's reference map follows the same step.
// Data: the 4 mm hemisphere example of the accuracy benchmark (data/benchmarks/accuracy.json), which the force
// figure below also uses: hardware.wrench is [Fx, Fy, Fz, Tx, Ty, Tz] per step; the figure plots the force only, and maps_seq holds the
// rig's reference map per step (computed from the indenter pose, not measured).

const fig = document.getElementById("calib-fig");
import { RIG_COUNT, RIG_TOUCH, RIG_MAX_GAP, rigAtGap, rigUrl as renderUrl } from "./rig.js?v=1";
const STEP_S = 0.085, APPROACH_S = 0.7, RETRACT_S = 0.5, HOLD_S = 0.6;
const NS = "http://www.w3.org/2000/svg";
const ease = (u) => u * u * (3 - 2 * u);
const COLORS = ["#6A2A85", "#E46A45", "#2B2C7C"]; // x, y, z: z (the press axis) in the site's indigo

const LUT = (() => {
  const stops = [[0, "#232A50"], [0.22, "#2B2C7C"], [0.42, "#6A2A85"], [0.6, "#B3306E"], [0.78, "#E46A45"], [0.9, "#F2A33A"], [1, "#FCE7B0"]]
    .map(([t, hex]) => [t, [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))]);
  const lut = new Uint8ClampedArray(256 * 3);
  for (let v = 0; v < 256; v++) {
    const t = v / 255;
    let k = 1;
    while (k < stops.length - 1 && t > stops[k][0]) k++;
    const [t0, c0] = stops[k - 1], [t1, c1] = stops[k];
    const f = Math.min(Math.max((t - t0) / (t1 - t0), 0), 1);
    for (let j = 0; j < 3; j++) lut[v * 3 + j] = c0[j] + (c1[j] - c0[j]) * f;
  }
  return lut;
})();

const el = (tag, attrs = {}, text) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text != null) n.textContent = text;
  return n;
};

// One small multi-line plot: three series over all steps, cycle boundaries as faint gaps, a cursor at the current step.
function plot(svg, series, unit, title, labels) {
  // Draw in CSS pixels at the rendered width, so labels match the page's other charts at every size.
  const W = Math.max(300, Math.round(svg.getBoundingClientRect().width)) || 460, H = 140, L = 40, R = 16, T = 28, B = 10;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const n = series[0].length;
  const lo = Math.min(0, ...series.flat()), hi = Math.max(...series.flat());
  const x = (i) => L + (i / (n - 1)) * (W - L - R);
  const y = (v) => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B);
  svg.append(el("text", { class: "cb-ptitle", x: L, y: 15 }, `${title} (${unit})`));
  // A fixed legend, top right: labels at the line ends collide when two series sit near zero.
  labels.forEach((lab, j) => {
    const lx = W - R - (labels.length - j) * 56;
    svg.append(el("circle", { cx: lx, cy: 10, r: 4, fill: COLORS[j] }));
    svg.append(el("text", { class: "cb-leg", x: lx + 8, y: 15, fill: COLORS[j] }, lab));
  });
  svg.append(el("line", { class: "cb-axis", x1: L, x2: W - R, y1: y(0), y2: y(0) }));
  const tick = (v) => {
    svg.append(el("text", { class: "cb-tick", x: L - 7, y: y(v) + 5, "text-anchor": "end" }, `${Math.round(v)}`));
  };
  tick(0); // only ticks at least 14 px from zero, so labels never overlap
  if (y(0) - y(hi) >= 14) tick(hi);
  if (y(lo) - y(0) >= 14) tick(lo);
  const lines = series.map((s, j) => {
    const p = el("polyline", { class: "cb-line", stroke: COLORS[j], points: "" });
    svg.append(p);
    return p;
  });
  const ends = series.map((s, j) => {
    const g = el("g", { class: "cb-end" });
    g.append(el("circle", { r: 3, fill: COLORS[j] }));
    svg.append(g);
    return g;
  });
  const cursor = el("line", { class: "cb-cursor", y1: T - 4, y2: H - B });
  svg.append(cursor);
  return (upto) => {
    series.forEach((s, j) => {
      lines[j].setAttribute("points", s.slice(0, upto + 1).map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" "));
      ends[j].setAttribute("transform", `translate(${x(upto).toFixed(1)} ${y(s[upto]).toFixed(1)})`);
    });
    cursor.setAttribute("x1", x(upto));
    cursor.setAttribute("x2", x(upto));
  };
}

async function main() {
  const data = await fetch(fig.dataset.src).then((r) => r.json());
  const ex = data.examples.find((e) => e.family === "general" && e.indenter === "hemisphere_D4");
  if (!ex) return;
  const w = ex.hardware.wrench;
  const n = w.length, perCycle = ex.steps_per_cycle, cycles = Math.round(n / perCycle);
  const force = [0, 1, 2].map((i) => w.map((r) => r[i]));
  const drawF = plot(fig.querySelector(".cb-force"), force, "N", "Force", ["Fx", "Fy", "Fz"]);

  // Reference maps, one 60x60 block per step (the first map of each frame in the sequence file).
  const info = ex.maps_seq;
  const version = new URL(fig.dataset.src, location.href).search;
  const bytes = new Uint8Array(await fetch(`data/benchmarks/${info.file}${version}`).then((r) => r.arrayBuffer()));
  const per = info.bytes_per_frame;
  const canvas = fig.querySelector(".cb-map"), ctx = canvas.getContext("2d");
  const img = ctx.createImageData(60, 60);
  fig.querySelector(".cb-mmmax").textContent = info.mm_max.toFixed(2);
  const drawMap = (k) => {
    const off = k * per;
    for (let i = 0; i < 3600; i++) {
      const v = bytes[off + i];
      img.data[4 * i] = LUT[3 * v]; img.data[4 * i + 1] = LUT[3 * v + 1]; img.data[4 * i + 2] = LUT[3 * v + 2]; img.data[4 * i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  };

  // Render frame for a step: the press depth grows roughly as load^(2/3) (Hertzian), scaled per cycle.
  const peakOf = (c) => Math.max(...force[2].slice(c * perCycle, (c + 1) * perCycle), 1e-6);
  const pressFrame = (k) => {
    const c = Math.floor(k / perCycle), u = Math.max(0, force[2][k]) / peakOf(c);
    return RIG_TOUCH + Math.round(Math.pow(u, 2 / 3) * (RIG_COUNT - 1 - RIG_TOUCH));
  };
  const render = fig.querySelector(".cb-render");
  const setRender = (f) => { const u = renderUrl(Math.min(RIG_COUNT - 1, Math.max(0, f))); if (render.getAttribute("src") !== u) render.setAttribute("src", u); };

  // Timeline: per cycle, approach, the steps, a hold, then retract.
  const plan = [];
  for (let c = 0; c < cycles; c++) {
    plan.push({ d: APPROACH_S, fn: (u) => { setRender(rigAtGap(RIG_MAX_GAP * (1 - ease(u)))); show(c * perCycle); } });
    plan.push({ d: STEP_S * perCycle, fn: (u) => { const k = c * perCycle + Math.min(perCycle - 1, Math.floor(u * perCycle)); setRender(pressFrame(k)); show(k); } });
    plan.push({ d: HOLD_S, fn: () => { const k = (c + 1) * perCycle - 1; setRender(pressFrame(k)); show(k); } });
    plan.push({ d: RETRACT_S, fn: (u) => { setRender(rigAtGap(RIG_MAX_GAP * ease(u))); show((c + 1) * perCycle - 1); } });
  }
  const total = plan.reduce((a, s) => a + s.d, 0);
  let shown = -1;
  function show(k) {
    if (k === shown) return;
    shown = k;
    drawF(k); drawMap(k);
  }
  const at = (t) => {
    t = Math.max(0, t) % total; // a frame's timestamp can precede the observer's start time
    for (const s of plan) { if (t < s.d) return s.fn(t / s.d); t -= s.d; }
  };

  for (let k = 0; k < RIG_COUNT; k++) { const i = new Image(); i.src = renderUrl(k); }
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { const k = n - 1; setRender(pressFrame(k)); show(k); return; }
  at(0);
  let visible = false, raf = 0, t0 = 0, elapsed = 0;
  const loop = (now) => { at(elapsed + (now - t0) / 1000); raf = visible ? requestAnimationFrame(loop) : 0; };
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !raf) { t0 = performance.now(); raf = requestAnimationFrame(loop); }
    else if (!visible && raf) { elapsed += (performance.now() - t0) / 1000; cancelAnimationFrame(raf); raf = 0; }
  }, { threshold: 0.2 }).observe(fig);
}

if (fig) main().catch((err) => console.error("calibration figure:", err));
