import { drawPixelText } from './art/pixelFont';
import { Game } from './game';
import { NATIVE_HEIGHT, NATIVE_WIDTH } from './types';

function showErrorMessage(
  message: string,
  canvas: HTMLCanvasElement | null,
  ctx: CanvasRenderingContext2D | null
): void {
  if (ctx && canvas) {
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0b0d12';
    ctx.fillRect(0, 0, NATIVE_WIDTH, NATIVE_HEIGHT);
    const boxX = 80;
    const boxY = 170;
    const boxW = NATIVE_WIDTH - 160;
    const boxH = 110;
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(boxX, boxY, boxW, 2);
    ctx.fillRect(boxX, boxY + boxH - 2, boxW, 2);
    ctx.fillRect(boxX, boxY, 2, boxH);
    ctx.fillRect(boxX + boxW - 2, boxY, 2, boxH);
    drawPixelText(
      ctx,
      'ERREUR CRITIQUE',
      400,
      200,
      '#fef2f2',
      2,
      'center',
      '#0b0d12'
    );
    drawPixelText(
      ctx,
      message.slice(0, 88),
      400,
      236,
      '#fca5a5',
      1,
      'center',
      '#0b0d12'
    );
    return;
  }

  const host = document.getElementById('app') ?? document.body;
  if (host) {
    const panel = document.createElement('div');
    panel.style.color = '#fca5a5';
    panel.style.background = '#180c0f';
    panel.style.border = '2px solid #ef4444';
    panel.style.padding = '16px 24px';
    panel.style.fontFamily = 'monospace';
    panel.style.maxWidth = '540px';
    panel.textContent = `Erreur d'initialisation : ${message}`;
    host.appendChild(panel);
  }
}

function bootstrap(): void {
  const canvasEl = document.getElementById('game-canvas');
  const canvas = canvasEl instanceof HTMLCanvasElement ? canvasEl : null;
  if (!canvas) {
    showErrorMessage('Canvas #game-canvas introuvable.', null, null);
    return;
  }

  canvas.width = NATIVE_WIDTH;
  canvas.height = NATIVE_HEIGHT;

  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    showErrorMessage('Contexte Canvas 2D indisponible.', canvas, null);
    return;
  }

  ctx.imageSmoothingEnabled = false;

  let game: Game;
  try {
    game = new Game(canvas, ctx);
    game.render();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[main] Failed to initialize game:', err);
    showErrorMessage(msg, canvas, ctx);
    return;
  }

  let lastTimeMs = performance.now();
  let rafId = 0;
  let stopped = false;

  const frame = (nowMs: number): void => {
    if (stopped) return;
    const deltaSec = Number.isFinite(nowMs - lastTimeMs)
      ? (nowMs - lastTimeMs) / 1000
      : 0;
    const rawDt = Math.max(0, Math.min(0.05, deltaSec));
    lastTimeMs = Number.isFinite(nowMs) ? nowMs : lastTimeMs;

    try {
      game.update(rawDt);
      game.render();
    } catch (err) {
      stopped = true;
      if (rafId) {
        cancelAnimationFrame(rafId);
      }
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[main] Runtime error in game loop:', err);
      showErrorMessage(msg, canvas, ctx);
      return;
    }

    rafId = requestAnimationFrame(frame);
  };

  rafId = requestAnimationFrame(frame);
}

bootstrap();
