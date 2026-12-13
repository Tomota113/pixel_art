import { CHARACTERS } from '../config';
import {
  NATIVE_HEIGHT,
  NATIVE_WIDTH,
  type CameraState,
  type HazardProjectile,
  type PlayerState,
  type PortraitId,
  type SupplyStation,
  type ThunderSpear,
  type TitanAIState,
  type TitanState,
} from '../types';

interface FleshPalette {
  outline: string;
  deep: string;
  dark: string;
  base: string;
  light: string;
  rim: string;
  hair: string;
  hairHi: string;
  eye: string;
  pupil: string;
  gum: string;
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
  thickness = 1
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

function drawPixelDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string
): void {
  const r = Math.max(1, Math.round(radius));
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  ctx.fillStyle = color;
  for (let dy = -r; dy <= r; dy++) {
    const span = Math.floor(Math.sqrt(r * r - dy * dy));
    ctx.fillRect(icx - span, icy + dy, span * 2 + 1, 1);
  }
}

function drawPixelEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string
): void {
  const irx = Math.max(1, Math.round(rx));
  const iry = Math.max(1, Math.round(ry));
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  ctx.fillStyle = color;
  for (let dy = -iry; dy <= iry; dy++) {
    const t = dy / iry;
    const span = Math.floor(irx * Math.sqrt(Math.max(0, 1 - t * t)));
    ctx.fillRect(icx - span, icy + dy, span * 2 + 1, 1);
  }
}

function drawTaperedQuad(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  r0: number,
  x1: number,
  y1: number,
  r1: number,
  color: string
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(Math.round(x0 + nx * r0), Math.round(y0 + ny * r0));
  ctx.lineTo(Math.round(x1 + nx * r1), Math.round(y1 + ny * r1));
  ctx.lineTo(Math.round(x1 - nx * r1), Math.round(y1 - ny * r1));
  ctx.lineTo(Math.round(x0 - nx * r0), Math.round(y0 - ny * r0));
  ctx.closePath();
  ctx.fill();
}

function drawAnatomicalLimb(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  r0: number,
  r1: number,
  pal: FleshPalette,
  shaded: boolean
): void {
  const pad = Math.max(1.5, r0 * 0.22);
  drawTaperedQuad(ctx, x0, y0, r0 + pad, x1, y1, r1 + pad, pal.outline);
  drawPixelDisc(ctx, x0, y0, r0 + pad, pal.outline);
  drawPixelDisc(ctx, x1, y1, r1 + pad, pal.outline);

  const mainFill = shaded ? pal.dark : pal.base;
  drawTaperedQuad(ctx, x0, y0, r0, x1, y1, r1, mainFill);
  drawPixelDisc(ctx, x0, y0, r0, mainFill);
  drawPixelDisc(ctx, x1, y1, r1, mainFill);

  // Muscle belly highlight + sky rim light
  const midX = (x0 + x1) * 0.5;
  const midY = (y0 + y1) * 0.5;
  const hiCol = shaded ? pal.base : pal.light;
  drawTaperedQuad(
    ctx,
    x0 - 1,
    y0 - 1,
    Math.max(1, r0 * 0.45),
    midX - 1,
    midY - 1,
    Math.max(1, (r0 + r1) * 0.28),
    hiCol
  );
  if (!shaded && r0 >= 4) {
    drawTaperedQuad(
      ctx,
      x0 - r0 * 0.45,
      y0 - 1,
      1,
      x1 - r1 * 0.45,
      y1 - 1,
      1,
      pal.rim
    );
  }
}

function drawPixelGrid(
  ctx: CanvasRenderingContext2D,
  grid: string[],
  palette: Record<string, string>,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  if (!rows || !cols) {
    return;
  }
  const ix = Math.round(x);
  const iy = Math.round(y);
  const iw = Math.round(w);
  const ih = Math.round(h);

  for (let r = 0; r < rows; r++) {
    const row = grid[r];
    const py0 = iy + Math.round((r * ih) / rows);
    const py1 = iy + Math.round(((r + 1) * ih) / rows);
    const ph = py1 - py0;
    if (ph <= 0) {
      continue;
    }
    for (let c = 0; c < cols; c++) {
      const ch = row[c];
      if (ch === '.' || ch === ' ') {
        continue;
      }
      const color = palette[ch];
      if (!color) {
        continue;
      }
      const px0 = ix + Math.round((c * iw) / cols);
      const px1 = ix + Math.round(((c + 1) * iw) / cols);
      const pw = px1 - px0;
      if (pw <= 0) {
        continue;
      }
      ctx.fillStyle = color;
      ctx.fillRect(px0, py0, pw, ph);
    }
  }
}

function drawGrappleCables(
  ctx: CanvasRenderingContext2D,
  player: PlayerState,
  hipX: number,
  hipY: number,
  camX: number,
  camY: number,
  time: number
): void {
  if (!player.grapple.active) {
    return;
  }
  const ax = Math.round(player.grapple.anchor.x - camX);
  const ay = Math.round(player.grapple.anchor.y - camY);
  const dx = ax - hipX;
  const dy = ay - hipY;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const spread = Math.max(1.5, Math.min(3.5, player.grapple.dualOffset || 2.5));

  for (const sign of [-1, 1]) {
    const ox = nx * spread * sign;
    const oy = ny * spread * sign;
    ctx.fillStyle = '#1e293b';
    drawPixelLine(ctx, hipX + ox, hipY + oy, ax + ox * 0.45, ay + oy * 0.45, 2);
    ctx.fillStyle = '#e2e8f0';
    drawPixelLine(ctx, hipX + ox, hipY + oy, ax + ox * 0.45, ay + oy * 0.45, 1);
  }

  // 3-prong ODM anchor claw + pulsing latch spark
  const ux = dx / len;
  const uy = dy / len;
  ctx.fillStyle = '#0b0d12';
  ctx.fillRect(ax - 3, ay - 3, 7, 7);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(ax - 2, ay - 2, 5, 5);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(Math.round(ax - ux * 4 + nx * 3), Math.round(ay - uy * 4 + ny * 3), 2, 2);
  ctx.fillRect(Math.round(ax - ux * 4 - nx * 3), Math.round(ay - uy * 4 - ny * 3), 2, 2);

  const pulse = Math.floor(time * 16) % 2 === 0;
  ctx.fillStyle = pulse ? '#fef08a' : '#38bdf8';
  ctx.fillRect(ax - 4, ay, 9, 1);
  ctx.fillRect(ax, ay - 4, 1, 9);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(ax, ay, 1, 1);
}

function drawCloakAndScarf(
  ctx: CanvasRenderingContext2D,
  player: PlayerState,
  camX: number,
  camY: number,
  cloakColor: string,
  scarfColor: string | undefined,
  time: number
): void {
  const nodes = player.cloakNodes;
  if (!nodes || nodes.length < 2) {
    return;
  }

  const pts: Array<{ x: number; y: number; r: number }> = [];
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const flutter = Math.sin(time * 14 + i * 1.15) * (0.4 + i * 0.35);
    pts.push({
      x: Math.round(n.x - camX),
      y: Math.round(n.y - camY + flutter),
      r: Math.max(1.5, 4.5 - i * 0.35),
    });
  }

  // Pass 1: Crisp dark outline; Pass 2: 3-tone Survey Corps cloak fabric
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const pad = pass === 0 ? 1.2 : 0;
      ctx.fillStyle =
        pass === 0
          ? '#0b0d12'
          : i >= 5
            ? '#172b1f'
            : i >= 2
              ? '#1e3627'
              : cloakColor;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - a.r - pad);
      ctx.lineTo(b.x, b.y - b.r - pad);
      ctx.lineTo(b.x, b.y + b.r + pad);
      ctx.lineTo(a.x, a.y + a.r + pad);
      ctx.closePath();
      ctx.fill();

      if (pass === 1 && i < 4) {
        ctx.fillStyle = '#477a5a';
        drawPixelLine(ctx, a.x, a.y - a.r + 1, b.x, b.y - b.r + 1, 1);
      }
    }
  }

  // Tiny Wings of Freedom emblem stitched on upper back mantle
  if (pts.length >= 3) {
    const bx = Math.round((pts[0].x + pts[1].x) * 0.5);
    const by = Math.round((pts[0].y + pts[1].y) * 0.5);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(bx - 2, by - 2, 1, 3);
    ctx.fillRect(bx + 1, by - 2, 1, 3);
    ctx.fillStyle = '#3b82f6';
    ctx.fillRect(bx - 1, by - 1, 2, 2);
  }

  // Mikasa's iconic multi-node trailing crimson scarf
  if (scarfColor) {
    const scarfCount = Math.min(6, pts.length - 1);
    for (let i = 0; i < scarfCount; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const wave = Math.cos(time * 16 + i * 1.4) * (i * 0.45);
      const y0 = Math.round(a.y - 3 + wave * 0.4);
      const y1 = Math.round(b.y - 3 + wave);
      ctx.fillStyle = '#7f1d1d';
      drawPixelLine(ctx, a.x, y0, b.x, y1, 3);
      ctx.fillStyle = scarfColor;
      drawPixelLine(ctx, a.x, y0, b.x, y1, 2);
      if (i < 3) {
        ctx.fillStyle = '#f87171';
        drawPixelLine(ctx, a.x, y0 - 1, b.x, y1 - 1, 1);
      }
    }
  }
}

/**
 * Renders Eren's sculpted muscular 15m Attack Titan form (46x92).
 */
export function drawAttackTitan(
  ctx: CanvasRenderingContext2D,
  player: PlayerState,
  camera: CameraState,
  time: number
): void {
  ctx.imageSmoothingEnabled = false;
  const { viewW, viewH, camX, camY } = getZoomViewport(camera);
  const cx = Math.round(player.x + player.w / 2 - camX);
  const bottomY = Math.round(player.y + player.h - camY);
  const f = player.facing;
  const mx = (dx: number) => cx + Math.round(dx * f);

  if (cx < -64 || cx > viewW + 64 || bottomY < -110 || bottomY > viewH + 64) {
    return;
  }

  ctx.save();
  if (
    (player.invulnTimer > 0 && Math.floor(time * 20) % 2 === 1) ||
    (player.titanTimer > 0 && player.titanTimer < 2.2 && Math.floor(time * 12) % 2 === 1)
  ) {
    ctx.globalAlpha = 0.62;
  }

  const runPhase = Math.floor(player.animTime * 11) % 4;
  const isMoving = Math.abs(player.vx) > 20 && player.onGround;
  const bob = isMoving ? (runPhase % 2 === 0 ? -2 : 2) : Math.round(Math.sin(time * 4) * 1.5);
  const isPunch = player.state === 'slash' || player.slashTimer > 0;
  const isSmash = !player.onGround && player.vy > 40;

  const pal: FleshPalette = {
    outline: '#0b0d12',
    deep: '#5c2d19',
    dark: '#925436',
    base: '#d99b72',
    light: '#f2c19c',
    rim: '#a7f3d0',
    hair: '#241611',
    hairHi: '#4e3326',
    eye: '#10b981',
    pupil: '#d1fae5',
    gum: '#7f1d1d',
  };

  // Rising Attack Titan emerald-white steam aura
  for (let i = 0; i < 6; i++) {
    const sy = bottomY - 58 - ((Math.round(time * 28 + i * 14)) % 36);
    const sx = cx + Math.round(Math.sin(time * 4 + i * 1.9) * 16);
    ctx.globalAlpha = 0.42;
    drawPixelDisc(ctx, sx, sy, 3 + (i % 2), i % 2 === 0 ? '#f8fafc' : '#a7f3d0');
  }
  ctx.globalAlpha = 1;

  // Sculpted muscular legs (thigh -> knee -> calf)
  const stride = isMoving ? (runPhase < 2 ? 9 : -9) : 4;
  const hipY = bottomY - 40 + bob;
  const drawTitanLeg = (hipOff: number, footOff: number, shaded: boolean) => {
    const hx = mx(hipOff);
    const kx = mx((hipOff + footOff) * 0.5 + 3);
    const ky = bottomY - 21 + Math.round(bob * 0.5);
    const fx = mx(footOff);
    drawAnatomicalLimb(ctx, hx, hipY, kx, ky, 6, 4.5, pal, shaded);
    drawAnatomicalLimb(ctx, kx, ky, fx, bottomY - 3, 4.5, 3, pal, shaded);
  };
  drawTitanLeg(-8 - stride * 0.4, -10 - stride, true);
  drawTitanLeg(8 + stride * 0.4, 10 + stride, false);

  // Pelvis & tattered dark waist shadow
  drawPixelEllipse(ctx, cx, hipY + 1, 13, 6, pal.outline);
  drawPixelEllipse(ctx, cx, hipY + 1, 11, 5, pal.dark);

  // Sculpted V-shaped muscular torso with pecs & 6-pack abs
  const torsoTop = bottomY - 72 + bob;
  ctx.fillStyle = pal.outline;
  ctx.beginPath();
  ctx.moveTo(cx - 19, torsoTop + 3);
  ctx.lineTo(cx, torsoTop - 2);
  ctx.lineTo(cx + 19, torsoTop + 3);
  ctx.lineTo(cx + 12, hipY + 2);
  ctx.lineTo(cx - 12, hipY + 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = pal.base;
  ctx.beginPath();
  ctx.moveTo(cx - 17, torsoTop + 4);
  ctx.lineTo(cx, torsoTop);
  ctx.lineTo(cx + 17, torsoTop + 4);
  ctx.lineTo(cx + 10, hipY);
  ctx.lineTo(cx - 10, hipY);
  ctx.closePath();
  ctx.fill();

  // Pectoral & serratus muscle shading
  drawPixelEllipse(ctx, cx - 7, torsoTop + 10, 7, 4, pal.light);
  drawPixelEllipse(ctx, cx + 7, torsoTop + 10, 7, 4, pal.light);
  ctx.fillStyle = pal.dark;
  ctx.fillRect(cx - 1, torsoTop + 4, 2, 26);
  for (let ab = 0; ab < 3; ab++) {
    ctx.fillRect(cx - 7, torsoTop + 16 + ab * 5, 14, 1);
  }
  // Top rim light along trapezius
  ctx.fillStyle = pal.rim;
  ctx.fillRect(cx - 12, torsoTop + 1, 24, 1);

  // Back arm
  drawAnatomicalLimb(
    ctx,
    mx(-16),
    torsoTop + 6,
    mx(-21),
    torsoTop + 21,
    5,
    4,
    pal,
    true
  );
  drawAnatomicalLimb(
    ctx,
    mx(-21),
    torsoTop + 21,
    mx(-17),
    torsoTop + 34,
    4,
    3.5,
    pal,
    true
  );

  // Fierce Attack Titan Head (pointed ears, split-cheek fanged jaw, shaggy hair, glowing emerald eyes)
  const headX = mx(2);
  const headY = torsoTop - 13;
  drawPixelEllipse(ctx, headX, headY + 2, 10, 11, pal.outline);
  drawPixelEllipse(ctx, headX, headY + 2, 8.5, 9.5, pal.base);
  // Pointed elf-like Titan ear
  ctx.fillStyle = pal.dark;
  ctx.fillRect(mx(-9), headY + 1, 3, 5);
  // Exposed fanged jaw
  ctx.fillStyle = '#450a0a';
  ctx.fillRect(mx(0), headY + 5, 8, 6);
  ctx.fillStyle = '#f5f5f4';
  for (let t = 1; t <= 6; t += 2) {
    ctx.fillRect(mx(t), headY + 5, 1, 2);
    ctx.fillRect(mx(t), headY + 9, 1, 2);
  }
  // Glowing emerald eyes + light trail
  ctx.fillStyle = pal.eye;
  ctx.fillRect(mx(1), headY - 1, 6, 3);
  ctx.fillStyle = pal.pupil;
  ctx.fillRect(mx(3), headY, 3, 1);
  // Shaggy dark hair mane
  ctx.fillStyle = pal.hair;
  ctx.beginPath();
  ctx.moveTo(mx(-10), headY + 2);
  ctx.lineTo(mx(-11), headY - 8);
  ctx.lineTo(mx(0), headY - 11);
  ctx.lineTo(mx(10), headY - 7);
  ctx.lineTo(mx(7), headY - 2);
  ctx.lineTo(mx(-5), headY - 1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = pal.hairHi;
  ctx.fillRect(mx(-5), headY - 8, 9, 2);

  // Front arm (kinetic emerald punch / smash / guard)
  const shX = mx(15);
  const shY = torsoTop + 6;
  if (isPunch) {
    const fistX = mx(30);
    const fistY = torsoTop + 7;
    drawAnatomicalLimb(ctx, shX, shY, fistX, fistY, 5.5, 5, pal, false);
    drawPixelDisc(ctx, fistX + f * 3, fistY, 6, '#10b981');
    drawPixelDisc(ctx, fistX + f * 3, fistY, 4, '#ffffff');
  } else if (isSmash) {
    drawAnatomicalLimb(ctx, shX, shY, mx(16), torsoTop - 16, 5, 4.5, pal, false);
  } else {
    drawAnatomicalLimb(ctx, shX, shY, mx(20), torsoTop + 21, 5, 4, pal, false);
    drawAnatomicalLimb(ctx, mx(20), torsoTop + 21, mx(18), torsoTop + 35, 4, 3.5, pal, false);
  }

  ctx.restore();
}

/**
 * Renders the Hi-Bit Survey Corps soldier (14x26), 9-node flowing cloak, ODM gear,
 * twin steel blades, grapple cables, and Dash-Slash streaks.
 */
export function drawPlayer(
  ctx: CanvasRenderingContext2D,
  player: PlayerState,
  camera: CameraState,
  time: number
): void {
  if (player.titanTimer > 0) {
    drawAttackTitan(ctx, player, camera, time);
    return;
  }

  ctx.imageSmoothingEnabled = false;
  const cfg = CHARACTERS[player.id];
  const { viewW, viewH, camX, camY } = getZoomViewport(camera);
  const px = Math.round(player.x - camX);
  const py = Math.round(player.y - camY);
  const cx = px + Math.floor(player.w / 2);
  const bottomY = py + player.h;
  const f = player.facing;
  const mx = (dx: number) => cx + Math.round(dx * f);

  if (cx < -48 || cx > viewW + 48 || bottomY < -48 || bottomY > viewH + 48) {
    if (player.grapple.active) {
      drawGrappleCables(ctx, player, cx, py + 14, camX, camY, time);
    }
    return;
  }

  // 1. Grapple cables from hip ODM scabbards
  drawGrappleCables(ctx, player, cx - f * 2, py + 15, camX, camY, time);

  ctx.save();
  if (player.state === 'dead') {
    ctx.globalAlpha = 0.45;
  } else if (player.invulnTimer > 0 && Math.floor(time * 24) % 2 === 1) {
    ctx.globalAlpha = 0.45;
  }

  // Dash-Slash afterimage streak
  if (player.dashSlashTimer > 0) {
    const dashColor =
      player.id === 'mikasa' ? '#ef4444' : player.id === 'eren' ? '#34d399' : '#38bdf8';
    const vx = Number.isFinite(player.vx) ? player.vx : 0;
    const vy = Number.isFinite(player.vy) ? player.vy : 0;
    const norm = Math.hypot(vx, vy) || 1;
    for (let g = 1; g <= 3; g++) {
      ctx.globalAlpha = 0.35 - g * 0.08;
      ctx.fillStyle = dashColor;
      const gx = Math.round(cx - (vx / norm) * g * 7);
      const gy = Math.round(py + 12 - (vy / norm) * g * 7);
      drawPixelEllipse(ctx, gx, gy, 5, 8, dashColor);
    }
    ctx.globalAlpha = 1;
  }

  // 2. 9-node flowing Survey Corps cloak + Mikasa's crimson scarf
  drawCloakAndScarf(ctx, player, camX, camY, cfg.cloakColor, cfg.scarfColor, time);

  const isRunning = player.state === 'run' || (player.onGround && Math.abs(player.vx) > 15);
  const runCycle = Math.floor(player.animTime * 14) % 4;
  const idleBob = player.state === 'idle' ? (Math.floor(time * 3) % 2) : 0;
  const airTuck = player.grapple.active || (!player.onGround && Math.abs(player.vx) > 110);
  const bodyY =
    bottomY - 25 + (isRunning ? (runCycle % 2 === 0 ? 0 : -1) : idleBob) + (airTuck ? -1 : 0);

  // 3. Spin Slash steel hurricane around Levi
  if (player.isSpinSlash && (player.slashTimer > 0 || player.state === 'slash')) {
    const spinPhase = time * 34;
    for (let i = 0; i < 10; i++) {
      const a = spinPhase + (i * Math.PI) / 5;
      const rx = cx + Math.round(Math.cos(a) * 15);
      const ry = bodyY + 12 + Math.round(Math.sin(a) * 10);
      ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#38bdf8';
      ctx.fillRect(rx - 1, ry - 1, 3, 2);
    }
  }

  const outline = '#0b0d12';
  const trousers = '#e2e8f0';
  const trousersShade = '#94a3b8';
  const boot = '#3b2417';
  const bootHi = '#5c3a24';
  const jacket = '#7c5134';
  const jacketDark = '#4e311d';
  const skin = player.id === 'eren' ? '#eab996' : '#f2d0b6';

  if (player.state === 'dead') {
    ctx.fillStyle = outline;
    ctx.fillRect(cx - 10, bottomY - 7, 20, 7);
    ctx.fillStyle = cfg.cloakColor;
    ctx.fillRect(cx - 8, bottomY - 6, 13, 5);
    ctx.fillStyle = cfg.hairColor;
    ctx.fillRect(cx + 4, bottomY - 6, 5, 4);
    ctx.restore();
    return;
  }

  // 4. Articulated legs, leather thigh harnesses & knee-high boots
  if (airTuck) {
    // Acrobatic tucked ODM airborne legs
    ctx.fillStyle = outline;
    ctx.beginPath();
    ctx.moveTo(mx(-6), bodyY + 14);
    ctx.lineTo(mx(5), bodyY + 14);
    ctx.lineTo(mx(3), bodyY + 21);
    ctx.lineTo(mx(-8), bodyY + 19);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = trousers;
    ctx.fillRect(mx(-3), bodyY + 15, 6, 4);
    ctx.fillStyle = boot;
    ctx.fillRect(mx(-7), bodyY + 17, 5, 4);
  } else if (isRunning) {
    const step = runCycle < 2 ? 3 : -3;
    const drawLeg = (off: number, shade: boolean) => {
      const lx = mx(off);
      ctx.fillStyle = outline;
      ctx.fillRect(lx - 2, bodyY + 14, 5, 11);
      ctx.fillStyle = shade ? trousersShade : trousers;
      ctx.fillRect(lx - 1, bodyY + 14, 3, 6);
      ctx.fillStyle = boot;
      ctx.fillRect(lx - 1, bodyY + 20, 3, 5);
      ctx.fillStyle = bootHi;
      ctx.fillRect(lx - 1, bodyY + 20, 2, 1);
    };
    drawLeg(-2 - step, true);
    drawLeg(2 + step, false);
  } else {
    ctx.fillStyle = outline;
    ctx.fillRect(cx - 5, bodyY + 14, 10, 11);
    ctx.fillStyle = trousers;
    ctx.fillRect(cx - 4, bodyY + 14, 3, 6);
    ctx.fillRect(cx + 1, bodyY + 14, 3, 6);
    ctx.fillStyle = boot;
    ctx.fillRect(cx - 4, bodyY + 20, 3, 5);
    ctx.fillRect(cx + 1, bodyY + 20, 3, 5);
  }

  // Leather ODM thigh straps & waist belt
  ctx.fillStyle = '#3b2417';
  ctx.fillRect(cx - 4, bodyY + 14, 8, 2);
  ctx.fillRect(cx - 4, bodyY + 17, 8, 1);

  // 5. Hip ODM Scabbard Box + pressurized gas tank + spare blade hilts
  const hipX = mx(-6);
  ctx.fillStyle = outline;
  ctx.fillRect(hipX - 1, bodyY + 11, 7, 7);
  ctx.fillStyle = '#475569';
  ctx.fillRect(hipX, bodyY + 12, 5, 5);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(hipX + 1, bodyY + 12, 3, 2);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(hipX, bodyY + 15, 2, 1);

  // 6. Cropped Survey Corps leather jacket + shirt + green mantle
  ctx.fillStyle = outline;
  ctx.fillRect(cx - 5, bodyY + 6, 10, 9);
  ctx.fillStyle = jacket;
  ctx.fillRect(cx - 4, bodyY + 7, 8, 6);
  ctx.fillStyle = jacketDark;
  ctx.fillRect(mx(-4), bodyY + 7, 2, 6);
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(cx - 2, bodyY + 13, 4, 2);
  ctx.fillStyle = cfg.cloakColor;
  ctx.fillRect(cx - 5, bodyY + 7, 10, 3);

  // 7. Sculpted Head, Face & Character Traits
  ctx.fillStyle = outline;
  ctx.fillRect(cx - 5, bodyY - 2, 10, 9);
  ctx.fillStyle = skin;
  ctx.fillRect(cx - 4, bodyY, 8, 7);

  if (player.id === 'levi') {
    // Levi: crisp white cravat + sharp black undercut + cool slate eyes
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(cx - 1, bodyY + 7, 3, 3);
    ctx.fillStyle = '#334155';
    ctx.fillRect(mx(1), bodyY + 3, 2, 2);
    ctx.fillStyle = cfg.hairColor;
    ctx.fillRect(cx - 4, bodyY - 2, 9, 4);
    ctx.fillRect(mx(-4), bodyY + 1, 2, 3);
    ctx.fillStyle = '#2d3345';
    ctx.fillRect(cx - 3, bodyY - 2, 5, 1);
  } else if (player.id === 'mikasa') {
    // Mikasa: crimson scarf wrapped over neck/chin + raven bob framing face
    ctx.fillStyle = cfg.scarfColor ?? '#b91c1c';
    ctx.fillRect(cx - 4, bodyY + 5, 8, 3);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(mx(0), bodyY + 5, 4, 1);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(mx(1), bodyY + 3, 2, 2);
    ctx.fillStyle = cfg.hairColor;
    ctx.fillRect(cx - 5, bodyY - 2, 10, 4);
    ctx.fillRect(mx(-5), bodyY + 1, 3, 5);
    ctx.fillRect(mx(3), bodyY + 1, 1, 4);
  } else {
    // Eren: shaggy brown hair with cowlick + glowing emerald eyes
    ctx.fillStyle = '#10b981';
    ctx.fillRect(mx(1), bodyY + 3, 2, 2);
    ctx.fillStyle = cfg.hairColor;
    ctx.fillRect(cx - 5, bodyY - 2, 10, 4);
    ctx.fillRect(mx(-5), bodyY + 1, 3, 3);
    ctx.fillStyle = '#6e4b36';
    ctx.fillRect(cx - 3, bodyY - 2, 5, 1);
    ctx.fillRect(mx(2), bodyY - 3, 2, 2);
  }

  // 8. Gleaming Twin Steel Blades
  const intact = player.bladeDurability > 0;
  const bladeLen = intact ? 15 : 5;
  const bladeMain = intact ? '#f8fafc' : '#64748b';
  const bladeEdge = intact
    ? player.dashSlashTimer > 0
      ? '#fde047'
      : player.focusActive
        ? '#38bdf8'
        : '#94a3b8'
    : '#475569';

  if (player.state === 'slash' || player.slashTimer > 0) {
    const a = player.isSpinSlash ? time * 32 : player.slashAngle;
    const tipX = cx + Math.round(Math.cos(a) * (bladeLen + 5));
    const tipY = bodyY + 9 + Math.round(Math.sin(a) * (bladeLen + 5));
    ctx.fillStyle = '#1e293b';
    drawPixelLine(ctx, cx, bodyY + 9, tipX, tipY, 3);
    ctx.fillStyle = bladeMain;
    drawPixelLine(ctx, cx, bodyY + 9, tipX, tipY, 1);
  } else if (player.state === 'reload') {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(mx(4), bodyY + 6, 8, 1);
    ctx.fillRect(mx(5), bodyY + 10, 7, 1);
  } else {
    const handX = mx(3);
    const handY = bodyY + 10;
    const backTipX = handX - f * bladeLen;
    const backTipY = handY + (isRunning ? 3 : 5);
    ctx.fillStyle = bladeEdge;
    drawPixelLine(ctx, handX, handY, backTipX, backTipY, 2);
    ctx.fillStyle = bladeMain;
    drawPixelLine(ctx, handX, handY - 1, backTipX, backTipY - 1, 1);

    const offX = mx(-2);
    const offY = bodyY + 11;
    ctx.fillStyle = bladeEdge;
    drawPixelLine(ctx, offX, offY, offX - f * (bladeLen - 3), offY + 4, 1);
  }

  // Grabbed distress marker
  if (player.state === 'grabbed' || player.grabbedByTitanId !== null) {
    const blink = Math.floor(time * 14) % 2 === 0;
    ctx.fillStyle = blink ? '#ef4444' : '#fde047';
    ctx.fillRect(cx - 1, bodyY - 10, 3, 4);
    ctx.fillRect(cx - 1, bodyY - 4, 3, 2);
  }

  ctx.restore();
}

function drawWeakpointReticle(
  ctx: CanvasRenderingContext2D,
  titan: TitanState,
  camX: number,
  camY: number,
  time: number
): void {
  const nape = titan.hitboxes.find((h) => h.part === 'nape' && h.active);
  if (!nape) {
    return;
  }
  const nx = Math.round(nape.rect.x + nape.rect.w / 2 - camX);
  const ny = Math.round(nape.rect.y + nape.rect.h / 2 - camY);
  const pulse = Math.floor(time * 9) % 2 === 0;
  const r = pulse ? 8 : 6;

  const isCrystal = titan.kind === 'female_titan' && titan.crystalActive;
  const cOuter = isCrystal ? '#38bdf8' : '#ef4444';
  const cInner = isCrystal ? '#bae6fd' : '#fde047';

  ctx.save();
  ctx.fillStyle = cOuter;
  ctx.fillRect(nx - r, ny, 3, 2);
  ctx.fillRect(nx + r - 2, ny, 3, 2);
  ctx.fillRect(nx, ny - r, 2, 3);
  ctx.fillRect(nx, ny + r - 2, 2, 3);
  ctx.fillRect(nx - r + 3, ny - 3, 2, 2);
  ctx.fillRect(nx + r - 4, ny - 3, 2, 2);
  ctx.fillRect(nx - r + 3, ny + 3, 2, 2);
  ctx.fillRect(nx + r - 4, ny + 3, 2, 2);
  ctx.fillStyle = cInner;
  ctx.fillRect(nx - 1, ny - 1, 3, 3);
  ctx.restore();
}

function drawDizzyStars(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  time: number
): void {
  for (let i = 0; i < 3; i++) {
    const a = time * 6.5 + (i * Math.PI * 2) / 3;
    const sx = Math.round(cx + Math.cos(a) * 16);
    const sy = Math.round(topY - 8 + Math.sin(a) * 4);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(sx - 2, sy, 5, 1);
    ctx.fillRect(sx, sy - 2, 1, 5);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(sx, sy, 1, 1);
  }
}

function drawGrabHand(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  scale: number,
  facing: 1 | -1,
  aiState: TitanAIState,
  time: number,
  pal: FleshPalette
): void {
  const s = Math.max(0.7, scale);
  const palmR = Math.round(8 * s);
  const isDanger = aiState === 'windup' || aiState === 'attack';
  const isClenched = aiState === 'grab_hold';
  const dangerPulse = Math.floor(time * 14) % 2 === 0;

  if (isDanger) {
    ctx.save();
    ctx.globalAlpha = dangerPulse ? 0.45 : 0.25;
    drawPixelDisc(ctx, hx, hy, palmR + 6, '#ef4444');
    ctx.restore();
  }

  // Palm outline & anatomical shading
  drawPixelDisc(ctx, hx, hy, palmR + 2, pal.outline);
  drawPixelDisc(ctx, hx, hy, palmR, pal.base);
  drawPixelDisc(ctx, hx - facing * 2, hy - 1, Math.max(2, palmR - 3), pal.light);

  // 5 articulated fingers (thumb + 4 fingers)
  const fingerAngles = isClenched
    ? [-1.3, -0.45, 0.05, 0.5, 0.95]
    : [-1.55, -0.65, -0.15, 0.35, 0.85];
  const fingerLens = [0.75, 1.0, 1.12, 1.0, 0.82];
  const spreadDir = facing;

  for (let i = 0; i < 5; i++) {
    const a = fingerAngles[i];
    const fl = (isClenched ? 8 : 13) * s * fingerLens[i];
    const baseAngle = spreadDir > 0 ? a : Math.PI - a;
    const fx0 = hx + Math.cos(baseAngle) * (palmR * 0.6);
    const fy0 = hy + Math.sin(baseAngle) * (palmR * 0.6);
    const fx1 = fx0 + Math.cos(baseAngle) * fl;
    const fy1 = fy0 + Math.sin(baseAngle) * fl;
    const r0 = Math.max(1.8, 2.5 * s);
    const r1 = Math.max(1.2, 1.7 * s);

    drawTaperedQuad(ctx, fx0, fy0, r0 + 1.2, fx1, fy1, r1 + 1.2, pal.outline);
    drawTaperedQuad(ctx, fx0, fy0, r0, fx1, fy1, r1, isDanger && dangerPulse ? '#fca5a5' : pal.light);
    if (isDanger) {
      drawPixelDisc(ctx, fx1, fy1, r1, '#ef4444');
    }
  }
}

function drawNapeWound(
  ctx: CanvasRenderingContext2D,
  nx: number,
  ny: number,
  w: number,
  h: number,
  time: number
): void {
  const pulse = Math.sin(time * 8) * 0.5 + 0.5;
  ctx.fillStyle = '#450a0a';
  drawPixelEllipse(ctx, nx, ny, Math.max(3, w * 0.45), Math.max(4, h * 0.5), '#450a0a');
  ctx.fillStyle = pulse > 0.5 ? '#dc2626' : '#991b1b';
  drawPixelEllipse(ctx, nx, ny, Math.max(2, w * 0.3), Math.max(3, h * 0.38), ctx.fillStyle);
  ctx.fillStyle = '#fca5a5';
  ctx.fillRect(Math.round(nx - 1), Math.round(ny - h * 0.25), 2, Math.max(2, Math.round(h * 0.45)));
}

function drawDyingSkeleton(
  ctx: CanvasRenderingContext2D,
  titan: TitanState,
  tx: number,
  ty: number,
  tw: number,
  th: number,
  time: number
): void {
  const progress = 1 - Math.max(0, Math.min(1, titan.deathTimer / 1.6));
  const cx = tx + Math.floor(tw / 2);
  const bottomY = ty + th;
  const remainTop = ty + Math.round(th * progress * 0.45);
  const skullR = Math.max(8, Math.round(tw * 0.22));
  const skullY = Math.min(bottomY - 24, remainTop + skullR + 4);

  ctx.save();
  ctx.globalAlpha = Math.max(0.15, 1 - progress * 0.88);

  const bone = '#e7e5e4';
  const boneDark = '#a8a29e';
  const blood = '#991b1b';

  // Spine column & pelvis
  const spineH = Math.max(12, bottomY - skullY - 12);
  ctx.fillStyle = '#0b0d12';
  ctx.fillRect(cx - 5, skullY, 10, spineH);
  ctx.fillStyle = boneDark;
  ctx.fillRect(cx - 3, skullY + 2, 6, spineH - 4);
  for (let vy = skullY + 4; vy < bottomY - 14; vy += 7) {
    ctx.fillStyle = bone;
    ctx.fillRect(cx - 4, vy, 8, 3);
  }

  // Blood-stained anatomical ribcage arches
  const ribSpan = Math.max(14, Math.round(tw * 0.38 * (1 - progress * 0.3)));
  const ribCount = Math.max(3, Math.min(6, Math.floor(th / 32)));
  for (let r = 0; r < ribCount; r++) {
    const ry = skullY + skullR + 6 + r * Math.max(6, Math.round(spineH * 0.12));
    if (ry >= bottomY - 16) break;
    ctx.fillStyle = '#0b0d12';
    ctx.fillRect(cx - ribSpan - 1, ry - 1, ribSpan * 2 + 2, 5);
    ctx.fillStyle = bone;
    ctx.fillRect(cx - ribSpan, ry, ribSpan - 4, 3);
    ctx.fillRect(cx + 4, ry, ribSpan - 4, 3);
    ctx.fillStyle = blood;
    ctx.fillRect(cx - Math.floor(ribSpan * 0.6), ry + 1, 5, 2);
    ctx.fillRect(cx + Math.floor(ribSpan * 0.3), ry + 1, 5, 2);
  }

  // Hollow skull dissolving upward
  drawPixelDisc(ctx, cx, skullY, skullR + 2, '#0b0d12');
  drawPixelDisc(ctx, cx, skullY, skullR, bone);
  ctx.fillStyle = '#1c0a0a';
  ctx.fillRect(cx - Math.round(skullR * 0.6), skullY - 2, Math.max(3, Math.round(skullR * 0.4)), Math.max(3, Math.round(skullR * 0.35)));
  ctx.fillRect(cx + Math.round(skullR * 0.2), skullY - 2, Math.max(3, Math.round(skullR * 0.4)), Math.max(3, Math.round(skullR * 0.35)));
  ctx.fillStyle = blood;
  ctx.fillRect(cx - Math.round(skullR * 0.35), skullY + Math.round(skullR * 0.4), Math.round(skullR * 0.7), 3);

  // Billowing crimson-tinted steam rising off evaporating bones
  for (let s = 0; s < 8; s++) {
    const sx = tx + Math.round(((s + 0.5) * tw) / 8 + Math.sin(time * 8 + s) * 8);
    const sy = skullY + Math.round(s * 12 - progress * 44);
    ctx.globalAlpha = (1 - progress) * 0.55;
    drawPixelDisc(
      ctx,
      sx,
      sy,
      5 + (s % 3) * 3,
      s % 3 === 0 ? '#fca5a5' : '#f8fafc'
    );
  }

  ctx.restore();
}

function drawColossalTitan(
  ctx: CanvasRenderingContext2D,
  titan: TitanState,
  tx: number,
  ty: number,
  tw: number,
  th: number,
  camX: number,
  camY: number,
  time: number
): void {
  const cx = tx + Math.floor(tw / 2);
  const f = titan.facing;
  const breath = Math.round(Math.sin(time * 1.5) * 3);

  const pal: FleshPalette = {
    outline: '#0b0d12',
    deep: '#450a0a',
    dark: '#7f1d1d',
    base: '#b91c1c',
    light: '#dc2626',
    rim: '#fca5a5',
    hair: '#450a0a',
    hairHi: '#7f1d1d',
    eye: '#f97316',
    pupil: '#fde047',
    gum: '#450a0a',
  };

  // Clear red/amber danger zone telegraphs on ramparts during windup
  if (titan.aiState === 'windup' || titan.attackTelegraph > 0) {
    const pulse = Math.floor(time * 14) % 2 === 0;
    ctx.save();
    if (titan.phase % 3 === 0) {
      const zoneX = f === 1 ? tx + Math.round(tw * 0.44) : tx - Math.round(tw * 0.906);
      const zoneY = ty + Math.round(th * 0.745);
      const zoneW = Math.round(tw * 1.465);
      const zoneH = Math.round(th * 0.223);
      ctx.globalAlpha = pulse ? 0.36 : 0.18;
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(zoneX, zoneY, zoneW, zoneH);
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = pulse ? '#fde047' : '#ef4444';
      ctx.fillRect(zoneX, zoneY, zoneW, 3);
      ctx.fillRect(zoneX, zoneY + zoneH - 3, zoneW, 3);
      ctx.globalAlpha = 0.6;
      for (let sx = zoneX + 10; sx < zoneX + zoneW - 14; sx += 28) {
        ctx.fillRect(sx, zoneY + 8, 12, 3);
        ctx.fillRect(sx + 6, zoneY + zoneH - 11, 12, 3);
      }
    } else if (titan.phase % 3 === 2) {
      ctx.globalAlpha = pulse ? 0.3 : 0.14;
      ctx.fillStyle = '#f97316';
      ctx.fillRect(tx - 48, ty + 24, tw + 96, th - 36);
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = pulse ? '#fef08a' : '#fb923c';
      ctx.fillRect(tx - 48, ty + 24, tw + 96, 3);
    } else {
      ctx.globalAlpha = pulse ? 0.26 : 0.12;
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(tx + 30, ty, tw - 60, 40);
    }
    ctx.restore();
  }

  // Monumental sinewy crimson torso
  const torsoTop = ty + Math.round(th * 0.22) + breath;
  const torsoW = Math.round(tw * 0.72);
  const torsoH = th - Math.round(th * 0.22);

  ctx.fillStyle = pal.outline;
  ctx.beginPath();
  ctx.moveTo(cx - Math.floor(torsoW * 0.56), torsoTop + 18);
  ctx.lineTo(cx, torsoTop - 8);
  ctx.lineTo(cx + Math.floor(torsoW * 0.56), torsoTop + 18);
  ctx.lineTo(cx + Math.floor(torsoW * 0.42), ty + th);
  ctx.lineTo(cx - Math.floor(torsoW * 0.42), ty + th);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = pal.dark;
  ctx.beginPath();
  ctx.moveTo(cx - Math.floor(torsoW * 0.53), torsoTop + 20);
  ctx.lineTo(cx, torsoTop - 4);
  ctx.lineTo(cx + Math.floor(torsoW * 0.53), torsoTop + 20);
  ctx.lineTo(cx + Math.floor(torsoW * 0.4), ty + th);
  ctx.lineTo(cx - Math.floor(torsoW * 0.4), ty + th);
  ctx.closePath();
  ctx.fill();

  // Pectoral striations & curved anatomical ribcage arches
  drawPixelEllipse(ctx, cx - Math.round(torsoW * 0.22), torsoTop + 36, Math.round(torsoW * 0.24), 28, pal.base);
  drawPixelEllipse(ctx, cx + Math.round(torsoW * 0.22), torsoTop + 36, Math.round(torsoW * 0.24), 28, pal.base);
  drawPixelEllipse(ctx, cx - Math.round(torsoW * 0.22), torsoTop + 30, Math.round(torsoW * 0.16), 14, pal.light);
  drawPixelEllipse(ctx, cx + Math.round(torsoW * 0.22), torsoTop + 30, Math.round(torsoW * 0.16), 14, pal.light);

  // White bone sternum, clavicles & curved ribs
  ctx.fillStyle = '#e7e5e4';
  ctx.fillRect(cx - 8, torsoTop + 14, 16, torsoH - 42);
  ctx.fillRect(cx - Math.round(torsoW * 0.42), torsoTop + 14, Math.round(torsoW * 0.34), 7);
  ctx.fillRect(cx + Math.round(torsoW * 0.08), torsoTop + 14, Math.round(torsoW * 0.34), 7);
  ctx.fillStyle = '#d6d3d1';
  for (let r = 0; r < 6; r++) {
    const ry = torsoTop + 68 + r * 28;
    if (ry < ty + th - 18) {
      drawTaperedQuad(
        ctx,
        cx - 10,
        ry,
        4,
        cx - Math.round(torsoW * 0.38),
        ry + 10,
        3,
        '#d6d3d1'
      );
      drawTaperedQuad(
        ctx,
        cx + 10,
        ry,
        4,
        cx + Math.round(torsoW * 0.38),
        ry + 10,
        3,
        '#d6d3d1'
      );
    }
  }

  // Pale fascia strips along flanks
  ctx.fillStyle = '#fca5a5';
  ctx.fillRect(cx - Math.round(torsoW * 0.44), torsoTop + 34, 6, torsoH - 58);
  ctx.fillRect(cx + Math.round(torsoW * 0.44) - 6, torsoTop + 34, 6, torsoH - 58);

  // Thick muscular neck / nape aligned with nape hitbox
  const napeHb = titan.hitboxes.find((h) => h.part === 'nape');
  const neckCx = napeHb
    ? Math.round(napeHb.rect.x + napeHb.rect.w / 2 - camX)
    : cx - f * 26;
  const neckY = ty + 14 + breath;
  drawAnatomicalLimb(ctx, neckCx, neckY, cx - f * 12, torsoTop + 14, 24, 28, pal, true);
  if (titan.hp < titan.maxHp * 0.85) {
    drawNapeWound(ctx, neckCx, neckY + 18, 22, 24, time);
  }

  // Colossal skull head & glowing yellow-orange eyes
  const headW = 76;
  const headH = 88;
  const headCx = f === 1 ? cx + 18 : cx - 18;
  const headY = ty + 10 + breath;
  drawPixelEllipse(ctx, headCx, headY + Math.floor(headH * 0.46), headW * 0.54, headH * 0.52, pal.outline);
  drawPixelEllipse(ctx, headCx, headY + Math.floor(headH * 0.46), headW * 0.49, headH * 0.48, pal.base);
  drawPixelEllipse(ctx, headCx, headY + 22, headW * 0.38, 18, pal.light);
  ctx.fillStyle = pal.rim;
  ctx.fillRect(headCx - 20, headY + 8, 40, 3);

  // Deep sunken eye sockets & glowing fiery eyes
  ctx.fillStyle = '#1c0a0a';
  ctx.fillRect(headCx - 24, headY + 30, 18, 13);
  ctx.fillRect(headCx + 6, headY + 30, 18, 13);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(headCx - 21, headY + 33, 12, 7);
  ctx.fillRect(headCx + 9, headY + 33, 12, 7);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(headCx - 18, headY + 35, 7, 3);
  ctx.fillRect(headCx + 11, headY + 35, 7, 3);

  // Lipless jaw & giant ivory teeth rows
  ctx.fillStyle = '#450a0a';
  ctx.fillRect(headCx - 20, headY + 56, 40, 22);
  ctx.fillStyle = '#f5f5f4';
  for (let t = -16; t <= 14; t += 5) {
    ctx.fillRect(headCx + t, headY + 57, 3, 7);
    ctx.fillRect(headCx + t, headY + 69, 3, 7);
  }

  // Sweeping articulated muscular arms tracking `hand` hitbox
  const handHb = titan.hitboxes.find((h) => h.part === 'hand');
  const shoulderX = cx + f * Math.floor(torsoW * 0.44);
  const shoulderY = torsoTop + 26;
  const handCenterX = handHb
    ? Math.round(handHb.rect.x + handHb.rect.w / 2 - camX)
    : cx + f * 120 + Math.round(Math.sin(time * 2.5) * 20);
  const handCenterY = handHb
    ? Math.round(handHb.rect.y + handHb.rect.h / 2 - camY)
    : torsoTop + 112;

  // Opposite balancing arm
  const offShoulderX = cx - f * Math.floor(torsoW * 0.45);
  drawAnatomicalLimb(
    ctx,
    offShoulderX,
    shoulderY,
    offShoulderX - f * 26,
    shoulderY + 94,
    18,
    14,
    pal,
    true
  );

  // Articulated sweeping arm (upper arm -> elbow -> forearm -> 5-fingered giant hand)
  const elbowX = Math.round((shoulderX + handCenterX) * 0.5 - f * 18);
  const elbowY = Math.round((shoulderY + handCenterY) * 0.5 - 24);
  drawAnatomicalLimb(ctx, shoulderX, shoulderY, elbowX, elbowY, 20, 16, pal, false);
  drawAnatomicalLimb(ctx, elbowX, elbowY, handCenterX, handCenterY, 16, 13, pal, false);
  drawGrabHand(ctx, handCenterX, handCenterY, 2.2, f, titan.aiState, time, pal);

  // Billowing white-orange steam blast
  if (titan.steamActive) {
    ctx.save();
    for (let i = 0; i < 24; i++) {
      const p = (time * 1.45 + i * 0.15) % 1;
      const angle = i * 0.65 + time * 1.8;
      const dist = 40 + p * 140;
      const sx = Math.round(cx + Math.cos(angle) * dist);
      const sy = Math.round(torsoTop + 48 + Math.sin(angle) * (dist * 0.6) - p * 52);
      const r = Math.round(10 + (1 - p) * 12);
      ctx.globalAlpha = (1 - p) * 0.65;
      drawPixelDisc(
        ctx,
        sx,
        sy,
        r,
        i % 3 === 0 ? '#fb923c' : i % 2 === 0 ? '#fed7aa' : '#f8fafc'
      );
    }
    ctx.restore();
  }
}

function drawCrawlerTitan(
  ctx: CanvasRenderingContext2D,
  titan: TitanState,
  tx: number,
  ty: number,
  tw: number,
  th: number,
  camX: number,
  camY: number,
  time: number
): void {
  const cx = tx + Math.floor(tw / 2);
  const f = titan.facing;
  const mx = (dx: number) => cx + Math.round(dx * f);
  const bottomY = ty + th;
  const phase = Math.floor(titan.animTime * 12) % 4;
  const bob = phase % 2 === 0 ? 0 : -2;

  const pal: FleshPalette = {
    outline: '#0b0d12',
    deep: '#5c3121',
    dark: '#8e5c45',
    base: '#c79579',
    light: '#e6b89c',
    rim: '#f5d4be',
    hair: '#261b15',
    hairHi: '#423026',
    eye: '#f8fafc',
    pupil: '#1e293b',
    gum: '#7f1d1d',
  };

  // Scurrying quadruped rear & front articulated limbs
  const legSwing = phase < 2 ? 9 : -9;
  drawAnatomicalLimb(ctx, mx(-28), bottomY - 22 + bob, mx(-38 - legSwing), bottomY - 3, 7, 4.5, pal, true);
  drawAnatomicalLimb(ctx, mx(18), bottomY - 22 + bob, mx(24 + legSwing), bottomY - 3, 7, 4.5, pal, false);
  drawAnatomicalLimb(ctx, mx(-22), bottomY - 20 + bob, mx(-16 + legSwing), bottomY - 3, 6, 4, pal, false);

  // Horizontal arched grotesque spine & ribcage
  const torsoY = bottomY - 36 + bob;
  drawPixelEllipse(ctx, cx - f * 4, torsoY + 10, Math.round(tw * 0.36), 14, pal.outline);
  drawPixelEllipse(ctx, cx - f * 4, torsoY + 10, Math.round(tw * 0.34), 12, pal.base);
  drawPixelEllipse(ctx, cx - f * 4, torsoY + 5, Math.round(tw * 0.24), 5, pal.light);

  if (titan.hp < titan.maxHp * 0.85) {
    drawNapeWound(ctx, cx - f * 12, torsoY + 2, 14, 10, time);
  }

  // Elongated skull craned forward
  const headCx = mx(32);
  const headCy = torsoY + 6;
  drawPixelEllipse(ctx, headCx, headCy, 17, 16, pal.outline);
  drawPixelEllipse(ctx, headCx, headCy, 15, 14, pal.base);
  ctx.fillStyle = pal.hair;
  ctx.fillRect(headCx - 13, headCy - 14, 26, 6);

  // Wide staring eyes & blood-stained grin
  const eyeX = headCx + f * 6;
  ctx.fillStyle = pal.eye;
  ctx.fillRect(eyeX - 3, headCy - 5, 6, 4);
  ctx.fillStyle = pal.pupil;
  ctx.fillRect(eyeX - 1, headCy - 4, 2, 3);

  const isDevour = titan.aiState === 'devour';
  if (titan.aiState === 'grab_hold') {
    const jawH = 11;
    ctx.fillStyle = '#180406';
    ctx.fillRect(headCx + (f > 0 ? 1 : -12), headCy + 2, 11, jawH);
    ctx.fillStyle = '#f5f5f4';
    for (let t = 0; t < 10; t += 3) {
      ctx.fillRect(headCx + (f > 0 ? 2 : -11) + t, headCy + 2, 2, 2);
      ctx.fillRect(headCx + (f > 0 ? 2 : -11) + t, headCy + jawH, 2, 2);
    }
  } else if (isDevour) {
    ctx.fillStyle = pal.gum;
    ctx.fillRect(headCx + (f > 0 ? 1 : -12), headCy + 3, 11, 3);
    ctx.fillStyle = '#dc2626';
    for (let d = 0; d < 3; d++) {
      ctx.fillRect(headCx + (f > 0 ? 3 : -10) + d * 3, headCy + 6, 2, 6 + ((d + Math.floor(time * 7)) % 5));
    }
  } else {
    ctx.fillStyle = pal.gum;
    ctx.fillRect(headCx + (f > 0 ? 1 : -12), headCy + 2, 11, 5);
    ctx.fillStyle = '#f5f5f4';
    for (let t = 0; t < 10; t += 3) {
      ctx.fillRect(headCx + (f > 0 ? 2 : -11) + t, headCy + 2, 2, 2);
      ctx.fillRect(headCx + (f > 0 ? 2 : -11) + t, headCy + 5, 2, 2);
    }
  }

  if (titan.blindTimer > 0 || titan.aiState === 'blind') {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(eyeX - 2, headCy - 2, 2, 10);
    drawDizzyStars(ctx, headCx, headCy - 14, time);
  }

  // Render grab hand when lunging/holding
  if (titan.aiState === 'windup' || titan.aiState === 'attack' || titan.aiState === 'grab_hold') {
    const gx = titan.grabHandPos ? Math.round(titan.grabHandPos.x - camX) : headCx + f * 18;
    const gy = titan.grabHandPos ? Math.round(titan.grabHandPos.y - camY) : headCy + 6;
    drawGrabHand(ctx, gx, gy, 0.9, f, titan.aiState, time, pal);
  }
}

function getTitanPalette(kind: TitanState['kind']): FleshPalette {
  switch (kind) {
    case 'normal_14m':
      return {
        outline: '#0b0d12',
        deep: '#613a28',
        dark: '#94634a',
        base: '#cfa084',
        light: '#e8c1a7',
        rim: '#f5d8c4',
        hair: '#261d19',
        hairHi: '#42332c',
        eye: '#f8fafc',
        pupil: '#1e293b',
        gum: '#7f1d1d',
      };
    case 'abnormal':
      return {
        outline: '#0b0d12',
        deep: '#573029',
        dark: '#8b5d52',
        base: '#cca393',
        light: '#e5beb0',
        rim: '#f5dad0',
        hair: '#1f1716',
        hairHi: '#3a2c2a',
        eye: '#fef08a',
        pupil: '#7f1d1d',
        gum: '#7f1d1d',
      };
    case 'deviant_alpha':
      return {
        outline: '#0b0d12',
        deep: '#4d1f1a',
        dark: '#7f3c33',
        base: '#c27d65',
        light: '#dd9b84',
        rim: '#f7c1ad',
        hair: '#240e13',
        hairHi: '#4d1e29',
        eye: '#f59e0b',
        pupil: '#fef08a',
        gum: '#450a0a',
      };
    case 'female_titan':
      return {
        outline: '#0b0d12',
        deep: '#450a0a',
        dark: '#7f1d1d',
        base: '#b91c1c',
        light: '#ef4444',
        rim: '#fecaca',
        hair: '#ca8a04',
        hairHi: '#fef08a',
        eye: '#38bdf8',
        pupil: '#e0f2fe',
        gum: '#450a0a',
      };
    case 'armored_titan':
      return {
        outline: '#0b0d12',
        deep: '#3d0808',
        dark: '#6b1212',
        base: '#991b1b',
        light: '#dc2626',
        rim: '#fca5a5',
        hair: '#d4c392',
        hairHi: '#fef3c7',
        eye: '#fde047',
        pupil: '#ffffff',
        gum: '#450a0a',
      };
    case 'normal_7m':
    default:
      return {
        outline: '#0b0d12',
        deep: '#6b422d',
        dark: '#a47256',
        base: '#d9ab8e',
        light: '#edc5aa',
        rim: '#fae0ce',
        hair: '#38271e',
        hairHi: '#593e30',
        eye: '#f8fafc',
        pupil: '#1e293b',
        gum: '#7f1d1d',
      };
  }
}

function drawArmoredTorsoPlates(
  ctx: CanvasRenderingContext2D,
  titan: TitanState,
  cx: number,
  torsoTop: number,
  torsoW: number,
  torsoH: number,
  time: number
): void {
  const ratio = titan.maxArmorHp > 0 ? Math.max(0, titan.armorHp / titan.maxArmorHp) : 0;
  if (ratio <= 0.02) {
    return;
  }
  const armorDark = '#8c775c';
  const armorBase = '#d6c3a5';
  const armorHi = '#f3ead8';

  // Overlapping beveled pectoral, shoulder & abdominal plates
  ctx.fillStyle = '#0b0d12';
  ctx.fillRect(cx - Math.floor(torsoW * 0.58), torsoTop - 1, Math.round(torsoW * 1.16), Math.round(torsoH * 0.52));
  ctx.fillStyle = armorDark;
  ctx.fillRect(cx - Math.floor(torsoW * 0.55), torsoTop + 1, Math.round(torsoW * 1.1), Math.round(torsoH * 0.48));

  const pecW = Math.floor(torsoW * 0.44);
  const pecH = Math.floor(torsoH * 0.38);
  for (const sign of [-1, 1]) {
    const px = sign < 0 ? cx - pecW - 3 : cx + 3;
    ctx.fillStyle = armorBase;
    ctx.fillRect(px, torsoTop + 3, pecW, pecH);
    ctx.fillStyle = armorHi;
    ctx.fillRect(px + 2, torsoTop + 4, pecW - 4, 4);
  }

  // Abdominal segmented armor belt
  for (let seg = 0; seg < 3; seg++) {
    const sy = torsoTop + Math.floor(torsoH * 0.46) + seg * Math.floor(torsoH * 0.16);
    const sw = Math.round(torsoW * (0.86 - seg * 0.08));
    ctx.fillStyle = armorDark;
    ctx.fillRect(cx - Math.floor(sw / 2) - 1, sy, sw + 2, Math.floor(torsoH * 0.13));
    ctx.fillStyle = armorBase;
    ctx.fillRect(cx - Math.floor(sw / 2), sy + 1, sw, Math.max(3, Math.floor(torsoH * 0.1)));
  }

  // Progressive jagged fracture cracks & smoking crimson gaps as armorHp drops
  if (ratio < 0.85) {
    ctx.fillStyle = '#1c1917';
    drawPixelLine(ctx, cx - 10, torsoTop + 8, cx - 4, torsoTop + 26, 2);
    drawPixelLine(ctx, cx + 12, torsoTop + 14, cx + 6, torsoTop + 30, 2);
  }
  if (ratio < 0.55) {
    ctx.fillStyle = '#7f1d1d';
    drawPixelLine(ctx, cx - 18, torsoTop + 12, cx - 6, torsoTop + 38, 3);
    drawPixelLine(ctx, cx + 8, torsoTop + 26, cx + 22, torsoTop + 44, 3);
  }
  if (ratio < 0.25) {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(cx - 16, torsoTop + 14, 12, 18);
    ctx.fillRect(cx + 6, torsoTop + 34, 14, 16);
    if (Math.floor(time * 8) % 2 === 0) {
      drawPixelDisc(ctx, cx - 10, torsoTop + 20, 4, '#f8fafc');
    }
  }
}

function drawArmoredHeadMask(
  ctx: CanvasRenderingContext2D,
  titan: TitanState,
  headCx: number,
  headCy: number,
  headW: number,
  headH: number,
  facing: 1 | -1
): void {
  const ratio = titan.maxArmorHp > 0 ? Math.max(0, titan.armorHp / titan.maxArmorHp) : 0;
  if (ratio <= 0.1) {
    return;
  }
  const mw = Math.round(headW * 0.84);
  const mh = Math.round(headH * 0.62);
  const mx = headCx - Math.floor(mw / 2) + facing * 2;
  const my = headCy - Math.floor(mh * 0.42);
  ctx.fillStyle = '#0b0d12';
  ctx.fillRect(mx - 1, my - 1, mw + 2, mh + 2);
  ctx.fillStyle = '#d6c3a5';
  ctx.fillRect(mx, my, mw, mh);
  ctx.fillStyle = '#f3ead8';
  ctx.fillRect(mx + 2, my + 1, mw - 4, 3);
  // Armored brow & cheek plates framing glowing recessed visor slit
  ctx.fillStyle = '#450a0a';
  ctx.fillRect(mx + 2, my + Math.floor(mh * 0.28), mw - 4, 5);
  ctx.fillStyle = '#8c775c';
  ctx.fillRect(mx + 2, my + Math.floor(mh * 0.6), mw - 4, 2);
  if (ratio < 0.5) {
    ctx.fillStyle = '#991b1b';
    drawPixelLine(ctx, mx + 4, my + 2, mx + mw - 5, my + mh - 3, 2);
  }
}

function drawHumanoidTitan(
  ctx: CanvasRenderingContext2D,
  titan: TitanState,
  tx: number,
  ty: number,
  tw: number,
  th: number,
  camX: number,
  camY: number,
  time: number
): void {
  const cx = tx + Math.floor(tw / 2);
  const f = titan.facing;
  const mx = (dx: number) => cx + Math.round(dx * f);
  const bottomY = ty + th;
  const isKneel = titan.kneelTimer > 0 || titan.aiState === 'kneel';
  const isBlind = titan.blindTimer > 0 || titan.aiState === 'blind';
  const isWindup = titan.aiState === 'windup';
  const isAttack = titan.aiState === 'attack' || titan.aiState === 'grab_hold';
  const isDevour = titan.aiState === 'devour';
  const isMoving = Math.abs(titan.vx) > 6 && !isKneel && !isDevour;
  const phase = Math.floor(titan.animTime * (titan.kind === 'abnormal' ? 11 : 7)) % 4;
  const bob = isMoving ? (phase % 2 === 0 ? -2 : 2) : Math.round(Math.sin(time * 2.5));

  const pal = getTitanPalette(titan.kind);
  const effectiveTop = isKneel ? ty + Math.round(th * 0.34) : ty;
  const effectiveH = bottomY - effectiveTop;
  const legH = isKneel ? Math.round(effectiveH * 0.34) : Math.round(th * 0.44);
  const torsoH = isKneel ? Math.round(effectiveH * 0.42) : Math.round(th * 0.34);
  const headH = Math.max(18, Math.round(effectiveH * (titan.kind === 'normal_7m' ? 0.27 : 0.23)));
  const torsoW = Math.round(tw * 0.66);
  const headW = Math.max(18, Math.round(tw * (titan.kind === 'normal_7m' ? 0.56 : 0.42)));

  const torsoTop = bottomY - legH - torsoH + bob;
  const hipY = torsoTop + torsoH;
  const headCy = isKneel
    ? effectiveTop + Math.round(headH * 0.55)
    : torsoTop - Math.round(headH * 0.46) + (titan.kind === 'abnormal' ? 4 : 0);
  const headCx = cx + f * Math.round(tw * 0.05);

  const limbScale = Math.max(0.8, th / 160);
  const thighR = Math.max(5, Math.round(8 * limbScale));
  const calfR = Math.max(4, Math.round(6 * limbScale));

  // 1. Sculpted anatomical legs (thigh -> knee -> calf -> foot)
  const stride = isMoving ? (phase < 2 ? Math.round(tw * 0.2) : -Math.round(tw * 0.2)) : 0;
  const drawLeg = (hipOff: number, footOff: number, shaded: boolean) => {
    const hx = mx(hipOff);
    const fx = mx(footOff);
    const ky = isKneel ? bottomY - 6 : bottomY - Math.round(legH * 0.48);
    const kx = isKneel ? mx(hipOff + 14) : Math.round((hx + fx) * 0.5 + f * 3);
    drawAnatomicalLimb(ctx, hx, hipY - 4, kx, ky, thighR, calfR, pal, shaded);
    drawAnatomicalLimb(ctx, kx, ky, fx, bottomY - 3, calfR, Math.max(3, calfR - 1.5), pal, shaded);

    if (titan.kind === 'female_titan') {
      ctx.fillStyle = '#f8fafc';
      drawPixelLine(ctx, hx, hipY, kx, ky, 2);
    }
    if (titan.kind === 'armored_titan' && titan.armorHp > 0) {
      ctx.fillStyle = '#d6c3a5';
      drawTaperedQuad(ctx, kx, ky, calfR + 1, fx, bottomY - 5, calfR, '#d6c3a5');
    }
    if (isKneel) {
      // Severed bleeding leg tendons at back of knee
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(Math.round(kx - f * 5), Math.round(ky - 4), 6, 8);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(Math.round(kx - f * 4), Math.round(ky - 2), 3, 12);
    }
  };
  drawLeg(-Math.round(torsoW * 0.22), -Math.round(torsoW * 0.24) - stride, true);
  drawLeg(Math.round(torsoW * 0.22), Math.round(torsoW * 0.24) + stride, false);

  // 2. Back articulated arm
  const armR = Math.max(3.5, Math.round(6 * limbScale));
  const backShX = mx(-Math.round(torsoW * 0.48));
  const backShY = torsoTop + Math.round(torsoH * 0.14);
  const backElbX = backShX - f * Math.round(tw * 0.1);
  const backElbY = backShY + Math.round(th * 0.18);
  drawAnatomicalLimb(ctx, backShX, backShY, backElbX, backElbY, armR, armR * 0.85, pal, true);
  drawAnatomicalLimb(ctx, backElbX, backElbY, backElbX + f * 4, backElbY + Math.round(th * 0.16), armR * 0.85, armR * 0.7, pal, true);

  // 3. Sculpted V-shaped anatomical torso
  ctx.fillStyle = pal.outline;
  ctx.beginPath();
  ctx.moveTo(cx - Math.floor(torsoW * 0.56), torsoTop + 5);
  ctx.lineTo(cx, torsoTop - 3);
  ctx.lineTo(cx + Math.floor(torsoW * 0.56), torsoTop + 5);
  ctx.lineTo(cx + Math.floor(torsoW * 0.38), hipY + 3);
  ctx.lineTo(cx - Math.floor(torsoW * 0.38), hipY + 3);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = pal.base;
  ctx.beginPath();
  ctx.moveTo(cx - Math.floor(torsoW * 0.52), torsoTop + 6);
  ctx.lineTo(cx, torsoTop);
  ctx.lineTo(cx + Math.floor(torsoW * 0.52), torsoTop + 6);
  ctx.lineTo(cx + Math.floor(torsoW * 0.35), hipY);
  ctx.lineTo(cx - Math.floor(torsoW * 0.35), hipY);
  ctx.closePath();
  ctx.fill();

  // Pectorals, rib arches & rim light
  drawPixelEllipse(ctx, cx - Math.round(torsoW * 0.2), torsoTop + Math.round(torsoH * 0.25), Math.round(torsoW * 0.2), Math.round(torsoH * 0.13), pal.light);
  drawPixelEllipse(ctx, cx + Math.round(torsoW * 0.2), torsoTop + Math.round(torsoH * 0.25), Math.round(torsoW * 0.2), Math.round(torsoH * 0.13), pal.light);
  ctx.fillStyle = pal.dark;
  ctx.fillRect(cx - 1, torsoTop + 4, 2, Math.max(6, torsoH - 8));
  ctx.fillStyle = pal.rim;
  ctx.fillRect(cx - Math.round(torsoW * 0.32), torsoTop + 2, Math.round(torsoW * 0.64), 2);

  if (titan.kind === 'deviant_alpha') {
    ctx.fillStyle = '#7f1d1d';
    drawPixelLine(ctx, cx - Math.round(torsoW * 0.35), torsoTop + 8, cx + Math.round(torsoW * 0.25), torsoTop + Math.round(torsoH * 0.55), 3);
    drawPixelLine(ctx, cx - Math.round(torsoW * 0.2), torsoTop + Math.round(torsoH * 0.4), cx + Math.round(torsoW * 0.3), torsoTop + Math.round(torsoH * 0.72), 2);
  } else if (titan.kind === 'female_titan') {
    // Striated crimson & ivory muscle fascia
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(cx - Math.round(torsoW * 0.32), torsoTop + 8, 3, torsoH - 16);
    ctx.fillRect(cx + Math.round(torsoW * 0.32) - 3, torsoTop + 8, 3, torsoH - 16);
    ctx.fillStyle = '#fecaca';
    for (let r = 0; r < 3; r++) {
      ctx.fillRect(cx - Math.round(torsoW * 0.24), torsoTop + Math.round(torsoH * (0.42 + r * 0.14)), Math.round(torsoW * 0.48), 2);
    }
  } else if (titan.kind === 'armored_titan') {
    drawArmoredTorsoPlates(ctx, titan, cx, torsoTop, torsoW, torsoH, time);
  }

  // Pulsing nape wound when damaged
  if (titan.hp < titan.maxHp * 0.85) {
    const napeX = cx - f * Math.round(torsoW * 0.36);
    const napeY = headCy + Math.round(headH * 0.36);
    drawNapeWound(ctx, napeX, napeY, Math.round(headW * 0.35), Math.round(headH * 0.4), time);
  }

  // 4. Horrifying Sculpted Head + Jaw Animation
  const rx = Math.round(headW * 0.52);
  const ry = Math.round(headH * 0.52);
  drawPixelEllipse(ctx, headCx, headCy, rx + 2, ry + 2, pal.outline);
  drawPixelEllipse(ctx, headCx, headCy, rx, ry, pal.base);
  // Sculpted cheekbones & brow ridge
  drawPixelEllipse(ctx, headCx + f * 3, headCy - Math.round(ry * 0.25), Math.round(rx * 0.7), Math.round(ry * 0.35), pal.light);

  // Wild hair
  ctx.fillStyle = pal.hair;
  ctx.beginPath();
  ctx.moveTo(headCx - rx, headCy - 2);
  ctx.lineTo(headCx - rx - 2, headCy - ry - 4);
  ctx.lineTo(headCx, headCy - ry - 6);
  ctx.lineTo(headCx + rx + 2, headCy - ry - 3);
  ctx.lineTo(headCx + rx, headCy - 2);
  ctx.lineTo(headCx - f * 2, headCy - Math.round(ry * 0.45));
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = pal.hairHi;
  ctx.fillRect(headCx - Math.round(rx * 0.6), headCy - ry - 3, Math.round(rx * 1.2), 3);

  // Female Titan blonde side-swept bob
  if (titan.kind === 'female_titan') {
    ctx.fillStyle = pal.hair;
    ctx.fillRect(f > 0 ? headCx - rx - 1 : headCx + rx - 6, headCy - 4, 7, headH * 0.8);
  } else if (titan.kind === 'armored_titan') {
    drawArmoredHeadMask(ctx, titan, headCx, headCy, headW, headH, f);
  }

  // Sunken eye sockets & piercing eyes (or slashed bleeding sockets when blinded)
  const eyeY = headCy - Math.round(ry * 0.18);
  const eyeFrontX = f > 0 ? headCx + Math.round(rx * 0.32) : headCx - Math.round(rx * 0.48);
  const eyeBackX = f > 0 ? headCx - Math.round(rx * 0.25) : headCx + Math.round(rx * 0.12);

  if (isBlind) {
    // Bleeding slashed eye sockets + crimson tears
    ctx.fillStyle = '#450a0a';
    ctx.fillRect(eyeBackX - 2, eyeY - 2, 7, 5);
    ctx.fillRect(eyeFrontX - 2, eyeY - 2, 8, 5);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(eyeBackX, eyeY, 2, 12);
    ctx.fillRect(eyeFrontX + 1, eyeY, 3, 14);
  } else if (isWindup) {
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(eyeFrontX - 2, eyeY - 2, 8, 6);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(eyeFrontX, eyeY, 4, 3);
  } else {
    ctx.fillStyle = '#1c0d0d';
    ctx.fillRect(eyeBackX - 1, eyeY - 1, 6, 5);
    ctx.fillRect(eyeFrontX - 1, eyeY - 1, 7, 5);
    ctx.fillStyle = pal.eye;
    ctx.fillRect(eyeBackX, eyeY, 4, 3);
    ctx.fillRect(eyeFrontX, eyeY, 5, 3);
    ctx.fillStyle = pal.pupil;
    ctx.fillRect(eyeFrontX + (f > 0 ? 2 : 1), eyeY, 2, 3);
  }

  // Dynamic Horror Jaw (WIDE OPEN revealing dark throat during grab_hold, SNAP SHUT dripping blood on devour)
  const mouthW = Math.max(10, Math.round(headW * 0.56));
  const mouthX = f > 0 ? headCx + rx - mouthW - 2 : headCx - rx + 2;
  const mouthY = headCy + Math.round(ry * 0.22);

  if (titan.aiState === 'grab_hold') {
    const jawH = Math.max(12, Math.round(headH * 0.52));
    // Stretched lower jaw outline
    ctx.fillStyle = pal.outline;
    ctx.fillRect(mouthX - 2, mouthY - 1, mouthW + 4, jawH + 4);
    ctx.fillStyle = pal.base;
    ctx.fillRect(mouthX - 1, mouthY + jawH - 3, mouthW + 2, 5);
    // Cavernous dark throat
    ctx.fillStyle = '#180406';
    ctx.fillRect(mouthX, mouthY, mouthW, jawH);
    ctx.fillStyle = pal.gum;
    ctx.fillRect(mouthX, mouthY, mouthW, 3);
    ctx.fillRect(mouthX, mouthY + jawH - 3, mouthW, 3);
    // Giant ivory teeth
    ctx.fillStyle = '#f5f5f4';
    for (let txp = mouthX + 1; txp < mouthX + mouthW - 2; txp += 3) {
      ctx.fillRect(txp, mouthY + 2, 2, 3);
      ctx.fillRect(txp, mouthY + jawH - 5, 2, 3);
    }
  } else if (isDevour) {
    // Jaw snapped shut, clenched teeth & dripping crimson blood!
    ctx.fillStyle = pal.gum;
    ctx.fillRect(mouthX, mouthY + 2, mouthW, 4);
    ctx.fillStyle = '#f5f5f4';
    for (let txp = mouthX + 1; txp < mouthX + mouthW - 1; txp += 3) {
      ctx.fillRect(txp, mouthY + 2, 2, 3);
    }
    ctx.fillStyle = '#dc2626';
    for (let d = 0; d < 4; d++) {
      const dx = mouthX + 2 + d * Math.max(2, Math.floor(mouthW / 4));
      const dLen = 6 + ((Math.floor(time * 8) + d * 3) % 8);
      ctx.fillRect(dx, mouthY + 5, 2, dLen);
    }
  } else {
    const grinH = Math.max(5, Math.round(headH * 0.24));
    ctx.fillStyle = pal.gum;
    ctx.fillRect(mouthX, mouthY, mouthW, grinH);
    ctx.fillStyle = '#f5f5f4';
    for (let txp = mouthX + 1; txp < mouthX + mouthW - 1; txp += 3) {
      ctx.fillRect(txp, mouthY, 2, 2);
      ctx.fillRect(txp, mouthY + grinH - 2, 2, 2);
    }
  }

  // 5. Female Titan faceted glowing cyan crystalline nape shield
  if (titan.kind === 'female_titan' && titan.crystalActive) {
    const backX = f > 0 ? headCx - rx - 5 : headCx + rx - 4;
    const cryY = headCy - 4;
    ctx.fillStyle = '#0369a1';
    ctx.beginPath();
    ctx.moveTo(backX, cryY + 6);
    ctx.lineTo(backX + 6, cryY - 4);
    ctx.lineTo(backX + 12, cryY + 8);
    ctx.lineTo(backX + 8, cryY + 28);
    ctx.lineTo(backX + 1, cryY + 24);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(backX + 2, cryY + 7);
    ctx.lineTo(backX + 6, cryY - 1);
    ctx.lineTo(backX + 10, cryY + 8);
    ctx.lineTo(backX + 7, cryY + 25);
    ctx.lineTo(backX + 2, cryY + 22);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(backX + 4, cryY + 3, 2, 12);
  }

  // 6. Front Articulated Arm + 5-fingered Grab Hand
  const frontShX = mx(Math.round(torsoW * 0.44));
  const frontShY = torsoTop + Math.round(torsoH * 0.14);

  if (isBlind) {
    // Hands raised clutching bleeding eye sockets + dizzy stars
    drawAnatomicalLimb(ctx, frontShX, frontShY, headCx + f * 6, headCy + 2, armR, armR * 0.85, pal, false);
    drawGrabHand(ctx, headCx + f * 4, headCy - 2, limbScale, f, titan.aiState, time, pal);
    drawDizzyStars(ctx, headCx, headCy - ry - 4, time);
  } else if (isWindup || isAttack) {
    const handPos = titan.grabHandPos ?? {
      x: titan.x + titan.width * (f > 0 ? 1.1 : -0.1),
      y: titan.y + titan.height * 0.4,
    };
    const gx = Math.round(handPos.x - camX);
    const gy = Math.round(handPos.y - camY);
    const elbX = Math.round((frontShX + gx) * 0.5 - f * 10);
    const elbY = Math.round((frontShY + gy) * 0.5 + 8);
    drawAnatomicalLimb(ctx, frontShX, frontShY, elbX, elbY, armR, armR * 0.85, pal, false);
    drawAnatomicalLimb(ctx, elbX, elbY, gx, gy, armR * 0.85, armR * 0.72, pal, false);
    drawGrabHand(ctx, gx, gy, limbScale * 1.05, f, titan.aiState, time, pal);
  } else {
    const swing = isMoving ? -Math.round(stride * 0.6) : 0;
    const elbX = frontShX + f * Math.round(tw * 0.08);
    const elbY = frontShY + Math.round(th * 0.18);
    const hndX = elbX + f * 4 + swing;
    const hndY = elbY + Math.round(th * 0.17);
    drawAnatomicalLimb(ctx, frontShX, frontShY, elbX, elbY, armR, armR * 0.85, pal, false);
    drawAnatomicalLimb(ctx, elbX, elbY, hndX, hndY, armR * 0.85, armR * 0.72, pal, false);
  }
}

/**
 * Renders any of the 8 TitanKinds with organic anatomy, combat gore states, grab hands, and skeletal dissolve.
 */
export function drawTitan(
  ctx: CanvasRenderingContext2D,
  titan: TitanState,
  camera: CameraState,
  time: number,
  showWeakpointHint: boolean
): void {
  if (titan.aiState === 'dead') {
    return;
  }

  ctx.imageSmoothingEnabled = false;
  const { viewW, viewH, camX, camY } = getZoomViewport(camera);
  const tx = Math.round(titan.x - camX);
  const ty = Math.round(titan.y - camY);
  const tw = Math.round(titan.width);
  const th = Math.round(titan.height);

  if (tx + tw < -140 || tx > viewW + 140 || ty + th < -140 || ty > viewH + 140) {
    return;
  }

  ctx.save();

  if (titan.aiState === 'dying') {
    drawDyingSkeleton(ctx, titan, tx, ty, tw, th, time);
    ctx.restore();
    return;
  }

  if (titan.kind === 'colossal_titan') {
    drawColossalTitan(ctx, titan, tx, ty, tw, th, camX, camY, time);
  } else if (titan.kind === 'crawler') {
    drawCrawlerTitan(ctx, titan, tx, ty, tw, th, camX, camY, time);
  } else {
    drawHumanoidTitan(ctx, titan, tx, ty, tw, th, camX, camY, time);
  }

  // Hurt white flash overlay
  if (titan.hurtTimer > 0 && Math.floor(time * 30) % 2 === 0) {
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = '#ffffff';
    drawPixelEllipse(ctx, tx + tw / 2, ty + th / 2, tw * 0.42, th * 0.45, '#ffffff');
    ctx.globalAlpha = 1;
  }

  // Pulsing weakpoint nape reticle
  if (
    showWeakpointHint ||
    titan.aiState === 'kneel' ||
    titan.aiState === 'blind' ||
    titan.aiState === 'recover'
  ) {
    drawWeakpointReticle(ctx, titan, camX, camY, time);
  }

  ctx.restore();
}

/**
 * Renders a detailed Survey Corps Supply Station crate with gas canisters, blades, and Thunder Spears.
 */
export function drawSupplyStation(
  ctx: CanvasRenderingContext2D,
  station: SupplyStation,
  camera: CameraState,
  time: number
): void {
  ctx.imageSmoothingEnabled = false;
  const { viewW, viewH, camX, camY } = getZoomViewport(camera);
  const cx = Math.round(station.x - camX);
  const bottomY = Math.round(station.y - camY);

  if (cx < -36 || cx > viewW + 36 || bottomY < -36 || bottomY > viewH + 36) {
    return;
  }

  const ready = station.cooldown <= 0;
  const crateX = cx - 13;
  const crateY = bottomY - 20;

  if (ready) {
    const pulse = 0.24 + Math.sin(time * 5) * 0.12;
    ctx.save();
    ctx.globalAlpha = pulse;
    drawPixelDisc(ctx, cx, crateY + 10, 17, station.grantsSpears ? '#fbbf24' : '#34d399');
    ctx.restore();
  }

  // Reinforced wooden chest + iron corner straps
  ctx.fillStyle = '#0b0d12';
  ctx.fillRect(crateX - 1, crateY - 1, 28, 21);
  ctx.fillStyle = '#5c3a24';
  ctx.fillRect(crateX, crateY, 26, 19);
  ctx.fillStyle = '#8b5e3c';
  ctx.fillRect(crateX + 1, crateY + 1, 24, 5);
  ctx.fillStyle = '#473020';
  ctx.fillRect(crateX + 2, crateY + 7, 22, 1);
  ctx.fillRect(crateX + 2, crateY + 13, 22, 1);

  // Iron straps & Wings badge
  ctx.fillStyle = '#64748b';
  ctx.fillRect(crateX, crateY, 4, 19);
  ctx.fillRect(crateX + 22, crateY, 4, 19);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(crateX + 1, crateY + 2, 2, 2);
  ctx.fillRect(crateX + 23, crateY + 2, 2, 2);

  ctx.fillStyle = '#1e3627';
  ctx.fillRect(cx - 4, crateY + 8, 8, 6);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(cx - 3, crateY + 9, 2, 4);
  ctx.fillStyle = '#3b82f6';
  ctx.fillRect(cx + 1, crateY + 9, 2, 4);

  // Pressurized gas tank & spear rack
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(crateX - 4, bottomY - 12, 4, 12);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(crateX - 4, bottomY - 9, 4, 3);
  if (station.grantsSpears) {
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(crateX + 26, bottomY - 16, 3, 16);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(crateX + 26, bottomY - 18, 3, 3);
  }

  if (!ready && station.maxCooldown > 0) {
    const ratio = 1 - Math.max(0, Math.min(1, station.cooldown / station.maxCooldown));
    ctx.fillStyle = '#0b0d12';
    ctx.fillRect(cx - 12, crateY - 7, 24, 5);
    ctx.fillStyle = '#334155';
    ctx.fillRect(cx - 11, crateY - 6, 22, 3);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(cx - 11, crateY - 6, Math.round(22 * ratio), 3);
  }
}

/**
 * Renders a flying or embedded Thunder Spear rocket lance.
 */
export function drawThunderSpear(
  ctx: CanvasRenderingContext2D,
  spear: ThunderSpear,
  camera: CameraState,
  time: number
): void {
  if (spear.exploded) {
    return;
  }
  ctx.imageSmoothingEnabled = false;
  const { viewW, viewH, camX, camY } = getZoomViewport(camera);
  const sx = Math.round(spear.x - camX);
  const sy = Math.round(spear.y - camY);

  if (sx < -28 || sx > viewW + 28 || sy < -28 || sy > viewH + 28) {
    return;
  }

  const cos = Math.cos(spear.angle);
  const sin = Math.sin(spear.angle);
  const tailX = sx - cos * 9;
  const tailY = sy - sin * 9;
  const tipX = sx + cos * 8;
  const tipY = sy + sin * 8;

  if (spear.stuckTitanId === null) {
    ctx.fillStyle = Math.floor(time * 24) % 2 === 0 ? '#fde047' : '#f97316';
    drawPixelLine(ctx, tailX, tailY, tailX - cos * 8, tailY - sin * 8, 3);
  } else {
    const blink = Math.floor(time * 22) % 2 === 0;
    ctx.fillStyle = blink ? '#ef4444' : '#ffffff';
    drawPixelDisc(ctx, Math.round(tailX), Math.round(tailY), 3, ctx.fillStyle);
  }

  ctx.fillStyle = '#0b0d12';
  drawPixelLine(ctx, tailX, tailY, tipX, tipY, 4);
  ctx.fillStyle = '#cbd5e1';
  drawPixelLine(ctx, tailX, tailY, sx + cos * 3, sy + sin * 3, 2);
  ctx.fillStyle = '#f59e0b';
  drawPixelLine(ctx, sx + cos * 3, sy + sin * 3, tipX, tipY, 3);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(Math.round(tipX), Math.round(tipY), 2, 2);
}

/**
 * Renders burning rubble meteors, seismic shockwaves, and scorching steam waves.
 */
export function drawHazard(
  ctx: CanvasRenderingContext2D,
  hazard: HazardProjectile,
  camera: CameraState,
  time: number
): void {
  ctx.imageSmoothingEnabled = false;
  const { viewW, viewH, camX, camY } = getZoomViewport(camera);
  const hx = Math.round(hazard.x - camX);
  const hy = Math.round(hazard.y - camY);
  const r = Math.max(4, Math.round(hazard.radius));

  if (hx + r < -24 || hx - r > viewW + 24 || hy + r < -24 || hy - r > viewH + 24) {
    return;
  }

  if (hazard.kind === 'rubble') {
    drawPixelDisc(ctx, hx, hy, r + 2, '#0b0d12');
    drawPixelDisc(ctx, hx, hy, r, '#57534e');
    ctx.fillStyle = '#a8a29e';
    ctx.fillRect(hx - Math.floor(r * 0.5), hy - Math.floor(r * 0.5), Math.max(3, r), 3);
    ctx.fillStyle = Math.floor(time * 16) % 2 === 0 ? '#f97316' : '#fde047';
    ctx.fillRect(hx - 2, hy, 4, 3);
    ctx.fillRect(hx + Math.floor(r * 0.3), hy - 3, 3, 2);
  } else if (hazard.kind === 'shockwave') {
    ctx.fillStyle = '#78350f';
    drawPixelEllipse(ctx, hx, hy, r, Math.max(4, Math.round(r * 0.55)), '#78350f');
    drawPixelEllipse(ctx, hx, hy, Math.max(2, r - 2), Math.max(3, Math.round(r * 0.45)), '#f59e0b');
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(hx - Math.floor(r * 0.6), hy - Math.floor(r * 0.45), Math.max(3, r), 3);
  } else {
    ctx.save();
    ctx.globalAlpha = 0.85;
    drawPixelDisc(ctx, hx, hy, r, '#fb923c');
    drawPixelDisc(ctx, hx - 2, hy - 1, Math.max(2, r - 3), '#fed7aa');
    drawPixelDisc(ctx, hx, hy - 2, Math.max(1, r - 5), '#f8fafc');
    ctx.restore();
  }
}

interface PortraitSpec {
  bgTop: string;
  bgBottom: string;
  accent: string;
  grid: string[];
  palette: Record<string, string>;
}

const PORTRAITS: Record<PortraitId, PortraitSpec> = {
  erwin: {
    bgTop: '#1b3326',
    bgBottom: '#0d1a14',
    accent: '#fbbf24',
    grid: [
      '........................',
      '.......HHHHHHHHHH.......',
      '.....HHhhhhhhhhhhHH.....',
      '....HHhhhhhhHHHHhhHH....',
      '....HHhhsssssssshhHH....',
      '...HHhhsssssssssshhHH...',
      '...HHhssssssssssssshH...',
      '...HHsBBBBssssBBBBsHH...',
      '...HhsBBssssssssBBshH...',
      '...HhsWEEWssssWEEWshH...',
      '...HhsWWWWssssWWWWshH...',
      '....hssssssnnssssssh....',
      '....hssssssnnssssssh....',
      '.....sssssmmmmsssss.....',
      '.....sssssmmmmsssss.....',
      '......ssssssssssss......',
      '.....CCccccWWccccCC.....',
      '....CCccccWWWWccccCC....',
      '...CCccccWWBBWWccccCC...',
      '..CCccccWWBBBBWWccccCC..',
      '..CCcccJJWWBBWWJJcccCC..',
      '..CCcccJJJJWWJJJJcccCC..',
      '..CCcccJJJJJJJJJJcccCC..',
      '..CCcccJJJJJJJJJJcccCC..',
    ],
    palette: {
      H: '#b45309',
      h: '#fde047',
      s: '#f1c7a5',
      n: '#d9a47e',
      B: '#713f12',
      W: '#f8fafc',
      E: '#38bdf8',
      m: '#a87052',
      C: '#1b3324',
      c: '#2c4c38',
      J: '#784f32',
    },
  },
  levi: {
    bgTop: '#142233',
    bgBottom: '#0b121c',
    accent: '#94b8d0',
    grid: [
      '........................',
      '.......HHHHHHHHHH.......',
      '.....HHhhhhhhhhhhHH.....',
      '....HHHHHHHHHHHHHHHH....',
      '....HHHhhHHHHHHhhHHH....',
      '...HHHhhsssssssshhHHH...',
      '...HHhhsssssssssshhHH...',
      '...UUsBBBssssssBBBsUU...',
      '...UUsWEEWssssWEEWsUU...',
      '...UUsWEEWssssWEEWsUU...',
      '...UussssssssssssssuU...',
      '....ussssssnnssssssu....',
      '.....ssssssnnssssss.....',
      '.....sssssmmmmsssss.....',
      '......ssssssssssss......',
      '......CCWWWWWWWWCC......',
      '....CCccWWWWWWWWccCC....',
      '...CCccWWWWWWWWWWccCC...',
      '..CCccWWWWWwwWWWWWccCC..',
      '..CCccJJWWWWWWWWJJccCC..',
      '..CCccJJJWWWWWWJJJccCC..',
      '..CCccJJJJWWWWJJJJccCC..',
      '..CCccJJJJJJJJJJJJccCC..',
      '..CCccJJJJJJJJJJJJccCC..',
    ],
    palette: {
      H: '#11141c',
      h: '#2d3548',
      U: '#334155',
      u: '#475569',
      s: '#f2d3bc',
      n: '#cfa68c',
      B: '#0f172a',
      W: '#f8fafc',
      w: '#cbd5e1',
      E: '#64748b',
      m: '#a8806a',
      C: '#1b3324',
      c: '#2c4c38',
      J: '#6b472d',
    },
  },
  mikasa: {
    bgTop: '#2e151d',
    bgBottom: '#14090e',
    accent: '#ef4444',
    grid: [
      '........................',
      '.......HHHHHHHHHH.......',
      '.....HHhhhhhhhhhhHH.....',
      '....HHHHHHHHHHHHHHHH....',
      '....HHHHhsssssshhHHH....',
      '...HHHHssssssssssHHHH...',
      '...HHHssssssssssssHHH...',
      '...HHHsBBBssssBBBsHHH...',
      '...HHHsWEEssssEEWsHHH...',
      '...HHHsWEEssssEEWsHHH...',
      '...HHHsssssnnsssssHHH...',
      '...HHHssssssssssssHHH...',
      '...HHHssRRRRRRRRssHHH...',
      '...HHRRRRRRRRRRRRRRHH...',
      '....HRRRrrrrrrrrrrRH....',
      '....RRRRrrrrrrrrrrRR....',
      '...CCRRRRRRRRRRRRRRCC...',
      '..CCcRRRRRrrrrRRRRRcCC..',
      '..CCccRRRRRRRRRRRRccCC..',
      '..CCccJJRRRRRRRRJJccCC..',
      '..CCccJJJJRRRRJJJJccCC..',
      '..CCccJJJJJJJJJJJJccCC..',
      '..CCccJJJJJJJJJJJJccCC..',
      '..CCccJJJJJJJJJJJJccCC..',
    ],
    palette: {
      H: '#12151f',
      h: '#2d344a',
      s: '#f0cbb0',
      n: '#cb9e80',
      B: '#0f172a',
      W: '#f8fafc',
      E: '#334155',
      R: '#b91c1c',
      r: '#ef4444',
      C: '#1b3324',
      c: '#2c4c38',
      J: '#6b472d',
    },
  },
  eren: {
    bgTop: '#163027',
    bgBottom: '#0b1814',
    accent: '#34d399',
    grid: [
      '........H....H..........',
      '......HHHHHHHHHH........',
      '....HHhhhhhhhhhhHH......',
      '....HHHhhHHHHhhHHH......',
      '...HHHhhsssssssshhHHH...',
      '...HHhsssssssssssshHH...',
      '...HHssssssssssssssHH...',
      '...HhsBBBssssssBBBsHH...',
      '...HhsWEEWssssWEEWsHH...',
      '...HhsWEEWssssWEEWsHH...',
      '....hssssssnnssssssh....',
      '.....ssssssnnssssss.....',
      '.....sssssmmmmsssss.....',
      '.....sssssmmmmsssss.....',
      '......ssssssssssss......',
      '.....CCccccWWccccCC.....',
      '....CCccccWWWWccccCC....',
      '...CCccccJJWWJJccccCC...',
      '..CCccccJJJWWJJJccccCC..',
      '..CCcccJJJJWWJJJJcccCC..',
      '..CCcccJJJJJJJJJJcccCC..',
      '..CCcccJJJJJJJJJJcccCC..',
      '..CCcccJJJJJJJJJJcccCC..',
      '..CCcccJJJJJJJJJJcccCC..',
    ],
    palette: {
      H: '#4a3122',
      h: '#755039',
      s: '#eab996',
      n: '#c48d68',
      B: '#2b1b12',
      W: '#e2e8f0',
      E: '#10b981',
      m: '#9c6644',
      C: '#1b3324',
      c: '#2c4c38',
      J: '#784f32',
    },
  },
  annie: {
    bgTop: '#182b3a',
    bgBottom: '#0d1520',
    accent: '#7dd3fc',
    grid: [
      '.......HHHHHHHHHH.......',
      '......HHhhhhhhhhHH......',
      '.....HHhhhhhhhhhhHH.....',
      '....HHhsssssssssshhH....',
      '....HHssssssssssssHH....',
      '...HHssssssssssssssHH...',
      '...HHsBBBBssssBBBBsHH...',
      '...HHsWEEWssssWEEWsHH...',
      '...HHsWEEWssssWEEWsHH...',
      '...HHssssssnnssssssHH...',
      '....HssssssnnssssssH....',
      '....HsssssmmmmsssssH....',
      '.....sssssmmmmsssss.....',
      '......ssssssssssss......',
      '.....DDDDDDDDDDDDDD.....',
      '....DDDddWWWWWWddDDD....',
      '...DDDddWWWWWWWWddDDD...',
      '..DDDddWWWWddWWWWddDDD..',
      '..DDDddddddddddddddDDD..',
      '..DDDddddddddddddddDDD..',
      '..DDDddddddddddddddDDD..',
      '..DDDddddddddddddddDDD..',
      '..DDDddddddddddddddDDD..',
      '..DDDddddddddddddddDDD..',
    ],
    palette: {
      H: '#ca8a04',
      h: '#fef08a',
      s: '#f3d2bc',
      n: '#d1a488',
      B: '#854d0e',
      W: '#f8fafc',
      E: '#38bdf8',
      m: '#b38670',
      D: '#1e293b',
      d: '#475569',
    },
  },
  reiner: {
    bgTop: '#332419',
    bgBottom: '#18100a',
    accent: '#f59e0b',
    grid: [
      '........................',
      '.......HHHHHHHHHH.......',
      '.....HHhhhhhhhhhhHH.....',
      '....HHhhhhhhhhhhhhHH....',
      '...HHhsssssssssssshhH...',
      '...HHssssssssssssssHH...',
      '...HssssssssssssssssH...',
      '...HsBBBBssssssBBBBsH...',
      '...HsWEEWssssssWEEWsH...',
      '...HsWEEWssssssWEEWsH...',
      '...HsssssssnnsssssssH...',
      '...HsssssssnnsssssssH...',
      '....ssssssmmmmssssss....',
      '....ssssssmmmmssssss....',
      '.....ssssssssssssss.....',
      '...JJJJWWWWWWWWWWJJJJ...',
      '..JJJjjWWWWWWWWWWjjJJJ..',
      '.JJJjjjWWJJJJJJWWjjjJJJ.',
      '.JJJjjjjJJJJJJJJjjjjJJJ.',
      '.JJJjjjjJJJJJJJJjjjjJJJ.',
      '.JJJjjjjJJJJJJJJjjjjJJJ.',
      '.JJJjjjjJJJJJJJJjjjjJJJ.',
      '.JJJjjjjJJJJJJJJjjjjJJJ.',
      '.JJJjjjjJJJJJJJJjjjjJJJ.',
    ],
    palette: {
      H: '#a16207',
      h: '#fde047',
      s: '#e2ac84',
      n: '#b87d56',
      B: '#713f12',
      W: '#e2e8f0',
      E: '#f59e0b',
      m: '#945b3e',
      J: '#4a2e1b',
      j: '#784f32',
    },
  },
  bertholdt: {
    bgTop: '#2c1820',
    bgBottom: '#140b0f',
    accent: '#fb7185',
    grid: [
      '........................',
      '.......HHHHHHHHHH.......',
      '.....HHhhhhhhhhhhHH.....',
      '....HHhhhhhhhhhhhhHH....',
      '....HssssssssssssssH....',
      '....HssssssssssssssH....',
      '....HsBBBBssssBBBBsH....',
      '....HsWEEWssssWEEWsH....',
      '....HsWEEWssssWEEWsH....',
      '....HssssssnnssssssH....',
      '....HssssssnnssssssH....',
      '.....ssssskkkksssss.....',
      '.....sssssmmmmsssss.....',
      '......ssssssssssss......',
      '.....CCccccWWccccCC.....',
      '....CCcccWWWWWWcccCC....',
      '...CCcccWWWWWWWWcccCC...',
      '..CCcccJJWWWWWWJJcccCC..',
      '..CCcccJJJJWWJJJJcccCC..',
      '..CCcccJJJJJJJJJJcccCC..',
      '..CCcccJJJJJJJJJJcccCC..',
      '..CCcccJJJJJJJJJJcccCC..',
      '..CCcccJJJJJJJJJJcccCC..',
      '..CCcccJJJJJJJJJJcccCC..',
    ],
    palette: {
      H: '#1c1917',
      h: '#44403c',
      s: '#e8c3a8',
      n: '#bf9478',
      B: '#0f172a',
      W: '#e2e8f0',
      E: '#64748b',
      k: '#38bdf8',
      m: '#9f7058',
      C: '#1b3324',
      c: '#2c4c38',
      J: '#5e3d28',
    },
  },
};

/**
 * Renders an expressive 24x24 Hi-Bit character portrait inside a beveled gothic frame.
 */
export function drawPortrait(
  ctx: CanvasRenderingContext2D,
  portraitId: PortraitId,
  x: number,
  y: number,
  size: number
): void {
  ctx.imageSmoothingEnabled = false;
  const ix = Math.round(x);
  const iy = Math.round(y);
  const sz = Math.max(16, Math.round(size));
  const spec = PORTRAITS[portraitId];

  // Dark gothic frame + double metallic bevel + corner rivets
  ctx.fillStyle = '#0b0d12';
  ctx.fillRect(ix, iy, sz, sz);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(ix + 1, iy + 1, sz - 2, sz - 2);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(ix + 2, iy + 2, sz - 4, sz - 4);
  ctx.fillStyle = spec.accent;
  ctx.fillRect(ix + 2, iy + 2, sz - 4, 1);

  const inner = Math.max(10, sz - 6);
  const half = Math.floor(inner / 2);
  ctx.fillStyle = spec.bgTop;
  ctx.fillRect(ix + 3, iy + 3, inner, half);
  ctx.fillStyle = spec.bgBottom;
  ctx.fillRect(ix + 3, iy + 3 + half, inner, inner - half);

  drawPixelGrid(ctx, spec.grid, spec.palette, ix + 3, iy + 3, inner, inner);

  // Crisp metallic corner rivets
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(ix + 1, iy + 1, 2, 2);
  ctx.fillRect(ix + sz - 3, iy + 1, 2, 2);
  ctx.fillRect(ix + 1, iy + sz - 3, 2, 2);
  ctx.fillRect(ix + sz - 3, iy + sz - 3, 2, 2);
}

const WINGS_GRID = [
  '.....KK..........KK.....',
  '....KWWK........KWWK....',
  '...KWWWWK......KWWWWK...',
  '..KWWWWWWK....KWWWWWWK..',
  '.KWWWBBWWWK..KWWWBBWWWK.',
  '.KWWBBBBWWK..KWWBBBBWWK.',
  '.KWWBBBBBWWKKWWBBBBBWWK.',
  '..KWWWBBBBWWWWBBBBWWWK..',
  '..KWWWWBBBBBBBBBBWWWWK..',
  '...KWWWWWWBBBBWWWWWWK...',
  '...KWWWWWWWBBWWWWWWWK...',
  '....KWWWWWWWWWWWWWWK....',
  '....KWWWWKWWWWKWWWWK....',
  '.....KWWWKWWWWKWWWK.....',
  '.....KWWWK.KK.KWWWK.....',
  '......KWWK....KWWK......',
  '.......KK......KK.......',
];

const WINGS_PALETTE: Record<string, string> = {
  K: '#0b0d12',
  W: '#f8fafc',
  B: '#2563eb',
};

/**
 * Renders the iconic crossed blue-and-white Survey Corps Wings of Freedom crest.
 */
export function drawWingsOfFreedomEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale = 1
): void {
  ctx.imageSmoothingEnabled = false;
  const w = Math.max(16, Math.round(24 * scale));
  const h = Math.max(12, Math.round(17 * scale));
  const x = Math.round(cx - w / 2);
  const y = Math.round(cy - h / 2);

  // Dark heraldic shield backdrop with silver trim
  ctx.fillStyle = '#0b0d12';
  ctx.fillRect(x + Math.floor(w * 0.18), y + 1, Math.ceil(w * 0.64), h - 1);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(x + Math.floor(w * 0.21), y + 2, Math.ceil(w * 0.58), h - 3);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(x + Math.floor(w * 0.24), y + 3, Math.ceil(w * 0.52), h - 5);

  drawPixelGrid(ctx, WINGS_GRID, WINGS_PALETTE, x, y, w, h);
}
