// Figure 10: per-indenter force traces, the rig's measured force against the tactile simulation,
// from data/benchmarks/accuracy.json.

const root = document.querySelector("[data-acc]");
const SVG = "http://www.w3.org/2000/svg";
const SIMS = [
  { key: "newton_hydro", short: "Tactile simulation (ours)", cls: "ours" },
  { key: "tacmap_physx", short: "TacMap", cls: "base" },
  { key: "tacsl_physx", short: "TacSL", cls: "tsl" },
  { key: "mjlab", short: "mjlab", cls: "mj" },
];
// Only the tactile simulation is drawn against the measured force; the baselines are compared in Figures 3 to 5.
const simsOf = (ex) => SIMS.filter((sim) => ex.simulators[sim.key] && sim.cls === "ours");
const AXIS = { fx: 0, fy: 1, fz: 2 };
const AXIS_LABEL = { fx: "Fx (N)", fy: "Fy (N)", fz: "Fz (N)" };
// Broad contacts first, sharp ones last.
const INDENTER_ORDER = ["plate", "hemisphere_D4", "cylinder_D1", "edge_1", "pyramid_8.5"];
const INDENTER_NAME = {
  plate: "Flat plate",
  hemisphere_D4: "Hemisphere",
  cylinder_D1: "Cylinder",
  edge_1: "Edge",
  "pyramid_8.5": "Pyramid",
};
const MOUNT = { horizontal: "straight on", oblique: "obliquely", right: "from the side", left: "from the side", m10deg: "tilted 10°", robot: "by the robot" };

const fmt = (v, d = 1) => v.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
const scaleText = (v) => (v >= 10 ? fmt(v, 0) : v >= 1 ? fmt(v, 1) : fmt(v, 2));

function s(tag, attrs = {}, text) {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "text") node.textContent = v;
    else node.setAttribute(k, v);
  }
  node.append(...children);
  return node;
}

function niceStep(raw) {
  const mag = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= raw);
}

// "main" picks the axis that carries most of the measured force in this recording.
function axisOf(ex, comp) {
  if (comp !== "main") return comp;
  const peak = [0, 1, 2].map((i) => Math.max(...ex.hardware.wrench.map((w) => Math.abs(w[i]))));
  return ["fx", "fy", "fz"][peak.indexOf(Math.max(...peak))];
}

// Same stops as the site's deformation ramp (--ramp in site.css), as a 256-entry lookup.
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

// 60x60 maps by key, then mjlab's own taxel grid last.
const MAP_SOURCES = [
  { key: "hardware", title: "Hardware ground truth", cls: "hw" },
  { key: "newton_hydro", title: "Tactile simulation", cls: "ours" },
  { key: "tacmap_physx", title: "TacMap", cls: "base" },
  { key: "tacsl_physx", title: "TacSL", cls: "tsl" },
  { key: "mjlab", title: "mjlab (70 taxels)", cls: "mj", grid: true },
];
const mapSourcesOf = (ex) => MAP_SOURCES.filter((src) => src.key === "hardware" || (src.key === "newton_hydro" && ex.simulators[src.key]));
// Map files share the JSON's cache tag.
const DATA_VERSION = new URL(root?.dataset.acc ?? "", location.href).search;
const seqCache = new Map();

// Per-frame maps from the benchmark export: per frame, the 60x60 maps in the order of
// maps_seq.maps_60x60, then mjlab's grid; uint8 scaled to 0..mm_max.
async function loadSequence(ex) {
  const info = ex.maps_seq;
  if (!info) return null;
  if (!seqCache.has(info.file)) {
    seqCache.set(info.file, fetch(`data/benchmarks/${info.file.replace(/^.*benchmarks\//, "")}${DATA_VERSION}`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
      .then((buf) => new Uint8Array(buf)));
  }
  const bytes = await seqCache.get(info.file);
  const [gr, gc] = info.grids?.mjlab ?? ex.simulators.mjlab.grid_shape;
  const nBig = info.maps_60x60.length;
  const per = info.bytes_per_frame ?? (nBig * 3600 + gr * gc);
  if (bytes.length < per * info.frames) throw new Error("short map file");
  return {
    frames: info.frames,
    mmMax: info.mm_max,
    frameIndex: info.frame_index_into_wrench ?? Array.from({ length: info.frames }, (_, i) => i),
    grid: [gr, gc],
    placement: info.grids_in_image?.mjlab ?? null,
    has: (key) => info.maps_60x60.includes(key),
    big: (f, key) => { const s = info.maps_60x60.indexOf(key); return bytes.subarray(f * per + s * 3600, f * per + (s + 1) * 3600); },
    small: (f) => bytes.subarray(f * per + nBig * 3600, f * per + nBig * 3600 + gr * gc),
  };
}

// Static fallback: the single largest-force frame already in accuracy.json.
function staticSequence(ex) {
  const [gr, gc] = ex.simulators.mjlab.grid_shape;
  const src = (key) => (key === "hardware" ? ex.hardware : ex.simulators[key])?.map_60x60_mm;
  const keys = mapSourcesOf(ex).filter((s) => !s.grid && src(s.key)).map((s) => s.key);
  const maps = Object.fromEntries(keys.map((k) => [k, src(k).flat()]));
  const mm = Math.max(...Object.values(maps).flat(), ...ex.simulators.mjlab.grid_mm, 1e-6);
  const q = (arr) => Uint8Array.from(arr, (v) => Math.round(Math.min(Math.max(v / mm, 0), 1) * 255));
  const big = Object.fromEntries(keys.map((k) => [k, q(maps[k])])), small = q(ex.simulators.mjlab.grid_mm);
  return { frames: 1, mmMax: mm, frameIndex: null, grid: [gr, gc], placement: ex.maps_seq?.grids_in_image?.mjlab ?? null, has: (k) => k in big, big: (f, k) => big[k], small: () => small };
}

function paint(canvas, values, rows, cols) {
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(cols, rows);
  for (let i = 0; i < rows * cols; i++) {
    const v = values[i];
    img.data[i * 4] = LUT[v * 3]; img.data[i * 4 + 1] = LUT[v * 3 + 1]; img.data[i * 4 + 2] = LUT[v * 3 + 2]; img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

// mjlab's taxels drawn as squares at their positions in the 60x60 image frame, so all four
// maps share one orientation; cells outside its grid stay in the "no taxel" colour.
const PLACED_PX = 4; // canvas pixels per 60x60 image cell
function paintPlaced(canvas, values, placement) {
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#121a2b";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const sr = placement.step_along_grid_rows_row_col, sc = placement.step_along_grid_cols_row_col;
  const hgt = Math.max(Math.abs(sr[0]), Math.abs(sc[0])) * PLACED_PX;
  const wid = Math.max(Math.abs(sr[1]), Math.abs(sc[1])) * PLACED_PX;
  placement.centers_row_col.forEach(([r, c], i) => {
    const v = values[i];
    ctx.fillStyle = `rgb(${LUT[v * 3]},${LUT[v * 3 + 1]},${LUT[v * 3 + 2]})`;
    ctx.fillRect((c + 0.5) * PLACED_PX - wid / 2, (r + 0.5) * PLACED_PX - hgt / 2, wid - 1, hgt - 1);
  });
}

function mapStrip(ex) {
  const [gr, gc] = ex.simulators.mjlab.grid_shape;
  const sources = mapSourcesOf(ex);
  const canvases = sources.map((src) => h("canvas", { width: String(src.grid ? gc : 60), height: String(src.grid ? gr : 60), role: "img", "aria-label": `${src.title} deformation map` }));
  const grid = canvases[sources.findIndex((s) => s.grid)];
  const scale = h("span", { class: "acc-map-scale" });
  const strip = h("div", { class: "acc-strip", style: `--maps: ${sources.length}` },
    ...sources.map((src, k) => h("figure", {}, canvases[k], h("figcaption", { text: src.title }))),
    h("p", { class: "acc-scale" }, h("span", { class: "ramp", "aria-hidden": "true" }), scale),
    // Notes in the data file are about the baselines' maps, which this section does not show.
    ...(ex.notes ?? []).filter((t) => !/mjlab|TacMap|TacSL|PhysX/.test(t)).map((t) => h("p", { class: "acc-map-note", text: t })));
  let seq = null;
  const draw = (f) => {
    if (!seq) return;
    sources.forEach((src, k) => { if (!src.grid && seq.has(src.key)) paint(canvases[k], seq.big(f, src.key), 60, 60); });
    if (!grid) return;
    if (seq.placement) paintPlaced(grid, seq.small(f), seq.placement);
    else paint(grid, seq.small(f), gr, gc);
  };
  const ready = loadSequence(ex).catch(() => null).then((loaded) => {
    seq = loaded ?? staticSequence(ex);
    if (seq.placement && grid) { grid.width = 60 * PLACED_PX; grid.height = 60 * PLACED_PX; }
    scale.textContent = `0 to ${fmt(seq.mmMax, 2)} mm${seq.frames === 1 ? ", at the frame of largest force" : ""}`;
    draw(0);
    return seq;
  });
  return { strip, draw, ready };
}

function series(ex, comp, scale) {
  const i = AXIS[comp];
  const out = [{ cls: "hw", name: "Hardware ground truth", values: ex.hardware.wrench.map((w) => w[i]) }];
  for (const sim of simsOf(ex)) {
    const d = ex.simulators[sim.key];
    // "native": each simulator's own output, unscaled; only outputs already in newtons are drawn.
    if (scale === "native" && d.force_units_as_configured !== "N") continue;
    const k = scale === "native" ? 1 : d[scale];
    out.push({ cls: sim.cls, name: sim.short, values: d.wrench_as_configured.map((w) => w[i] * k) });
  }
  return out;
}

// Total RMS force error over the plotted presses: Fx, Fy and Fz together,
// sqrt(mean over frames of |F_sim - F_hw|^2), in N, under the same scale as the plot.
function rmsTotal(ex, scale) {
  const hw = ex.hardware.wrench;
  return simsOf(ex).flatMap((sim) => {
    const d = ex.simulators[sim.key];
    if (scale === "native" && d.force_units_as_configured !== "N") return [];
    const k = scale === "native" ? 1 : d[scale];
    let sum = 0;
    d.wrench_as_configured.forEach((w, f) => { for (let i = 0; i < 3; i++) sum += (w[i] * k - hw[f][i]) ** 2; });
    return [{ sim, rms: Math.sqrt(sum / hw.length) }];
  });
}

function rmsRow(ex, scale) {
  const [row] = rmsTotal(ex, scale);
  return row ? h("span", { class: "acc-rms" }, "Total RMS error ", h("b", { text: `${fmt(row.rms, 2)} N` })) : h("span");
}

function plot(holder, ex, comp, scale) {
  const W = 420, H = 236, M = { top: 12, right: 10, bottom: 38, left: 56 };
  const lines = series(ex, comp, scale);
  const n = lines[0].values.length;
  // One force range for every plot, so the same error looks the same size on any indenter and axis.
  let { lo, hi } = RANGE;
  const x = (i) => M.left + (W - M.left - M.right) * i / (n - 1);
  const y = (v) => M.top + (H - M.top - M.bottom) * (1 - (v - lo) / (hi - lo));
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${AXIS_LABEL[comp]} over the presses: hardware ground truth and tactile simulation` });

  const step = niceStep((hi - lo) / 4);
  const d = step < 1 ? (step < 0.1 ? 2 : 1) : 0;
  const grid = s("g", { class: "grid" });
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) {
    const zero = Math.abs(v) < step * 1e-6;
    grid.append(s("line", { x1: M.left, x2: W - M.right, y1: y(v), y2: y(v), class: zero ? "zero" : "" }));
    grid.append(s("text", { x: M.left - 9, y: y(v) + 6, "text-anchor": "end" }, fmt(zero ? 0 : v, d)));
  }
  svg.append(grid);
  const cycle = ex.steps_per_cycle;
  const axis = s("g", { class: "axis" });
  for (let k = 0; k * cycle < n; k++) {
    axis.append(s("text", { x: x(Math.min((k + 0.5) * cycle, n - 1)), y: H - M.bottom + 26, "text-anchor": "middle" }, `Press ${k + 1}`));
    if (k > 0) grid.append(s("line", { x1: x(k * cycle - 0.5), x2: x(k * cycle - 0.5), y1: M.top, y2: H - M.bottom, class: "cycle" }));
  }
  const midY = (M.top + H - M.bottom) / 2;
  axis.append(s("text", { x: 13, y: midY, "text-anchor": "middle", transform: `rotate(-90 13 ${midY})`, class: "axis-title" }, AXIS_LABEL[comp]));
  svg.append(axis);

  // Hardware last, so the ground truth sits on top.
  for (const l of [...lines.slice(1), lines[0]]) {
    const path = l.values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
    svg.append(s("path", { d: path, class: `line ${l.cls}` }));
  }
  const playhead = s("line", { class: "playhead", y1: M.top, y2: H - M.bottom, visibility: "hidden" });
  const cross = s("line", { class: "cross", y1: M.top, y2: H - M.bottom, visibility: "hidden" });
  svg.append(playhead);
  const hit = s("rect", { x: M.left, y: M.top, width: W - M.left - M.right, height: H - M.top - M.bottom, class: "hit" });
  svg.append(cross, hit);
  holder.append(svg);

  const tip = h("div", { class: "chart-tip" });
  tip.hidden = true;
  holder.append(tip);
  hit.addEventListener("pointermove", (ev) => {
    const box = svg.getBoundingClientRect();
    const i = Math.round(((ev.clientX - box.left) * W / box.width - M.left) / (W - M.left - M.right) * (n - 1));
    if (i < 0 || i >= n) return;
    cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", "visible");
    tip.innerHTML = lines.map((l) => `<span><i class="key key-${l.cls}"></i>${l.name} ${fmt(l.values[i], 2)} N</span>`).join("");
    tip.hidden = false;
    tip.style.left = `${Math.min(Math.max(x(i) / W * 100, 22), 78)}%`;
  });
  hit.addEventListener("pointerleave", () => { tip.hidden = true; cross.setAttribute("visibility", "hidden"); holder.dispatchEvent(new CustomEvent("scrub", { detail: null })); });
  hit.addEventListener("pointermove", (ev) => {
    const box = svg.getBoundingClientRect();
    const i = Math.round(((ev.clientX - box.left) * W / box.width - M.left) / (W - M.left - M.right) * (n - 1));
    if (i >= 0 && i < n) holder.dispatchEvent(new CustomEvent("scrub", { detail: i }));
  });
  return (i) => {
    if (i === null) { playhead.setAttribute("visibility", "hidden"); return; }
    playhead.setAttribute("x1", x(i)); playhead.setAttribute("x2", x(i)); playhead.setAttribute("visibility", "visible");
  };
}

let RANGE = { lo: 0, hi: 1 }; // set in main() from every example
// Recommended pad-stiffness randomization range, Pa/m: min to max of the per-recording linear-law fits on the full
// calibration set, rounded outward.
const RECOMMENDED = { general: [2.4e8, 2.7e9], thumb: [2.6e8, 4.0e9] };
const sci = (v) => { const e = Math.floor(Math.log10(v)); return `${(v / 10 ** e).toFixed(1)}×10${String(e).replace(/\d/g, (c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[c])}`; };
const players = new Set();
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

function card(ex, chosen, scale) {
  const comp = axisOf(ex, chosen);
  const holder = h("div", { class: "chart-plot acc-plot" });
  const setPlayhead = plot(holder, ex, comp, scale);
  const peak = Math.max(...ex.hardware.wrench.map((w) => Math.hypot(w[0], w[1], w[2]))); // total force, whatever the press direction
  const scales = scale === "native" ? null : simsOf(ex).map((sim) => `${sim.short} ×${scaleText(ex.simulators[sim.key][scale])}`).join(", ");
  const unitless = simsOf(ex).filter((sim) => ex.simulators[sim.key].force_units_as_configured !== "N").map((sim) => sim.short);
  // For the tactile simulation the scale is a pad stiffness (scale x the replay's 1e9 Pa/m), compared with the recommended range.
  const kh = ex.simulators.newton_hydro?.[scale] * 1e9;
  const [rlo, rhi] = RECOMMENDED[ex.family];
  const where = kh < rlo ? `below the recommended range (${fmt(rlo / kh, 1)}× under its lower end)`
    : kh > rhi ? `above the recommended range (${fmt(kh / rhi, 1)}× its upper end)` : "inside the recommended range";
  const outside = kh && (kh < rlo || kh > rhi) ? `, ${where}` : "";
  const scaleNote = scale === "trial_scale" && kh
    ? `Fitted pad stiffness ${sci(kh)} Pa/m${outside}`
    : `${scale === "family_scale" ? "Scale factor per sensor family" : "Best-fit scale factor"}: ${scales}`;
  const maps = mapStrip(ex);
  const fig = h("figure", { class: "acc-card" },
    h("div", { class: "acc-card-head" }, h("h4", { text: INDENTER_NAME[ex.case] ?? ex.case.replace(/_/g, " ") }), rmsRow(ex, scale)),
    holder,
    maps.strip);

  // Autoplay the map sequence with a playhead on the plot; hovering the plot scrubs it.
  const player = { frame: 0, scrub: null, seq: null, fig };
  maps.ready.then((seq) => {
    player.seq = seq;
    if (seq.frames > 1) players.add(player);
  });
  player.show = (f) => {
    maps.draw(f);
    setPlayhead(player.seq.frameIndex ? player.seq.frameIndex[f] : null);
  };
  holder.addEventListener("scrub", (ev) => {
    player.scrub = ev.detail;
    if (!player.seq || player.seq.frames === 1) return;
    if (ev.detail !== null) {
      const fi = player.seq.frameIndex;
      let best = 0;
      for (let k = 1; k < fi.length; k++) if (Math.abs(fi[k] - ev.detail) < Math.abs(fi[best] - ev.detail)) best = k;
      player.frame = best;
      player.show(best);
    }
  });
  return fig;
}

// A card plays only while some of it is on screen; checked directly each tick (a few
// cards), which avoids observer timing issues with cards built before they are attached.
function onScreen(el) {
  const box = el.getBoundingClientRect();
  return box.bottom > 0 && box.top < innerHeight && box.width > 0;
}

// One timer drives every card at 12 frames per second; hidden pages and off-screen cards skip.
setInterval(() => {
  if (document.hidden) return;
  for (const p of players) {
    if (!p.fig.isConnected) { players.delete(p); continue; }
    if (p.scrub !== null || reduceMotion.matches || !onScreen(p.fig)) continue;
    p.frame = (p.frame + 1) % p.seq.frames;
    try {
      p.show(p.frame);
    } catch (err) {
      players.delete(p); // one bad card must not stop the others
      console.error("accuracy maps:", err);
    }
  }
}, 1000 / 12);

async function main() {
  const data = await (await fetch(root.dataset.acc)).json();
  // The tactile simulation's line comes from the Newton calibration replay (data-acc-n19), scaled by each
  // recording's own best-fit pad stiffness over all its scored frames, the metric behind the recommended range.
  if (root.dataset.accN19) {
    const n19 = await (await fetch(root.dataset.accN19)).json();
    for (const r of n19.examples) {
      const ex = data.examples.find((e) => e.family === r.family && e.indenter === r.indenter);
      const sim = ex?.simulators.newton_hydro;
      if (!sim || r.force_at_ref_n.length !== ex.hardware.wrench.length) continue;
      sim.wrench_as_configured = r.force_at_ref_n;
      sim.trial_scale = r.recording_pad_kh_pa_per_m / n19.ref_pad_kh_pa_per_m;
    }
  }
  const defs = ["The example plots: one recording per sensor family and indenter, from an 87-recording subset.", "Forces are in newtons in the elastomer frame. Every plot shares one force range, so equal errors look equal on every indenter and axis."];
  root.querySelector(".acc-defs")?.append(...defs.map((t) => h("li", { text: t })));

  // Each recording is drawn at its own best-fit scale: for the tactile simulation, a pad stiffness inside the
  // range used for training randomization.
  const state = { family: "general", comp: "main", scale: "trial_scale" };
  const vals = data.examples.flatMap((e) => [0, 1, 2].flatMap((i) => series(e, ["fx", "fy", "fz"][i], state.scale).flatMap((l) => l.values)));
  const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals), pad = (hi - lo) * 0.04;
  RANGE = { lo: lo < 0 ? lo - pad : 0, hi: hi + pad };
  const grid = root.querySelector(".acc-grid");
  const render = () => {
    const examples = data.examples
      .filter((e) => e.family === state.family)
      .sort((a, b) => INDENTER_ORDER.indexOf(a.case) - INDENTER_ORDER.indexOf(b.case));
    grid.replaceChildren(...examples.map((e) => card(e, state.comp, state.scale)));
  };
  const family = root.querySelector("[data-acc-family]");
  family.addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    for (const o of family.querySelectorAll("button")) o.setAttribute("aria-pressed", String(o === b));
    state.family = b.dataset.v;
    render();
  });
  // No axis chosen: each plot shows its own main axis. Clicking the chosen axis again clears it.
  const comp = root.querySelector("[data-acc-comp]");
  comp.addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    state.comp = state.comp === b.dataset.v ? "main" : b.dataset.v;
    for (const o of comp.querySelectorAll("button")) o.setAttribute("aria-pressed", String(o.dataset.v === state.comp));
    render();
  });
  render();
}

if (root) main().catch((err) => {
  root.querySelector(".acc-grid").textContent = `Could not load the accuracy data (${err.message}).`;
});
