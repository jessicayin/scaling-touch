// The calibration rig's render frames (assets/img/calib/rig_NN.webp), shared by Figure 1 and the calibration figure.
// Each frame is the indenter at one gap below the pad in mm (negative = pressed in), as rendered by
// benchmarks/hero_overview_render.py (RIG_GAPS): 12 -> 3 mm in 0.25 mm steps, 3 -> 0 mm in 0.1 mm steps, then
// 8 press steps of 0.05 mm. Animations pick the frame nearest a continuous gap, so the indenter glides.

export const RIG_GAPS_MM = [
  ...Array.from({ length: 36 }, (_, k) => 12 - 0.25 * k),
  ...Array.from({ length: 31 }, (_, k) => 3 - 0.1 * k),
  ...Array.from({ length: 8 }, (_, k) => -0.05 * (k + 1)),
];
export const RIG_COUNT = RIG_GAPS_MM.length;
export const RIG_MAX_GAP = RIG_GAPS_MM[0];
export const RIG_MIN_GAP = RIG_GAPS_MM[RIG_COUNT - 1];
export const rigUrl = (k) => `assets/img/calib/rig_${String(k).padStart(2, "0")}.webp?v=2`;

// Index of the frame nearest a gap in mm.
export function rigAtGap(mm) {
  let best = 0;
  for (let k = 1; k < RIG_COUNT; k++) if (Math.abs(RIG_GAPS_MM[k] - mm) < Math.abs(RIG_GAPS_MM[best] - mm)) best = k;
  return best;
}
export const RIG_TOUCH = rigAtGap(0); // the frame where the indenter meets the pad
