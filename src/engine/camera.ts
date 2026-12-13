import {
  CameraState,
  NATIVE_HEIGHT,
  NATIVE_WIDTH,
  PlayerState,
  TitanState,
  Vec2,
} from '../types';

export function createCamera(x = 0, y = 0): CameraState {
  return {
    x,
    y,
    zoom: 1,
    targetZoom: 1,
    shake: 0,
    hitstopTimer: 0,
    targetX: x,
    targetY: y,
  };
}

export function updateCamera(
  camera: CameraState,
  player: PlayerState,
  aimWorld: Vec2,
  levelWidth: number,
  levelHeight: number,
  dt: number,
  titans?: TitanState[]
): void {
  if (!Number.isFinite(camera.zoom) || camera.zoom <= 0) {
    camera.zoom = 1;
  }
  if (!Number.isFinite(camera.targetZoom) || camera.targetZoom <= 0) {
    camera.targetZoom = 0.94;
  }

  const px = player.x + player.w / 2;
  const py = player.y + player.h / 2;

  const safeAimX = Number.isFinite(aimWorld.x) ? aimWorld.x : px;
  const safeAimY = Number.isFinite(aimWorld.y) ? aimWorld.y : py;
  const safeVx = Number.isFinite(player.vx) ? player.vx : 0;
  const safeVy = Number.isFinite(player.vy) ? player.vy : 0;
  const speed = Math.hypot(safeVx, safeVy);

  let desiredZoom = 0.94;

  // Zoom out smoothly when flying at high ODM velocity.
  if (speed > 260) {
    const speedFactor = Math.min(1, (speed - 260) / 260);
    desiredZoom -= speedFactor * 0.12;
  }

  // Zoom out slightly at high altitude so rooftops and Titans below stay visible.
  if (levelHeight > NATIVE_HEIGHT) {
    const altThreshold = levelHeight * 0.56;
    if (py < altThreshold) {
      const altFactor = Math.min(1, (altThreshold - py) / (levelHeight * 0.36));
      desiredZoom -= altFactor * 0.08;
    }
  }

  // Zoom out near giant Titans and Bosses (especially the Colossal Titan).
  if (titans && titans.length > 0) {
    for (const titan of titans) {
      if (titan.aiState === 'dead') continue;
      const tx = titan.x + titan.width * 0.5;
      const ty = titan.y + titan.height * 0.5;
      const dist = Math.hypot(tx - px, ty - py);
      if (!Number.isFinite(dist)) continue;

      if (titan.kind === 'colossal_titan') {
        if (dist < 820) {
          const prox = Math.max(0, Math.min(1, 1 - dist / 820));
          desiredZoom = Math.min(desiredZoom, 0.88 - prox * 0.10);
        }
      } else if (titan.isBoss || titan.height >= 175) {
        if (dist < 460) {
          const prox = Math.max(0, Math.min(1, 1 - dist / 460));
          desiredZoom = Math.min(desiredZoom, 0.92 - prox * 0.12);
        }
      } else if (titan.height >= 110 && dist < 320) {
        const prox = Math.max(0, Math.min(1, 1 - dist / 320));
        desiredZoom = Math.min(desiredZoom, 0.93 - prox * 0.07);
      }
    }
  }

  camera.targetZoom = Math.max(0.78, Math.min(1.0, desiredZoom));

  if (Number.isFinite(dt) && dt > 0) {
    const zoomAlpha = 1 - Math.exp(-4.2 * dt);
    camera.zoom = Math.max(
      0.78,
      Math.min(1.0, camera.zoom + (camera.targetZoom - camera.zoom) * zoomAlpha)
    );
  } else {
    camera.zoom = Math.max(0.78, Math.min(1.0, camera.zoom));
  }

  const safeZoom = Number.isFinite(camera.zoom) && camera.zoom > 0 ? camera.zoom : 1;
  const viewW = NATIVE_WIDTH / safeZoom;
  const viewH = NATIVE_HEIGHT / safeZoom;
  const maxCamX = Math.max(0, levelWidth - viewW);
  const maxCamY = Math.max(0, levelHeight - viewH);

  const aimLeadX = Math.max(-92, Math.min(92, (safeAimX - px) * 0.2));
  const aimLeadY = Math.max(-54, Math.min(54, (safeAimY - py) * 0.16));
  const velLeadX = Math.max(-48, Math.min(48, safeVx * 0.1));
  const velLeadY = Math.max(-28, Math.min(28, safeVy * 0.06));

  camera.targetX = Math.max(
    0,
    Math.min(maxCamX, px + aimLeadX + velLeadX - viewW / 2)
  );
  camera.targetY = Math.max(
    0,
    Math.min(maxCamY, py + aimLeadY + velLeadY - viewH / 2)
  );

  if (Number.isFinite(dt) && dt > 0) {
    const alpha = 1 - Math.exp(-9.5 * dt);
    camera.x = Math.max(
      0,
      Math.min(maxCamX, camera.x + (camera.targetX - camera.x) * alpha)
    );
    camera.y = Math.max(
      0,
      Math.min(maxCamY, camera.y + (camera.targetY - camera.y) * alpha)
    );

    if (camera.shake > 0) {
      camera.shake = Math.max(
        0,
        camera.shake * Math.exp(-10 * dt) - 4 * dt
      );
    }
  } else {
    camera.x = Math.max(0, Math.min(maxCamX, camera.x));
    camera.y = Math.max(0, Math.min(maxCamY, camera.y));
  }
}

export function addShake(camera: CameraState, amount: number): void {
  if (!Number.isFinite(amount) || amount <= 0) return;
  camera.shake = Math.min(16, Math.max(0, camera.shake) + amount);
}

export function triggerHitstop(camera: CameraState, durationSec: number): void {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return;
  camera.hitstopTimer = Math.max(camera.hitstopTimer, durationSec);
}
