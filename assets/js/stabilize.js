// Beam and screw examples. The video shows the column cards with scenes and tactile maps; the CoP plots under it are
// drawn here from data/stabilize/<task>.json, kept in step with the video.
// Hovering a scene, a map, a plot line, a dropped region or a legend item dims everything else and explains it.

const NS = "http://www.w3.org/2000/svg";
const FINGER_NAMES = { thumb: "Thumb", index: "Index" };

const svgEl = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (parent) parent.append(n);
  return n;
};
const h = (tag, attrs = {}, html) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (html !== undefined) n.innerHTML = html;
  return n;
};

// One tooltip for the page, placed beside the pointer.
const tip = h("div", { class: "sx-tip", role: "tooltip", hidden: "" });
document.body.append(tip);
function showTip(html, x, y) {
  if (tip.dataset.html !== html) { tip.innerHTML = html; tip.dataset.html = html; }
  tip.hidden = false;
  const r = tip.getBoundingClientRect();
  let left = x + 16, top = y + 16;
  if (left + r.width > innerWidth - 8) left = x - r.width - 16;
  if (top + r.height > innerHeight - 8) top = y - r.height - 16;
  tip.style.left = `${Math.max(8, left)}px`;
  tip.style.top = `${Math.max(8, top)}px`;
}
const hideTip = () => { tip.hidden = true; };

const tipText = (title, line, rows = "") => `<b>${title}</b>${line ? `<span class="sx-tip-line">${line}</span>` : ""}${rows}`;

async function build(root) {
  const data = await (await fetch(root.dataset.stab)).json();
  const obj = data.object;
  const video = root.querySelector("video");
  const frame = root.querySelector(".sx-frame");
  const plots = root.querySelector(".sx-plots");
  const hots = root.querySelector(".sx-hots");
  const T = data.time;
  const tEnd = T[T.length - 1];
  const R = data.reach_mm;
  const fingers = Object.keys(data.columns[0].fingers);
  const L = data.layout;
  const [FW, FH] = L.frame;
  const noPlots = root.dataset.plots === "none"; // the video alone, with each column card closed at its bottom
  const legendImg = (key, cls = "") => {
    const src = root.querySelector(`.sx-legend li[data-key="${key}"] img`)?.getAttribute("src");
    return src ? `<img src="${src}" alt="" class="${cls}">` : "";
  };
  const row = (key, text, cls) => `<span class="sx-tip-row">${legendImg(key, cls)}${text}</span>`;

  // ---------- one frame per column, drawn over the video's baked card border and the plots under it ----------
  // The video's cards are cut open at the bottom; these HTML frames trace the same outer edges (border centred on
  // the panel box: 6.25 px for Newton, 2.08 px for the others, at 1920 px wide) from the card's top down to the
  // bottom of the plots, so each column is one card with one border, with no join between video and plots.
  const stage = root.querySelector(".sx-stage");
  const BW = (c) => (c.key === "newton" ? 6.25 : 2.08);
  const OUTER = L.columns.map((c) => [c.panel[0] - BW(c) / 2, c.panel[1] - BW(c) / 2, c.panel[2] + BW(c) / 2]);
  const RADIUS = 14; // px at 1920, the baked cards' outer corner
  const k = () => frame.clientWidth / FW;
  const narrow = () => matchMedia("(max-width: 640px)").matches;
  const frames = h("div", { class: "sx-colframes", "aria-hidden": "true" });
  const frameEls = L.columns.map((c) => { const d = h("div", { class: `sx-colframe${c.key === "newton" ? " sx-ours" : ""}` }); frames.append(d); return d; });
  const veil = svgEl("svg", { class: "sx-veil", "aria-hidden": "true" });
  const veilPath = svgEl("path", { "fill-rule": "evenodd" }, veil);
  stage.append(frames, veil);
  const plotsBottom = () => (noPlots ? (FH - 6) * k() - 20 * k() : plots.offsetTop + plots.offsetHeight - 20 * k());
  const rr = ([l, t, r, b], rad) => `M${l + rad} ${t}H${r - rad}Q${r} ${t} ${r} ${t + rad}V${b - rad}Q${r} ${b} ${r - rad} ${b}H${l + rad}Q${l} ${b} ${l} ${b - rad}V${t + rad}Q${l} ${t} ${l + rad} ${t}Z`;
  // Dim everything in the figure except the given rectangles (stage pixels).
  const spotlight = (rects, rad = RADIUS) => {
    if (!rects || !rects.length) { stage.classList.remove("sx-lit"); return; }
    const W = stage.clientWidth, H = plotsBottom() + 20 * k();
    veil.setAttribute("viewBox", `0 0 ${W} ${H}`);
    veil.style.height = `${H}px`;
    veilPath.setAttribute("d", `M0 0H${W}V${H}H0Z` + rects.map((r) => rr(r, rad * k())).join(""));
    stage.classList.add("sx-lit");
  };
  const layoutFrames = () => {
    // On a phone the plot cards stack under the video with their own borders, so the frames stop at the video.
    const s = k(), bottom = noPlots ? (FH - 6) * s : narrow() ? FH * s + 2 : plotsBottom();
    L.columns.forEach((c, ci) => {
      const [l, t, r] = OUTER[ci], d = frameEls[ci];
      Object.assign(d.style, { left: `${l * s - 0.5}px`, top: `${t * s - 0.5}px`, width: `${(r - l) * s + 1}px`, height: `${bottom - t * s + 1}px`,
        borderWidth: `${BW(c) * s + 1}px`, borderRadius: `${RADIUS * s + 0.5}px` });
    });
  };

  // Hover boxes, from the frame's own layout: a map box takes in its "Thumb"/"Index" label to the left and above it.
  const boxes = L.columns.map((c) => {
    const labelLeft = c.scene[2] + 15;
    const map = (f) => { const [l, t, r, b] = c.maps[f]; return [Math.min(l, labelLeft) - 8, t - 28, r + 8, b + 8]; };
    return { scene: [c.scene[0] - 6, c.scene[1] - 6, c.scene[2] + 6, c.scene[3] + 6], maps: Object.fromEntries(fingers.map((f) => [f, map(f)])), panel: c.panel };
  });
  const pct = ([l, t, r, b]) => `left:${(100 * l) / FW}%;top:${(100 * t) / FH}%;width:${(100 * (r - l)) / FW}%;height:${(100 * (b - t)) / FH}%`;

  const task = obj === "beam" ? "The thumb and index hold the beam while its free end is pushed." : "The thumb shifts sideways to pivot the screw about its head.";
  data.columns.forEach((col, ci) => {
    const B = boxes[ci];
    const scene = h("div", { class: "sx-hot", style: pct(B.scene) });
    const sceneTip = tipText(col.name, task + (obj === "beam" ? " The blue arrow is the push." : ""));
    scene.addEventListener("pointermove", (e) => showTip(sceneTip, e.clientX, e.clientY));
    scene.addEventListener("pointerleave", hideTip);
    hots.append(scene);
    for (const f of fingers) {
      const m = h("div", { class: "sx-hot", style: pct(B.maps[f]) });
      const located = col.fingers[f].sim !== null;
      const rows = located
        ? row("sim_physics_cop", "Sim physics CoP") + row("tactile_cop", "Tactile CoP") + row("error", "Error between the two")
        : row("tactile_cop", "Tactile CoP");
      const mapTip = tipText(`${FINGER_NAMES[f]} tactile map`, located ? "" : "No sim physics CoP recorded for this run.", rows);
      m.addEventListener("pointermove", (e) => showTip(mapTip, e.clientX, e.clientY));
      m.addEventListener("pointerleave", hideTip);
      hots.append(m);
    }
  });

  // ---------- plot cards, lined up under the video's column cards ----------
  // Each plot card continues its column's card from the video: same outer edges (the drawn border is centred on the
  // panel box: 6.25 px for Newton, 2.08 px for the others, at 1920 px wide), same border, open at the top.
  const edges = [];
  L.columns.forEach((c) => { const bw = c.key === "newton" ? 6.25 : 2.08; edges.push(c.panel[0] - bw / 2, c.panel[2] + bw / 2); });
  const cols = [`${(100 * edges[0]) / FW}%`];
  for (let i = 0; i < edges.length - 1; i++) cols.push(`${(100 * (edges[i + 1] - edges[i])) / FW}%`);
  cols.push("1fr");
  plots?.style.setProperty("--sx-cols", cols.join(" "));
  // Card borders and corners follow the video's scale, so the plot cards match the cards drawn in it.
  // The heading over each column's plots stays on one line: as large as fits, up to 1.05rem.
  const fitHeads = () => {
    const heads = [...root.querySelectorAll(".sx-cardhead")];
    let size = Infinity;
    for (const el of heads) {
      el.style.fontSize = "";
      const max = parseFloat(getComputedStyle(el).fontSize);
      size = Math.min(size, el.scrollWidth > el.clientWidth ? (max * el.clientWidth) / el.scrollWidth - 0.2 : max);
    }
    for (const el of heads) el.style.fontSize = `${Math.max(9, size)}px`; // the same size in every column
  };
  const fit = () => { root.style.setProperty("--sx-k", String(frame.clientWidth / FW)); layoutFrames(); fitHeads(); };
  new ResizeObserver(fit).observe(stage);
  fit();

  const W = 300, Hh = 120, PL = 40, PR = 10, PT = 40, PB = 22;
  const pw = W - PL - PR, ph = Hh - PT - PB;
  const X = (t) => PL + (t / tEnd) * pw;
  const clampV = (v) => Math.max(-R, Math.min(R, v));
  const Y = (v) => PT + ph / 2 - (clampV(v) / R) * (ph / 2);
  const pathOf = (vals, upto = T.length) => {
    let d = "", pen = false;
    for (let i = 0; i < upto; i++) {
      const v = vals[i];
      if (v === null) { pen = false; continue; }
      d += `${pen ? "L" : "M"}${X(T[i]).toFixed(1)} ${Y(v).toFixed(1)}`;
      pen = true;
    }
    return d;
  };

  const views = [];
  if (!noPlots) data.columns.forEach((col, ci) => {
    const card = h("div", { class: `sx-card${col.key === "newton" ? " sx-ours" : ""}`, style: `grid-column:${2 + 2 * ci}` });
    card.append(h("div", { class: "sx-cardname" }, col.name));
    card.append(h("div", { class: "sx-cardhead" }, "Sim physics and tactile CoP over time"));
    plots.append(card);
    for (const f of fingers) {
      const s = col.fingers[f];
      const svg = svgEl("svg", { viewBox: `0 0 ${W} ${Hh}`, class: "sx-plot", role: "img",
        "aria-label": `${col.name}: ${FINGER_NAMES[f]} CoP position along the ${obj} over time` });
      card.append(svg);
      svgEl("text", { x: PL + pw / 2, y: 15, class: "sx-ptitle", "text-anchor": "middle" }, svg).textContent = `${FINGER_NAMES[f]} CoP along the ${obj}`;
      let motion = null;
      if (s.motion_error_pct !== null) {
        motion = svgEl("text", { x: PL + pw / 2, y: 33, class: "sx-motion", "text-anchor": "middle" }, svg);
        motion.textContent = `error ${Math.round(s.motion_error_pct)}%`;
      } else if (s.sim === null) {
        svgEl("text", { x: PL + pw / 2, y: 33, class: "sx-pnote", "text-anchor": "middle" }, svg).textContent = "no sim physics CoP recorded";
      }
      if (col.dropped_s !== null) svgEl("rect", { x: X(col.dropped_s), y: PT, width: X(tEnd) - X(col.dropped_s), height: ph, class: "sx-drop" }, svg);
      svgEl("path", { d: `M${PL} ${PT} V${PT + ph} H${PL + pw + 4}`, class: "sx-axis" }, svg);
      svgEl("path", { d: `M${PL + pw + 4} ${PT + ph - 3} l5.5 3 l-5.5 3 z`, class: "sx-arrow" }, svg);
      for (const [v, lab] of [[R, `${R}`], [0, "0"], [-R, `−${R}`]]) svgEl("text", { x: PL - 6, y: Y(v) + 4, class: "sx-tick", "text-anchor": "end" }, svg).textContent = lab;
      svgEl("text", { x: PL + pw / 2, y: Hh - 3, class: "sx-tick", "text-anchor": "middle" }, svg).textContent = "Time";
      svgEl("text", { x: 11, y: PT + ph / 2, class: "sx-tick", "text-anchor": "middle", transform: `rotate(-90 11 ${PT + ph / 2})` }, svg).textContent = "mm";
      const lines = {};
      for (const [k, vals] of [["sim", s.sim], ["tac", s.tactile]]) {
        if (!vals) continue;
        svgEl("path", { d: pathOf(vals), class: `sx-ln sx-${k} sx-faint` }, svg);
        lines[k] = { vals, now: svgEl("path", { d: pathOf(vals), class: `sx-ln sx-${k}` }, svg), dot: svgEl("circle", { r: 3.4, class: `sx-dot sx-${k}`, visibility: "hidden" }, svg) };
      }
      views.push({ col, f, s, svg, lines, motion, card });
    }
  });

  fitHeads();
  document.fonts?.ready.then(fitHeads);

  // ---------- phones: each simulation's column of the video heads its own card ----------
  // The one video stays the clock (hidden on phones); its three columns are drawn into canvases at the top of each
  // card, so every simulation sits directly above its own plots. Before playback the poster is drawn instead.
  const crops = [];
  const poster = new Image();
  poster.src = video.getAttribute("poster") || "";
  const cropRect = (c) => { const i = BW(c) / 2 + 1.5; const l = c.panel[0] + i, t = c.panel[1] + i, r = c.panel[2] - i; return [l, t, r - l, FH - t]; }; // inside the video's own card border
  const ensureCrops = () => {
    if (crops.length) return;
    let host = plots;
    if (noPlots) { host = h("div", { class: "sx-plots sx-crops-only" }); stage.insertBefore(host, stage.querySelector(".dv-controls")); }
    L.columns.forEach((c, ci) => {
      let card = noPlots ? null : plots.children[ci];
      if (!card) { card = h("div", { class: `sx-card${c.key === "newton" ? " sx-ours" : ""}` }); host.append(card); }
      const [, , w, hh] = cropRect(c);
      const cv = h("canvas", { class: "sx-crop", width: String(Math.round(w)), height: String(Math.round(hh)), role: "img",
        "aria-label": `${data.columns[ci].name}: the simulation and its thumb and index tactile maps` });
      card.prepend(cv);
      crops.push({ cv, ctx: cv.getContext("2d"), rect: cropRect(c) });
    });
  };
  let drewVideo = false;
  const drawCrops = (fromVideo = video.readyState >= 2 && (drewVideo || !video.paused || video.currentTime > 0)) => {
    if (!narrow()) return;
    ensureCrops();
    const src = fromVideo ? video : poster;
    const sw = fromVideo ? video.videoWidth : poster.naturalWidth;
    if (!sw) return;
    const s = sw / FW;
    if (fromVideo) drewVideo = true;
    for (const { cv, ctx, rect: [l, t, w, hh] } of crops) ctx.drawImage(src, l * s, t * s, w * s, hh * s, 0, 0, cv.width, cv.height);
  };
  poster.addEventListener("load", () => drawCrops());
  video.addEventListener("loadeddata", () => drawCrops());
  video.addEventListener("seeked", () => drawCrops(true));
  video.addEventListener("timeupdate", () => drawCrops());
  new ResizeObserver(() => drawCrops()).observe(stage);

  // ---------- keep the plots in step with the video ----------
  let shown = -1;
  const draw = () => {
    const t = video.currentTime;
    let n = 0;
    while (n < T.length - 1 && T[n + 1] <= t + 1e-6) n++;
    if (video.ended) n = T.length - 1;
    if (n === shown) return;
    shown = n;
    for (const v of views) for (const ln of Object.values(v.lines)) {
      ln.now.setAttribute("d", pathOf(ln.vals, n + 1));
      const val = ln.vals[n];
      if (val === null || n === T.length - 1) ln.dot.setAttribute("visibility", "hidden");
      else { ln.dot.setAttribute("cx", X(T[n])); ln.dot.setAttribute("cy", Y(val)); ln.dot.setAttribute("visibility", "visible"); }
    }
  };
  const loop = () => { draw(); drawCrops(true); if (!video.paused) requestAnimationFrame(loop); };
  video.addEventListener("play", () => requestAnimationFrame(loop));
  video.addEventListener("seeked", draw);
  video.addEventListener("timeupdate", draw);

  // ---------- plot hover: only the plot under the pointer reacts ----------
  for (const v of views) {
    const f = FINGER_NAMES[v.f].toLowerCase();
    const lit = (k) => { if (k) v.svg.dataset.hl = k; else delete v.svg.dataset.hl; };
    v.svg.addEventListener("pointermove", (e) => {
      const pt = v.svg.createSVGPoint();
      pt.x = e.clientX; pt.y = e.clientY;
      const p = pt.matrixTransform(v.svg.getScreenCTM().inverse());
      if (v.motion && p.y < PT - 2 && p.y > 13) {
        lit("motion");
        showTip(tipText(`Error ${Math.round(v.s.motion_error_pct)}%`, "How far the tactile CoP’s motion is from the sim physics CoP’s. 0% means they move together."), e.clientX, e.clientY);
        return;
      }
      if (p.x < PL || p.x > PL + pw || p.y < PT - 4 || p.y > PT + ph + 4) { lit(null); hideTip(); return; }
      const t = ((p.x - PL) / pw) * tEnd;
      let i = 0;
      while (i < T.length - 1 && T[i + 1] <= t) i++;
      let best = null, bestD = 8;
      for (const [k, ln] of Object.entries(v.lines)) {
        const val = ln.vals[i];
        if (val === null) continue;
        const d = Math.abs(Y(val) - p.y);
        if (d < bestD) { bestD = d; best = k; }
      }
      if (best === "sim") { lit("sim"); showTip(tipText(`${legendImg("plot_sim_physics")}Sim physics CoP`, `Where the contact force acts on the ${f}.`), e.clientX, e.clientY); }
      else if (best === "tac") { lit("tac"); showTip(tipText(`${legendImg("plot_tactile", "sx-inv")}Tactile CoP`, `The center of the ${f}’s tactile map.`), e.clientX, e.clientY); }
      else if (v.col.dropped_s !== null && t >= v.col.dropped_s) { lit("drop"); showTip(tipText(`${legendImg("plot_dropped")}Object dropped`, "The fingertips no longer hold it."), e.clientX, e.clientY); }
      else if (!v.lines.sim) { lit(null); showTip(tipText("No sim physics CoP", "None was recorded for this run."), e.clientX, e.clientY); }
      else { lit(null); hideTip(); }
    });
    v.svg.addEventListener("pointerleave", () => { lit(null); hideTip(); });
  }

  // ---------- legend items light up what they name ----------
  const px = (b) => b.map((v) => v * k());
  const allMaps = () => boxes.flatMap((b) => fingers.map((f) => px(b.maps[f])));
  const allScenes = () => boxes.map((b) => px(b.scene));
  const LEGEND = {
    sim_physics_cop: () => spotlight(allMaps(), 8), tactile_cop: () => spotlight(allMaps(), 8), error: () => spotlight(allMaps(), 8),
    applied_force: () => spotlight(allScenes(), 8),
    plot_sim_physics: () => { root.dataset.hl = "sim"; }, plot_tactile: () => { root.dataset.hl = "tac"; }, plot_dropped: () => { root.dataset.hl = "drop"; },
  };
  for (const li of root.querySelectorAll(".sx-legend li[data-key]")) {
    const on = LEGEND[li.dataset.key];
    if (!on) continue;
    li.tabIndex = 0;
    const off = () => { spotlight(null); delete root.dataset.hl; };
    li.addEventListener("pointerenter", on); li.addEventListener("pointerleave", off);
    li.addEventListener("focus", on); li.addEventListener("blur", off);
  }
}

for (const root of document.querySelectorAll("[data-stab]")) build(root).catch((err) => {
  console.error(err);
  root.querySelector(".sx-plots")?.replaceChildren(h("p", {}, `Could not load the plot data (${err.message}).`));
});
