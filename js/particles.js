/**
 * Elemental Hand Control — Dual Element Orb Particle System
 *
 * ElementalOrb — three gesture states:
 *   IDLE  — gentle ambient orbit, slow pulse
 *   FIST  — tight, dense, intense compressed glow with expanding rings
 *   OPEN  — orb blooms open: particles drift wide, soft radial breath wave
 *
 * No burst explosion, no flash, no sparkle strobe.
 * Clean physics-based particle simulation.
 */

import { lerp, clamp, randomRange, hslToRgb, ICE, FIRE } from './utils.js';

// ─── Glow sprite factory ──────────────────────────────────

const _cache = new Map();

function glowSprite(radius, r, g, b) {
  const key = `${radius}|${r}|${g}|${b}`;
  if (_cache.has(key)) return _cache.get(key);
  const sz  = Math.max(radius * 2, 4);
  const cvs = document.createElement('canvas');
  cvs.width = sz; cvs.height = sz;
  const c   = cvs.getContext('2d');
  const gr  = c.createRadialGradient(radius, radius, 0, radius, radius, radius);
  gr.addColorStop(0,    `rgba(${r},${g},${b},1)`);
  gr.addColorStop(0.3,  `rgba(${r},${g},${b},0.45)`);
  gr.addColorStop(0.65, `rgba(${r},${g},${b},0.08)`);
  gr.addColorStop(1,    `rgba(${r},${g},${b},0)`);
  c.fillStyle = gr;
  c.fillRect(0, 0, sz, sz);
  _cache.set(key, cvs);
  return cvs;
}

function buildSprites(palette) {
  return palette.map(col => {
    const [r, g, b] = hslToRgb(col.h, col.s, col.l);
    return { cvs: glowSprite(20, r, g, b), r, g, b };
  });
}

// ─── Particle ─────────────────────────────────────────────

function mkP() {
  return {
    x: 0, y: 0,
    life: 0, maxLife: 1,
    size: 1,
    r: 255, g: 255, b: 255,
    alpha: 0,
    angle: 0, orbitR: 0, orbitSpd: 0,
    layer: 0,
  };
}

// ─── ElementalOrb ─────────────────────────────────────────

export class ElementalOrb {
  /** @param {'ice'|'fire'} type */
  constructor(type) {
    this.type = type;
    this.pal  = type === 'ice' ? ICE : FIRE;
    this.sprites = {
      idle: buildSprites(this.pal.idle),
      fist: buildSprites(this.pal.fist),
      open: buildSprites(this.pal.burst), // reuse burst palette for open state
    };

    // Position & velocity
    this.x = 0;  this.y = 0;
    this.targetX = 0; this.targetY = 0;
    this.velX = 0; this.velY = 0;

    // Lifecycle
    this.active    = false;
    this.fadingOut = false;
    this.fadeAlpha = 0;

    // Depth (0.22 far → 1.0 close)
    this.depthScale  = 0.6;
    this.targetDepth = 0.6;

    // Gesture state: 0=idle, 1=fist, 2=open
    this.gesture     = 0;
    this.prevGesture = 0;
    this.openness    = 0;
    this.spread      = 0;

    // Orb radius
    this.baseRadius    = 65;
    this.currentRadius = 65;

    // Bloom breath wave (for OPEN state — replaces burst/flash)
    // A single soft ring that expands outward and fades when hand opens
    this.bloomPhase  = 0;   // 0..1 drives the expanding ring
    this.bloomActive = false;

    // Particles
    this.POOL = 150;
    this.particles = Array.from({ length: this.POOL }, mkP);
    this._initPool();
  }

  // ─── Pool init ─────────────────────────────────────────

  _initPool() {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.layer    = i % 3;
      p.angle    = randomRange(0, Math.PI * 2);
      p.orbitR   = randomRange(8, 50);
      p.orbitSpd = randomRange(0.4, 1.8) * (Math.random() > 0.5 ? 1 : -1);
      p.size     = randomRange(1, 3);
      p.life     = randomRange(0.5, 2.2); // staggered so they don't flash at (0,0)
      p.maxLife  = randomRange(1, 2.5);
      p.alpha    = 0;
      this._applyColor(p, 'idle');
    }
  }

  _applyColor(p, pool) {
    const arr = this.sprites[pool];
    const s   = arr[p.layer % arr.length];
    p.r = s.r; p.g = s.g; p.b = s.b;
  }

  // ─── API ───────────────────────────────────────────────

  setHand(x, y, openness, spread, depthScale) {
    if (!this.active) {
      this.x = x; this.y = y;
      this.active    = true;
      this.fadingOut = false;
      this.fadeAlpha = 0;
    }
    this.targetX     = x;
    this.targetY     = y;
    this.openness    = openness;
    this.spread      = spread;
    this.targetDepth = clamp(depthScale, 0.22, 1.0);
  }

  lostHand() {
    if (this.active && !this.fadingOut) this.fadingOut = true;
  }

  // ─── Gesture ───────────────────────────────────────────

  _classify() {
    if (this.openness > 0.62 && this.spread > 0.52) return 2; // OPEN
    if (this.openness < 0.30)                        return 1; // FIST
    return 0;
  }

  // ─── Update ────────────────────────────────────────────

  update(dt) {
    // Fade in / out
    if (this.fadingOut) {
      this.fadeAlpha = Math.max(0, this.fadeAlpha - dt * 1.6);
      if (this.fadeAlpha <= 0) { this.active = false; this.fadingOut = false; }
    } else {
      this.fadeAlpha = Math.min(1, this.fadeAlpha + dt * 3.5);
    }

    // Smooth position
    const prevX = this.x, prevY = this.y;
    this.x = lerp(this.x, this.targetX, 0.3);
    this.y = lerp(this.y, this.targetY, 0.3);
    this.velX = this.x - prevX;
    this.velY = this.y - prevY;

    // Smooth depth
    this.depthScale = lerp(this.depthScale, this.targetDepth, 0.07);

    // Gesture
    this.prevGesture = this.gesture;
    this.gesture     = this._classify();

    // Trigger bloom breath on transition to OPEN
    if (this.gesture === 2 && this.prevGesture !== 2) {
      this.bloomPhase  = 0;
      this.bloomActive = true;
    }

    // Advance bloom wave
    if (this.bloomActive) {
      this.bloomPhase += dt * 1.2; // completes in ~0.85s
      if (this.bloomPhase >= 1) {
        this.bloomPhase  = 0;
        this.bloomActive = false;
      }
    }

    // Target orb radius
    let tR = this.baseRadius * this.depthScale;
    if      (this.gesture === 1) tR *= 1.55; // fist: compressed and bigger
    else if (this.gesture === 2) tR *= 1.1;  // open: slightly larger core
    this.currentRadius = lerp(this.currentRadius, tR, 0.09);

    // Update particles
    for (let i = 0; i < this.particles.length; i++) {
      this._updateP(this.particles[i], dt);
    }
  }

  _updateP(p, dt) {
    p.life += dt;

    if (p.life >= p.maxLife) {
      this._recycle(p);
      return;
    }

    const lr = p.life / p.maxLife;
    p.angle += p.orbitSpd * dt;

    // Orbit radius scale by gesture
    let expand = 1;
    if      (this.gesture === 2) expand = 1 + this.openness * 0.55; // gentle bloom
    else if (this.gesture === 1) expand = 0.5 + (1 - this.openness) * 0.2; // compress

    const r = p.orbitR * expand;
    p.x = this.x + Math.cos(p.angle) * r;
    p.y = this.y + Math.sin(p.angle) * r;

    // Fire embers drift upward as they age
    if (this.type === 'fire' && this.gesture !== 1) {
      p.y -= Math.abs(p.orbitR) * 0.018 * lr;
    }

    // Ice particles in open state drift radially outward very slowly
    if (this.type === 'ice' && this.gesture === 2) {
      const outward = lr * 0.3;
      p.x += Math.cos(p.angle) * outward;
      p.y += Math.sin(p.angle) * outward;
    }

    // Velocity trail: outer particles lag behind hand movement
    const lag = p.layer * 0.45;
    p.x -= this.velX * lag;
    p.y -= this.velY * lag;

    // Alpha lifecycle — smooth fade in/out
    if      (lr < 0.12) p.alpha = lr / 0.12;
    else if (lr > 0.72) p.alpha = (1 - lr) / 0.28;
    else                p.alpha = 1;

    // Fist: brighter; Open: slightly dimmer (orb breathes open)
    if      (this.gesture === 1) p.alpha = Math.min(1, p.alpha * 1.35);
    else if (this.gesture === 2) p.alpha *= 0.82;

    p.alpha = clamp(p.alpha, 0, 1) * this.fadeAlpha;
  }

  _recycle(p) {
    p.life  = 0;
    p.layer = Math.floor(Math.random() * 3);
    p.angle = randomRange(0, Math.PI * 2);
    const r = this.currentRadius;

    if (this.gesture === 1) {
      // FIST — tight, fast, dense inner swirl
      p.orbitR   = randomRange(r * 0.04, r * 0.52);
      p.orbitSpd = randomRange(2.5, 6.0) * (Math.random() > 0.5 ? 1 : -1);
      p.size     = randomRange(1.5, 4.5);
      p.maxLife  = randomRange(0.3, 0.9);
      this._applyColor(p, 'fist');
    } else if (this.gesture === 2) {
      // OPEN — slow wide elegant drift
      p.orbitR   = randomRange(r * 0.4, r * 1.2);
      p.orbitSpd = randomRange(0.15, 0.7) * (Math.random() > 0.5 ? 1 : -1);
      p.size     = randomRange(1, 2.8);
      p.maxLife  = randomRange(1.5, 3.0); // live longer, drift gracefully
      this._applyColor(p, 'open');
    } else {
      // IDLE — gentle mid-speed orbit
      p.orbitR   = randomRange(r * 0.08, r * 0.85);
      p.orbitSpd = randomRange(0.5, 2.0) * (Math.random() > 0.5 ? 1 : -1);
      p.size     = randomRange(1, 3);
      p.maxLife  = randomRange(1, 2.5);
      this._applyColor(p, 'idle');
    }

    p.x = this.x + Math.cos(p.angle) * p.orbitR;
    p.y = this.y + Math.sin(p.angle) * p.orbitR;
    p.alpha = 0;
  }

  // ─── Render ────────────────────────────────────────────

  render(ctx, W, H) {
    if ((!this.active && !this.fadingOut) || this.fadeAlpha < 0.01) return;

    const cx = this.x, cy = this.y;
    const r  = this.currentRadius;
    const fa = this.fadeAlpha;
    const gs = this.gesture;

    // ── 1. Core glow (additive) ────────────────────────
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 1;
    this._drawCoreGlow(ctx, cx, cy, r, gs, fa);

    // ── 2. Particles ───────────────────────────────────
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (p.alpha < 0.012) continue;
      ctx.globalAlpha = p.alpha;

      // Glow halo sprite
      const pool   = gs === 1 ? 'fist' : gs === 2 ? 'open' : 'idle';
      const sArr   = this.sprites[pool];
      const sprite = sArr[p.layer % sArr.length]?.cvs;
      if (sprite) {
        const ss = p.size * 6;
        ctx.drawImage(sprite, p.x - ss * 0.5, p.y - ss * 0.5, ss, ss);
      }

      // Solid center dot
      ctx.fillStyle = `rgb(${p.r},${p.g},${p.b})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(p.size * 0.5, 0.5), 0, 6.2832);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // ── 3. Fist — inward compression rings ────────────
    if (gs === 1 && fa > 0.15) this._drawCompressionRings(ctx, cx, cy, r, fa);

    // ── 4. Open — one-shot bloom breath wave ──────────
    if (this.bloomActive) this._drawBloomWave(ctx, cx, cy, r, fa);

    // ── 5. Open — soft ambient breath ring (sustained) ─
    if (gs === 2 && fa > 0.15) this._drawBreathRing(ctx, cx, cy, r, fa);
  }

  // ─── Core glow ─────────────────────────────────────────

  _drawCoreGlow(ctx, cx, cy, r, gs, fa) {
    const [ii_r, ii_g, ii_b] = this.pal.glowInner;
    const [oo_r, oo_g, oo_b] = this.pal.glowOuter;

    // Slow sine pulse: ice=slow, fire=slightly faster
    const pulse = 0.52 + Math.sin(performance.now() * (this.type === 'ice' ? 0.0018 : 0.003)) * 0.16;

    // Outer ambient halo
    const haloR    = r * 2.4;
    const haloGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, haloR);
    const baseA    = gs === 1 ? 0.44 : gs === 2 ? 0.22 : 0.28;
    haloGrad.addColorStop(0,    `rgba(${ii_r},${ii_g},${ii_b},${baseA * pulse * fa})`);
    haloGrad.addColorStop(0.35, `rgba(${oo_r},${oo_g},${oo_b},${baseA * 0.35 * fa})`);
    haloGrad.addColorStop(0.75, `rgba(${oo_r},${oo_g},${oo_b},${0.06 * fa})`);
    haloGrad.addColorStop(1,    `rgba(${oo_r},${oo_g},${oo_b},0)`);
    ctx.fillStyle = haloGrad;
    ctx.fillRect(cx - haloR, cy - haloR, haloR * 2, haloR * 2);

    // Bright inner core — fist is most intense
    const coreR    = r * (gs === 1 ? 0.50 : 0.38);
    const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR);
    const coreA    = (gs === 1 ? 0.95 : gs === 2 ? 0.55 : 0.68) * pulse * fa;
    coreGrad.addColorStop(0,   `rgba(${ii_r},${ii_g},${ii_b},${coreA})`);
    coreGrad.addColorStop(0.5, `rgba(${ii_r},${ii_g},${ii_b},${coreA * 0.35})`);
    coreGrad.addColorStop(1,   `rgba(${ii_r},${ii_g},${ii_b},0)`);
    ctx.fillStyle = coreGrad;
    ctx.fillRect(cx - coreR, cy - coreR, coreR * 2, coreR * 2);
  }

  // ─── Fist: inward compression rings ────────────────────

  _drawCompressionRings(ctx, cx, cy, r, fa) {
    const t  = performance.now() * 0.0038;
    const rc = this.pal.ringColor;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 1;
    for (let i = 0; i < 3; i++) {
      const phase = ((t + i * 0.6) % 1);
      const rr    = r * 0.22 + phase * r * 1.05;
      const al    = (1 - phase) * 0.38 * fa;
      ctx.beginPath();
      ctx.arc(cx, cy, rr, 0, Math.PI * 2);
      ctx.strokeStyle = rc + al + ')';
      ctx.lineWidth   = 2.2 - phase * 1.6;
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // ─── Open: one-shot bloom breath wave ──────────────────
  // A single ring that expands from the core and fades — like a breath out.

  _drawBloomWave(ctx, cx, cy, r, fa) {
    const ph  = this.bloomPhase;                    // 0 → 1
    const rr  = r * 0.3 + ph * r * 2.2;            // expands outward
    const al  = (1 - ph) * (1 - ph) * 0.55 * fa;  // quadratic fade
    const lw  = (1 - ph) * 3.5 + 0.5;             // thinning line

    const [ii_r, ii_g, ii_b] = this.pal.glowInner;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(${ii_r},${ii_g},${ii_b},${al})`;
    ctx.lineWidth   = lw;
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  }

  // ─── Open: sustained gentle breath ring ────────────────
  // A slow in-and-out pulsing ring that stays while hand is open.

  _drawBreathRing(ctx, cx, cy, r, fa) {
    const t   = performance.now() * 0.0012;
    // Ring breathes in and out slowly
    const breathR = r * (1.15 + Math.sin(t) * 0.12);
    const al      = (0.14 + Math.sin(t) * 0.07) * fa;

    const [ii_r, ii_g, ii_b] = this.pal.glowInner;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, breathR, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(${ii_r},${ii_g},${ii_b},${al})`;
    ctx.lineWidth   = 1.5;
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  }
}
