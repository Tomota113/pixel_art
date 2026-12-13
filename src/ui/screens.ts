import { CHARACTERS } from '../config';
import { drawPixelText, measurePixelText } from '../art/pixelFont';
import { drawPortrait, drawWingsOfFreedomEmblem } from '../art/sprites';
import { drawTitleBackdrop } from '../art/backgrounds';
import { CHAPTER_SUMMARIES } from '../levels/chapters';
import {
  NATIVE_HEIGHT,
  NATIVE_WIDTH,
  type ChapterId,
  type CharacterId,
  type DialogueLine,
  type KeyLayout,
  type Rank,
  type SaveData,
  type UiButtonHitRect,
} from '../types';
import { drawPixelPanel, formatTime, wrapPixelText } from './hud';

function sanitizePixelText(text: string): string {
  return text.replace(/[—–]/g, '-').replace(/[’‘]/g, "'");
}

function truncatePixelText(
  text: string,
  maxWidth: number,
  scale = 1
): string {
  const clean = sanitizePixelText(text);
  if (measurePixelText(clean, scale) <= maxWidth) {
    return clean;
  }
  let out = clean;
  while (out.length > 2 && measurePixelText(`${out}..`, scale) > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out.trimEnd()}..`;
}

function drawButton(
  ctx: CanvasRenderingContext2D,
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  opts: {
    hovered?: boolean;
    active?: boolean;
    disabled?: boolean;
    accent?: string;
    bg?: string;
    hoverBg?: string;
    textScale?: 1 | 2;
  } = {}
): UiButtonHitRect {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);

  const disabled = Boolean(opts.disabled);
  const active = Boolean(opts.active);
  const hovered = !disabled && Boolean(opts.hovered);

  const bg = disabled
    ? 'rgba(15, 18, 26, 0.72)'
    : hovered
      ? (opts.hoverBg ?? 'rgba(36, 48, 68, 0.96)')
      : active
        ? 'rgba(26, 42, 38, 0.94)'
        : (opts.bg ?? 'rgba(13, 17, 24, 0.9)');

  const border = disabled
    ? '#1e293b'
    : hovered
      ? (opts.accent ?? '#fbbf24')
      : active
        ? '#34d399'
        : '#475569';

  const trim = disabled
    ? '#334155'
    : hovered
      ? '#fef08a'
      : active
        ? '#6ee7b7'
        : '#94a3b8';

  drawPixelPanel(ctx, rx, ry, rw, rh, bg, border, trim);

  if (hovered || active) {
    ctx.fillStyle = hovered ? (opts.accent ?? '#fbbf24') : '#34d399';
    ctx.fillRect(rx + 3, ry + 4, 2, rh - 8);
    ctx.fillRect(rx + rw - 5, ry + 4, 2, rh - 8);
  }

  const textColor = disabled
    ? '#64748b'
    : hovered
      ? '#fef08a'
      : active
        ? '#a7f3d0'
        : '#f1f5f9';

  const cleanLabel = sanitizePixelText(label);
  const desiredScale = opts.textScale ?? 1;
  const scale =
    desiredScale === 2 && rh >= 26 && measurePixelText(cleanLabel, 2) <= rw - 20
      ? 2
      : 1;
  const textY = Math.round(ry + (rh - 7 * scale) / 2);
  drawPixelText(
    ctx,
    cleanLabel,
    Math.round(rx + rw / 2),
    textY,
    textColor,
    scale,
    'center',
    '#0b0d12'
  );

  return {
    id,
    rect: { x: rx, y: ry, w: rw, h: rh },
    label: cleanLabel,
    disabled,
  };
}

function getRankColor(rank: Rank): string {
  switch (rank) {
    case 'S':
      return '#fbbf24';
    case 'A':
      return '#34d399';
    case 'B':
      return '#38bdf8';
    case 'C':
      return '#cbd5e1';
  }
}

function drawPadlockIcon(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(rx + 2, ry, 6, 2);
  ctx.fillRect(rx + 1, ry + 2, 2, 4);
  ctx.fillRect(rx + 7, ry + 2, 2, 4);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(rx, ry + 6, 10, 8);
  ctx.fillStyle = '#0b0d12';
  ctx.fillRect(rx + 4, ry + 8, 2, 3);
}

export function drawTitleScreen(
  ctx: CanvasRenderingContext2D,
  saveData: SaveData,
  hoverId: string | null,
  selectedIndex: number,
  time: number
): UiButtonHitRect[] {
  ctx.imageSmoothingEnabled = false;
  drawTitleBackdrop(ctx, time);

  // Subtle centered atmospheric scrim so emblem & title pop without dimming soldier (x~148) or Colossal (x~640)
  ctx.fillStyle = 'rgba(11, 13, 18, 0.34)';
  ctx.fillRect(224, 12, 352, 142);

  drawWingsOfFreedomEmblem(ctx, 400, 48, 2.2);

  const titlePulse = Math.sin(time * 2.5) > 0.7 ? '#fef9c3' : '#f8fafc';
  drawPixelText(
    ctx,
    'AILES DE LA LIBERTÉ',
    400,
    82,
    titlePulse,
    3,
    'center',
    '#0b0d12'
  );
  drawPixelText(
    ctx,
    'CHRONIQUES DES TITANS',
    400,
    118,
    '#fbbf24',
    2,
    'center',
    '#0b0d12'
  );

  // Centered decorative divider inside center lane
  ctx.fillStyle = '#d97706';
  ctx.fillRect(272, 144, 256, 2);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(394, 142, 12, 6);

  const buttons: UiButtonHitRect[] = [];
  const mainItems: Array<{ id: string; label: string; accent: string }> = [
    { id: 'campaign', label: 'CAMPAGNE', accent: '#34d399' },
    { id: 'survival', label: 'MODE SURVIE', accent: '#f97316' },
    { id: 'controls', label: 'CONTRÔLES', accent: '#38bdf8' },
  ];

  const btnW = 200;
  const btnH = 32;
  const btnX = Math.round((NATIVE_WIDTH - btnW) / 2);
  const startY = 166;

  for (let i = 0; i < mainItems.length; i++) {
    const item = mainItems[i];
    const by = startY + i * 40;
    const isHovered = hoverId === item.id || (hoverId === null && selectedIndex === i);
    buttons.push(
      drawButton(ctx, item.id, btnX, by, btnW, btnH, item.label, {
        hovered: isHovered,
        accent: item.accent,
        textScale: 2,
      })
    );
  }

  // Quick AZERTY/QWERTY badge button bottom-right
  const layoutLabel = `CLAVIER : ${saveData.keyLayout.toUpperCase()}`;
  buttons.push(
    drawButton(ctx, 'toggle_layout', 594, 406, 190, 28, layoutLabel, {
      hovered: hoverId === 'toggle_layout' || (hoverId === null && selectedIndex === 3),
      accent: '#fbbf24',
    })
  );

  drawPixelText(
    ctx,
    "BATAILLON D'EXPLORATION - ÉDITION HI-BIT",
    18,
    417,
    '#cbd5e1',
    1,
    'left',
    '#0b0d12'
  );

  return buttons;
}

export function drawSelectScreen(
  ctx: CanvasRenderingContext2D,
  saveData: SaveData,
  selectedChar: CharacterId,
  selectedChapter: ChapterId,
  hoverId: string | null,
  time: number
): UiButtonHitRect[] {
  ctx.imageSmoothingEnabled = false;

  // Background slate + crisp grid + faded Wings watermark
  ctx.fillStyle = '#0b0d12';
  ctx.fillRect(0, 0, NATIVE_WIDTH, NATIVE_HEIGHT);
  ctx.fillStyle = '#111622';
  for (let gx = 0; gx < NATIVE_WIDTH; gx += 24) {
    ctx.fillRect(gx, 0, 1, NATIVE_HEIGHT);
  }
  for (let gy = 0; gy < NATIVE_HEIGHT; gy += 24) {
    ctx.fillRect(0, gy, NATIVE_WIDTH, 1);
  }

  ctx.save();
  ctx.globalAlpha = 0.07;
  drawWingsOfFreedomEmblem(ctx, 400, 225, 4.5);
  ctx.restore();

  drawPixelText(
    ctx,
    'PRÉPARATION AU COMBAT',
    400,
    14,
    '#f8fafc',
    2,
    'center',
    '#0b0d12'
  );
  ctx.fillStyle = '#334155';
  ctx.fillRect(24, 36, 752, 1);
  ctx.fillStyle = '#d97706';
  ctx.fillRect(290, 36, 220, 2);

  drawPixelText(ctx, 'SOLDATS DU BATAILLON', 24, 44, '#94a3b8', 1, 'left');
  drawPixelText(ctx, 'MISSIONS & CHAPITRES', 410, 44, '#94a3b8', 1, 'left');

  const buttons: UiButtonHitRect[] = [];
  const charIds: CharacterId[] = ['levi', 'mikasa', 'eren'];

  // Left Column: 3 Character cards with 48x48 Hi-Bit portraits
  for (let i = 0; i < charIds.length; i++) {
    const cid = charIds[i];
    const cfg = CHARACTERS[cid];
    const cardId = `char_${cid}`;
    const cx = 24;
    const cy = 58 + i * 112;
    const cw = 366;
    const ch = 104;
    const isSel = selectedChar === cid;
    const isHov = hoverId === cardId;

    const border = isSel
      ? '#fbbf24'
      : isHov
        ? '#94a3b8'
        : '#2a3346';
    const bg = isSel
      ? 'rgba(26, 36, 48, 0.95)'
      : isHov
        ? 'rgba(22, 28, 40, 0.92)'
        : 'rgba(13, 17, 24, 0.88)';

    drawPixelPanel(
      ctx,
      cx,
      cy,
      cw,
      ch,
      bg,
      border,
      isSel ? '#fde047' : cfg.accentColor
    );

    // 48x48 Portrait inside crisp beveled slot
    ctx.fillStyle = '#07090d';
    ctx.fillRect(cx + 8, cy + 10, 52, 52);
    ctx.fillStyle = cfg.accentColor;
    ctx.fillRect(cx + 8, cy + 10, 52, 2);
    drawPortrait(ctx, cid, cx + 10, cy + 12, 48);

    const tx = cx + 68;
    const textW = cw - 80;
    const displayName = sanitizePixelText(cfg.name).toUpperCase();
    drawPixelText(
      ctx,
      displayName,
      tx,
      cy + 10,
      isSel ? '#fbbf24' : '#f8fafc',
      1,
      'left'
    );

    if (isSel) {
      drawPixelText(ctx, '[PRÊT]', cx + cw - 10, cy + 10, '#34d399', 1, 'right');
    }

    const clippedTitle = truncatePixelText(cfg.title, textW, 1);
    drawPixelText(ctx, clippedTitle, tx, cy + 22, '#94a3b8', 1, 'left');

    const statLine = `PV ${cfg.maxHp}  GAZ ${cfg.maxGas}  VIT ${cfg.moveSpeed}  ATQ ${cfg.baseDamage}`;
    drawPixelText(ctx, statLine, tx, cy + 35, '#e2e8f0', 1, 'left');

    const specName = truncatePixelText(cfg.specialName, textW, 1);
    drawPixelText(ctx, specName, tx, cy + 48, cfg.accentColor, 1, 'left');

    const specLines = wrapPixelText(
      sanitizePixelText(cfg.specialDesc),
      textW,
      1
    ).slice(0, 2);
    for (let li = 0; li < specLines.length; li++) {
      drawPixelText(
        ctx,
        specLines[li],
        tx,
        cy + 61 + li * 11,
        '#cbd5e1',
        1,
        'left'
      );
    }

    const traitLine = cfg.hasSpinSlash
      ? 'SPÉCIALITÉ : TAILLE TOURBILLON 360°'
      : cfg.hasTitanTransform
        ? 'SPÉCIALITÉ : TRANSFORMATION TITAN 15M'
        : `SPÉCIALITÉ : GRAPPIN LONGUE PORTÉE ${cfg.grappleRange} PX`;
    drawPixelText(ctx, traitLine, cx + 10, cy + 88, '#64748b', 1, 'left');

    buttons.push({
      id: cardId,
      rect: { x: cx, y: cy, w: cw, h: ch },
      label: displayName,
      disabled: false,
    });
  }

  // Right Column: 3 Chapter cards + Survival card
  const chapterIds: Array<1 | 2 | 3> = [1, 2, 3];
  for (let i = 0; i < chapterIds.length; i++) {
    const chId = chapterIds[i];
    const key = String(chId) as '1' | '2' | '3';
    const progress = saveData.chapters[key];
    const summary = CHAPTER_SUMMARIES.find((s) => s.id === chId);
    const cardId = `chapter_${chId}`;

    const cx = 410;
    const cy = 58 + i * 80;
    const cw = 366;
    const ch = 74;

    const unlocked = progress.unlocked;
    const isSel = selectedChapter === chId;
    const isHov = unlocked && hoverId === cardId;

    const border = !unlocked
      ? '#1e293b'
      : isSel
        ? '#fbbf24'
        : isHov
          ? '#94a3b8'
          : '#2a3346';
    const bg = !unlocked
      ? 'rgba(10, 12, 18, 0.72)'
      : isSel
        ? 'rgba(26, 36, 48, 0.95)'
        : isHov
          ? 'rgba(22, 28, 40, 0.92)'
          : 'rgba(13, 17, 24, 0.88)';

    drawPixelPanel(
      ctx,
      cx,
      cy,
      cw,
      ch,
      bg,
      border,
      isSel ? '#fde047' : '#64748b'
    );

    const rawTitle = summary
      ? `CH.${chId} - ${summary.title}`
      : `CHAPITRE ${chId}`;
    const chTitle = truncatePixelText(rawTitle, cw - 66, 1);
    drawPixelText(
      ctx,
      chTitle,
      cx + 12,
      cy + 10,
      !unlocked ? '#64748b' : isSel ? '#fbbf24' : '#f8fafc',
      1,
      'left'
    );

    if (!unlocked) {
      drawPadlockIcon(ctx, cx + cw - 22, cy + 9);
      drawPixelText(
        ctx,
        'VERROUILLÉ',
        cx + 12,
        cy + 27,
        '#475569',
        1,
        'left'
      );
      drawPixelText(
        ctx,
        `TERMINEZ LE CHAPITRE ${chId - 1} POUR DÉBLOQUER`,
        cx + 12,
        cy + 46,
        '#475569',
        1,
        'left'
      );
    } else {
      const subtitle = summary
        ? truncatePixelText(summary.subtitle, cw - 58, 1)
        : '';
      drawPixelText(ctx, subtitle, cx + 12, cy + 23, '#94a3b8', 1, 'left');

      const desc = summary
        ? truncatePixelText(summary.description, cw - 24, 1)
        : '';
      drawPixelText(ctx, desc, cx + 12, cy + 37, '#cbd5e1', 1, 'left');

      if (progress.bestRank) {
        const rCol = getRankColor(progress.bestRank);
        drawPixelPanel(
          ctx,
          cx + cw - 36,
          cy + 8,
          26,
          24,
          'rgba(11, 13, 18, 0.92)',
          rCol,
          rCol
        );
        drawPixelText(
          ctx,
          progress.bestRank,
          cx + cw - 23,
          cy + 13,
          rCol,
          2,
          'center'
        );
      } else {
        drawPixelText(
          ctx,
          'OUVERT',
          cx + cw - 12,
          cy + 10,
          '#34d399',
          1,
          'right'
        );
      }

      const bestTxt =
        progress.bestScore > 0
          ? `RECORD : ${progress.bestScore} PTS${progress.bestTimeSec !== null ? `  |  ${formatTime(progress.bestTimeSec)}` : ''}`
          : 'PREMIÈRE EXPÉDITION';
      drawPixelText(ctx, bestTxt, cx + 12, cy + 55, '#fcd34d', 1, 'left');
    }

    buttons.push({
      id: cardId,
      rect: { x: cx, y: cy, w: cw, h: ch },
      label: chTitle,
      disabled: !unlocked,
    });
  }

  // Survival card aligned cleanly with left column bottom
  {
    const survSummary = CHAPTER_SUMMARIES.find((s) => s.id === 'survival');
    const sx = 410;
    const sy = 298;
    const sw = 366;
    const sh = 88;
    const isSel = selectedChapter === 'survival';
    const isHov = hoverId === 'chapter_survival';
    drawPixelPanel(
      ctx,
      sx,
      sy,
      sw,
      sh,
      isSel
        ? 'rgba(46, 24, 16, 0.94)'
        : isHov
          ? 'rgba(32, 22, 18, 0.9)'
          : 'rgba(13, 17, 24, 0.88)',
      isSel ? '#f97316' : isHov ? '#fb923c' : '#2a3346',
      isSel ? '#fde047' : '#fb923c'
    );
    const survTitle = survSummary
      ? truncatePixelText(survSummary.title, sw - 24, 1)
      : 'MODE SURVIE';
    drawPixelText(
      ctx,
      survTitle,
      sx + 12,
      sy + 10,
      isSel ? '#fdba74' : '#f8fafc',
      1,
      'left'
    );
    drawPixelText(
      ctx,
      'VAGUES INFINIES + BOSS TOUTES LES 3 VAGUES',
      sx + 12,
      sy + 24,
      '#94a3b8',
      1,
      'left'
    );
    const survDesc = survSummary
      ? truncatePixelText(survSummary.description, sw - 24, 1)
      : '';
    drawPixelText(ctx, survDesc, sx + 12, sy + 40, '#cbd5e1', 1, 'left');
    drawPixelText(
      ctx,
      `RECORD : VAGUE ${saveData.survivalBestWave}  |  SCORE ${saveData.survivalBestScore}`,
      sx + 12,
      sy + 64,
      '#fcd34d',
      1,
      'left'
    );
    buttons.push({
      id: 'chapter_survival',
      rect: { x: sx, y: sy, w: sw, h: sh },
      label: survTitle,
      disabled: false,
    });
  }

  // Bottom action buttons
  buttons.push(
    drawButton(ctx, 'back', 24, 402, 164, 36, 'RETOUR', {
      hovered: hoverId === 'back',
      accent: '#94a3b8',
      textScale: 2,
    })
  );

  const selectedLocked =
    selectedChapter !== 'survival' &&
    !saveData.chapters[String(selectedChapter) as '1' | '2' | '3'].unlocked;
  const launchPulse = Math.sin(time * 5) > 0;
  buttons.push(
    drawButton(ctx, 'launch', 516, 402, 260, 36, 'LANCER MISSION', {
      hovered: hoverId === 'launch',
      active: !selectedLocked,
      disabled: selectedLocked,
      accent: launchPulse ? '#fbbf24' : '#34d399',
      textScale: 2,
    })
  );

  return buttons;
}

export function drawDialogueOverlay(
  ctx: CanvasRenderingContext2D,
  line: DialogueLine,
  index: number,
  total: number,
  time: number
): UiButtonHitRect[] {
  ctx.imageSmoothingEnabled = false;

  // Cinematic letterbox vignette
  ctx.fillStyle = 'rgba(8, 10, 14, 0.65)';
  ctx.fillRect(0, 0, NATIVE_WIDTH, 22);
  ctx.fillStyle = 'rgba(8, 10, 14, 0.48)';
  ctx.fillRect(0, 286, NATIVE_WIDTH, 164);

  const buttons: UiButtonHitRect[] = [];

  // Cleanly separated PASSER button above top-right of dialogue box
  buttons.push(
    drawButton(ctx, 'skip', 656, 260, 104, 24, 'PASSER', {
      accent: '#fbbf24',
    })
  );

  const boxX = 40;
  const boxY = 296;
  const boxW = 720;
  const boxH = 132;
  drawPixelPanel(
    ctx,
    boxX,
    boxY,
    boxW,
    boxH,
    'rgba(10, 12, 18, 0.94)',
    '#475569',
    '#d97706'
  );

  // 64x64 Hi-Bit Portrait frame
  ctx.fillStyle = '#07090d';
  ctx.fillRect(boxX + 14, boxY + 20, 68, 68);
  ctx.fillStyle = '#d97706';
  ctx.fillRect(boxX + 14, boxY + 20, 68, 2);
  ctx.fillRect(boxX + 14, boxY + 86, 68, 2);
  drawPortrait(ctx, line.portrait, boxX + 16, boxY + 22, 64);

  const tx = boxX + 96;
  const speaker = sanitizePixelText(line.speaker).toUpperCase();
  drawPixelText(ctx, speaker, tx, boxY + 14, '#fbbf24', 2, 'left', '#0b0d12');
  drawPixelText(
    ctx,
    `${index + 1}/${Math.max(1, total)}`,
    boxX + boxW - 18,
    boxY + 18,
    '#94a3b8',
    1,
    'right'
  );

  ctx.fillStyle = '#334155';
  ctx.fillRect(tx, boxY + 35, boxW - 114, 1);

  const wrapped = wrapPixelText(sanitizePixelText(line.text), boxW - 116, 1).slice(
    0,
    4
  );
  for (let i = 0; i < wrapped.length; i++) {
    drawPixelText(
      ctx,
      wrapped[i],
      tx,
      boxY + 45 + i * 15,
      '#f1f5f9',
      1,
      'left'
    );
  }

  const promptBlink = Math.sin(time * 6) > -0.25;
  drawPixelText(
    ctx,
    'CLIC / ENTRÉE : SUIVANT',
    boxX + boxW - 18,
    boxY + boxH - 18,
    promptBlink ? '#fef08a' : '#94a3b8',
    1,
    'right'
  );

  buttons.push({
    id: 'next',
    rect: { x: boxX, y: boxY, w: boxW, h: boxH },
    label: 'SUIVANT',
    disabled: false,
  });

  return buttons;
}

export function drawPauseOverlay(
  ctx: CanvasRenderingContext2D,
  saveData: SaveData,
  hoverId: string | null
): UiButtonHitRect[] {
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = 'rgba(8, 10, 16, 0.78)';
  ctx.fillRect(0, 0, NATIVE_WIDTH, NATIVE_HEIGHT);

  const mw = 310;
  const mh = 318;
  const mx = Math.round((NATIVE_WIDTH - mw) / 2);
  const my = Math.round((NATIVE_HEIGHT - mh) / 2);
  drawPixelPanel(ctx, mx, my, mw, mh, 'rgba(11, 13, 18, 0.96)', '#475569', '#fbbf24');

  drawPixelText(ctx, 'PAUSE', 400, my + 12, '#f8fafc', 2, 'center', '#0b0d12');
  ctx.fillStyle = '#334155';
  ctx.fillRect(mx + 22, my + 34, mw - 44, 1);

  const goreLabel =
    saveData.goreLevel === 'moderate' ? 'GORE : MODÉRÉ' : 'GORE : EXTRÊME';

  const items: Array<{ id: string; label: string; accent: string }> = [
    { id: 'resume', label: 'REPRENDRE', accent: '#34d399' },
    { id: 'restart', label: 'RECOMMENCER', accent: '#fbbf24' },
    {
      id: 'toggle_layout',
      label: `CLAVIER : ${saveData.keyLayout.toUpperCase()}`,
      accent: '#38bdf8',
    },
    {
      id: 'toggle_audio',
      label: `AUDIO : ${saveData.muted ? 'OFF' : 'ON'}`,
      accent: '#a78bfa',
    },
    {
      id: 'toggle_gore',
      label: goreLabel,
      accent: '#ef4444',
    },
    { id: 'controls', label: 'CONTRÔLES', accent: '#38bdf8' },
    { id: 'menu', label: 'MENU PRINCIPAL', accent: '#ef4444' },
  ];

  const buttons: UiButtonHitRect[] = [];
  const bw = 258;
  const bh = 30;
  const bx = Math.round((NATIVE_WIDTH - bw) / 2);
  const startY = my + 46;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    buttons.push(
      drawButton(ctx, item.id, bx, startY + i * 37, bw, bh, item.label, {
        hovered: hoverId === item.id,
        accent: item.accent,
      })
    );
  }

  return buttons;
}

export function drawResultOverlay(
  ctx: CanvasRenderingContext2D,
  victory: boolean,
  chapterId: ChapterId,
  rank: Rank | null,
  score: number,
  kills: number,
  crits: number,
  timeSec: number,
  wave: number,
  hoverId: string | null,
  time: number
): UiButtonHitRect[] {
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = 'rgba(8, 10, 16, 0.85)';
  ctx.fillRect(0, 0, NATIVE_WIDTH, NATIVE_HEIGHT);

  const pw = 580;
  const ph = 344;
  const px = Math.round((NATIVE_WIDTH - pw) / 2);
  const py = Math.round((NATIVE_HEIGHT - ph) / 2);

  drawPixelPanel(
    ctx,
    px,
    py,
    pw,
    ph,
    'rgba(11, 13, 18, 0.96)',
    victory ? '#059669' : '#991b1b',
    victory ? '#fbbf24' : '#ef4444'
  );

  const headline = victory ? 'VICTOIRE DU BATAILLON' : 'SOLDAT TOMBÉ';
  drawPixelText(
    ctx,
    headline,
    400,
    py + 18,
    victory ? '#34d399' : '#ef4444',
    2,
    'center',
    '#0b0d12'
  );

  const summary = CHAPTER_SUMMARIES.find((s) => s.id === chapterId);
  const subLabel =
    chapterId === 'survival'
      ? `MODE SURVIE - VAGUE ${wave}`
      : summary
        ? sanitizePixelText(`CHAPITRE ${chapterId} - ${summary.title}`)
        : `CHAPITRE ${chapterId}`;
  drawPixelText(ctx, subLabel, 400, py + 44, '#fbbf24', 1, 'center', '#0b0d12');

  const showRank = rank !== null;
  const statsX = px + 26;
  const statsY = py + 66;
  const statsW = showRank ? 364 : pw - 52;
  const statsH = 190;

  drawPixelPanel(ctx, statsX, statsY, statsW, statsH, 'rgba(15, 20, 30, 0.88)', '#334155', '#64748b');

  const rows: Array<[string, string, string]> = [
    ['SCORE TOTAL', `${Math.max(0, Math.round(score))}`, '#fef08a'],
    ['TITANS ABATTUS', `${Math.max(0, kills)}`, '#f8fafc'],
    ['COUPS CRITIQUES', `${Math.max(0, crits)}`, '#fca5a5'],
    ['TEMPS ÉCOULÉ', formatTime(timeSec), '#a5f3fc'],
    ['VAGUE ATTEINTE', `${Math.max(1, wave)}`, '#cbd5e1'],
  ];

  for (let i = 0; i < rows.length; i++) {
    const [label, val, col] = rows[i];
    const ry = statsY + 18 + i * 34;
    drawPixelText(ctx, label, statsX + 18, ry, '#94a3b8', 1, 'left');
    drawPixelText(ctx, val, statsX + statsW - 18, ry - 2, col, 2, 'right');
    if (i < rows.length - 1) {
      ctx.fillStyle = 'rgba(51, 65, 85, 0.5)';
      ctx.fillRect(statsX + 14, ry + 18, statsW - 28, 1);
    }
  }

  if (showRank && rank) {
    const rx = statsX + statsW + 16;
    const rw = px + pw - 26 - rx;
    const rCol = getRankColor(rank);
    const pulse = Math.sin(time * 5) > 0;

    drawPixelPanel(
      ctx,
      rx,
      statsY,
      rw,
      statsH,
      'rgba(15, 20, 30, 0.92)',
      pulse ? rCol : '#475569',
      rCol
    );
    drawPixelText(
      ctx,
      'RANG',
      Math.round(rx + rw / 2),
      statsY + 18,
      '#cbd5e1',
      1,
      'center'
    );
    drawPixelText(
      ctx,
      rank,
      Math.round(rx + rw / 2),
      statsY + 62,
      rCol,
      7,
      'center',
      '#0b0d12'
    );
    const rankLabel =
      rank === 'S'
        ? 'LÉGENDAIRE'
        : rank === 'A'
          ? 'ÉLITE'
          : rank === 'B'
            ? 'VAILLANT'
            : 'SURVIVANT';
    drawPixelText(
      ctx,
      rankLabel,
      Math.round(rx + rw / 2),
      statsY + 154,
      rCol,
      1,
      'center'
    );
  }

  const buttons: UiButtonHitRect[] = [];
  const btnY = py + ph - 54;
  const btnH = 34;
  const hasNextChapter = victory && (chapterId === 1 || chapterId === 2);

  if (hasNextChapter) {
    buttons.push(
      drawButton(ctx, 'replay', px + 26, btnY, 156, btnH, 'REJOUER', {
        hovered: hoverId === 'replay',
        accent: '#fbbf24',
      })
    );
    buttons.push(
      drawButton(
        ctx,
        'next_chapter',
        px + 196,
        btnY,
        188,
        btnH,
        'CHAPITRE SUIVANT',
        {
          hovered: hoverId === 'next_chapter',
          active: true,
          accent: '#34d399',
        }
      )
    );
    buttons.push(
      drawButton(ctx, 'menu', px + 398, btnY, 156, btnH, 'MENU PRINCIPAL', {
        hovered: hoverId === 'menu',
        accent: '#94a3b8',
      })
    );
  } else {
    buttons.push(
      drawButton(ctx, 'replay', px + 68, btnY, 206, btnH, 'REJOUER', {
        hovered: hoverId === 'replay',
        active: true,
        accent: '#34d399',
        textScale: 2,
      })
    );
    buttons.push(
      drawButton(ctx, 'menu', px + 306, btnY, 206, btnH, 'MENU PRINCIPAL', {
        hovered: hoverId === 'menu',
        accent: '#94a3b8',
      })
    );
  }

  return buttons;
}

export function drawControlsOverlay(
  ctx: CanvasRenderingContext2D,
  keyLayout: KeyLayout,
  hoverId: string | null
): UiButtonHitRect[] {
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = 'rgba(8, 10, 16, 0.88)';
  ctx.fillRect(0, 0, NATIVE_WIDTH, NATIVE_HEIGHT);

  const pw = 720;
  const ph = 392;
  const px = Math.round((NATIVE_WIDTH - pw) / 2);
  const py = Math.round((NATIVE_HEIGHT - ph) / 2);

  drawPixelPanel(ctx, px, py, pw, ph, 'rgba(11, 13, 18, 0.96)', '#475569', '#38bdf8');

  drawPixelText(
    ctx,
    'CONTRÔLES DU HARNAIS ODM',
    400,
    py + 14,
    '#f8fafc',
    2,
    'center',
    '#0b0d12'
  );
  drawPixelText(
    ctx,
    `CONFIGURATION ACTIVE : ${keyLayout.toUpperCase()}`,
    400,
    py + 38,
    '#fbbf24',
    1,
    'center'
  );

  const upKey = keyLayout === 'azerty' ? 'Z' : 'W';
  const leftKey = keyLayout === 'azerty' ? 'Q' : 'A';

  const leftCol: Array<[string, string]> = [
    ['DÉPLACEMENT', `${leftKey} / D / FLÈCHES`],
    ['REMONTER LE CÂBLE', `${upKey} / HAUT`],
    ['DESCENDRE / TRAVERSER TOIT', 'S / BAS'],
    ['SAUT / BOOST GAZ ODM', 'ESPACE'],
    ['DASH-COUPE AÉRIEN AIMANTÉ', 'CLIC DROIT / E'],
    ['CONTRE-COUPE DE PRISE', 'CLIC / E / ESPACE'],
  ];

  const rightCol: Array<[string, string]> = [
    ['GRAPPIN ODM LONGUE PORTÉE', 'CLIC GAUCHE'],
    ['CONCENTRATION (RALENTI)', 'MAJ (SHIFT)'],
    ['RECHARGER LES LAMES', 'R'],
    ['LANCE FOUDROYANTE / TITAN', 'F'],
    ['BÂTIMENTS TRAVERSABLES', 'ANCRAGE SUR FAÇADES & TRONCS'],
    ['PAUSE / MENU', 'ÉCHAP / P'],
  ];

  const colW = 330;
  const colY = py + 54;
  const colH = 212;

  drawPixelPanel(ctx, px + 22, colY, colW, colH, 'rgba(15, 20, 30, 0.88)', '#2a3346', '#475569');
  drawPixelPanel(ctx, px + 368, colY, colW, colH, 'rgba(15, 20, 30, 0.88)', '#2a3346', '#475569');

  for (let i = 0; i < leftCol.length; i++) {
    const [action, key] = leftCol[i];
    const ry = colY + 12 + i * 33;
    drawPixelText(ctx, action, px + 34, ry, '#cbd5e1', 1, 'left');
    drawPixelText(ctx, key, px + 22 + colW - 12, ry + 11, '#7dd3fc', 1, 'right');
    if (i < leftCol.length - 1) {
      ctx.fillStyle = 'rgba(51, 65, 85, 0.45)';
      ctx.fillRect(px + 32, ry + 23, colW - 20, 1);
    }
  }

  for (let i = 0; i < rightCol.length; i++) {
    const [action, key] = rightCol[i];
    const ry = colY + 12 + i * 33;
    drawPixelText(ctx, action, px + 380, ry, '#cbd5e1', 1, 'left');
    drawPixelText(ctx, key, px + 368 + colW - 12, ry + 11, '#fcd34d', 1, 'right');
    if (i < rightCol.length - 1) {
      ctx.fillStyle = 'rgba(51, 65, 85, 0.45)';
      ctx.fillRect(px + 378, ry + 23, colW - 20, 1);
    }
  }

  // Tactical ODM flight & ground-danger reminder box
  const tipY = py + 274;
  drawPixelPanel(
    ctx,
    px + 22,
    tipY,
    pw - 44,
    56,
    'rgba(18, 26, 36, 0.9)',
    '#334155',
    '#34d399'
  );
  drawPixelText(
    ctx,
    'BÂTIMENTS TRAVERSABLES : ANCREZ LE GRAPPIN SUR LES FAÇADES ET TRONCS SANS ÊTRE BLOQUÉ.',
    400,
    tipY + 12,
    '#a7f3d0',
    1,
    'center'
  );
  drawPixelText(
    ctx,
    'VOL ODM : ENCHAÎNEZ LES DASH-COUPES SUR LA NUQUE ET ÉVITEZ LE SOL FACE AUX TITANS !',
    400,
    tipY + 32,
    '#fef3c7',
    1,
    'center'
  );

  const buttons: UiButtonHitRect[] = [];
  const btnY = py + ph - 48;
  buttons.push(
    drawButton(
      ctx,
      'toggle_layout',
      px + 64,
      btnY,
      276,
      32,
      'BASCULER AZERTY / QWERTY',
      {
        hovered: hoverId === 'toggle_layout',
        accent: '#fbbf24',
      }
    )
  );
  buttons.push(
    drawButton(ctx, 'back', px + 444, btnY, 212, 32, 'RETOUR', {
      hovered: hoverId === 'back',
      accent: '#38bdf8',
      textScale: 2,
    })
  );

  return buttons;
}
