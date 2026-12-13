import { PALETTES } from '../config';
import {
  NATIVE_HEIGHT,
  NATIVE_WIDTH,
  type BiomeId,
  type BiomePalette,
  type CameraState,
  type SolidPlatform,
} from '../types';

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
    viewW: Math.ceil(NATIVE_WIDTH / zoom) + 2,
    viewH: Math.ceil(NATIVE_HEIGHT / zoom) + 2,
    camX: Math.round(camera.x),
    camY: Math.round(camera.y),
  };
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

function drawDitheredSky(
  ctx: CanvasRenderingContext2D,
  top: string,
  mid: string,
  bottom: string,
  viewW: number,
  viewH: number,
  horizonY: number
): void {
  const split1 = Math.round(horizonY * 0.42);
  const split2 = Math.round(horizonY * 0.8);

  ctx.fillStyle = top;
  ctx.fillRect(0, 0, viewW, Math.max(0, split1));

  ctx.fillStyle = mid;
  ctx.fillRect(0, split1, viewW, Math.max(0, split2 - split1));

  ctx.fillStyle = bottom;
  ctx.fillRect(0, split2, viewW, Math.max(0, viewH - split2));

  const drawDitherBand = (yStart: number, c1: string, c2: string) => {
    for (let dy = 0; dy < 14; dy++) {
      const y = yStart + dy;
      if (y < 0 || y >= viewH) {
        continue;
      }
      ctx.fillStyle = dy < 7 ? c2 : c1;
      const step = dy < 4 || dy >= 10 ? 4 : 2;
      const offset = (dy % 2) * Math.max(1, Math.floor(step / 2));
      for (let x = offset; x < viewW; x += step) {
        ctx.fillRect(x, y, 2, 1);
      }
    }
  };

  drawDitherBand(split1 - 7, top, mid);
  drawDitherBand(split2 - 7, mid, bottom);
}

function drawVolumetricCloud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  darkColor: string,
  bodyColor: string,
  rimColor: string
): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const iw = Math.round(w);
  const ih = Math.round(h);

  ctx.fillStyle = darkColor;
  ctx.beginPath();
  ctx.moveTo(ix + 6, iy + ih);
  ctx.lineTo(ix, iy + Math.round(ih * 0.65));
  ctx.lineTo(ix + Math.round(iw * 0.18), iy + Math.round(ih * 0.25));
  ctx.lineTo(ix + Math.round(iw * 0.36), iy);
  ctx.lineTo(ix + Math.round(iw * 0.64), iy + Math.round(ih * 0.1));
  ctx.lineTo(ix + Math.round(iw * 0.85), iy + Math.round(ih * 0.32));
  ctx.lineTo(ix + iw, iy + Math.round(ih * 0.72));
  ctx.lineTo(ix + iw - 4, iy + ih);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = bodyColor;
  ctx.fillRect(ix + 6, iy + 3, Math.max(4, iw - 14), Math.max(2, ih - 5));
  ctx.fillRect(ix + Math.round(iw * 0.28), iy + 1, Math.round(iw * 0.36), Math.max(2, ih - 4));

  ctx.fillStyle = rimColor;
  ctx.fillRect(ix + 4, iy + ih - 2, Math.max(4, iw - 8), 2);
}

function drawShiganshinaBackdrop(
  ctx: CanvasRenderingContext2D,
  pal: BiomePalette,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  time: number
): void {
  const horizonShift = Math.round(camY * 0.14);
  const horizonY = Math.max(150, Math.round(viewH * 0.52) - horizonShift * 0.35);
  drawDitheredSky(ctx, pal.skyTop, pal.skyMid, pal.skyBottom, viewW, viewH, horizonY);

  // Warm setting sun behind Wall Maria
  const sunX = Math.round(viewW * 0.56 - camX * 0.025);
  const sunY = Math.max(60, Math.round(horizonY * 0.68));
  ctx.save();
  ctx.globalAlpha = 0.2;
  drawPixelDisc(ctx, sunX, sunY, 54, pal.sunOrMoon);
  ctx.globalAlpha = 0.4;
  drawPixelDisc(ctx, sunX, sunY, 36, pal.sunOrMoon);
  ctx.globalAlpha = 0.95;
  drawPixelDisc(ctx, sunX, sunY, 22, '#fef3c7');
  ctx.restore();

  // Drifting volumetric sunset clouds
  const cloudWrap = viewW + 240;
  for (let i = 0; i < 8; i++) {
    const base = i * 155 + time * (4 + (i % 3) * 1.5) - camX * 0.06;
    const cx = ((base % cloudWrap) + cloudWrap) % cloudWrap - 120;
    const cy = 26 + (i % 4) * 28 - Math.round(camY * 0.04);
    drawVolumetricCloud(
      ctx,
      cx,
      cy,
      68 + (i % 3) * 22,
      14 + (i % 2) * 5,
      '#2c3950',
      '#435470',
      '#d9976c'
    );
  }

  // Far parallax: Cyclopean 50m Wall Maria + Outer Gate Bastion
  const wallTopY = Math.round(horizonY - 24);
  const wallOffset = -Math.round(camX * 0.14);
  ctx.fillStyle = pal.farSilhouette;
  ctx.fillRect(0, wallTopY, viewW, viewH - wallTopY);

  // Wall buttresses & crenellations
  for (let wx = (wallOffset % 36) - 36; wx < viewW + 36; wx += 36) {
    ctx.fillStyle = pal.farSilhouette;
    ctx.fillRect(wx, wallTopY - 9, 20, 9);
    ctx.fillStyle = '#293548';
    ctx.fillRect(wx + 24, wallTopY + 6, 4, viewH - wallTopY);
  }

  // Shiganshina Outer Gate Arch silhouette
  const gateX = Math.round(viewW * 0.42 + wallOffset * 0.45);
  ctx.fillStyle = pal.farSilhouette;
  ctx.fillRect(gateX - 54, wallTopY - 34, 108, 42);
  ctx.fillRect(gateX - 60, wallTopY - 42, 16, 14);
  ctx.fillRect(gateX + 44, wallTopY - 42, 16, 14);
  ctx.fillStyle = '#232c3d';
  ctx.beginPath();
  ctx.moveTo(gateX - 24, wallTopY + 62);
  ctx.lineTo(gateX - 24, wallTopY + 6);
  ctx.lineTo(gateX, wallTopY - 12);
  ctx.lineTo(gateX + 24, wallTopY + 6);
  ctx.lineTo(gateX + 24, wallTopY + 62);
  ctx.closePath();
  ctx.fill();

  // Rising distant Titan steam over Wall Maria
  ctx.save();
  for (let i = 0; i < 6; i++) {
    const sx = gateX - 90 + i * 38 + Math.round(Math.sin(time * 0.8 + i) * 6);
    const sy = wallTopY - 22 - ((Math.round(time * 12 + i * 11)) % 34);
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#f8fafc';
    drawPixelDisc(ctx, sx, sy, 9 + (i % 3) * 3, '#f8fafc');
  }
  ctx.restore();

  // Mid-ground European gothic skyline (pitched roofs, gables, belfry spires)
  const midScroll = Math.round(camX * 0.3);
  const midBaseY = Math.round(horizonY + 28 - camY * 0.08);
  const segW = 48;
  const startIdx = Math.floor(midScroll / segW) - 1;
  const count = Math.ceil(viewW / segW) + 3;

  for (let i = 0; i < count; i++) {
    const idx = startIdx + i;
    const bx = idx * segW - midScroll;
    const hSeed = Math.abs((idx * 73 + 19) % 6);
    const topY = midBaseY - hSeed * 14;
    const bw = segW - 2;

    // Building body silhouette
    ctx.fillStyle = pal.midSilhouette;
    ctx.fillRect(bx, topY + 14, bw, viewH - topY);

    // Pitched triangular gable roof
    ctx.fillStyle = '#383d4f';
    ctx.beginPath();
    ctx.moveTo(bx - 2, topY + 15);
    ctx.lineTo(bx + Math.floor(bw / 2), topY - 4);
    ctx.lineTo(bx + bw + 2, topY + 15);
    ctx.closePath();
    ctx.fill();

    // Bell spire or chimney
    if (Math.abs(idx) % 5 === 2) {
      ctx.fillStyle = pal.midSilhouette;
      ctx.fillRect(bx + 15, topY - 34, 16, 36);
      ctx.beginPath();
      ctx.moveTo(bx + 13, topY - 34);
      ctx.lineTo(bx + 23, topY - 54);
      ctx.lineTo(bx + 33, topY - 34);
      ctx.closePath();
      ctx.fill();
    } else if (hSeed % 2 === 1) {
      ctx.fillStyle = '#333b4d';
      ctx.fillRect(bx + 8, topY - 8, 5, 14);
    }

    // Warm distant amber windows
    ctx.fillStyle = '#d99b62';
    if (hSeed % 2 === 0) {
      ctx.fillRect(bx + 10, topY + 24, 4, 6);
      ctx.fillRect(bx + 26, topY + 28, 4, 6);
      ctx.fillRect(bx + 18, topY + 42, 4, 5);
    }
  }

  // Horizon atmospheric sunset haze separating background from foreground
  ctx.save();
  ctx.globalAlpha = 0.2;
  ctx.fillStyle = pal.ambientMist;
  ctx.fillRect(0, midBaseY + 12, viewW, viewH - midBaseY);
  ctx.restore();
}

function drawForestBackdrop(
  ctx: CanvasRenderingContext2D,
  pal: BiomePalette,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  time: number
): void {
  const horizonY = Math.round(viewH * 0.56 - camY * 0.06);
  drawDitheredSky(ctx, pal.skyTop, pal.skyMid, pal.skyBottom, viewW, viewH, horizonY);

  // Soft moon glowing above the giant tree canopy
  const moonX = Math.round(viewW * 0.2 - camX * 0.02);
  const moonY = Math.max(36, 72 - Math.round(camY * 0.04));
  ctx.save();
  ctx.globalAlpha = 0.18;
  drawPixelDisc(ctx, moonX, moonY, 34, pal.sunOrMoon);
  ctx.globalAlpha = 0.85;
  drawPixelDisc(ctx, moonX, moonY, 16, pal.sunOrMoon);
  ctx.restore();

  // Diagonal emerald god-rays streaming through upper canopy breaks
  ctx.save();
  ctx.fillStyle = pal.sunOrMoon;
  const raySpan = viewW + 180;
  for (let r = 0; r < 6; r++) {
    const rayBase =
      (((r * 168 - Math.round(camX * 0.12)) % raySpan) + raySpan) % raySpan - 80;
    const shimmer = Math.sin(time * 0.9 + r * 1.3) * 0.018;
    ctx.globalAlpha = 0.05 + shimmer;
    ctx.beginPath();
    ctx.moveTo(rayBase, 0);
    ctx.lineTo(rayBase + 34 + (r % 2) * 14, 0);
    ctx.lineTo(rayBase + 34 + (r % 2) * 14 + Math.round(viewH * 0.32), viewH);
    ctx.lineTo(rayBase + Math.round(viewH * 0.32), viewH);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 3 Parallax layers of Colossal Tree Trunks + organic foliage canopy
  const layers = [
    { parallax: 0.12, spacing: 86, minW: 22, maxW: 32, color: pal.farSilhouette, canopyY: 46 },
    { parallax: 0.24, spacing: 126, minW: 34, maxW: 48, color: pal.midSilhouette, canopyY: 34 },
    { parallax: 0.42, spacing: 184, minW: 44, maxW: 64, color: '#182b25', canopyY: 22 },
  ];

  for (let l = 0; l < layers.length; l++) {
    const layer = layers[l];
    const scroll = Math.round(camX * layer.parallax);
    const startIdx = Math.floor(scroll / layer.spacing) - 1;
    const count = Math.ceil(viewW / layer.spacing) + 3;
    const canopyOffY = Math.max(0, layer.canopyY - Math.round(camY * 0.05 * (l + 1)));

    ctx.fillStyle = layer.color;
    ctx.fillRect(0, 0, viewW, canopyOffY + 8);
    for (let i = 0; i < count; i++) {
      const idx = startIdx + i;
      const tx = idx * layer.spacing - scroll + ((idx * 19) % 17);
      const w = layer.minW + (Math.abs(idx * 31) % (layer.maxW - layer.minW + 1));

      // Tapered trunk silhouette + root flare
      ctx.beginPath();
      ctx.moveTo(tx, 0);
      ctx.lineTo(tx + w, 0);
      ctx.lineTo(tx + w + 2, viewH - 42);
      ctx.lineTo(tx + w + 10, viewH);
      ctx.lineTo(tx - 10, viewH);
      ctx.lineTo(tx - 2, viewH - 42);
      ctx.closePath();
      ctx.fill();

      // Organic canopy scallop discs
      drawPixelDisc(ctx, tx + Math.floor(w * 0.5), canopyOffY + 8, w * 0.95, layer.color);
      drawPixelDisc(ctx, tx, canopyOffY + 4, w * 0.65, layer.color);
      drawPixelDisc(ctx, tx + w, canopyOffY + 4, w * 0.65, layer.color);
    }

    if (l < 2) {
      ctx.save();
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = pal.ambientMist;
      const drift = Math.round(Math.sin(time * 0.5 + l) * 8);
      ctx.fillRect(0, Math.round(viewH * 0.55) + l * 38 + drift, viewW, 56);
      ctx.restore();
    }
  }
}

function drawWallMariaBackdrop(
  ctx: CanvasRenderingContext2D,
  pal: BiomePalette,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  time: number
): void {
  const horizonY = Math.round(viewH * 0.54 - camY * 0.1);
  drawDitheredSky(ctx, pal.skyTop, pal.skyMid, pal.skyBottom, viewW, viewH, horizonY);

  // Fiery breach glow behind the Wall
  const glowX = Math.round(viewW * 0.48 - camX * 0.04);
  const glowY = Math.round(horizonY * 0.85);
  ctx.save();
  ctx.globalAlpha = 0.24 + Math.sin(time * 2.5) * 0.04;
  drawPixelDisc(ctx, glowX, glowY, 82, pal.sunOrMoon);
  ctx.globalAlpha = 0.18;
  drawPixelDisc(ctx, glowX, glowY + 8, 124, '#dc2626');
  ctx.restore();

  // Dark storm clouds under-lit by fire
  const cloudWrap = viewW + 240;
  for (let i = 0; i < 8; i++) {
    const base = i * 145 + time * (5 + (i % 3) * 2) - camX * 0.09;
    const cx = ((base % cloudWrap) + cloudWrap) % cloudWrap - 120;
    const cy = 18 + (i % 3) * 26 - Math.round(camY * 0.04);
    drawVolumetricCloud(
      ctx,
      cx,
      cy,
      78 + (i % 3) * 18,
      15,
      '#160f1f',
      '#241830',
      '#b45309'
    );
  }

  // Far breached citadel silhouettes
  const farTop = Math.round(horizonY - 10);
  const farScroll = Math.round(camX * 0.18);
  ctx.fillStyle = pal.farSilhouette;
  ctx.fillRect(0, farTop, viewW, viewH - farTop);
  for (let i = -1; i < Math.ceil(viewW / 96) + 2; i++) {
    const rx = ((i * 96 - (farScroll % 96)) + 96) % (viewW + 96) - 48;
    const broken = Math.abs(i) % 3 === 1;
    if (broken) {
      ctx.fillRect(rx, farTop - 16, 26, 20);
      ctx.fillRect(rx + 48, farTop - 12, 24, 16);
    } else {
      ctx.fillRect(rx, farTop - 32, 74, 36);
      ctx.fillRect(rx + 5, farTop - 42, 14, 10);
      ctx.fillRect(rx + 30, farTop - 42, 14, 10);
      ctx.fillRect(rx + 55, farTop - 42, 14, 10);
    }
  }

  // Mid-ground ruined battlements
  const midScroll = Math.round(camX * 0.35);
  const midY = Math.round(horizonY + 34 - camY * 0.08);
  ctx.fillStyle = pal.midSilhouette;
  const span = 64;
  const startIdx = Math.floor(midScroll / span) - 1;
  const count = Math.ceil(viewW / span) + 3;
  for (let i = 0; i < count; i++) {
    const idx = startIdx + i;
    const bx = idx * span - midScroll;
    const tall = Math.abs(idx * 17) % 3;
    const topY = midY - tall * 18;
    ctx.fillRect(bx, topY, span - 4, viewH - topY);
    if (tall !== 1) {
      ctx.fillRect(bx + 6, topY - 8, 12, 8);
      ctx.fillRect(bx + 34, topY - 8, 12, 8);
    }
  }

  // Rising glowing embers across full zoomed viewport
  ctx.save();
  for (let i = 0; i < 32; i++) {
    const ex =
      (((i * 67 + Math.round(time * (16 + (i % 4) * 5)) + Math.round(Math.sin(time + i) * 10)) %
        viewW) +
        viewW) %
      viewW;
    const ey = viewH - ((Math.round(time * (24 + (i % 5) * 7) + i * 37)) % viewH);
    ctx.globalAlpha = 0.5 + (i % 3) * 0.16;
    ctx.fillStyle = i % 3 === 0 ? '#fde047' : '#fb923c';
    ctx.fillRect(ex, ey, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
  }
  ctx.restore();
}

/**
 * Renders the multi-layer Hi-Bit parallax background for a biome, supporting 0.78x..1.0x camera zoom.
 */
export function drawBackground(
  ctx: CanvasRenderingContext2D,
  biome: BiomeId,
  camera: CameraState,
  _levelWidth: number,
  _levelHeight: number,
  time: number
): void {
  ctx.imageSmoothingEnabled = false;
  const pal = PALETTES[biome];
  const { viewW, viewH, camX, camY } = getZoomViewport(camera);

  if (biome === 'forest') {
    drawForestBackdrop(ctx, pal, camX, camY, viewW, viewH, time);
  } else if (biome === 'wall_maria') {
    drawWallMariaBackdrop(ctx, pal, camX, camY, viewW, viewH, time);
  } else {
    drawShiganshinaBackdrop(ctx, pal, camX, camY, viewW, viewH, time);
  }
}

function drawBuildingPlatform(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  pal: BiomePalette,
  platform: SolidPlatform,
  time: number
): void {
  const isClocktower =
    platform.style === 'clocktower' || (w <= 96 && h >= 240);

  // Recessed atmospheric facade base (slightly darker & softer so soldiers/Titans pop in front)
  ctx.fillStyle = pal.buildingShadow;
  ctx.fillRect(x, y, w, h);

  // Recessed plaster panel inside outer stone pilasters
  const pilasterW = Math.min(8, Math.max(4, Math.floor(w * 0.08)));
  ctx.fillStyle = pal.buildingWall;
  ctx.fillRect(x + pilasterW, y + 3, Math.max(2, w - pilasterW * 2), Math.max(2, h - 18));

  // Subtle atmospheric depth wash over pass-through background facades
  ctx.save();
  ctx.globalAlpha = 0.24;
  ctx.fillStyle = '#182030';
  ctx.fillRect(x, y, w, h);
  ctx.restore();

  // Right-side shadow column + left rim edge
  const sideShadow = Math.min(10, Math.floor(w * 0.14));
  ctx.fillStyle = 'rgba(11, 13, 18, 0.28)';
  ctx.fillRect(x + w - sideShadow, y, sideShadow, h);

  // Cyclopean stone foundation plinth at street level
  const plinthH = Math.min(24, Math.floor(h * 0.22));
  ctx.fillStyle = pal.wallShadow;
  ctx.fillRect(x + 1, y + h - plinthH, w - 2, plinthH);
  ctx.fillStyle = pal.wallStone;
  for (let sx = x + 2; sx < x + w - 10; sx += 18) {
    ctx.fillRect(sx, y + h - plinthH + 2, 14, Math.max(3, Math.floor(plinthH * 0.4)));
  }

  // Dark outline
  ctx.fillStyle = '#0b0d12';
  ctx.fillRect(x, y, w, 1);
  ctx.fillRect(x, y, 1, h);
  ctx.fillRect(x + w - 1, y, 1, h);

  // Half-timber oak beams + diagonal corner struts
  ctx.fillStyle = pal.woodDark;
  ctx.fillRect(x + 1, y + 1, w - 2, 4);
  ctx.fillRect(x + 1, y + 1, 4, h - 1);
  ctx.fillRect(x + w - 5, y + 1, 4, h - 1);

  for (let ty = y + 48; ty < y + h - plinthH - 12; ty += 52) {
    ctx.fillRect(x + 1, ty, w - 2, 4);
    ctx.fillStyle = pal.woodLight;
    ctx.fillRect(x + 2, ty, w - 4, 1);
    ctx.fillStyle = pal.woodDark;

    // Diagonal timber bracing under horizontal floor beams
    if (w >= 64) {
      for (let d = 0; d < 10; d++) {
        ctx.fillRect(x + 5 + d, ty + 4 + d, 2, 2);
        ctx.fillRect(x + w - 7 - d, ty + 4 + d, 2, 2);
      }
    }
  }

  // Subtle masonry cracks
  ctx.fillStyle = '#29221d';
  if (w >= 70 && h >= 100) {
    ctx.fillRect(x + Math.floor(w * 0.22), y + 26, 1, 7);
    ctx.fillRect(x + Math.floor(w * 0.22) + 1, y + 32, 3, 1);
    ctx.fillRect(x + Math.floor(w * 0.74), y + h - 42, 1, 9);
  }

  // Clocktower grand clock face & belfry lancets
  if (isClocktower && w >= 48 && h >= 140) {
    const clockCx = Math.round(x + w / 2);
    const clockCy = Math.round(y + 42);
    const clockR = Math.min(20, Math.floor(w * 0.34));
    drawPixelDisc(ctx, clockCx, clockCy, clockR + 3, '#0b0d12');
    drawPixelDisc(ctx, clockCx, clockCy, clockR + 1, '#92400e');
    drawPixelDisc(ctx, clockCx, clockCy, clockR - 1, '#fef3c7');
    drawPixelDisc(ctx, clockCx, clockCy, clockR - 4, '#f8fafc');
    // Hour marks
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(clockCx - 1, clockCy - clockR + 2, 2, 3);
    ctx.fillRect(clockCx - 1, clockCy + clockR - 5, 2, 3);
    ctx.fillRect(clockCx - clockR + 2, clockCy - 1, 3, 2);
    ctx.fillRect(clockCx + clockR - 5, clockCy - 1, 3, 2);
    // Animated hands
    const mAng = time * 0.6;
    const hAng = time * 0.1;
    ctx.fillStyle = '#0b0d12';
    ctx.fillRect(
      clockCx + Math.round(Math.cos(mAng) * (clockR - 5)) - 1,
      clockCy + Math.round(Math.sin(mAng) * (clockR - 5)) - 1,
      2,
      2
    );
    ctx.beginPath();
    ctx.moveTo(clockCx, clockCy);
    ctx.lineTo(
      clockCx + Math.round(Math.cos(mAng) * (clockR - 5)),
      clockCy + Math.round(Math.sin(mAng) * (clockR - 5))
    );
    ctx.lineTo(clockCx + 1, clockCy + 1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#b45309';
    ctx.fillRect(clockCx - 1, clockCy - 1, 3, 3);
    ctx.fillRect(
      clockCx,
      clockCy,
      Math.round(Math.cos(hAng) * (clockR * 0.55)) || 2,
      2
    );
  }

  // Arched gothic stone doorway at street level
  if (w >= 54 && h >= 58) {
    const doorW = Math.min(24, Math.floor(w * 0.28));
    const doorH = Math.min(34, Math.floor(h * 0.35));
    const doorX = Math.round(x + w / 2 - doorW / 2);
    const doorY = y + h - doorH;
    // Stone arch frame
    ctx.fillStyle = pal.wallStone;
    ctx.beginPath();
    ctx.moveTo(doorX - 3, y + h);
    ctx.lineTo(doorX - 3, doorY + 8);
    ctx.lineTo(doorX + Math.floor(doorW / 2), doorY - 4);
    ctx.lineTo(doorX + doorW + 3, doorY + 8);
    ctx.lineTo(doorX + doorW + 3, y + h);
    ctx.closePath();
    ctx.fill();
    // Recessed dark oak door
    ctx.fillStyle = '#1c120d';
    ctx.beginPath();
    ctx.moveTo(doorX, y + h);
    ctx.lineTo(doorX, doorY + 9);
    ctx.lineTo(doorX + Math.floor(doorW / 2), doorY);
    ctx.lineTo(doorX + doorW, doorY + 9);
    ctx.lineTo(doorX + doorW, y + h);
    ctx.closePath();
    ctx.fill();
    // Vertical plank line & iron handle
    ctx.fillStyle = '#362319';
    ctx.fillRect(doorX + Math.floor(doorW / 2), doorY + 2, 1, doorH - 2);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(doorX + Math.floor(doorW * 0.68), doorY + Math.floor(doorH * 0.55), 2, 3);
  }

  // Mullioned arched gothic windows
  const startWinY = isClocktower ? y + 78 : y + 14;
  for (let wy = startWinY; wy < y + h - plinthH - 22; wy += 52) {
    for (let wx = x + 14; wx < x + w - 20; wx += 26) {
      const lit = ((wx * 13 + wy * 7) % 5) === 0;
      // Stone window surround & pointed arch top
      ctx.fillStyle = pal.woodDark;
      ctx.beginPath();
      ctx.moveTo(wx - 2, wy + 18);
      ctx.lineTo(wx - 2, wy + 4);
      ctx.lineTo(wx + 6, wy - 2);
      ctx.lineTo(wx + 14, wy + 4);
      ctx.lineTo(wx + 14, wy + 18);
      ctx.closePath();
      ctx.fill();

      // Glass pane
      ctx.fillStyle = lit ? '#d97706' : '#1b2638';
      ctx.beginPath();
      ctx.moveTo(wx, wy + 16);
      ctx.lineTo(wx, wy + 5);
      ctx.lineTo(wx + 6, wy);
      ctx.lineTo(wx + 12, wy + 5);
      ctx.lineTo(wx + 12, wy + 16);
      ctx.closePath();
      ctx.fill();

      if (lit) {
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(wx + 2, wy + 5, 4, 7);
      }

      // Cross muntin & sill
      ctx.fillStyle = pal.woodLight;
      ctx.fillRect(wx + 5, wy + 1, 2, 15);
      ctx.fillRect(wx, wy + 8, 12, 2);
      ctx.fillStyle = pal.wallStone;
      ctx.fillRect(wx - 3, wy + 17, 18, 3);
    }
  }

  // Tattered Survey Corps banner fluttering on wide facades
  if (w >= 96 && h >= 120) {
    const bx = x + 12;
    const by = y + 14;
    const sway = Math.round(Math.sin(time * 3.4 + x * 0.05) * 1.5);
    ctx.fillStyle = '#475569';
    ctx.fillRect(bx - 1, by, 14, 2);
    ctx.fillStyle = '#1e3627';
    ctx.beginPath();
    ctx.moveTo(bx, by + 2);
    ctx.lineTo(bx + 11, by + 2);
    ctx.lineTo(bx + 11 + sway, by + 24);
    ctx.lineTo(bx + 6 + sway, by + 19);
    ctx.lineTo(bx + sway, by + 26);
    ctx.closePath();
    ctx.fill();
    // Tiny white/blue wing crest on banner
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(bx + 3, by + 7, 2, 4);
    ctx.fillRect(bx + 6, by + 7, 2, 4);
    ctx.fillStyle = '#3b82f6';
    ctx.fillRect(bx + 4, by + 9, 3, 3);
  }
}

function drawRoofPlatform(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  pal: BiomePalette,
  time: number
): void {
  const roofH = Math.max(8, h);

  // Market awning / balcony style for short awnings (w <= 56)
  if (w <= 56) {
    ctx.fillStyle = '#0b0d12';
    ctx.beginPath();
    ctx.moveTo(x - 1, y + roofH);
    ctx.lineTo(x + 4, y - 1);
    ctx.lineTo(x + w - 4, y - 1);
    ctx.lineTo(x + w + 1, y + roofH);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = pal.roofColor;
    ctx.beginPath();
    ctx.moveTo(x + 1, y + roofH - 1);
    ctx.lineTo(x + 5, y);
    ctx.lineTo(x + w - 5, y);
    ctx.lineTo(x + w - 1, y + roofH - 1);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = pal.roofHighlight;
    ctx.fillRect(x + 5, y, Math.max(2, w - 10), 2);
    ctx.fillStyle = pal.woodDark;
    ctx.fillRect(x + 2, y + roofH - 2, w - 4, 2);
    return;
  }

  // Wide Gothic Pitched Mansard Roof + Central Triangular Gable Peak
  const gableW = Math.min(Math.floor(w * 0.44), 56);
  const gableH = Math.min(24, Math.max(10, Math.round(w * 0.14)));
  const gx = Math.round(x + w / 2);

  // Chimney + curling smoke on wide roofs
  if (w >= 96) {
    const chimX = x + Math.floor(w * 0.22);
    ctx.fillStyle = '#0b0d12';
    ctx.fillRect(chimX - 1, y - 15, 11, 16);
    ctx.fillStyle = pal.wallShadow;
    ctx.fillRect(chimX, y - 14, 9, 15);
    ctx.fillStyle = pal.wallStone;
    ctx.fillRect(chimX - 1, y - 15, 11, 3);
    // Smoke wisp
    ctx.save();
    for (let s = 0; s < 3; s++) {
      const sy = y - 20 - ((Math.round(time * 12 + s * 7)) % 18);
      const sx = chimX + 4 + Math.round(Math.sin(time * 2 + s) * 3);
      ctx.globalAlpha = 0.28 - s * 0.06;
      drawPixelDisc(ctx, sx, sy, 3 + s, '#e2e8f0');
    }
    ctx.restore();
  }

  // Central gothic dormer gable behind walkable ridge
  ctx.fillStyle = '#0b0d12';
  ctx.beginPath();
  ctx.moveTo(gx - Math.floor(gableW / 2) - 2, y + 2);
  ctx.lineTo(gx, y - gableH - 2);
  ctx.lineTo(gx + Math.floor(gableW / 2) + 2, y + 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = pal.roofColor;
  ctx.beginPath();
  ctx.moveTo(gx - Math.floor(gableW / 2), y + 2);
  ctx.lineTo(gx, y - gableH);
  ctx.lineTo(gx + Math.floor(gableW / 2), y + 2);
  ctx.closePath();
  ctx.fill();

  // Gable light slope & circular attic dormer window
  ctx.fillStyle = pal.roofHighlight;
  ctx.beginPath();
  ctx.moveTo(gx - Math.floor(gableW / 2) + 2, y + 1);
  ctx.lineTo(gx, y - gableH + 1);
  ctx.lineTo(gx, y + 1);
  ctx.closePath();
  ctx.fill();

  if (gableW >= 32) {
    drawPixelDisc(ctx, gx, y - Math.floor(gableH * 0.42), 5, pal.woodDark);
    drawPixelDisc(ctx, gx, y - Math.floor(gableH * 0.42), 3, '#f59e0b');
  }

  // Trapezoidal pitched roof skirt covering [x, x + w] with bright landing ridge right at `y`
  ctx.fillStyle = '#0b0d12';
  ctx.beginPath();
  ctx.moveTo(x - 3, y + roofH + 2);
  ctx.lineTo(x + 4, y - 1);
  ctx.lineTo(x + w - 4, y - 1);
  ctx.lineTo(x + w + 3, y + roofH + 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = pal.roofColor;
  ctx.beginPath();
  ctx.moveTo(x - 1, y + roofH);
  ctx.lineTo(x + 5, y);
  ctx.lineTo(x + w - 5, y);
  ctx.lineTo(x + w + 1, y + roofH);
  ctx.closePath();
  ctx.fill();

  // Bright walkable terracotta crest ridge along `y`
  ctx.fillStyle = pal.roofHighlight;
  ctx.fillRect(x + 5, y, Math.max(2, w - 10), 3);
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(x + 7, y, Math.max(2, w - 14), 1);

  // Scalloped staggered roof tiles
  for (let ty = y + 4; ty < y + roofH - 2; ty += 4) {
    const offset = ((ty - y) % 8 === 4) ? 0 : 4;
    ctx.fillStyle = pal.roofHighlight;
    for (let tx = x + 4 + offset; tx < x + w - 6; tx += 9) {
      ctx.fillRect(tx, ty, 4, 1);
    }
    ctx.fillStyle = '#3b1d17';
    for (let tx = x + 8 + offset; tx < x + w - 4; tx += 9) {
      ctx.fillRect(tx, ty + 1, 3, 2);
    }
  }

  // Carved timber eaves & support corbels
  ctx.fillStyle = pal.woodDark;
  ctx.fillRect(x - 1, y + roofH, w + 2, 3);
  for (let cx = x + 8; cx < x + w - 10; cx += 24) {
    ctx.fillStyle = pal.woodDark;
    ctx.fillRect(cx, y + roofH + 3, 4, 4);
  }
}

function drawTreePlatform(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  pal: BiomePalette,
  time: number
): void {
  // Subtle recessed atmospheric pass-through trunk silhouette
  ctx.fillStyle = pal.woodDark;
  ctx.fillRect(x, y, w, h);

  // Organic flared root buttresses at bottom
  const flareH = Math.min(48, Math.floor(h * 0.12));
  ctx.fillStyle = pal.woodDark;
  ctx.beginPath();
  ctx.moveTo(x, y + h - flareH);
  ctx.lineTo(x - 12, y + h);
  ctx.lineTo(x + w + 12, y + h);
  ctx.lineTo(x + w, y + h - flareH);
  ctx.closePath();
  ctx.fill();

  // Inner bark column & multi-tone grooved vertical ridges
  ctx.fillStyle = pal.woodLight;
  ctx.fillRect(x + 5, y, Math.max(2, w - 14), h);
  ctx.fillStyle = '#6f513d';
  ctx.fillRect(x + 8, y, Math.max(2, Math.floor(w * 0.25)), h);

  for (let bx = x + 7; bx < x + w - 6; bx += 9) {
    ctx.fillStyle = '#241811';
    ctx.fillRect(bx, y, 2, h);
    for (let by = y + ((bx * 11) % 31); by < y + h - 8; by += 36) {
      ctx.fillStyle = '#1b120d';
      ctx.fillRect(bx - 1, by, 4, 5);
      ctx.fillStyle = pal.foliageDark;
      ctx.fillRect(bx + 1, by + 6, 3, 6);
    }
  }

  // Hanging moss & swaying forest vines along trunk flanks
  ctx.fillStyle = pal.foliageDark;
  ctx.fillRect(x + 1, y + 12, 3, Math.max(0, h - 24));
  ctx.fillRect(x + w - 4, y + 18, 3, Math.max(0, h - 30));
  const sway = Math.round(Math.sin(time * 2.1 + x * 0.03) * 2);
  ctx.fillStyle = pal.foliageLight;
  for (let vy = y + 40; vy < y + h - 60; vy += 95) {
    ctx.fillRect(x - 2 + sway, vy, 2, 18);
    ctx.fillRect(x + w + sway, vy + 24, 2, 16);
  }

  // Atmospheric recess wash so foreground soldiers/Titans remain crisp
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#0f1f1a';
  ctx.fillRect(x, y, w, h);
  ctx.restore();

  ctx.fillStyle = '#0b0d12';
  ctx.fillRect(x, y, 1, h);
  ctx.fillRect(x + w - 1, y, 1, h);
}

function drawBranchPlatform(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  pal: BiomePalette
): void {
  const bh = Math.max(8, h);

  // Tapered curved wood bough
  ctx.fillStyle = '#0b0d12';
  ctx.beginPath();
  ctx.moveTo(x - 1, y + 2);
  ctx.lineTo(x + w + 1, y + 2);
  ctx.lineTo(x + w - 4, y + bh + 2);
  ctx.lineTo(x + 4, y + bh + 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = pal.woodDark;
  ctx.beginPath();
  ctx.moveTo(x, y + 3);
  ctx.lineTo(x + w, y + 3);
  ctx.lineTo(x + w - 5, y + bh);
  ctx.lineTo(x + 5, y + bh);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = pal.woodLight;
  ctx.fillRect(x + 4, y + 4, Math.max(2, w - 8), Math.max(2, Math.floor(bh * 0.45)));

  // Lush multi-layered scalloped moss & foliage canopy across walkable surface
  ctx.fillStyle = pal.foliageDark;
  for (let fx = x + 4; fx < x + w - 2; fx += 12) {
    drawPixelDisc(ctx, fx, y + 3, 6, pal.foliageDark);
  }
  ctx.fillStyle = pal.foliageLight;
  ctx.fillRect(x + 2, y, Math.max(2, w - 4), 3);
  for (let fx = x + 6; fx < x + w - 4; fx += 14) {
    ctx.fillRect(fx, y - 1, 7, 2);
  }

  ctx.fillStyle = '#0b0d12';
  ctx.fillRect(x, y, w, 1);
}

function drawWallPlatform(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  pal: BiomePalette
): void {
  ctx.fillStyle = pal.wallStone;
  ctx.fillRect(x, y, w, h);

  const rowH = 14;
  const blockW = 24;
  for (let row = 0; row * rowH < h; row++) {
    const sy = y + row * rowH;
    const rh = Math.min(rowH, y + h - sy);
    ctx.fillStyle = pal.wallShadow;
    ctx.fillRect(x, sy, w, 1);

    const offset = (row % 2) * 12;
    for (let bx = x + offset; bx < x + w; bx += blockW) {
      ctx.fillStyle = pal.wallShadow;
      ctx.fillRect(bx, sy, 1, rh);
      if (bx + 4 < x + w && rh > 4) {
        ctx.fillStyle = pal.groundAccent;
        ctx.fillRect(bx + 2, sy + 2, Math.min(8, x + w - bx - 3), 2);
      }
    }
  }

  // Parapet stone cap + battlements
  ctx.fillStyle = pal.groundAccent;
  ctx.fillRect(x + 1, y + 1, Math.max(1, w - 2), 3);

  if (w >= 28) {
    ctx.fillStyle = pal.wallShadow;
    for (let cx = x + 6; cx < x + w - 8; cx += 18) {
      ctx.fillRect(cx, y + 4, 8, 4);
    }
  }

  // Iron grapple rings mounted along wall edge
  if (w >= 48 && h >= 28) {
    ctx.fillStyle = '#334155';
    ctx.fillRect(x + 8, y + 12, 4, 4);
    ctx.fillRect(x + w - 12, y + 12, 4, 4);
  }

  ctx.fillStyle = '#0b0d12';
  ctx.fillRect(x, y, w, 1);
  ctx.fillRect(x, y, 1, h);
  ctx.fillRect(x + w - 1, y, 1, h);
}

function drawGroundPlatform(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  viewH: number,
  pal: BiomePalette
): void {
  const fillH = Math.max(h, Math.ceil(viewH - y) + 16);
  ctx.fillStyle = pal.groundFill;
  ctx.fillRect(x, y, w, fillH);

  // Top cobblestone street crust + curb highlight
  ctx.fillStyle = pal.groundTop;
  ctx.fillRect(x, y, w, Math.min(8, fillH));
  ctx.fillStyle = pal.groundAccent;
  ctx.fillRect(x, y + 1, w, 2);

  // Rounded individual medieval cobblestones
  for (let gx = x; gx < x + w; gx += 14) {
    const stoneW = Math.min(11, x + w - gx);
    ctx.fillStyle = pal.groundAccent;
    ctx.fillRect(gx + 1, y + 2, Math.max(1, stoneW - 2), 3);
    ctx.fillStyle = '#1b1815';
    ctx.fillRect(gx, y + 6, 1, Math.min(12, Math.max(0, fillH - 6)));
  }

  for (let gy = y + 12; gy < y + fillH; gy += 12) {
    const offset = ((gy - y) % 24 === 0) ? 0 : 7;
    ctx.fillStyle = '#26201b';
    ctx.fillRect(x, gy, w, 1);
    for (let gx = x + offset; gx < x + w; gx += 16) {
      ctx.fillRect(gx, gy, 1, Math.min(12, y + fillH - gy));
    }
  }

  ctx.fillStyle = '#0b0d12';
  ctx.fillRect(x, y, w, 1);
}

/**
 * Renders every visible platform in world space with Hi-Bit gothic architecture & zoom-safe culling.
 */
export function drawPlatforms(
  ctx: CanvasRenderingContext2D,
  platforms: SolidPlatform[],
  biome: BiomeId,
  camera: CameraState,
  time: number
): void {
  ctx.imageSmoothingEnabled = false;
  const pal = PALETTES[biome];
  const { viewW, viewH, camX, camY } = getZoomViewport(camera);

  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];
    const sx = Math.round(p.x - camX);
    const sy = Math.round(p.y - camY);
    const sw = Math.round(p.w);
    const sh = Math.round(p.h);

    if (
      sx + sw < -32 ||
      sx > viewW + 32 ||
      sy + sh < -40 ||
      sy > viewH + 32
    ) {
      continue;
    }

    switch (p.kind) {
      case 'building':
        drawBuildingPlatform(ctx, sx, sy, sw, sh, pal, p, time);
        break;
      case 'roof':
        drawRoofPlatform(ctx, sx, sy, sw, sh, pal, time);
        break;
      case 'tree':
        drawTreePlatform(ctx, sx, sy, sw, sh, pal, time);
        break;
      case 'branch':
        drawBranchPlatform(ctx, sx, sy, sw, sh, pal);
        break;
      case 'wall':
        drawWallPlatform(ctx, sx, sy, sw, sh, pal);
        break;
      case 'ground':
      default:
        drawGroundPlatform(ctx, sx, sy, sw, sh, viewH, pal);
        break;
    }
  }
}

/**
 * Renders the animated 800x450 Hi-Bit Title Screen scene:
 * Twilight Shiganshina storm sky, Wall Maria breach at cx=640 with towering Colossal Titan,
 * and a Survey Corps scout perched on the left gothic steeple (sx=148) with billowing 9-node cloak.
 */
export function drawTitleBackdrop(ctx: CanvasRenderingContext2D, time: number): void {
  ctx.imageSmoothingEnabled = false;

  // 1. Panoramic twilight storm sky (800x450)
  drawDitheredSky(ctx, '#0a0d19', '#25152c', '#8e362f', NATIVE_WIDTH, NATIVE_HEIGHT, 278);

  // Subtle stars in upper twilight
  ctx.save();
  ctx.fillStyle = '#e2e8f0';
  const stars = [
    [48, 22], [112, 44], [198, 18], [286, 36], [364, 16], [442, 32],
    [526, 20], [608, 42], [712, 24], [768, 52],
  ];
  for (let i = 0; i < stars.length; i++) {
    ctx.globalAlpha = (Math.floor(time * 2.2 + i) % 5) === 0 ? 0.35 : 0.85;
    ctx.fillRect(stars[i][0], stars[i][1], 2, 2);
  }
  ctx.restore();

  // Occasional storm lightning behind clouds
  const flashWave = Math.sin(time * 3.7) * Math.sin(time * 7.3);
  if (flashWave > 0.91) {
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(0, 0, NATIVE_WIDTH, 280);
    ctx.restore();
  }

  // Drifting volumetric storm clouds
  for (let i = 0; i < 8; i++) {
    const cx =
      ((i * 140 + Math.round(time * (7 + (i % 3) * 2))) % (NATIVE_WIDTH + 180)) - 90;
    const cy = 32 + (i % 3) * 28;
    drawVolumetricCloud(
      ctx,
      cx,
      cy,
      86 + (i % 3) * 24,
      18,
      '#151020',
      '#22182e',
      '#8b3a34'
    );
  }

  // 2. Terrifying Hi-Bit Colossal Titan peering over Wall Maria breach on the right (cx = 640)
  const breath = Math.round(Math.sin(time * 1.4) * 3);
  const cx = 640;
  const headY = 102 + breath;

  // Billowing steam aura behind Colossal shoulders
  ctx.save();
  for (let i = 0; i < 18; i++) {
    const phase = (time * 0.42 + i * 0.17) % 1;
    const sx = cx - 140 + i * 16 + Math.round(Math.sin(time * 2 + i) * 7);
    const sy = Math.round(272 - phase * 164);
    ctx.globalAlpha = (1 - phase) * 0.42;
    drawPixelDisc(ctx, sx, sy, 8 + phase * 12, i % 3 === 0 ? '#fed7aa' : '#f8fafc');
  }
  ctx.restore();

  // Giant organic shoulders & trapezius rising behind Wall Maria
  ctx.fillStyle = '#0b0d12';
  ctx.beginPath();
  ctx.moveTo(cx - 144, 304);
  ctx.lineTo(cx - 134, 212 + breath);
  ctx.lineTo(cx - 56, 178 + breath);
  ctx.lineTo(cx + 56, 178 + breath);
  ctx.lineTo(cx + 134, 212 + breath);
  ctx.lineTo(cx + 144, 304);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#7f1d1d';
  ctx.beginPath();
  ctx.moveTo(cx - 138, 304);
  ctx.lineTo(cx - 128, 216 + breath);
  ctx.lineTo(cx - 54, 182 + breath);
  ctx.lineTo(cx + 54, 182 + breath);
  ctx.lineTo(cx + 128, 216 + breath);
  ctx.lineTo(cx + 138, 304);
  ctx.closePath();
  ctx.fill();

  // Striated crimson pectoral/deltoid muscle masses & ivory collarbones
  ctx.fillStyle = '#b91c1c';
  drawPixelDisc(ctx, cx - 76, 232 + breath, 36, '#b91c1c');
  drawPixelDisc(ctx, cx + 76, 232 + breath, 36, '#b91c1c');
  drawPixelDisc(ctx, cx, 236 + breath, 44, '#991b1b');
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(cx - 98, 216 + breath, 52, 16);
  ctx.fillRect(cx + 46, 216 + breath, 52, 16);
  ctx.fillStyle = '#e7e5e4';
  ctx.fillRect(cx - 88, 198 + breath, 56, 5);
  ctx.fillRect(cx + 32, 198 + breath, 56, 5);
  ctx.fillRect(cx - 10, 200 + breath, 20, 74);
  for (let r = 0; r < 4; r++) {
    ctx.fillRect(cx - 64, 224 + r * 14 + breath, 44, 4);
    ctx.fillRect(cx + 20, 224 + r * 14 + breath, 44, 4);
  }

  // Sculpted Colossal skull cranium & jaw
  ctx.fillStyle = '#0b0d12';
  ctx.beginPath();
  ctx.moveTo(cx - 42, headY + 14);
  ctx.lineTo(cx - 32, headY - 4);
  ctx.lineTo(cx + 32, headY - 4);
  ctx.lineTo(cx + 42, headY + 14);
  ctx.lineTo(cx + 34, headY + 86);
  ctx.lineTo(cx - 34, headY + 86);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#991b1b';
  ctx.beginPath();
  ctx.moveTo(cx - 38, headY + 15);
  ctx.lineTo(cx - 28, headY);
  ctx.lineTo(cx + 28, headY);
  ctx.lineTo(cx + 38, headY + 15);
  ctx.lineTo(cx + 30, headY + 82);
  ctx.lineTo(cx - 30, headY + 82);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#dc2626';
  ctx.fillRect(cx - 28, headY + 4, 56, 26);
  ctx.fillStyle = '#fca5a5';
  ctx.fillRect(cx - 22, headY + 6, 44, 3);
  ctx.fillRect(cx - 26, headY + 16, 52, 2);

  // Deep sunken sockets & fiery glowing eyes
  ctx.fillStyle = '#1c0909';
  ctx.fillRect(cx - 26, headY + 30, 18, 12);
  ctx.fillRect(cx + 8, headY + 30, 18, 12);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(cx - 22, headY + 33, 12, 6);
  ctx.fillRect(cx + 10, headY + 33, 12, 6);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(cx - 19, headY + 34, 7, 3);
  ctx.fillRect(cx + 12, headY + 34, 7, 3);

  // Exposed lipless jaw + teeth
  ctx.fillStyle = '#450a0a';
  ctx.fillRect(cx - 22, headY + 52, 44, 24);
  ctx.fillStyle = '#f5f5f4';
  for (let t = -18; t <= 16; t += 5) {
    ctx.fillRect(cx + t, headY + 53, 3, 7);
    ctx.fillRect(cx + t, headY + 66, 3, 7);
  }

  // 3. Wall Maria battlement & shattered breach under the Colossal Titan (cx=640)
  ctx.fillStyle = '#16111e';
  ctx.fillRect(0, 276, NATIVE_WIDTH, 118);
  for (let wx = 0; wx < NATIVE_WIDTH; wx += 32) {
    if (wx > 568 && wx < 704) {
      ctx.fillStyle = '#16111e';
      ctx.fillRect(wx, 288, 14, 10);
    } else {
      ctx.fillStyle = '#16111e';
      ctx.fillRect(wx, 260, 20, 18);
      ctx.fillStyle = '#2d2338';
      ctx.fillRect(wx + 2, 262, 16, 3);
    }
  }
  // Fiery breach rim glow
  ctx.fillStyle = '#b45309';
  ctx.fillRect(566, 290, 146, 3);
  ctx.fillStyle = '#fb923c';
  ctx.fillRect(584, 291, 110, 1);

  // 4. Panoramic twilight Shiganshina rooftops foreground
  ctx.fillStyle = '#0d1018';
  // Left gothic steeple & sloped roof beneath sx=148
  ctx.beginPath();
  ctx.moveTo(0, 450);
  ctx.lineTo(0, 354);
  ctx.lineTo(74, 344);
  ctx.lineTo(148, 306);
  ctx.lineTo(224, 344);
  ctx.lineTo(278, 362);
  ctx.lineTo(278, 450);
  ctx.closePath();
  ctx.fill();

  // Warm rim highlight along left steeple slope
  ctx.fillStyle = '#242c40';
  ctx.beginPath();
  ctx.moveTo(74, 344);
  ctx.lineTo(148, 306);
  ctx.lineTo(148, 310);
  ctx.lineTo(76, 347);
  ctx.closePath();
  ctx.fill();

  // Mid-right rooftops silhouette (leaving center clear)
  ctx.fillStyle = '#0c0f17';
  ctx.beginPath();
  ctx.moveTo(520, 450);
  ctx.lineTo(520, 366);
  ctx.lineTo(596, 336);
  ctx.lineTo(680, 364);
  ctx.lineTo(748, 338);
  ctx.lineTo(800, 360);
  ctx.lineTo(800, 450);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#080a10';
  ctx.fillRect(0, 386, NATIVE_WIDTH, 64);

  // 5. Survey Corps scout perched heroically on the left gothic steeple (sx = 148, sy = 306)
  const sx = 148;
  const sy = 306;

  // Billowing 9-node Survey Corps green cloak streaming left in the wind
  const cloakPts: Array<{ x: number; y: number; r: number }> = [];
  for (let i = 0; i < 9; i++) {
    const wave = Math.sin(time * 5.6 - i * 0.72) * (1.2 + i * 0.75);
    cloakPts.push({
      x: Math.round(sx - 3 - i * 6.5),
      y: Math.round(sy - 21 + i * 1.4 + wave),
      r: Math.max(2, Math.round(7 - i * 0.55)),
    });
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < cloakPts.length - 1; i++) {
      const a = cloakPts[i];
      const b = cloakPts[i + 1];
      const pad = pass === 0 ? 1.5 : 0;
      ctx.fillStyle = pass === 0 ? '#0b0d12' : i >= 5 ? '#1a3022' : '#2c4c38';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - a.r - pad);
      ctx.lineTo(b.x, b.y - b.r - pad);
      ctx.lineTo(b.x, b.y + b.r + pad);
      ctx.lineTo(a.x, a.y + a.r + pad);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.fillStyle = '#4a7a5c';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(cloakPts[i].x - 3, cloakPts[i].y - cloakPts[i].r + 1, 6, 2);
  }

  // Scout silhouette (legs, ODM scabbards, jacket, hair, dual gleaming blades)
  ctx.fillStyle = '#0b0d12';
  ctx.fillRect(sx - 6, sy - 27, 13, 27);
  // Boots & leather trousers
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(sx - 4, sy - 11, 3, 6);
  ctx.fillRect(sx + 1, sy - 11, 3, 6);
  ctx.fillStyle = '#3b2417';
  ctx.fillRect(sx - 4, sy - 5, 4, 5);
  ctx.fillRect(sx + 1, sy - 5, 4, 5);
  // Cropped brown jacket + ODM hip gear
  ctx.fillStyle = '#784f32';
  ctx.fillRect(sx - 4, sy - 19, 8, 8);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(sx - 6, sy - 14, 4, 5);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(sx - 6, sy - 14, 2, 2);
  // Head & sculpted undercut hair
  ctx.fillStyle = '#e5c1a1';
  ctx.fillRect(sx - 3, sy - 26, 7, 6);
  ctx.fillStyle = '#171922';
  ctx.fillRect(sx - 4, sy - 28, 9, 4);
  // Twin steel blades held angled back
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(sx + 5, sy - 16, 12, 2);
  ctx.fillRect(sx + 8, sy - 14, 10, 1);
  ctx.fillRect(sx - 13, sy - 12, 9, 2);

  // 6. Foreground drifting embers across 800x450
  ctx.save();
  for (let i = 0; i < 28; i++) {
    const ex =
      (((i * 73 + Math.round(time * (20 + (i % 4) * 6))) % NATIVE_WIDTH) + NATIVE_WIDTH) %
      NATIVE_WIDTH;
    const ey =
      NATIVE_HEIGHT - ((Math.round(time * (22 + (i % 3) * 9) + i * 41)) % NATIVE_HEIGHT);
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = i % 2 === 0 ? '#fb923c' : '#fde047';
    ctx.fillRect(ex, ey, i % 4 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1);
  }
  ctx.restore();
}
