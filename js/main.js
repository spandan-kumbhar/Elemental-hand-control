/**
 * Elemental Hand Control — Main (Dual Hand)
 */

import * as Tracker from './handTracker.js';
import { ElementalOrb } from './particles.js';
import { palmCenter, palmSize, handOpenness, fingerSpread, clamp, lerp } from './utils.js';

// ─── DOM ──────────────────────────────────────────────────

const video          = document.getElementById('webcam-video');
const canvas         = document.getElementById('particle-canvas');
const ctx            = canvas.getContext('2d');
const loadingOverlay = document.getElementById('loading-overlay');
const permOverlay    = document.getElementById('permission-overlay');
const errorOverlay   = document.getElementById('error-overlay');
const errorMsg       = document.getElementById('error-message');
const btnCamera      = document.getElementById('btn-enable-camera');
const hud            = document.getElementById('hud');
const hudFps         = document.getElementById('hud-fps');
const indicators     = document.getElementById('hand-indicators');
const statusText     = document.getElementById('status-text');
const labelIce       = document.getElementById('label-ice');
const labelFire      = document.getElementById('label-fire');
const dotIce         = document.getElementById('dot-ice');
const dotFire        = document.getElementById('dot-fire');

// ─── State ────────────────────────────────────────────────

// NOTE: ElementalOrb uses document.createElement internally for glow sprites.
// Declare here, construct after DOM is ready (see bottom of file).
let iceOrb, fireOrb;

let isRunning = false;
let lastTs = 0, frameCount = 0, fpsAcc = 0;
let detectTick = 0;

// Depth calibration: palm size in px → [far=40, close=135]
const DEPTH_MIN = 40, DEPTH_MAX = 135;

function depthScale(lm, W, H) {
  const ps = palmSize(lm, W, H);
  return clamp((ps - DEPTH_MIN) / (DEPTH_MAX - DEPTH_MIN), 0, 1) * 0.78 + 0.22;
}

// ─── Canvas resize ────────────────────────────────────────

function resize() {
  canvas.width  = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// ─── MediaPipe boot ───────────────────────────────────────

async function loadMediaPipe() {
  statusText.textContent = 'Loading AI model…';
  try {
    const vision = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest');
    statusText.textContent = 'Initializing…';
    await Tracker.init(vision);
    statusText.textContent = '✦  Ready';
    setTimeout(() => {
      loadingOverlay.classList.add('hidden');
      permOverlay.classList.add('visible');
    }, 500);
  } catch (e) {
    console.error(e);
    showError('Failed to load hand-tracking model. Check connection and refresh.');
  }
}

// ─── Webcam ───────────────────────────────────────────────

async function startWebcam() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width:{ideal:640}, height:{ideal:480}, facingMode:'user', frameRate:{ideal:30} },
      audio: false,
    });
    video.srcObject = stream;
    await video.play();
    video.classList.add('active');
    permOverlay.classList.remove('visible');
    hud.classList.add('visible');
    indicators.classList.add('visible');
    isRunning = true;
    lastTs = performance.now(); // initialize HERE, not at module load
    requestAnimationFrame(loop);
  } catch (e) {
    console.error(e);
    permOverlay.classList.remove('visible');
    showError('Camera access denied. Please allow camera and refresh.');
  }
}

function showError(msg) {
  loadingOverlay.classList.add('hidden');
  permOverlay.classList.remove('visible');
  errorMsg.textContent = msg;
  errorOverlay.classList.add('visible');
}

// ─── Render loop ──────────────────────────────────────────

function gestureLabel(openness, spread) {
  if (openness > 0.62 && spread > 0.52) return 'OPEN';
  if (openness < 0.30)                  return 'FIST';
  return 'IDLE';
}

function loop(ts) {
  if (!isRunning) return;
  requestAnimationFrame(loop);

  const dt = clamp((ts - lastTs) / 1000, 0, 0.05);
  lastTs = ts;

  // FPS display
  frameCount++; fpsAcc += dt;
  if (fpsAcc >= 1) {
    hudFps.textContent = `${Math.round(frameCount / fpsAcc)} FPS`;
    frameCount = 0; fpsAcc = 0;
  }

  // ── Hand detection (every 2nd frame) ────────────────
  detectTick++;
  if (detectTick % 2 === 0 && video.readyState >= 2) {
    const { left, right } = Tracker.detect(video, ts);
    const W = canvas.width, H = canvas.height;

    // ICE — Left hand
    if (left) {
      const lm   = left.landmarks;
      const pc   = palmCenter(lm, W, H);
      pc.x       = W - pc.x;                     // mirror X
      const open = handOpenness(lm, W, H);
      const sprd = fingerSpread(lm, W, H);
      const ds   = depthScale(lm, W, H);
      iceOrb.setHand(pc.x, pc.y, open, sprd, ds);

      // UI
      dotIce.classList.add('active');
      if (labelIce) labelIce.textContent = gestureLabel(open, sprd);
    } else {
      iceOrb.lostHand();
      dotIce.classList.remove('active');
      if (labelIce) labelIce.textContent = '—';
    }

    // FIRE — Right hand
    if (right) {
      const lm   = right.landmarks;
      const pc   = palmCenter(lm, W, H);
      pc.x       = W - pc.x;                     // mirror X
      const open = handOpenness(lm, W, H);
      const sprd = fingerSpread(lm, W, H);
      const ds   = depthScale(lm, W, H);
      fireOrb.setHand(pc.x, pc.y, open, sprd, ds);

      // UI
      dotFire.classList.add('active');
      if (labelFire) labelFire.textContent = gestureLabel(open, sprd);
    } else {
      fireOrb.lostHand();
      dotFire.classList.remove('active');
      if (labelFire) labelFire.textContent = '—';
    }
  }

  // ── Update ──────────────────────────────────────────
  iceOrb.update(dt);
  fireOrb.update(dt);

  // ── Render ──────────────────────────────────────────
  // Dark cinematic trail fade
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(5, 5, 14, 0.20)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Draw both orbs — ice first so fire renders on top (warmer feel)
  iceOrb.render(ctx, canvas.width, canvas.height);
  fireOrb.render(ctx, canvas.width, canvas.height);
}

// ─── Boot (after DOM ready) ───────────────────────────────

function init() {
  // Construct orbs here so document.createElement is safe
  iceOrb  = new ElementalOrb('ice');
  fireOrb = new ElementalOrb('fire');

  btnCamera.addEventListener('click', startWebcam);
  loadMediaPipe();
}

// DOMContentLoaded is already fired by the time ES modules run,
// but guard with readyState just in case.
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
