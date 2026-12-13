import { CHARACTERS, PHYSICS } from '../config';
import { drawPixelText, measurePixelText } from '../art/pixelFont';
import {
  JOYSTICK_HOME,
  JOYSTICK_RADIUS,
  TOUCH_CIRCLES,
  type TouchButtonId,
  type TouchHudState,
} from '../engine/input';
import {
  NATIVE_HEIGHT,
  NATIVE_WIDTH,
  type GrappleTargetHint,
  type HudSnapshot,
  type KeyLayout,
  type TitanState,
  type Vec2,
} from '../types';

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

export function formatTime(sec: number): string {
  const safe = Number.isFinite(sec) ? Math.max(0, Math.floor(sec)) : 0;
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  const mm = mins < 10 ? `0${mins}` : `${mins}`;
  const ss = rem < 10 ? `0${rem}` : `${rem}`;
  return `${mm}:${ss}`;
}

export function drawPixelPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  bg = 'rgba(11, 13, 18, 0.85)',
  border = '#334155',
  trim = '#64748b'
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);

  ctx.fillStyle = bg;
  ctx.fillRect(rx, ry, rw, rh);

  // Outer 1px border
  ctx.fillStyle = border;
  ctx.fillRect(rx, ry, rw, 1);
  ctx.fillRect(rx, ry + rh - 1, rw, 1);
  ctx.fillRect(rx, ry, 1, rh);
  ctx.fillRect(rx + rw - 1, ry, 1, rh);

  // Corner pixel rivets
  ctx.fillStyle = trim;
  ctx.fillRect(rx + 1, ry + 1, 2, 1);
  ctx.fillRect(rx + 1, ry + 1, 1, 2);
  ctx.fillRect(rx + rw - 3, ry + 1, 2, 1);
  ctx.fillRect(rx + rw - 2, ry + 1, 1, 2);
  ctx.fillRect(rx + 1, ry + rh - 2, 2, 1);
  ctx.fillRect(rx + 1, ry + rh - 3, 1, 2);
  ctx.fillRect(rx + rw - 3, ry + rh - 2, 2, 1);
  ctx.fillRect(rx + rw - 2, ry + rh - 3, 1, 2);
}

function drawBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  trackColor: string,
  fillColor: string,
  highlightColor: string,
  borderColor = '#1e293b'
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const r = clamp(ratio, 0, 1);

  ctx.fillStyle = borderColor;
  ctx.fillRect(rx - 1, ry - 1, rw + 2, rh + 2);
  ctx.fillStyle = trackColor;
  ctx.fillRect(rx, ry, rw, rh);

  const fillW = Math.round(rw * r);
  if (fillW > 0) {
    ctx.fillStyle = fillColor;
    ctx.fillRect(rx, ry, fillW, rh);
    if (rh >= 3) {
      ctx.fillStyle = highlightColor;
      ctx.fillRect(rx, ry, fillW, 1);
    }
  }
}

export function wrapPixelText(
  text: string,
  maxWidth: number,
  scale = 1
): string[] {
  const words = text.trim().split(/\s+/);
  if (words.length === 0 || (words.length === 1 && words[0] === '')) {
    return [];
  }
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (measurePixelText(candidate, scale) <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function getShortCharacterLabel(id: HudSnapshot['player']['id']): string {
  switch (id) {
    case 'levi':
      return 'LIVAÏ';
    case 'mikasa':
      return 'MIKASA';
    case 'eren':
      return 'EREN';
  }
}

function drawBladeIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  active: boolean
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  ctx.fillStyle = active ? '#94a3b8' : '#334155';
  ctx.fillRect(rx, ry + 5, 2, 2);
  ctx.fillStyle = active ? '#cbd5e1' : '#475569';
  ctx.fillRect(rx + 1, ry + 4, 2, 2);
  ctx.fillRect(rx + 2, ry + 3, 2, 2);
  ctx.fillRect(rx + 3, ry + 2, 2, 2);
  ctx.fillStyle = active ? '#f8fafc' : '#64748b';
  ctx.fillRect(rx + 4, ry + 1, 2, 2);
  ctx.fillRect(rx + 5, ry, 2, 2);
}

function drawThunderSpearIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  loaded: boolean
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  ctx.fillStyle = loaded ? '#fbbf24' : '#334155';
  ctx.fillRect(rx + 6, ry, 3, 2);
  ctx.fillStyle = loaded ? '#38bdf8' : '#475569';
  ctx.fillRect(rx + 2, ry + 1, 5, 3);
  ctx.fillStyle = loaded ? '#ef4444' : '#334155';
  ctx.fillRect(rx, ry + 2, 3, 2);
  if (loaded) {
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(rx + 7, ry, 1, 1);
  }
}

function drawWarningTriangleIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  ctx.fillStyle = color;
  ctx.fillRect(rx + 4, ry, 2, 2);
  ctx.fillRect(rx + 3, ry + 2, 4, 2);
  ctx.fillRect(rx + 2, ry + 4, 6, 2);
  ctx.fillRect(rx + 1, ry + 6, 8, 2);
  ctx.fillRect(rx, ry + 8, 10, 2);
  ctx.fillStyle = '#0b0d12';
  ctx.fillRect(rx + 4, ry + 3, 2, 3);
  ctx.fillRect(rx + 4, ry + 7, 2, 2);
}

function drawBossBar(
  ctx: CanvasRenderingContext2D,
  boss: TitanState,
  y: number,
  time: number
): void {
  const w = 420;
  const x = Math.round((NATIVE_WIDTH - w) / 2);
  const hasArmor = boss.maxArmorHp > 0;
  const h = hasArmor ? 42 : 32;

  drawPixelPanel(ctx, x, y, w, h, 'rgba(14, 10, 14, 0.92)', '#7f1d1d', '#fbbf24');

  const name = boss.name.toUpperCase();
  drawPixelText(ctx, name, x + 10, y + 6, '#f8fafc', 1, 'left', '#0b0d12');

  let tagText: string | null = null;
  let tagBg = '#1e293b';
  let tagFg = '#f8fafc';
  if (boss.kind === 'female_titan' && boss.crystalActive) {
    tagText = 'GARDE CRISTAL';
    tagBg = '#0284c7';
    tagFg = '#e0f2fe';
  } else if (boss.steamActive) {
    tagText = 'VAPEUR';
    tagBg = Math.sin(time * 12) > 0 ? '#ea580c' : '#dc2626';
    tagFg = '#fff7ed';
  } else if (boss.aiState === 'blind') {
    tagText = 'AVEUGLÉ';
    tagBg = '#ca8a04';
    tagFg = '#fef9c3';
  } else if (boss.aiState === 'kneel') {
    tagText = 'À GENOUX';
    tagBg = '#059669';
    tagFg = '#d1fae5';
  } else if (boss.kind === 'armored_titan' && boss.armorHp <= 0) {
    tagText = 'ARMURE BRISÉE';
    tagBg = '#b91c1c';
    tagFg = '#fee2e2';
  }

  if (tagText) {
    const tagW = measurePixelText(tagText, 1) + 10;
    const tagX = x + w - tagW - 8;
    ctx.fillStyle = tagBg;
    ctx.fillRect(tagX, y + 4, tagW, 11);
    drawPixelText(ctx, tagText, tagX + 5, y + 6, tagFg, 1, 'left');
  } else {
    const hpLabel = `${Math.max(0, Math.ceil(boss.hp))}/${Math.ceil(boss.maxHp)}`;
    drawPixelText(ctx, hpLabel, x + w - 10, y + 6, '#fca5a5', 1, 'right');
  }

  const hpRatio = boss.hp / Math.max(1, boss.maxHp);
  const hurtFlash = boss.hurtTimer > 0 && Math.sin(time * 40) > 0;
  drawBar(
    ctx,
    x + 10,
    y + 18,
    w - 20,
    8,
    hpRatio,
    '#240b10',
    hurtFlash ? '#ffffff' : '#dc2626',
    hurtFlash ? '#ffffff' : '#f87171',
    '#450a0a'
  );

  // Quarter ticks on Boss HP bar
  ctx.fillStyle = 'rgba(11, 13, 18, 0.55)';
  for (let q = 1; q <= 3; q++) {
    ctx.fillRect(x + 10 + Math.round(((w - 20) * q) / 4), y + 18, 1, 8);
  }

  if (hasArmor) {
    const armorRatio = boss.armorHp / Math.max(1, boss.maxArmorHp);
    drawBar(
      ctx,
      x + 10,
      y + 30,
      w - 20,
      5,
      armorRatio,
      '#1c1610',
      '#d97706',
      '#fcd34d',
      '#451a03'
    );
  }
}

function drawOffscreenTitanIndicators(
  ctx: CanvasRenderingContext2D,
  snapshot: HudSnapshot,
  time: number
): void {
  const { player, titans } = snapshot;
  const playerCx = player.x + player.w * 0.5;
  const playerCy = player.y + player.h * 0.5;
  const estHalfW = NATIVE_WIDTH * 0.52;
  const estCamLeft = Math.max(0, playerCx - estHalfW);
  const estCamRight = estCamLeft + estHalfW * 2;

  let leftStack = 0;
  let rightStack = 0;

  for (const titan of titans) {
    if (titan.aiState === 'dying' || titan.aiState === 'dead') continue;
    const tCx = titan.x + titan.width * 0.5;
    const tCy = titan.y + titan.height * 0.5;

    const isLeft = tCx < estCamLeft - 12;
    const isRight = tCx > estCamRight + 12;
    if (!isLeft && !isRight) continue;

    const dy = tCy - playerCy;
    const baseY = clamp(Math.round(225 + dy * 0.35), 116, 368);
    const offset = isLeft ? (leftStack++ % 3) * 18 : (rightStack++ % 3) * 18;
    const iy = clamp(
      baseY + (offset === 18 ? -16 : offset === 36 ? 16 : 0),
      114,
      370
    );

    const pulse = Math.sin(time * 8 + titan.id) > 0;
    const aggressive = titan.aiState === 'windup' || titan.aiState === 'attack';
    const color = titan.isBoss
      ? pulse
        ? '#fbbf24'
        : '#f59e0b'
      : aggressive
        ? '#f97316'
        : '#ef4444';

    if (isLeft) {
      const ix = 10;
      ctx.fillStyle = '#0b0d12';
      ctx.fillRect(ix - 1, iy - 6, 13, 13);
      ctx.fillStyle = color;
      ctx.fillRect(ix + 1, iy, 2, 1);
      ctx.fillRect(ix + 2, iy - 1, 2, 3);
      ctx.fillRect(ix + 4, iy - 3, 2, 7);
      ctx.fillRect(ix + 6, iy - 5, 2, 2);
      ctx.fillRect(ix + 6, iy + 3, 2, 2);
      ctx.fillRect(ix + 8, iy - 5, 2, 1);
      ctx.fillRect(ix + 8, iy + 4, 2, 1);
      if (titan.isBoss) {
        drawPixelText(ctx, 'BOSS', ix + 15, iy - 3, '#fbbf24', 1, 'left', '#0b0d12');
      }
    } else {
      const ix = NATIVE_WIDTH - 22;
      ctx.fillStyle = '#0b0d12';
      ctx.fillRect(ix - 1, iy - 6, 13, 13);
      ctx.fillStyle = color;
      ctx.fillRect(ix + 8, iy, 2, 1);
      ctx.fillRect(ix + 7, iy - 1, 2, 3);
      ctx.fillRect(ix + 5, iy - 3, 2, 7);
      ctx.fillRect(ix + 3, iy - 5, 2, 2);
      ctx.fillRect(ix + 3, iy + 3, 2, 2);
      ctx.fillRect(ix + 1, iy - 5, 2, 1);
      ctx.fillRect(ix + 1, iy + 4, 2, 1);
      if (titan.isBoss) {
        drawPixelText(ctx, 'BOSS', ix - 4, iy - 3, '#fbbf24', 1, 'right', '#0b0d12');
      }
    }
  }
}

export function drawHud(
  ctx: CanvasRenderingContext2D,
  snapshot: HudSnapshot,
  keyLayout: KeyLayout,
  time: number,
  isTouchActive = false
): void {
  ctx.imageSmoothingEnabled = false;
  const { player } = snapshot;
  const charCfg = CHARACTERS[player.id];

  // 1. Top-Left Soldier Panel (x=12, y=10, w=206, h=86)
  const panelX = 12;
  const panelY = 10;
  const panelW = 206;
  const panelH = 86;
  const isTitanMode = snapshot.isAttackTitan || player.titanTimer > 0;
  drawPixelPanel(
    ctx,
    panelX,
    panelY,
    panelW,
    panelH,
    'rgba(11, 13, 18, 0.88)',
    isTitanMode ? '#059669' : '#2a3244',
    isTitanMode ? '#34d399' : charCfg.accentColor
  );

  const innerL = panelX + 8;
  const innerR = panelX + panelW - 8;

  if (isTitanMode) {
    drawPixelText(ctx, 'TITAN ASSAILLANT', innerL, panelY + 6, '#34d399', 1, 'left', '#0b0d12');
    drawPixelText(
      ctx,
      `${Math.max(0, Math.ceil(player.titanTimer))}S`,
      innerR,
      panelY + 6,
      '#a7f3d0',
      1,
      'right'
    );
  } else {
    drawPixelText(
      ctx,
      getShortCharacterLabel(player.id),
      innerL,
      panelY + 6,
      charCfg.accentColor,
      1,
      'left',
      '#0b0d12'
    );
    drawPixelText(
      ctx,
      keyLayout.toUpperCase(),
      innerR,
      panelY + 6,
      '#94a3b8',
      1,
      'right'
    );
  }

  ctx.fillStyle = 'rgba(51, 65, 85, 0.55)';
  ctx.fillRect(innerL, panelY + 15, panelW - 16, 1);

  // HP Bar
  const hpRatio = player.hp / Math.max(1, player.maxHp);
  const lowHpBlink = hpRatio <= 0.3 && Math.sin(time * 10) > 0;
  drawPixelText(ctx, 'PV', innerL, panelY + 19, '#fca5a5', 1, 'left');
  drawBar(
    ctx,
    panelX + 38,
    panelY + 20,
    130,
    6,
    hpRatio,
    '#1f0b10',
    lowHpBlink ? '#f87171' : '#dc2626',
    '#fca5a5'
  );
  drawPixelText(
    ctx,
    `${Math.max(0, Math.ceil(player.hp))}`,
    innerR,
    panelY + 19,
    '#fecaca',
    1,
    'right'
  );

  // Gas Bar
  const gasRatio = player.gas / Math.max(1, player.maxGas);
  drawPixelText(ctx, 'GAZ', innerL, panelY + 31, '#67e8f9', 1, 'left');
  drawBar(
    ctx,
    panelX + 38,
    panelY + 32,
    130,
    6,
    gasRatio,
    '#0b1b24',
    gasRatio < 0.2 ? '#f59e0b' : '#06b6d4',
    gasRatio < 0.2 ? '#fde68a' : '#a5f3fc'
  );
  drawPixelText(
    ctx,
    `${Math.max(0, Math.ceil(player.gas))}`,
    innerR,
    panelY + 31,
    '#cffafe',
    1,
    'right'
  );

  // 5-Segment Blade Durability + Reserve count
  drawPixelText(ctx, 'LAM', innerL, panelY + 43, '#cbd5e1', 1, 'left');
  const bladeRatio = clamp(
    player.bladeDurability / Math.max(1, player.maxBladeDurability),
    0,
    1
  );
  const segments = 5;
  const segW = 19;
  const segGap = 3;
  const filledFloat = bladeRatio * segments;
  const bladeColor =
    bladeRatio > 0.45 ? '#e2e8f0' : bladeRatio > 0.2 ? '#fbbf24' : '#ef4444';
  const bladeHi =
    bladeRatio > 0.45 ? '#ffffff' : bladeRatio > 0.2 ? '#fef08a' : '#fca5a5';

  for (let i = 0; i < segments; i++) {
    const sx = panelX + 38 + i * (segW + segGap);
    const sy = panelY + 44;
    const segFill = clamp(filledFloat - i, 0, 1);
    drawBar(ctx, sx, sy, segW, 6, segFill, '#141821', bladeColor, bladeHi);
  }

  drawBladeIcon(ctx, panelX + 165, panelY + 43, player.reserveBlades > 0);
  drawPixelText(
    ctx,
    `x${player.reserveBlades}`,
    innerR,
    panelY + 43,
    player.reserveBlades > 0 ? '#e2e8f0' : '#ef4444',
    1,
    'right'
  );

  // Focus Bar
  const focusRatio = player.focus / Math.max(1, player.maxFocus);
  drawPixelText(ctx, 'FOC', innerL, panelY + 55, '#c4b5fd', 1, 'left');
  drawBar(
    ctx,
    panelX + 38,
    panelY + 56,
    130,
    5,
    focusRatio,
    '#141029',
    player.focusActive ? '#a78bfa' : '#6366f1',
    '#e0e7ff',
    player.focusActive ? '#c4b5fd' : '#1e293b'
  );
  drawPixelText(
    ctx,
    `${Math.round(focusRatio * 100)}%`,
    innerR,
    panelY + 55,
    '#ddd6fe',
    1,
    'right'
  );

  // Row 5: Eren's Rage / Titan [F] OR Thunder Spears counter
  if (charCfg.hasTitanTransform) {
    if (player.titanTimer > 0) {
      drawPixelText(ctx, 'TIT', innerL, panelY + 69, '#34d399', 1, 'left');
      drawBar(
        ctx,
        panelX + 38,
        panelY + 70,
        122,
        6,
        player.titanTimer / Math.max(1, PHYSICS.titanTransformDuration),
        '#0c1f17',
        '#10b981',
        '#6ee7b7'
      );
      drawPixelText(ctx, 'ACTIF', innerR, panelY + 69, '#6ee7b7', 1, 'right');
    } else {
      const rageRatio = player.rage / Math.max(1, player.maxRage);
      const ready = player.rage >= player.maxRage;
      if (ready) {
        const pulse = Math.sin(time * 10) > 0;
        ctx.fillStyle = pulse ? '#059669' : '#b45309';
        ctx.fillRect(innerL, panelY + 67, panelW - 16, 13);
        drawPixelText(
          ctx,
          'TITAN [F] PRÊT!',
          Math.round(panelX + panelW / 2),
          panelY + 70,
          '#fef08a',
          1,
          'center',
          '#0b0d12'
        );
      } else {
        drawPixelText(ctx, 'RAG', innerL, panelY + 69, '#fbbf24', 1, 'left');
        drawBar(
          ctx,
          panelX + 38,
          panelY + 70,
          104,
          6,
          rageRatio,
          '#1f1709',
          '#10b981',
          '#6ee7b7'
        );
        drawPixelText(ctx, 'TITAN [F]', innerR, panelY + 69, '#94a3b8', 1, 'right');
      }
    }
  } else {
    drawPixelText(
      ctx,
      'LANCES',
      innerL,
      panelY + 69,
      player.thunderSpears > 0 ? '#fcd34d' : '#64748b',
      1,
      'left'
    );
    const maxIcons = Math.min(4, Math.max(player.maxThunderSpears, player.thunderSpears));
    for (let i = 0; i < maxIcons; i++) {
      drawThunderSpearIcon(
        ctx,
        panelX + 66 + i * 16,
        panelY + 70,
        i < player.thunderSpears
      );
    }
    const spearText =
      player.thunderSpears > 0 ? `${player.thunderSpears} [F]` : '0';
    drawPixelText(
      ctx,
      spearText,
      innerR,
      panelY + 69,
      player.thunderSpears > 0 ? '#7dd3fc' : '#64748b',
      1,
      'right'
    );
  }

  // Flashing RECHARGER [R] alert when blade durability <= 0
  if (player.bladeDurability <= 0 && !isTitanMode) {
    const blink = Math.sin(time * 12) > 0;
    drawPixelPanel(
      ctx,
      panelX,
      panelY + panelH + 4,
      166,
      18,
      blink ? 'rgba(127, 29, 29, 0.94)' : 'rgba(24, 12, 14, 0.92)',
      blink ? '#fbbf24' : '#ef4444',
      '#fde047'
    );
    drawPixelText(
      ctx,
      player.reserveBlades > 0 ? 'RECHARGER [R]' : 'PLUS DE LAMES!',
      panelX + 83,
      panelY + panelH + 10,
      blink ? '#fef08a' : '#fca5a5',
      1,
      'center',
      '#0b0d12'
    );
  }

  // 2. Top-Center Wave / Objective Panel (x=400 centered) + pulsing COMBO xN
  const waveText =
    snapshot.chapterId === 'survival'
      ? `SURVIE - VAGUE ${snapshot.waveNumber}`
      : `VAGUE ${snapshot.waveNumber}/${Math.max(1, snapshot.totalWaves)}`;
  const objText = snapshot.objectiveText.trim();
  const topWidth = Math.min(
    320,
    Math.max(
      184,
      Math.max(measurePixelText(waveText, 1), measurePixelText(objText, 1)) + 32
    )
  );
  const topX = Math.round(400 - topWidth / 2);
  drawPixelPanel(
    ctx,
    topX,
    10,
    topWidth,
    38,
    'rgba(11, 13, 18, 0.85)',
    '#334155',
    '#d97706'
  );
  drawPixelText(ctx, waveText, 400, 16, '#fbbf24', 1, 'center', '#0b0d12');
  drawPixelText(ctx, objText, 400, 29, '#e2e8f0', 1, 'center', '#0b0d12');

  if (player.combo >= 2) {
    const comboText = `COMBO x${player.combo}`;
    const pulseY = Math.round(Math.sin(time * 10) * 1.5);
    const comboW = Math.max(110, measurePixelText(comboText, 1) + 28);
    const comboX = Math.round(400 - comboW / 2);
    const comboY = 53 + pulseY;
    const hot = player.combo >= 6;
    drawPixelPanel(
      ctx,
      comboX,
      comboY,
      comboW,
      20,
      hot ? 'rgba(69, 10, 10, 0.92)' : 'rgba(11, 13, 18, 0.9)',
      hot ? '#f43f5e' : '#d97706',
      '#fde047'
    );
    drawPixelText(
      ctx,
      comboText,
      400,
      comboY + 5,
      hot ? '#fef08a' : '#fbbf24',
      1,
      'center',
      '#0b0d12'
    );
    const comboRatio = clamp(
      player.comboTimer / Math.max(0.1, PHYSICS.comboTimeout),
      0,
      1
    );
    ctx.fillStyle = hot ? '#fb7185' : '#f59e0b';
    ctx.fillRect(
      comboX + 6,
      comboY + 16,
      Math.round((comboW - 12) * comboRatio),
      2
    );
  }

  // 3. Top-Right Chronometer / Kills / Score Panel + dedicated [ÉCHAP] PAUSE pill
  drawPixelPanel(ctx, 648, 10, 140, 52, 'rgba(11, 13, 18, 0.88)', '#2a3244', '#64748b');
  drawPixelText(ctx, 'TEMPS', 656, 16, '#94a3b8', 1, 'left');
  drawPixelText(ctx, formatTime(snapshot.elapsedSec), 780, 16, '#f8fafc', 1, 'right');

  drawPixelText(ctx, 'TUÉS', 656, 29, '#fca5a5', 1, 'left');
  drawPixelText(ctx, `${player.kills}`, 780, 29, '#f8fafc', 1, 'right');

  drawPixelText(ctx, 'SCORE', 656, 42, '#fcd34d', 1, 'left');
  drawPixelText(ctx, `${player.score}`, 780, 42, '#fef08a', 1, 'right');

  if (!isTouchActive) {
    drawPixelPanel(ctx, 674, 66, 114, 18, 'rgba(11, 13, 18, 0.86)', '#334155', '#64748b');
    drawPixelText(ctx, '[ÉCHAP] PAUSE', 731, 72, '#cbd5e1', 1, 'center', '#0b0d12');
  }

  // 4. Ground Danger Alert (when near deadly street level and not grabbed)
  const isGrabbed = snapshot.grabWarning || player.grabbedByTitanId !== null;
  if (snapshot.groundDanger && !isGrabbed) {
    const warnPulse = Math.sin(time * 14) > 0;
    const warnW = 304;
    const warnX = Math.round(400 - warnW / 2);
    const warnY = 82;
    drawPixelPanel(
      ctx,
      warnX,
      warnY,
      warnW,
      22,
      warnPulse ? 'rgba(127, 29, 29, 0.92)' : 'rgba(40, 10, 12, 0.9)',
      warnPulse ? '#fbbf24' : '#ef4444',
      '#fde047'
    );
    const triCol = warnPulse ? '#fde047' : '#ef4444';
    drawWarningTriangleIcon(ctx, warnX + 10, warnY + 6, triCol);
    drawWarningTriangleIcon(ctx, warnX + warnW - 20, warnY + 6, triCol);
    drawPixelText(
      ctx,
      'DANGER AU SOL ! UTILISEZ LE GRAPPIN',
      400,
      warnY + 8,
      warnPulse ? '#fef08a' : '#fca5a5',
      1,
      'center',
      '#0b0d12'
    );
  }

  // 5. Dramatic Grab / Devour Counter Bar (Center-Screen)
  if (isGrabbed) {
    const alertBlink = Math.sin(time * 18) > 0;
    const gw = 382;
    const gh = 62;
    const gx = Math.round((NATIVE_WIDTH - gw) / 2);
    const gy = 112;
    const hasBlades = player.bladeDurability > 0 || player.reserveBlades > 0;
    const rawDevour = Number.isFinite(snapshot.devourProgress)
      ? snapshot.devourProgress
      : player.devourProgress;
    const devourRatio = clamp(rawDevour, 0, 1);

    drawPixelPanel(
      ctx,
      gx,
      gy,
      gw,
      gh,
      'rgba(32, 6, 10, 0.95)',
      alertBlink ? '#ef4444' : '#fbbf24',
      '#fde047'
    );

    const mainWarn = hasBlades
      ? 'DÉVORATION IMMINENTE ! [CLIC / E] TRANCHER LES DOIGTS'
      : 'PLUS DE LAMES — DERNIERS INSTANTS !';
    drawPixelText(
      ctx,
      mainWarn,
      400,
      gy + 9,
      alertBlink ? '#fef08a' : '#fca5a5',
      1,
      'center',
      '#0b0d12'
    );

    // Horror devour danger bar filling left-to-right as jaw approaches
    drawBar(
      ctx,
      gx + 18,
      gy + 25,
      gw - 36,
      10,
      devourRatio,
      '#1a0408',
      alertBlink ? '#ef4444' : '#dc2626',
      '#fda4af',
      '#7f1d1d'
    );
    ctx.fillStyle = 'rgba(254, 240, 138, 0.35)';
    for (let q = 1; q <= 3; q++) {
      ctx.fillRect(gx + 18 + Math.round(((gw - 36) * q) / 4), gy + 25, 1, 10);
    }

    if (hasBlades) {
      const req = Math.max(1, player.escapeRequired);
      const esc = clamp(player.escapeProgress, 0, req);
      drawPixelText(ctx, 'CONTRE-COUPE', gx + 18, gy + 43, '#cbd5e1', 1, 'left');
      const segAreaX = gx + 104;
      const segAreaW = gw - 122;
      const pipGap = 6;
      const pipW = Math.floor((segAreaW - pipGap * (req - 1)) / req);
      for (let i = 0; i < req; i++) {
        const filled = i < esc;
        drawBar(
          ctx,
          segAreaX + i * (pipW + pipGap),
          gy + 44,
          pipW,
          6,
          filled ? 1 : 0,
          '#181218',
          '#10b981',
          '#a7f3d0',
          filled ? '#34d399' : '#475569'
        );
      }
    } else {
      drawPixelText(
        ctx,
        'AUCUNE LAME DISPONIBLE',
        400,
        gy + 43,
        '#f87171',
        1,
        'center',
        '#0b0d12'
      );
    }
  }

  // 6. Off-screen Titan directional chevrons
  drawOffscreenTitanIndicators(ctx, snapshot, time);

  // 7. Boss HP Bar (Bottom-Center, w = 420)
  if (snapshot.boss && snapshot.boss.aiState !== 'dead') {
    const hasArmor = snapshot.boss.maxArmorHp > 0;
    const bossH = hasArmor ? 42 : 32;
    const bossY = snapshot.tutorialText
      ? hasArmor
        ? 350
        : 360
      : NATIVE_HEIGHT - bossH - 14;
    drawBossBar(ctx, snapshot.boss, bossY, time);
  }

  // 8. Chapter 1 Tutorial Strip (Bottom)
  if (snapshot.tutorialText) {
    const stripW = isTouchActive ? 400 : 640;
    const stripX = Math.round((NATIVE_WIDTH - stripW) / 2);
    const lines = wrapPixelText(snapshot.tutorialText, stripW - 32, 1).slice(0, 2);
    const stripH = lines.length > 1 ? 36 : 24;
    const stripY = NATIVE_HEIGHT - stripH - 8;
    drawPixelPanel(
      ctx,
      stripX,
      stripY,
      stripW,
      stripH,
      'rgba(11, 13, 18, 0.92)',
      '#d97706',
      '#fde68a'
    );
    for (let i = 0; i < lines.length; i++) {
      drawPixelText(
        ctx,
        lines[i],
        400,
        stripY + 7 + i * 12,
        '#fef3c7',
        1,
        'center',
        '#0b0d12'
      );
    }
  }
}

export function drawCrosshair(
  ctx: CanvasRenderingContext2D,
  mouseScreen: Vec2,
  hint: GrappleTargetHint | null,
  time: number
): void {
  ctx.imageSmoothingEnabled = false;
  const mx = Math.round(mouseScreen.x);
  const my = Math.round(mouseScreen.y);

  const isValid = Boolean(hint && hint.valid);
  const isWeakpoint = Boolean(hint && hint.valid && hint.isWeakpoint);

  // Rotating diegetic aim reticle ring
  const ringRadius = isWeakpoint
    ? 10 + Math.round(Math.sin(time * 12))
    : isValid
      ? 11
      : 12;
  const ringColor = isWeakpoint
    ? 'rgba(251, 191, 36, 0.8)'
    : isValid
      ? 'rgba(74, 222, 128, 0.78)'
      : 'rgba(148, 163, 184, 0.52)';

  ctx.fillStyle = ringColor;
  const dashCount = 12;
  const rot = time * (isWeakpoint ? 2.8 : 1.0);
  for (let i = 0; i < dashCount; i++) {
    const angle = rot + (i * Math.PI * 2) / dashCount;
    const px = Math.round(mx + Math.cos(angle) * ringRadius);
    const py = Math.round(my + Math.sin(angle) * ringRadius);
    ctx.fillRect(px, py, 2, 2);
  }

  if (isWeakpoint) {
    // Pulsing gold / crimson lock-on diamond + corner brackets
    const pulse = Math.sin(time * 14) > 0;
    const outer = pulse ? '#fbbf24' : '#ef4444';
    const inner = pulse ? '#ef4444' : '#fef08a';
    const s = 8;

    ctx.fillStyle = '#0b0d12';
    ctx.fillRect(mx - s - 1, my - s - 1, 6, 3);
    ctx.fillRect(mx + s - 4, my - s - 1, 6, 3);
    ctx.fillRect(mx - s - 1, my + s - 1, 6, 3);
    ctx.fillRect(mx + s - 4, my + s - 1, 6, 3);

    // Corner lock brackets
    ctx.fillStyle = outer;
    ctx.fillRect(mx - s, my - s, 5, 1);
    ctx.fillRect(mx - s, my - s, 1, 5);
    ctx.fillRect(mx + s - 4, my - s, 5, 1);
    ctx.fillRect(mx + s, my - s, 1, 5);
    ctx.fillRect(mx - s, my + s, 5, 1);
    ctx.fillRect(mx - s, my + s - 4, 1, 5);
    ctx.fillRect(mx + s - 4, my + s, 5, 1);
    ctx.fillRect(mx + s, my + s - 4, 1, 5);

    // Lock-on diamond
    ctx.fillStyle = inner;
    ctx.fillRect(mx - 4, my, 9, 1);
    ctx.fillRect(mx, my - 4, 1, 9);
    ctx.fillRect(mx - 2, my - 2, 5, 5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(mx - 1, my - 1, 2, 2);
  } else if (isValid) {
    // Bright green ODM grapple anchor reticle
    const s = 7;
    ctx.fillStyle = '#0b0d12';
    ctx.fillRect(mx - s - 1, my - s - 1, 5, 3);
    ctx.fillRect(mx + s - 3, my - s - 1, 5, 3);
    ctx.fillRect(mx - s - 1, my + s - 1, 5, 3);
    ctx.fillRect(mx + s - 3, my + s - 1, 5, 3);

    ctx.fillStyle = '#22c55e';
    ctx.fillRect(mx - s, my - s, 4, 1);
    ctx.fillRect(mx - s, my - s, 1, 4);
    ctx.fillRect(mx + s - 3, my - s, 4, 1);
    ctx.fillRect(mx + s, my - s, 1, 4);
    ctx.fillRect(mx - s, my + s, 4, 1);
    ctx.fillRect(mx - s, my + s - 3, 1, 4);
    ctx.fillRect(mx + s - 3, my + s, 4, 1);
    ctx.fillRect(mx + s, my + s - 3, 1, 4);

    // Subtle green grapple crosshairs + bright core
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(mx - 4, my, 2, 1);
    ctx.fillRect(mx + 3, my, 2, 1);
    ctx.fillRect(mx, my - 4, 1, 2);
    ctx.fillRect(mx, my + 3, 1, 2);
    ctx.fillStyle = '#bbf7d0';
    ctx.fillRect(mx, my, 2, 2);
  } else {
    // Crisp white / slate idle reticle with dark outline
    ctx.fillStyle = '#0b0d12';
    ctx.fillRect(mx - 8, my - 1, 5, 3);
    ctx.fillRect(mx + 4, my - 1, 5, 3);
    ctx.fillRect(mx - 1, my - 8, 3, 5);
    ctx.fillRect(mx - 1, my + 4, 3, 5);

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(mx - 7, my, 4, 1);
    ctx.fillRect(mx + 4, my, 4, 1);
    ctx.fillRect(mx, my - 7, 1, 4);
    ctx.fillRect(mx, my + 4, 1, 4);

    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(mx, my, 1, 1);
  }
}

/**
 * Renders a crisp Hi-Bit filled pixel circle via integer horizontal scanlines.
 */
export function drawPixelCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string
): void {
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const ir = Math.max(1, Math.round(r));
  ctx.fillStyle = color;
  for (let dy = -ir; dy <= ir; dy++) {
    const dx = Math.floor(Math.sqrt(ir * ir - dy * dy + 0.5));
    if (dx >= 0) {
      ctx.fillRect(icx - dx, icy + dy, dx * 2 + 1, 1);
    }
  }
}

/**
 * Renders a crisp Hi-Bit pixel ring outline via integer scanline spans.
 */
export function drawPixelRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  thickness: number,
  color: string
): void {
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const ir = Math.max(1, Math.round(r));
  const thick = Math.max(1, Math.round(thickness));
  const inner = Math.max(0, ir - thick);
  ctx.fillStyle = color;

  for (let dy = -ir; dy <= ir; dy++) {
    const outerDx = Math.floor(Math.sqrt(ir * ir - dy * dy + 0.5));
    if (Math.abs(dy) >= inner) {
      ctx.fillRect(icx - outerDx, icy + dy, outerDx * 2 + 1, 1);
    } else {
      const innerDx = Math.floor(Math.sqrt(inner * inner - dy * dy + 0.5));
      const span = Math.max(1, outerDx - innerDx);
      ctx.fillRect(icx - outerDx, icy + dy, span, 1);
      ctx.fillRect(icx + outerDx - span + 1, icy + dy, span, 1);
    }
  }
}

function drawPixelArcHighlight(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string
): void {
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const ir = Math.max(4, Math.round(r));
  const topDy = -ir + 2;
  const botDy = -Math.max(2, Math.round(ir * 0.58));
  ctx.fillStyle = color;
  for (let dy = topDy; dy <= botDy; dy++) {
    const dx = Math.floor(Math.sqrt(Math.max(0, (ir - 2) * (ir - 2) - dy * dy)));
    if (dy === topDy) {
      ctx.fillRect(icx - dx, icy + dy, dx * 2 + 1, 1);
    } else {
      ctx.fillRect(icx - dx, icy + dy, 2, 1);
      ctx.fillRect(icx + dx - 1, icy + dy, 2, 1);
    }
  }
}

function drawGrappleHookIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string,
  highlight: string
): void {
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  // Shadow
  ctx.fillStyle = '#0b0d12';
  ctx.fillRect(icx, icy - 7, 2, 13);
  ctx.fillRect(icx - 4, icy - 3, 10, 2);

  // Main grapple shaft + eye
  ctx.fillStyle = color;
  ctx.fillRect(icx - 1, icy + 4, 3, 1);
  ctx.fillRect(icx - 1, icy + 6, 3, 1);
  ctx.fillRect(icx - 1, icy + 5, 1, 1);
  ctx.fillRect(icx + 1, icy + 5, 1, 1);
  ctx.fillRect(icx, icy - 5, 1, 9);

  // Left & right anchor barbs
  ctx.fillRect(icx - 4, icy - 4, 3, 1);
  ctx.fillRect(icx - 5, icy - 3, 2, 2);
  ctx.fillRect(icx - 4, icy - 1, 1, 1);
  ctx.fillRect(icx + 2, icy - 4, 3, 1);
  ctx.fillRect(icx + 4, icy - 3, 2, 2);
  ctx.fillRect(icx + 4, icy - 1, 1, 1);

  // Spear tip highlight
  ctx.fillStyle = highlight;
  ctx.fillRect(icx, icy - 8, 1, 4);
  ctx.fillRect(icx - 1, icy - 6, 3, 2);
}

function drawCrossedBladesIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  bladeColor: string,
  highlightColor: string,
  hiltColor: string
): void {
  const icx = Math.round(cx);
  const icy = Math.round(cy);

  for (const dir of [-1, 1] as const) {
    for (let i = -7; i <= 7; i++) {
      const px = icx + i * dir;
      const py = icy - i;
      if (i <= -5) {
        ctx.fillStyle = hiltColor;
        ctx.fillRect(px - 1, py, 2, 2);
      } else if (i === -4) {
        ctx.fillStyle = hiltColor;
        ctx.fillRect(px - 2, py - 1, 4, 2);
      } else {
        ctx.fillStyle = bladeColor;
        ctx.fillRect(px - 1, py, 2, 2);
        ctx.fillStyle = highlightColor;
        ctx.fillRect(px, py, 1, 1);
      }
    }
  }
}

function drawBoostChevronIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string,
  highlight: string
): void {
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  for (const by of [icy - 3, icy + 2]) {
    ctx.fillStyle = highlight;
    ctx.fillRect(icx - 1, by - 3, 3, 2);
    ctx.fillStyle = color;
    ctx.fillRect(icx - 3, by - 2, 2, 2);
    ctx.fillRect(icx + 2, by - 2, 2, 2);
    ctx.fillRect(icx - 5, by, 2, 2);
    ctx.fillRect(icx + 4, by, 2, 2);
  }
  ctx.fillStyle = highlight;
  ctx.fillRect(icx - 3, icy + 4, 1, 2);
  ctx.fillRect(icx, icy + 5, 1, 2);
  ctx.fillRect(icx + 3, icy + 4, 1, 2);
}

function drawFocusEyeIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  lidColor: string,
  irisColor: string
): void {
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  ctx.fillStyle = lidColor;
  ctx.fillRect(icx - 4, icy - 3, 9, 1);
  ctx.fillRect(icx - 6, icy - 2, 2, 1);
  ctx.fillRect(icx + 5, icy - 2, 2, 1);
  ctx.fillRect(icx - 7, icy - 1, 2, 2);
  ctx.fillRect(icx + 6, icy - 1, 2, 2);
  ctx.fillRect(icx - 6, icy + 1, 2, 1);
  ctx.fillRect(icx + 5, icy + 1, 2, 1);
  ctx.fillRect(icx - 4, icy + 2, 9, 1);

  ctx.fillStyle = irisColor;
  ctx.fillRect(icx - 2, icy - 2, 5, 4);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(icx - 1, icy - 1, 2, 2);
}

function drawLightningBoltIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string,
  highlight: string
): void {
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  ctx.fillStyle = color;
  ctx.fillRect(icx, icy - 6, 3, 2);
  ctx.fillRect(icx - 1, icy - 4, 3, 2);
  ctx.fillRect(icx - 2, icy - 2, 3, 2);
  ctx.fillStyle = highlight;
  ctx.fillRect(icx - 3, icy, 7, 2);
  ctx.fillStyle = color;
  ctx.fillRect(icx, icy + 2, 3, 2);
  ctx.fillRect(icx - 1, icy + 4, 3, 2);
  ctx.fillRect(icx - 2, icy + 6, 2, 1);
}

function drawTouchBladeIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  bladeColor: string,
  highlight: string
): void {
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  ctx.fillStyle = '#475569';
  ctx.fillRect(icx - 5, icy + 3, 3, 2);
  ctx.fillRect(icx - 4, icy + 4, 2, 2);
  for (let i = 0; i <= 6; i++) {
    ctx.fillStyle = bladeColor;
    ctx.fillRect(icx - 3 + i, icy + 2 - i, 2, 2);
    ctx.fillStyle = highlight;
    ctx.fillRect(icx - 2 + i, icy + 2 - i, 1, 1);
  }
}

function drawPauseBarsIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string
): void {
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  ctx.fillStyle = '#0b0d12';
  ctx.fillRect(icx - 4, icy - 4, 3, 10);
  ctx.fillRect(icx + 2, icy - 4, 3, 10);
  ctx.fillStyle = color;
  ctx.fillRect(icx - 5, icy - 5, 3, 10);
  ctx.fillRect(icx + 1, icy - 5, 3, 10);
}

function drawCircularTouchButton(
  ctx: CanvasRenderingContext2D,
  id: TouchButtonId,
  opts: {
    fill: string;
    ring: string;
    highlight: string;
    glowColor?: string;
    pressed?: boolean;
  }
): void {
  const zone = TOUCH_CIRCLES[id];
  if (opts.glowColor) {
    drawPixelRing(ctx, zone.cx, zone.cy, zone.r + 3, 2, opts.glowColor);
  }
  drawPixelCircle(ctx, zone.cx, zone.cy, zone.r, opts.fill);
  drawPixelRing(
    ctx,
    zone.cx,
    zone.cy,
    zone.r,
    opts.pressed ? 3 : 2,
    opts.ring
  );
  drawPixelArcHighlight(ctx, zone.cx, zone.cy, zone.r, opts.highlight);
}

/**
 * Renders the Pro Two-Thumb Twin-Stick + Radial Circular Hi-Bit touch controls.
 */
export function drawTouchControls(
  ctx: CanvasRenderingContext2D,
  touchState: TouchHudState,
  canSpecial: boolean,
  focusActive: boolean,
  bladesLow = false,
  isGrabbed = false
): void {
  if (!touchState.active) return;
  ctx.imageSmoothingEnabled = false;

  const pulse = Math.sin(Date.now() * 0.012) > 0;
  const pressed = touchState.pressedButtons;

  // 1. Left-Thumb Floating 360° Analog Joystick
  const joyBase = touchState.joyActive ? touchState.joyBase : JOYSTICK_HOME;
  const joyKnob = touchState.joyActive ? touchState.joyKnob : joyBase;
  drawPixelCircle(
    ctx,
    joyBase.x,
    joyBase.y,
    JOYSTICK_RADIUS,
    touchState.joyActive ? 'rgba(15, 23, 42, 0.56)' : 'rgba(11, 13, 18, 0.42)'
  );
  drawPixelRing(
    ctx,
    joyBase.x,
    joyBase.y,
    JOYSTICK_RADIUS,
    2,
    touchState.joyActive ? '#38bdf8' : '#475569'
  );
  drawPixelRing(
    ctx,
    joyBase.x,
    joyBase.y,
    24,
    1,
    touchState.joyActive ? 'rgba(103, 232, 249, 0.38)' : 'rgba(148, 163, 184, 0.24)'
  );

  // Directional ticks on joystick perimeter
  const jbx = Math.round(joyBase.x);
  const jby = Math.round(joyBase.y);
  const tickR = JOYSTICK_RADIUS - 8;
  ctx.fillStyle =
    touchState.joyActive && touchState.joyVec.x < -0.22 ? '#67e8f9' : '#64748b';
  ctx.fillRect(jbx - tickR - 2, jby - 1, 3, 3);
  ctx.fillStyle =
    touchState.joyActive && touchState.joyVec.x > 0.22 ? '#67e8f9' : '#64748b';
  ctx.fillRect(jbx + tickR, jby - 1, 3, 3);
  ctx.fillStyle =
    touchState.joyActive && touchState.joyVec.y < -0.35 ? '#67e8f9' : '#64748b';
  ctx.fillRect(jbx - 1, jby - tickR - 2, 3, 3);
  ctx.fillStyle =
    touchState.joyActive && touchState.joyVec.y > 0.58 ? '#fbbf24' : '#64748b';
  ctx.fillRect(jbx - 1, jby + tickR, 3, 3);

  // Floating thumb knob
  drawPixelCircle(
    ctx,
    joyKnob.x,
    joyKnob.y,
    19,
    touchState.joyActive ? 'rgba(14, 116, 144, 0.9)' : 'rgba(30, 41, 59, 0.84)'
  );
  drawPixelRing(
    ctx,
    joyKnob.x,
    joyKnob.y,
    19,
    2,
    touchState.joyActive ? '#67e8f9' : '#94a3b8'
  );
  drawPixelArcHighlight(
    ctx,
    joyKnob.x,
    joyKnob.y,
    19,
    touchState.joyActive ? '#cffafe' : '#cbd5e1'
  );
  ctx.fillStyle = touchState.joyActive ? '#ecfeff' : '#e2e8f0';
  ctx.fillRect(Math.round(joyKnob.x) - 2, Math.round(joyKnob.y) - 2, 4, 4);

  // 2. Twin-Stick ODM Grapple Circle + Aim Nub + Dashed Pixel Aim Line
  const odmZone = TOUCH_CIRCLES.odm;
  const odmPressed = pressed.has('odm');
  drawCircularTouchButton(ctx, 'odm', {
    fill: odmPressed ? 'rgba(6, 78, 59, 0.72)' : 'rgba(11, 24, 34, 0.54)',
    ring: odmPressed ? '#34d399' : '#0ea5e9',
    highlight: odmPressed ? '#a7f3d0' : '#7dd3fc',
    glowColor: odmPressed ? 'rgba(52, 211, 153, 0.55)' : undefined,
    pressed: odmPressed,
  });
  drawPixelRing(ctx, odmZone.cx, odmZone.cy, 24, 1, 'rgba(125, 211, 252, 0.25)');
  drawGrappleHookIcon(
    ctx,
    odmZone.cx,
    odmZone.cy - 9,
    odmPressed ? '#a7f3d0' : '#7dd3fc',
    '#ffffff'
  );
  drawPixelText(
    ctx,
    'ODM',
    odmZone.cx,
    odmZone.cy + 10,
    odmPressed ? '#a7f3d0' : '#e0f2fe',
    1,
    'center',
    '#0b0d12'
  );

  if (touchState.odmDragActive) {
    // Dashed pixel aim line from ODM center to odmKnob
    const dx = touchState.odmKnob.x - odmZone.cx;
    const dy = touchState.odmKnob.y - odmZone.cy;
    const len = Math.hypot(dx, dy);
    if (len >= 1) {
      const steps = Math.max(1, Math.floor(len / 4));
      ctx.fillStyle = '#6ee7b7';
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const px = Math.round(odmZone.cx + dx * t);
        const py = Math.round(odmZone.cy + dy * t);
        ctx.fillRect(px - 1, py - 1, 2, 2);
      }
    }
    drawPixelCircle(ctx, touchState.odmKnob.x, touchState.odmKnob.y, 10, 'rgba(16, 185, 129, 0.85)');
    drawPixelRing(ctx, touchState.odmKnob.x, touchState.odmKnob.y, 10, 2, '#ecfdf5');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(touchState.odmKnob.x) - 1, Math.round(touchState.odmKnob.y) - 1, 2, 2);
  } else {
    // Subtle resting aim nub indicator at odmKnob
    drawPixelRing(ctx, touchState.odmKnob.x, touchState.odmKnob.y, 6, 1, 'rgba(167, 243, 208, 0.45)');
  }

  // 3. Primary SLASH Circle (pulsing crimson/gold when isGrabbed)
  const slashZone = TOUCH_CIRCLES.slash;
  const slashPressed = pressed.has('slash');
  drawCircularTouchButton(ctx, 'slash', {
    fill: isGrabbed
      ? pulse
        ? 'rgba(185, 28, 28, 0.88)'
        : 'rgba(127, 29, 29, 0.78)'
      : slashPressed
        ? 'rgba(153, 27, 27, 0.82)'
        : 'rgba(69, 10, 14, 0.58)',
    ring: isGrabbed
      ? pulse
        ? '#fde047'
        : '#ef4444'
      : slashPressed
        ? '#fca5a5'
        : '#dc2626',
    highlight: isGrabbed ? '#fef08a' : '#fca5a5',
    glowColor: isGrabbed
      ? pulse
        ? '#fbbf24'
        : '#ef4444'
      : slashPressed
        ? 'rgba(252, 165, 165, 0.5)'
        : undefined,
    pressed: slashPressed || isGrabbed,
  });
  drawCrossedBladesIcon(
    ctx,
    slashZone.cx,
    slashZone.cy - 11,
    isGrabbed ? '#fef08a' : '#e2e8f0',
    '#ffffff',
    isGrabbed ? '#fbbf24' : '#94a3b8'
  );
  drawPixelText(
    ctx,
    'COUP',
    slashZone.cx,
    slashZone.cy + 7,
    isGrabbed && pulse ? '#fef08a' : '#fef2f2',
    2,
    'center',
    '#0b0d12'
  );

  // 4. Gas BOOST Circle
  const boostZone = TOUCH_CIRCLES.boost;
  const boostPressed = pressed.has('boost');
  drawCircularTouchButton(ctx, 'boost', {
    fill: boostPressed ? 'rgba(14, 116, 144, 0.84)' : 'rgba(8, 51, 68, 0.56)',
    ring: boostPressed ? '#a5f3fc' : '#06b6d4',
    highlight: '#67e8f9',
    pressed: boostPressed,
  });
  drawBoostChevronIcon(ctx, boostZone.cx, boostZone.cy - 7, '#22d3ee', '#ecfeff');
  drawPixelText(
    ctx,
    'GAZ',
    boostZone.cx,
    boostZone.cy + 6,
    '#ecfeff',
    1,
    'center',
    '#0b0d12'
  );

  // 5. Focus Toggle Circle (glowing when focusActive or touchState.focusToggled)
  const focusZone = TOUCH_CIRCLES.focus;
  const focusPressed = pressed.has('focus');
  const focusLit = focusActive || touchState.focusToggled;
  drawCircularTouchButton(ctx, 'focus', {
    fill: focusLit
      ? 'rgba(91, 33, 182, 0.78)'
      : focusPressed
        ? 'rgba(67, 56, 202, 0.72)'
        : 'rgba(20, 16, 48, 0.54)',
    ring: focusLit ? '#ddd6fe' : '#6366f1',
    highlight: focusLit ? '#f5f3ff' : '#a5b4fc',
    glowColor: focusLit ? 'rgba(196, 181, 253, 0.72)' : undefined,
    pressed: focusPressed || focusLit,
  });
  drawFocusEyeIcon(
    ctx,
    focusZone.cx,
    focusZone.cy - 6,
    focusLit ? '#f5f3ff' : '#a5b4fc',
    focusLit ? '#c084fc' : '#818cf8'
  );
  drawPixelText(
    ctx,
    'FOC',
    focusZone.cx,
    focusZone.cy + 5,
    focusLit ? '#fef08a' : '#e0e7ff',
    1,
    'center',
    '#0b0d12'
  );

  // 6. Special Circle (Thunder Spear / Titan Transform — glowing when canSpecial)
  const specialZone = TOUCH_CIRCLES.special;
  const specialPressed = pressed.has('special');
  drawCircularTouchButton(ctx, 'special', {
    fill: canSpecial
      ? specialPressed
        ? 'rgba(180, 83, 9, 0.86)'
        : 'rgba(120, 53, 15, 0.72)'
      : 'rgba(11, 13, 18, 0.4)',
    ring: canSpecial ? '#fbbf24' : '#334155',
    highlight: canSpecial ? '#fef08a' : '#475569',
    glowColor: canSpecial ? 'rgba(251, 191, 36, 0.68)' : undefined,
    pressed: specialPressed,
  });
  drawLightningBoltIcon(
    ctx,
    specialZone.cx,
    specialZone.cy - 7,
    canSpecial ? '#f59e0b' : '#475569',
    canSpecial ? '#fef08a' : '#64748b'
  );
  drawPixelText(
    ctx,
    'SPÉ',
    specialZone.cx,
    specialZone.cy + 6,
    canSpecial ? '#fef08a' : '#64748b',
    1,
    'center',
    '#0b0d12'
  );

  // 7. Reload Circle (glowing when bladesLow)
  const reloadZone = TOUCH_CIRCLES.reload;
  const reloadPressed = pressed.has('reload');
  drawCircularTouchButton(ctx, 'reload', {
    fill: bladesLow
      ? pulse
        ? 'rgba(153, 27, 27, 0.84)'
        : 'rgba(120, 53, 15, 0.76)'
      : reloadPressed
        ? 'rgba(30, 41, 59, 0.8)'
        : 'rgba(15, 23, 42, 0.54)',
    ring: bladesLow ? (pulse ? '#fbbf24' : '#ef4444') : '#64748b',
    highlight: bladesLow ? '#fef08a' : '#cbd5e1',
    glowColor: bladesLow
      ? pulse
        ? 'rgba(251, 191, 36, 0.78)'
        : 'rgba(239, 68, 68, 0.65)'
      : undefined,
    pressed: reloadPressed,
  });
  drawTouchBladeIcon(
    ctx,
    reloadZone.cx,
    reloadZone.cy - 6,
    bladesLow ? '#fde047' : '#cbd5e1',
    '#ffffff'
  );
  drawPixelText(
    ctx,
    'R',
    reloadZone.cx,
    reloadZone.cy + 5,
    bladesLow ? '#fef08a' : '#f8fafc',
    1,
    'center',
    '#0b0d12'
  );

  // 8. Top-Right Circular Pause Button (cleanly below score panel)
  const pauseZone = TOUCH_CIRCLES.pause;
  const pausePressed = pressed.has('pause');
  drawCircularTouchButton(ctx, 'pause', {
    fill: pausePressed ? 'rgba(30, 41, 59, 0.94)' : 'rgba(11, 13, 18, 0.88)',
    ring: pausePressed ? '#fbbf24' : '#64748b',
    highlight: '#94a3b8',
    pressed: pausePressed,
  });
  drawPauseBarsIcon(
    ctx,
    pauseZone.cx,
    pauseZone.cy,
    pausePressed ? '#fef08a' : '#e2e8f0'
  );
}
