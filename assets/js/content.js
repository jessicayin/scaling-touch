// Video lists for the real-world grid and the everyday-tasks carousel.

const REAL_WORLD = [
  {
    task: "FMB peg insertion",
    video: "assets/video/real/fmb_peg_insertion.mp4?v=1",
    poster: "assets/video/real/fmb_peg_insertion.jpg?v=1",
  },
  {
    task: "Lego insertion",
    video: "assets/video/real/lego_insertion.mp4?v=6",
    poster: "assets/video/real/lego_insertion.jpg?v=6",
  },
  {
    task: "Grasping",
    video: "assets/video/real/grasping.mp4?v=2",
    poster: "assets/video/real/grasping.jpg?v=2",
  },
  {
    task: "In-hand rotation",
    video: "assets/video/inhand_rotation.mp4?v=5",
    poster: "assets/video/inhand_rotation_poster.jpg?v=5",
  },
];

// Motion capture of everyday tasks, retargeted to the Sharpa Wave hand, with simulated tactile maps.
const HUMAN = [
  { task: "Drive a screw with a hex driver", video: "assets/video/tasks/screw_driving.mp4?v=2", poster: "assets/video/tasks/screw_driving.jpg?v=2" },
  { task: "Twist the cap off a bottle", video: "assets/video/tasks/twist_bottle.mp4?v=3", poster: "assets/video/tasks/twist_bottle.jpg?v=3" },
  { task: "Put a pen in a cup", video: "assets/video/tasks/insert_pen.mp4?v=2", poster: "assets/video/tasks/insert_pen.jpg?v=2" },
  { task: "Rotate a block", video: "assets/video/tasks/build_blocks_b.mp4?v=3", poster: "assets/video/tasks/build_blocks_b.jpg?v=3" },
];

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === "text") node.textContent = value;
    else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

function mediaSlot(item) {
  const slot = el("div", { class: "slot" });
  const attrs = { src: item.video, poster: item.poster, muted: "", loop: "", playsinline: "", autoplay: "", controls: "", preload: "metadata", "aria-label": `Video: ${item.task}` };
  const video = el("video", attrs);
  video.muted = true; // the attribute alone does not allow autoplay in every browser
  slot.append(video);
  return slot;
}

function renderRealWorld(root) {
  if (!root) return;
  for (const item of REAL_WORLD) root.append(el("article", { class: "real" }, mediaSlot(item), el("h3", { text: item.task })));
}

// The everyday-tasks replays as a carousel: one large clip at a time, the neighbours peeking in, swipe or scroll-snap
// on touch screens, previous/next buttons, dots and the arrow keys. Only the clip in view plays.
function renderHuman(root) {
  if (!root) return;
  const n = HUMAN.length;
  const track = el("div", { class: "car-track", tabindex: "0", "aria-label": "Everyday tasks, use the arrow keys to move between clips" });
  const slides = HUMAN.map((item, i) => {
    const slot = mediaSlot(item);
    const video = slot.querySelector("video");
    if (video) { video.removeAttribute("autoplay"); video.autoplay = false; }
    return el("article", { class: "car-slide", "aria-roledescription": "slide", "aria-label": `${i + 1} of ${n}: ${item.task}` },
      slot,
      el("div", { class: "car-cap" }, el("h3", { text: item.task })));
  });
  track.append(...slides);
  const go = (i) => {
    const k = (i + n) % n;
    track.scrollTo({ left: slides[k].offsetLeft - (track.clientWidth - slides[k].offsetWidth) / 2, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  let current = 0;
  const prev = el("button", { type: "button", class: "car-btn", "aria-label": "Previous clip", text: "\u2039" });
  const next = el("button", { type: "button", class: "car-btn", "aria-label": "Next clip", text: "\u203A" });
  const dots = el("div", { class: "car-dots" }, ...HUMAN.map((item, i) => {
    const d = el("button", { type: "button", class: "car-dot", "aria-label": `Show ${item.task}` });
    d.addEventListener("click", () => go(i));
    return d;
  }));
  prev.addEventListener("click", () => go(current - 1));
  next.addEventListener("click", () => go(current + 1));
  track.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") { e.preventDefault(); go(current + 1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); go(current - 1); }
  });
  const setActive = (k) => {
    current = k;
    slides.forEach((s, i) => {
      s.classList.toggle("on", i === k);
      const v = s.querySelector("video");
      if (!v) return;
      if (i === k) v.play().catch(() => {}); else v.pause();
    });
    [...dots.children].forEach((d, i) => d.setAttribute("aria-current", String(i === k)));
  };
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) setActive(slides.indexOf(e.target));
  }, { root: track, threshold: 0.6 });
  slides.forEach((s) => io.observe(s));
  // Pause the clip in view when the carousel leaves the screen.
  new IntersectionObserver(([e]) => {
    const v = slides[current].querySelector("video");
    if (v) { if (e.isIntersecting) v.play().catch(() => {}); else v.pause(); }
  }, { threshold: 0.2 }).observe(root);
  root.append(track, el("div", { class: "car-nav" }, prev, dots, next));
  setActive(0);
}

renderRealWorld(document.querySelector('[data-slot="real-world"]'));
renderHuman(document.querySelector('[data-slot="human"]'));
