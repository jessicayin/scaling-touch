// Play / pause button and scrubber for plain figure videos, styled like the three-shapes figure.
// Markup: a [data-clip] element holding one <video> and a .dv-controls row with .dv-play, .dv-scrub and .dv-time.

const STEPS = 1000;
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

function wire(root) {
  const video = root.querySelector("video");
  const play = root.querySelector(".dv-play");
  const scrub = root.querySelector(".dv-scrub");
  const time = root.querySelector(".dv-time");
  if (!video || !play || !scrub || !time) return;
  scrub.max = String(STEPS);

  const show = () => {
    const d = video.duration || 0;
    const t = Math.min(video.currentTime, d);
    if (d) scrub.value = String(Math.round((t / d) * STEPS));
    time.textContent = `${t.toFixed(1)} s`;
  };
  const tick = () => { show(); if (!video.paused) schedule(); };
  const schedule = () => (video.requestVideoFrameCallback ? video.requestVideoFrameCallback(tick) : requestAnimationFrame(tick));
  const setPlaying = () => { play.textContent = video.paused ? "Play" : "Pause"; play.setAttribute("aria-pressed", String(!video.paused)); };

  // Before playing, show the held last frame (the poster) with the scrubber at the end.
  const atEnd = () => { scrub.value = String(STEPS); time.textContent = `${(video.duration || 0).toFixed(1)} s`; };
  if (video.readyState >= 1) atEnd(); else video.addEventListener("loadedmetadata", atEnd, { once: true });

  let held = reduce, started = false;
  video.addEventListener("play", () => { setPlaying(); schedule(); });
  video.addEventListener("pause", setPlaying);
  video.addEventListener("seeked", show);
  video.addEventListener("timeupdate", show);
  play.addEventListener("click", () => {
    started = true;
    if (video.paused) { held = false; video.play().catch(() => {}); } else { held = true; video.pause(); }
  });
  scrub.addEventListener("input", () => {
    held = true; started = true; video.pause();
    if (video.duration) video.currentTime = (Number(scrub.value) / STEPS) * video.duration;
  });

  // Autoplay only while in view, never after the reader paused or scrubbed it.
  // A figure can hide its video and draw from it elsewhere (Figures 4 and 5 on phones); then the whole figure's
  // visibility decides instead of the video's.
  const ratio = new Map();
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) ratio.set(e.target, e.isIntersecting ? e.intersectionRatio : 0);
    const hidden = video.checkVisibility ? !video.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : getComputedStyle(video.parentElement).opacity === "0";
    const inView = hidden ? (ratio.get(root) ?? 0) >= 0.1 : (ratio.get(video) ?? 0) >= 0.35;
    if (inView && !held && video.paused) {
      if (!started) { started = true; video.currentTime = 0; }
      video.play().catch(() => {});
    } else if (!inView && !video.paused) video.pause();
  }, { threshold: [0, 0.1, 0.2, 0.35, 0.5] });
  io.observe(video);
  if (root !== video) io.observe(root);
}

document.querySelectorAll("[data-clip]").forEach(wire);
