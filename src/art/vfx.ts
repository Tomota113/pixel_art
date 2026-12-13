import {
  NATIVE_HEIGHT,
  NATIVE_WIDTH,
  type BloodDecal,
  type CameraState,
  type GoreChunk,
  type GoreLevel,
  type Particle,
  type SolidPlatform,
  type VfxCallbacks,
  type VfxState,
} from '../types';
import { drawPixelText } from './pixelFont';

const MAX_PARTICLES = 480;
const MAX_SLASH_ARCS = 32;
const MAX_FLOATING_TEXTS = 36;
const MAX_LIGHTNING = 28;
const MAX_BLOOD_DECALS = 240;
const MAX_GORE_CHUNKS = 96;

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(val) ? val : 0));
}

function getZoomViewport(camera: CameraState): {
  zoom: number;
  viewW: number;
  viewH: number;
  camX: number;
  camY: number;
} {
  const zoom = Number.isFinite(camera.zoom) && camera.zoom > 0 ? camera.zoom : 1;
  return {
    zoom,
    viewW: NATIVE_WIDTH / zoom,
    viewH: NATIVE_HEIGHT / zoom,
    camX: Math.round(camera.x),
    camY: Math.round(camera.y),
  };
}

function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thickness: number
): void {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);

  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;
  const t = Math.max(1, Math.round(thickness));
  const half = Math.floor(t / 2);

  while (true) {
    ctx.fillRect(ix0 - half, iy0 - half, t, t);
    if (ix0 === ix1 && iy0 === iy1) {
      break;
    }
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
  }
}

function buildJaggedPoints(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  segments: number,
  jitter: number
): Array<{ x: number; y: number }> {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const pts: Array<{ x: number; y: number }> = [{ x: x1, y: y1 }];
  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    const envelope = Math.sin(t * Math.PI);
    const offset = (Math.random() * 2 - 1) * jitter * envelope;
    pts.push({
      x: x1 + dx * t + nx * offset,
      y: y1 + dy * t + ny * offset,
    });
  }
  pts.push({ x: x2, y: y2 });
  return pts;
}

/**
 * Creates a fresh VFX container configured for the requested gore intensity.
 */
export function createVfxState(goreLevel: GoreLevel = 'extreme'): VfxState {
  return {
    particles: [],
    slashArcs: [],
    floatingTexts: [],
    lightningBolts: [],
    bloodDecals: [],
    goreChunks: [],
    devourVignette: 0,
    goreLevel,
    flashAlpha: 0,
    flashColor: '#ffffff',
  };
}

function pushParticle(vfx: VfxState, p: Particle): void {
  if (vfx.particles.length >= MAX_PARTICLES) {
    vfx.particles.shift();
  }
  vfx.particles.push(p);
}

function pushBloodDecal(vfx: VfxState, decal: BloodDecal): void {
  if (vfx.bloodDecals.length >= MAX_BLOOD_DECALS) {
    vfx.bloodDecals.shift();
  }
  vfx.bloodDecals.push(decal);
}

function addSplatterCluster(vfx: VfxState, x: number, y: number, radius: number): void {
  const isExtreme = vfx.goreLevel === 'extreme';
  const r = Math.max(4, Math.min(36, radius * (isExtreme ? 1 : 0.65)));
  const colors = ['#7f1d1d', '#991b1b', '#5c0a0a', '#b91c1c'];

  pushBloodDecal(vfx, {
    x: Math.round(x - r),
    y: Math.round(y - 1),
    w: Math.round(r * 2),
    h: Math.max(3, Math.round(r * 0.28)),
    color: colors[Math.floor(Math.random() * colors.length)],
    alpha: isExtreme ? 0.92 : 0.65,
    drips: isExtreme ? 2 + Math.floor(Math.random() * 4) : Math.floor(Math.random() * 2),
  });

  if (isExtreme && r >= 8) {
    const droplets = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < droplets; i++) {
      const ox = (Math.random() - 0.5) * r * 2.4;
      const dw = Math.max(3, Math.round(r * (0.25 + Math.random() * 0.35)));
      pushBloodDecal(vfx, {
        x: Math.round(x + ox - dw / 2),
        y: Math.round(y - 1),
        w: dw,
        h: Math.max(2, Math.round(dw * 0.35)),
        color: colors[(i + 1) % colors.length],
        alpha: 0.82,
        drips: Math.random() < 0.5 ? 2 + Math.floor(Math.random() * 4) : 0,
      });
    }
  }
}

/**
 * Builds the VfxCallbacks bridge bound to the given VfxState.
 */
export function createVfxCallbacks(vfx: VfxState): VfxCallbacks {
  const goreMult = () => (vfx.goreLevel === 'extreme' ? 1 : 0.38);

  return {
    spawnParticles(x, y, count, kind, color, speed = 80) {
      const defaults: Record<NonNullable<Particle['kind']>, string[]> = {
        dust: ['#a8a29e', '#d6d3d1', '#78716c'],
        steam: ['#f8fafc', '#e2e8f0', '#cbd5e1'],
        spark: ['#fef08a', '#f59e0b', '#ffffff'],
        blood: ['#dc2626', '#991b1b', '#ef4444', '#450a0a'],
        ember: ['#fb923c', '#fde047', '#ef4444'],
        gas: ['#e0f2fe', '#7dd3fc', '#bae6fd'],
      };
      const palette = defaults[kind] ?? defaults.dust;
      const n =
        kind === 'blood'
          ? Math.max(1, Math.round(count * goreMult()))
          : count;

      for (let i = 0; i < n; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = speed * (0.35 + Math.random() * 0.85);
        const maxLife =
          kind === 'steam'
            ? 0.65 + Math.random() * 0.55
            : kind === 'ember'
              ? 0.8 + Math.random() * 0.7
              : 0.25 + Math.random() * 0.38;
        const size =
          kind === 'steam'
            ? 4 + Math.floor(Math.random() * 5)
            : kind === 'gas'
              ? 2 + Math.floor(Math.random() * 4)
              : 1 + Math.floor(Math.random() * 3);

        pushParticle(vfx, {
          x: x + (Math.random() - 0.5) * 4,
          y: y + (Math.random() - 0.5) * 4,
          vx: Math.cos(angle) * spd,
          vy:
            kind === 'steam' || kind === 'ember'
              ? -Math.abs(Math.sin(angle) * spd) - 18
              : Math.sin(angle) * spd,
          size,
          color: color ?? palette[i % palette.length],
          alpha: 1,
          life: maxLife,
          maxLife,
          gravity:
            kind === 'blood'
              ? 380
              : kind === 'spark'
                ? 260
                : kind === 'steam'
                  ? -24
                  : kind === 'ember'
                    ? -18
                    : 40,
          kind,
        });
      }
    },

    spawnSlashArc(x, y, angle, radius, isSpin, color = '#e2e8f0') {
      if (vfx.slashArcs.length >= MAX_SLASH_ARCS) {
        vfx.slashArcs.shift();
      }
      const maxLife = isSpin ? 0.26 : 0.17;
      vfx.slashArcs.push({
        x,
        y,
        angle,
        radius,
        isSpin,
        color,
        life: maxLife,
        maxLife,
      });
    },

    spawnFloatingText(x, y, text, color = '#ffffff', scale = 1) {
      if (vfx.floatingTexts.length >= MAX_FLOATING_TEXTS) {
        vfx.floatingTexts.shift();
      }
      const maxLife = 0.85;
      vfx.floatingTexts.push({
        x,
        y,
        vy: -28,
        text,
        color,
        scale,
        life: maxLife,
        maxLife,
      });
    },

    spawnLightning(x1, y1, x2, y2, color = '#fde047', width = 2) {
      if (vfx.lightningBolts.length >= MAX_LIGHTNING) {
        vfx.lightningBolts.shift();
      }
      const dist = Math.hypot(x2 - x1, y2 - y1);
      const segs = Math.max(4, Math.min(14, Math.round(dist / 14)));
      const jitter = Math.max(7, Math.min(26, dist * 0.18));
      const points = buildJaggedPoints(x1, y1, x2, y2, segs, jitter);
      const maxLife = 0.24;
      vfx.lightningBolts.push({
        points,
        color,
        life: maxLife,
        maxLife,
        width,
      });

      if (dist > 36 && points.length >= 4) {
        const mid = points[Math.floor(points.length / 2)];
        const branchAngle = Math.atan2(y2 - y1, x2 - x1) + (Math.random() > 0.5 ? 0.65 : -0.65);
        const branchLen = dist * 0.38;
        if (vfx.lightningBolts.length < MAX_LIGHTNING) {
          vfx.lightningBolts.push({
            points: buildJaggedPoints(
              mid.x,
              mid.y,
              mid.x + Math.cos(branchAngle) * branchLen,
              mid.y + Math.sin(branchAngle) * branchLen,
              4,
              jitter * 0.55
            ),
            color,
            life: maxLife * 0.85,
            maxLife: maxLife * 0.85,
            width: Math.max(1, width - 1),
          });
        }
      }
    },

    spawnTitanSteam(x, y, width, height, count = 10) {
      const tones = ['#f8fafc', '#e2e8f0', '#fff7ed', '#cbd5e1'];
      for (let i = 0; i < count; i++) {
        const maxLife = 0.55 + Math.random() * 0.65;
        pushParticle(vfx, {
          x: x + Math.random() * width,
          y: y + Math.random() * height,
          vx: (Math.random() - 0.5) * 32,
          vy: -22 - Math.random() * 42,
          size: 4 + Math.floor(Math.random() * 5),
          color: tones[i % tones.length],
          alpha: 0.9,
          life: maxLife,
          maxLife,
          gravity: -18,
          kind: 'steam',
        });
      }
    },

    spawnBloodBurst(x, y, angle, count = 14) {
      const n = Math.max(2, Math.round(count * goreMult()));
      const shades = ['#dc2626', '#991b1b', '#ef4444', '#7f1d1d', '#450a0a'];
      for (let i = 0; i < n; i++) {
        const spread = (Math.random() - 0.5) * 1.25;
        const a = angle + spread;
        const spd = 70 + Math.random() * 190;
        const maxLife = 0.36 + Math.random() * 0.42;
        pushParticle(vfx, {
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 32,
          size: Math.random() < 0.35 ? 3 : 2,
          color: shades[i % shades.length],
          alpha: 1,
          life: maxLife,
          maxLife,
          gravity: 390,
          kind: 'blood',
        });
      }
    },

    spawnArterialSpray(x, y, angle, intensity = 1) {
      const safeInt = Math.max(0.3, Math.min(3.5, Number.isFinite(intensity) ? intensity : 1));
      const mult = goreMult();
      const jetCount = Math.max(4, Math.round(28 * safeInt * mult));
      const shades = ['#991b1b', '#dc2626', '#ef4444', '#7f1d1d', '#450a0a'];

      for (let i = 0; i < jetCount; i++) {
        const tight = i % 3 !== 0;
        const spread = (Math.random() - 0.5) * (tight ? 0.52 : 1.4);
        const a = angle + spread;
        const spd = (tight ? 140 : 75) + Math.random() * (180 * safeInt);
        const maxLife = 0.42 + Math.random() * 0.52;
        pushParticle(vfx, {
          x: x + (Math.random() - 0.5) * 4,
          y: y + (Math.random() - 0.5) * 4,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 45,
          size: tight ? (Math.random() < 0.4 ? 4 : 3) : 2,
          color: shades[i % shades.length],
          alpha: 1,
          life: maxLife,
          maxLife,
          gravity: 460,
          kind: 'blood',
        });
      }

      // Fine pressurized crimson mist in extreme mode
      if (vfx.goreLevel === 'extreme') {
        const mistCount = Math.round(8 * safeInt);
        for (let i = 0; i < mistCount; i++) {
          const a = angle + (Math.random() - 0.5) * 1.1;
          const spd = 45 + Math.random() * 85;
          const maxLife = 0.28 + Math.random() * 0.25;
          pushParticle(vfx, {
            x,
            y,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd - 20,
            size: 4 + Math.floor(Math.random() * 4),
            color: i % 2 === 0 ? '#7f1d1d' : '#b91c1c',
            alpha: 0.72,
            life: maxLife,
            maxLife,
            gravity: 110,
            kind: 'blood',
          });
        }
      }
    },

    spawnGoreChunks(x, y, count, kind = 'meat') {
      const scaledCount =
        vfx.goreLevel === 'extreme'
          ? Math.max(1, count)
          : Math.max(1, Math.round(count * 0.35));

      const paletteMap: Record<GoreChunk['kind'], { color: string; accent: string }> = {
        nape_flesh: { color: '#991b1b', accent: '#fca5a5' },
        finger: { color: '#d9ab8e', accent: '#991b1b' },
        bone: { color: '#e7e5e4', accent: '#991b1b' },
        meat: { color: '#7f1d1d', accent: '#dc2626' },
      };

      const style = paletteMap[kind] ?? paletteMap.meat;

      for (let i = 0; i < scaledCount; i++) {
        if (vfx.goreChunks.length >= MAX_GORE_CHUNKS) {
          vfx.goreChunks.shift();
        }
        const a = -Math.PI * 0.5 + (Math.random() - 0.5) * 2.2;
        const spd = 95 + Math.random() * 195;
        const maxLife = 1.1 + Math.random() * 0.8;
        const baseSize =
          kind === 'finger'
            ? 5 + Math.floor(Math.random() * 3)
            : kind === 'nape_flesh'
              ? 6 + Math.floor(Math.random() * 4)
              : kind === 'bone'
                ? 5 + Math.floor(Math.random() * 4)
                : 4 + Math.floor(Math.random() * 4);

        vfx.goreChunks.push({
          x: x + (Math.random() - 0.5) * 6,
          y: y + (Math.random() - 0.5) * 6,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 45,
          size: baseSize,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 16,
          color: style.color,
          accent: style.accent,
          life: maxLife,
          maxLife,
          kind,
        });
      }
    },

    spawnBloodDecal(x, y, radius = 16) {
      addSplatterCluster(vfx, x, y, radius);
    },

    triggerDevourVignette(intensity = 0.8) {
      const clamped = clamp01(intensity);
      vfx.devourVignette = Math.max(vfx.devourVignette, clamped);
    },

    spawnSparkBurst(x, y, count = 10) {
      const shades = ['#fef08a', '#ffffff', '#f59e0b', '#7dd3fc'];
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 85 + Math.random() * 155;
        const maxLife = 0.2 + Math.random() * 0.24;
        pushParticle(vfx, {
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 20,
          size: Math.random() < 0.4 ? 2 : 1,
          color: shades[i % shades.length],
          alpha: 1,
          life: maxLife,
          maxLife,
          gravity: 240,
          kind: 'spark',
        });
      }
    },

    spawnGasPuff(x, y, vx, vy, count = 5) {
      const shades = ['#e0f2fe', '#bae6fd', '#7dd3fc'];
      for (let i = 0; i < count; i++) {
        const maxLife = 0.22 + Math.random() * 0.2;
        pushParticle(vfx, {
          x: x + (Math.random() - 0.5) * 4,
          y: y + (Math.random() - 0.5) * 4,
          vx: vx + (Math.random() - 0.5) * 36,
          vy: vy + (Math.random() - 0.5) * 36,
          size: 2 + Math.floor(Math.random() * 4),
          color: shades[i % shades.length],
          alpha: 0.9,
          life: maxLife,
          maxLife,
          gravity: -14,
          kind: 'gas',
        });
      }
    },

    flashScreen(color, alpha) {
      const clamped = clamp01(alpha);
      if (clamped >= vfx.flashAlpha) {
        vfx.flashColor = color;
        vfx.flashAlpha = clamped;
      }
    },
  };
}

function findChunkLandingSurface(
  prevY: number,
  nextX: number,
  nextY: number,
  solids?: SolidPlatform[],
  groundY?: number
): number | null {
  if (solids) {
    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (s.passThrough || s.kind === 'building' || s.kind === 'tree') {
        continue;
      }
      if (
        nextX >= s.x &&
        nextX <= s.x + s.w &&
        prevY <= s.y + 3 &&
        nextY >= s.y
      ) {
        return s.y;
      }
    }
  }
  if (groundY !== undefined && nextY >= groundY) {
    return groundY;
  }
  return null;
}

/**
 * Advances all VFX timers, gore chunks, blood trails, and screen flashes.
 */
export function updateVfx(
  vfx: VfxState,
  dt: number,
  solids?: SolidPlatform[],
  groundY?: number
): void {
  if (!Number.isFinite(dt) || dt <= 0) {
    return;
  }

  for (let i = vfx.particles.length - 1; i >= 0; i--) {
    const p = vfx.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      vfx.particles.splice(i, 1);
      continue;
    }
    if (p.gravity) {
      p.vy += p.gravity * dt;
    }
    if (p.kind === 'steam' || p.kind === 'gas') {
      const drag = Math.pow(0.18, dt);
      p.vx *= drag;
      if (p.kind === 'gas') {
        p.vy *= drag;
      }
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
  }

  const trailRate = vfx.goreLevel === 'extreme' ? 0.65 : 0.25;
  for (let i = vfx.goreChunks.length - 1; i >= 0; i--) {
    const c = vfx.goreChunks[i];
    c.life -= dt;
    if (c.life <= 0) {
      vfx.goreChunks.splice(i, 1);
      continue;
    }
    const prevY = c.y;
    c.vy += 540 * dt;
    c.vx *= Math.pow(0.85, dt);
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.rot += c.vrot * dt;

    if (Math.random() < trailRate) {
      pushParticle(vfx, {
        x: c.x,
        y: c.y,
        vx: -c.vx * 0.12 + (Math.random() - 0.5) * 18,
        vy: -c.vy * 0.1 + (Math.random() - 0.5) * 18,
        size: Math.random() < 0.4 ? 2 : 1,
        color: Math.random() < 0.5 ? '#dc2626' : '#7f1d1d',
        alpha: 0.9,
        life: 0.25 + Math.random() * 0.2,
        maxLife: 0.45,
        gravity: 340,
        kind: 'blood',
      });
    }

    if (c.vy > 0) {
      const surfY = findChunkLandingSurface(prevY, c.x, c.y, solids, groundY);
      if (surfY !== null) {
        addSplatterCluster(vfx, c.x, surfY, c.size * 2.2);
        const splashN = vfx.goreLevel === 'extreme' ? 4 : 1;
        for (let s = 0; s < splashN; s++) {
          pushParticle(vfx, {
            x: c.x,
            y: surfY - 1,
            vx: (Math.random() - 0.5) * 90,
            vy: -40 - Math.random() * 80,
            size: 2,
            color: s % 2 === 0 ? '#dc2626' : '#7f1d1d',
            alpha: 1,
            life: 0.28,
            maxLife: 0.28,
            gravity: 380,
            kind: 'blood',
          });
        }
        if (c.vy > 130 && c.life > 0.35) {
          c.y = surfY - 1;
          c.vy = -c.vy * 0.28;
          c.vx *= 0.55;
        } else {
          vfx.goreChunks.splice(i, 1);
        }
      }
    }
  }

  for (let i = vfx.slashArcs.length - 1; i >= 0; i--) {
    const arc = vfx.slashArcs[i];
    arc.life -= dt;
    if (arc.life <= 0) {
      vfx.slashArcs.splice(i, 1);
    }
  }

  for (let i = vfx.floatingTexts.length - 1; i >= 0; i--) {
    const ft = vfx.floatingTexts[i];
    ft.life -= dt;
    if (ft.life <= 0) {
      vfx.floatingTexts.splice(i, 1);
      continue;
    }
    ft.y += ft.vy * dt;
    ft.vy *= Math.pow(0.25, dt);
  }

  for (let i = vfx.lightningBolts.length - 1; i >= 0; i--) {
    const bolt = vfx.lightningBolts[i];
    bolt.life -= dt;
    if (bolt.life <= 0) {
      vfx.lightningBolts.splice(i, 1);
    }
  }

  if (vfx.flashAlpha > 0) {
    vfx.flashAlpha = Math.max(0, vfx.flashAlpha - dt * 2.8);
  }
  if (vfx.devourVignette > 0) {
    vfx.devourVignette = Math.max(0, vfx.devourVignette - dt * 1.35);
  }
}

/**
 * Draws persistent blood splatters & vertical drips on roofs and streets in zoomed world space.
 */
export function drawBloodDecals(
  ctx: CanvasRenderingContext2D,
  vfx: VfxState,
  camera: CameraState
): void {
  if (!vfx.bloodDecals || vfx.bloodDecals.length === 0) {
    return;
  }
  ctx.imageSmoothingEnabled = false;
  const { viewW, viewH, camX, camY } = getZoomViewport(camera);

  ctx.save();
  for (let i = 0; i < vfx.bloodDecals.length; i++) {
    const d = vfx.bloodDecals[i];
    const dx = Math.round(d.x - camX);
    const dy = Math.round(d.y - camY);
    if (dx + d.w < -12 || dx > viewW + 12 || dy + d.h < -12 || dy > viewH + 16) {
      continue;
    }

    const w = Math.max(3, Math.round(d.w));
    const h = Math.max(2, Math.round(d.h));
    ctx.globalAlpha = d.alpha;

    // Outer dark dried edge + rich wet core + specular crimson streak
    ctx.fillStyle = '#3f070a';
    ctx.fillRect(dx, dy, w, h);
    ctx.fillStyle = d.color;
    ctx.fillRect(dx + 1, dy, Math.max(1, w - 2), Math.max(1, h - 1));
    if (w >= 6) {
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(dx + 2, dy, Math.max(1, Math.floor(w * 0.55)), 1);
    }

    // Vertical drips hanging down ledges/curbs
    const drips = d.drips ?? 0;
    if (drips > 0 && w >= 5) {
      ctx.fillStyle = d.color;
      for (let k = 0; k < drips; k++) {
        const dripX = dx + 1 + Math.round(((k + 0.5) * (w - 2)) / drips);
        const dripH = 2 + ((Math.abs(Math.round(d.x)) + k * 7) % 5);
        ctx.fillRect(dripX, dy + h, 1, dripH);
      }
    }
  }
  ctx.restore();
}

function drawGoreChunk(
  ctx: CanvasRenderingContext2D,
  chunk: GoreChunk,
  sx: number,
  sy: number
): void {
  const s = Math.max(2, Math.round(chunk.size));
  const cos = Math.cos(chunk.rot);
  const sin = Math.sin(chunk.rot);
  const rx = (lx: number, ly: number) => Math.round(sx + lx * cos - ly * sin);
  const ry = (lx: number, ly: number) => Math.round(sy + lx * sin + ly * cos);

  ctx.fillStyle = '#0b0d12';
  ctx.beginPath();
  ctx.moveTo(rx(-s, -s * 0.6), ry(-s, -s * 0.6));
  ctx.lineTo(rx(s, -s * 0.5), ry(s, -s * 0.5));
  ctx.lineTo(rx(s * 0.85, s * 0.7), ry(s * 0.85, s * 0.7));
  ctx.lineTo(rx(-s * 0.7, s * 0.55), ry(-s * 0.7, s * 0.55));
  ctx.closePath();
  ctx.fill();

  const inner = Math.max(1, s - 1);
  ctx.fillStyle = chunk.color;
  ctx.beginPath();
  ctx.moveTo(rx(-inner, -inner * 0.5), ry(-inner, -inner * 0.5));
  ctx.lineTo(rx(inner, -inner * 0.4), ry(inner, -inner * 0.4));
  ctx.lineTo(rx(inner * 0.75, inner * 0.6), ry(inner * 0.75, inner * 0.6));
  ctx.lineTo(rx(-inner * 0.6, inner * 0.45), ry(-inner * 0.6, inner * 0.45));
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = chunk.accent;
  if (chunk.kind === 'finger') {
    // Severed bloody knuckle stump on one end
    ctx.fillRect(rx(-inner, -1) - 1, ry(-inner, -1) - 1, 3, 3);
  } else if (chunk.kind === 'bone') {
    // Marrow core glint
    ctx.fillRect(rx(0, 0) - 1, ry(0, 0) - 1, 2, 2);
  } else {
    // Striated muscle highlight
    ctx.fillRect(rx(-inner * 0.3, -inner * 0.2), ry(-inner * 0.3, -inner * 0.2), 2, 2);
  }
}

function drawSlashArc(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  radius: number,
  angle: number,
  isSpin: boolean,
  color: string,
  progress: number
): void {
  const fade = Math.max(0, 1 - progress);
  ctx.save();

  if (isSpin) {
    // Full 360° Levi steel hurricane vortex
    const spinBase = angle + progress * Math.PI * 3.8;
    for (let ring = 0; ring < 3; ring++) {
      const r = Math.max(10, Math.round(radius - ring * 9 + progress * 6));
      const steps = 32;
      for (let i = 0; i < steps; i++) {
        const u = i / steps;
        const a = spinBase + ring * 2.1 + u * Math.PI * 1.7;
        const px = Math.round(sx + Math.cos(a) * r);
        const py = Math.round(sy + Math.sin(a) * r);
        const thickness = u > 0.72 ? 4 : u > 0.35 ? 3 : 2;

        ctx.globalAlpha = fade * (0.4 + u * 0.6);
        ctx.fillStyle = u > 0.8 ? '#ffffff' : ring === 0 ? color : '#38bdf8';
        ctx.fillRect(
          px - Math.floor(thickness / 2),
          py - Math.floor(thickness / 2),
          thickness,
          thickness
        );
      }
    }
  } else {
    // Sharp Blasphemous-style dual-edge crescent blade trail
    const span = 2.25;
    const startA = angle - span * 0.5;
    const steps = 22;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const a = startA + u * span;
      const arcBell = Math.sin(u * Math.PI);
      const rOuter = radius + progress * 5;
      const thick = Math.max(1, Math.round(arcBell * 7 * fade));

      for (let t = 0; t < thick; t++) {
        const rr = rOuter - t;
        const px = Math.round(sx + Math.cos(a) * rr);
        const py = Math.round(sy + Math.sin(a) * rr);
        ctx.globalAlpha = fade * (t === 0 ? 0.98 : t === 1 ? 0.75 : 0.45);
        ctx.fillStyle = t === 0 ? '#ffffff' : t === 1 ? color : '#38bdf8';
        ctx.fillRect(px, py, 2, 2);
      }
    }
  }

  ctx.restore();
}

/**
 * Draws all active world-space VFX layers (particles, gore chunks, slash arcs, lightning, texts).
 */
export function drawVfx(
  ctx: CanvasRenderingContext2D,
  vfx: VfxState,
  camera: CameraState,
  _focusAlpha = 0
): void {
  ctx.imageSmoothingEnabled = false;
  const { viewW, viewH, camX, camY } = getZoomViewport(camera);

  // 1. Volumetric steam, gas, dust, embers, sparks, arterial blood
  ctx.save();
  for (let i = 0; i < vfx.particles.length; i++) {
    const p = vfx.particles[i];
    const px = Math.round(p.x - camX);
    const py = Math.round(p.y - camY);
    if (px < -24 || px > viewW + 24 || py < -24 || py > viewH + 24) {
      continue;
    }

    if (p.kind === 'steam' || p.kind === 'gas') {
      const expand = 1 + (1 - p.alpha) * 0.85;
      const sz = Math.max(2, Math.round(p.size * expand));
      const half = Math.floor(sz / 2);
      ctx.globalAlpha = p.alpha * 0.72;
      ctx.fillStyle = p.color;
      ctx.fillRect(px - half, py - half + 1, sz, Math.max(1, sz - 2));
      ctx.fillRect(px - half + 1, py - half, Math.max(1, sz - 2), sz);
      if (sz >= 4) {
        ctx.globalAlpha = p.alpha * 0.42;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(px - 1, py - 1, 2, 2);
      }
    } else if (p.kind === 'blood') {
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      const sz = Math.max(1, Math.round(p.size));
      // Velocity-aligned droplet streak for crisp arterial spray
      const streakX = Math.max(-4, Math.min(4, Math.round(p.vx * 0.012)));
      const streakY = Math.max(-4, Math.min(4, Math.round(p.vy * 0.012)));
      ctx.fillRect(px, py, sz, sz);
      if (Math.abs(streakX) > 1 || Math.abs(streakY) > 1) {
        ctx.fillRect(px - streakX, py - streakY, Math.max(1, sz - 1), Math.max(1, sz - 1));
      }
    } else if (p.kind === 'spark' || p.kind === 'ember') {
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      const sz = Math.max(1, Math.round(p.size));
      ctx.fillRect(px, py, sz, sz);
      if (p.kind === 'spark') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(px, py, 1, 1);
      }
    } else {
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      const sz = Math.max(1, Math.round(p.size));
      ctx.fillRect(px, py, sz, sz);
    }
  }
  ctx.restore();

  // 2. Spinning gore chunks (nape flesh, fingers, bones, meat)
  if (vfx.goreChunks && vfx.goreChunks.length > 0) {
    ctx.save();
    for (let i = 0; i < vfx.goreChunks.length; i++) {
      const c = vfx.goreChunks[i];
      const cx = Math.round(c.x - camX);
      const cy = Math.round(c.y - camY);
      if (cx < -20 || cx > viewW + 20 || cy < -20 || cy > viewH + 20) {
        continue;
      }
      ctx.globalAlpha = c.life < 0.25 ? Math.max(0, c.life / 0.25) : 1;
      drawGoreChunk(ctx, c, cx, cy);
    }
    ctx.restore();
  }

  // 3. Slash crescent arcs & 360° spin vortexes
  for (let i = 0; i < vfx.slashArcs.length; i++) {
    const arc = vfx.slashArcs[i];
    const sx = Math.round(arc.x - camX);
    const sy = Math.round(arc.y - camY);
    if (sx + arc.radius < -24 || sx - arc.radius > viewW + 24 || sy + arc.radius < -24 || sy - arc.radius > viewH + 24) {
      continue;
    }
    const progress = 1 - Math.max(0, arc.life / arc.maxLife);
    drawSlashArc(ctx, sx, sy, arc.radius, arc.angle, arc.isSpin, arc.color, progress);
  }

  // 4. Jagged transformation lightning bolts
  if (vfx.lightningBolts.length > 0) {
    ctx.save();
    for (let i = 0; i < vfx.lightningBolts.length; i++) {
      const bolt = vfx.lightningBolts[i];
      const alpha = Math.max(0, Math.min(1, bolt.life / bolt.maxLife));
      const pts = bolt.points;
      if (pts.length < 2) {
        continue;
      }

      ctx.globalAlpha = alpha * 0.85;
      ctx.fillStyle = bolt.color;
      for (let j = 0; j < pts.length - 1; j++) {
        drawPixelLine(
          ctx,
          pts[j].x - camX,
          pts[j].y - camY,
          pts[j + 1].x - camX,
          pts[j + 1].y - camY,
          bolt.width + 2
        );
      }

      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#ffffff';
      for (let j = 0; j < pts.length - 1; j++) {
        drawPixelLine(
          ctx,
          pts[j].x - camX,
          pts[j].y - camY,
          pts[j + 1].x - camX,
          pts[j + 1].y - camY,
          Math.max(1, bolt.width - 1)
        );
      }
    }
    ctx.restore();
  }

  // 5. Floating combat text via bitmap pixel font
  if (vfx.floatingTexts.length > 0) {
    ctx.save();
    for (let i = 0; i < vfx.floatingTexts.length; i++) {
      const ft = vfx.floatingTexts[i];
      const fx = Math.round(ft.x - camX);
      const fy = Math.round(ft.y - camY);
      if (fx < -120 || fx > viewW + 120 || fy < -40 || fy > viewH + 40) {
        continue;
      }
      const ratio = ft.life / ft.maxLife;
      ctx.globalAlpha = ratio < 0.35 ? Math.max(0, ratio / 0.35) : 1;
      drawPixelText(
        ctx,
        ft.text,
        fx,
        fy,
        ft.color,
        ft.scale,
        'center',
        '#0b0d12'
      );
    }
    ctx.restore();
  }
}

/**
 * Draws unscaled 800x450 screen-space overlays:
 * Focus slow-mo cool tint, pulsing crimson horror devour vignette, and screen flashes.
 */
export function drawVfxOverlay(
  ctx: CanvasRenderingContext2D,
  vfx: VfxState,
  focusAlpha: number
): void {
  ctx.imageSmoothingEnabled = false;
  const fa = clamp01(focusAlpha);

  if (fa > 0.01) {
    ctx.save();
    // Cool Katana ZERO slow-motion atmospheric wash
    ctx.globalAlpha = 0.22 * fa;
    ctx.fillStyle = '#0c274d';
    ctx.fillRect(0, 0, NATIVE_WIDTH, NATIVE_HEIGHT);

    // Crisp horizontal speed scanlines
    ctx.globalAlpha = 0.08 * fa;
    ctx.fillStyle = '#38bdf8';
    for (let y = 0; y < NATIVE_HEIGHT; y += 4) {
      ctx.fillRect(0, y, NATIVE_WIDTH, 1);
    }

    // Stepped border vignette
    ctx.globalAlpha = 0.38 * fa;
    ctx.fillStyle = '#050912';
    ctx.fillRect(0, 0, NATIVE_WIDTH, 10);
    ctx.fillRect(0, NATIVE_HEIGHT - 10, NATIVE_WIDTH, 10);
    ctx.fillRect(0, 10, 10, NATIVE_HEIGHT - 20);
    ctx.fillRect(NATIVE_WIDTH - 10, 10, 10, NATIVE_HEIGHT - 20);

    // Glowing cyan corner frame brackets
    ctx.globalAlpha = 0.72 * fa;
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(6, 6, 28, 2);
    ctx.fillRect(6, 6, 2, 22);
    ctx.fillRect(NATIVE_WIDTH - 34, 6, 28, 2);
    ctx.fillRect(NATIVE_WIDTH - 8, 6, 2, 22);
    ctx.fillRect(6, NATIVE_HEIGHT - 8, 28, 2);
    ctx.fillRect(6, NATIVE_HEIGHT - 28, 2, 22);
    ctx.fillRect(NATIVE_WIDTH - 34, NATIVE_HEIGHT - 8, 28, 2);
    ctx.fillRect(NATIVE_WIDTH - 8, NATIVE_HEIGHT - 28, 2, 22);
    ctx.restore();
  }

  // Pulsing crimson horror devour vignette during Titan grab & devour
  const dv = clamp01(vfx.devourVignette);
  if (dv > 0.02) {
    ctx.save();
    const borderDepth = Math.round(14 + dv * 44);
    const steps = 4;
    for (let s = 0; s < steps; s++) {
      const band = Math.round((borderDepth * (steps - s)) / steps);
      ctx.globalAlpha = dv * (0.14 + (steps - s) * 0.09);
      ctx.fillStyle = s === 0 ? '#450a0a' : s === 1 ? '#7f1d1d' : '#991b1b';
      ctx.fillRect(0, 0, NATIVE_WIDTH, band);
      ctx.fillRect(0, NATIVE_HEIGHT - band, NATIVE_WIDTH, band);
      ctx.fillRect(0, band, band, NATIVE_HEIGHT - band * 2);
      ctx.fillRect(NATIVE_WIDTH - band, band, band, NATIVE_HEIGHT - band * 2);
    }

    // Crimson heartbeat pulse veins in extreme corners
    if (dv > 0.35) {
      ctx.globalAlpha = dv * 0.55;
      ctx.fillStyle = '#dc2626';
      for (let k = 0; k < 5; k++) {
        const len = Math.round((16 + k * 8) * dv);
        ctx.fillRect(0, k * 14, len, 2);
        ctx.fillRect(NATIVE_WIDTH - len, k * 14, len, 2);
        ctx.fillRect(0, NATIVE_HEIGHT - 2 - k * 14, len, 2);
        ctx.fillRect(NATIVE_WIDTH - len, NATIVE_HEIGHT - 2 - k * 14, len, 2);
      }
    }
    ctx.restore();
  }

  // Full-screen impact / transformation / devour flash
  if (vfx.flashAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = clamp01(vfx.flashAlpha);
    ctx.fillStyle = vfx.flashColor;
    ctx.fillRect(0, 0, NATIVE_WIDTH, NATIVE_HEIGHT);
    ctx.restore();
  }
}
