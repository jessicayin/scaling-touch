// Figure 8: plays the 3D press as rendered frames. The ball presses into the fingertip, the contact isosurface grows with the
// taxels and the net force, holds at full press, and releases. The callouts that point at the contact fade in as it
// forms. With reduced motion the figure holds the full press.

const svg = document.querySelector(".method-figure svg");
const N = 16; // frames, first touch to full press
const V = "?v=1";
const url = (k) => `assets/img/method/contact3d_${String(k).padStart(2, "0")}.webp${V}`;
const ease = (u) => u * u * (3 - 2 * u);
// [duration s, press fraction at u]
const STEPS = [[0.7, () => 0], [2.4, (u) => ease(u)], [1.8, () => 1], [1.3, (u) => 1 - ease(u)]];
const TOTAL = STEPS.reduce((a, [d]) => a + d, 0);

function pressAt(t) {
  t %= TOTAL;
  for (const [d, fn] of STEPS) {
    if (t < d) return fn(t / d);
    t -= d;
  }
  return 0;
}

async function main() {
  const img = svg.querySelector(".mf-press");
  if (!img) return;
  const show = (p) => {
    const u = url(Math.round(p * (N - 1)));
    if (img.getAttribute("href") !== u) img.setAttribute("href", u);
    svg.style.setProperty("--mf-p", Math.min(1, Math.max(0, (p - 0.35) / 0.4)).toFixed(3));
  };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { show(1); return; }
  const urls = [...Array(N).keys()].map(url);
  await Promise.all(urls.map((u) => new Promise((ok) => { const i = new Image(); i.onload = i.onerror = ok; i.src = u; })));
  show(0);
  let visible = false, raf = 0, t0 = 0, elapsed = 0;
  const loop = (now) => {
    show(pressAt(elapsed + (now - t0) / 1000));
    raf = visible ? requestAnimationFrame(loop) : 0;
  };
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !raf) { t0 = performance.now(); raf = requestAnimationFrame(loop); }
    else if (!visible && raf) { elapsed += (performance.now() - t0) / 1000; cancelAnimationFrame(raf); raf = 0; }
  }, { threshold: 0.25 }).observe(svg);
}

if (svg) main().catch((err) => console.error("method animation:", err));
