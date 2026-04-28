/**
 * Elemental Hand Control — Utils
 * Geometry, gesture detection, color helpers, palettes.
 */

// ─── Math ─────────────────────────────────────────────────

export const lerp      = (a, b, t) => a + (b - a) * t;
export const clamp     = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const randomRange = (min, max) => Math.random() * (max - min) + min;
export const dist2D    = (ax, ay, bx, by) => Math.sqrt((ax-bx)**2 + (ay-by)**2);

// ─── Color ────────────────────────────────────────────────

export function hslToRgb(h, s, l) {
  s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0)*255), Math.round(f(8)*255), Math.round(f(4)*255)];
}

// ─── Palm geometry ────────────────────────────────────────

export function palmCenter(landmarks, W, H) {
  const idx = [0, 5, 9, 13, 17];
  let sx = 0, sy = 0;
  for (const i of idx) { sx += landmarks[i].x; sy += landmarks[i].y; }
  return { x: (sx / idx.length) * W, y: (sy / idx.length) * H };
}

// Wrist-to-middle-MCP distance — proxy for hand depth
export function palmSize(landmarks, W, H) {
  return dist2D(
    landmarks[0].x*W, landmarks[0].y*H,
    landmarks[9].x*W, landmarks[9].y*H
  );
}

// ─── Gesture detection ────────────────────────────────────

const TIP_IDX = [4, 8, 12, 16, 20];
const MCP_IDX = [2, 5,  9, 13, 17];

/**
 * 0 = fully closed fist → 1 = fully open hand
 */
export function handOpenness(lm, W, H) {
  const cx = lm[9].x * W, cy = lm[9].y * H;
  let sum = 0;
  for (let f = 0; f < 5; f++) {
    const tip = lm[TIP_IDX[f]], mcp = lm[MCP_IDX[f]];
    const td = dist2D(tip.x*W, tip.y*H, cx, cy);
    const md = dist2D(mcp.x*W, mcp.y*H, cx, cy);
    sum += clamp(td / (md * 1.8 + 1), 0, 1);
  }
  return clamp(sum / 5, 0, 1);
}

/**
 * 0 = fingers together → 1 = fingers spread wide
 */
export function fingerSpread(lm, W, H) {
  const palm = { x: lm[9].x*W, y: lm[9].y*H };
  const angles = TIP_IDX
    .map(i => Math.atan2(lm[i].y*H - palm.y, lm[i].x*W - palm.x))
    .sort((a, b) => a - b);
  let span = 0;
  for (let i = 1; i < angles.length; i++) span += angles[i] - angles[i-1];
  return clamp(span / (Math.PI * 0.9), 0, 1);
}

// ─── Element Palettes ─────────────────────────────────────

export const ICE = {
  idle: [
    { h:195, s:100, l:85 }, // bright ice white
    { h:205, s: 90, l:68 }, // medium cyan
    { h:215, s: 80, l:52 }, // deeper blue
  ],
  fist: [
    { h:200, s:100, l:75 }, // cold brilliant
    { h:210, s: 95, l:58 },
    { h:220, s: 85, l:45 },
  ],
  burst: [
    { h:185, s:100, l:95 }, // near-white
    { h:200, s:100, l:85 },
    { h:210, s: 90, l:72 },
    { h:  0, s:  0, l:100 }, // pure white flash
  ],
  glowInner: [160,230,255],
  glowOuter: [ 60,150,220],
  ringColor: 'rgba(140,220,255,',
  flashColor:'rgba(200,240,255,',
  crystalColor:'rgba(160,230,255,',
};

export const FIRE = {
  idle: [
    { h: 45, s:100, l:78 }, // bright yellow-orange
    { h: 28, s:100, l:58 }, // warm orange
    { h: 12, s: 95, l:42 }, // deep ember
  ],
  fist: [
    { h: 40, s:100, l:72 },
    { h: 22, s:100, l:55 },
    { h:  8, s: 95, l:40 },
  ],
  burst: [
    { h: 50, s:100, l:92 }, // bright yellow
    { h: 38, s:100, l:78 },
    { h: 25, s:100, l:62 },
    { h:  0, s:  0, l:100 }, // white core flash
  ],
  glowInner: [255,180, 60],
  glowOuter: [220, 80,  0],
  ringColor: 'rgba(255,160, 60,',
  flashColor:'rgba(255,220,160,',
  crystalColor:'rgba(255,200, 80,',
};
