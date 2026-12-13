import { CHARACTERS, PHYSICS } from '../config';
import {
  AudioCallbacks,
  CharacterId,
  InputSnapshot,
  PlayerState,
  Rect,
  SolidPlatform,
  SupplyStation,
  ThunderSpear,
  TitanPartHitbox,
  TitanPartName,
  TitanState,
  Vec2,
  VfxCallbacks,
} from '../types';
import {
  distPointToRect,
  findGrappleAnchor,
  findTitanPartAtPoint,
  resolvePlatformCollisions,
  segmentIntersectsRect,
  stepOdmRope,
} from './physics';

export type SlashHitCallback = (
  titan: TitanState,
  part: TitanPartHitbox,
  damage: number,
  impactSpeed: number,
  isSpinSlash: boolean,
  isAttackTitan: boolean
) => void;

const SOLDIER_W = 14;
const SOLDIER_H = 26;
const TITAN_W = 46;
const TITAN_H = 92;
const CLOAK_NODE_COUNT = 9;

const SLASH_PART_PRIORITY: readonly TitanPartName[] = [
  'nape',
  'eyes',
  'legs',
  'hand',
  'body',
];

const DASH_WEAKPOINTS: ReadonlySet<TitanPartName> = new Set([
  'nape',
  'eyes',
  'legs',
]);

let nextThunderSpearId = 1;

function createInitialCloakNodes(x: number, y: number): Vec2[] {
  const nodes: Vec2[] = [];
  for (let i = 0; i < CLOAK_NODE_COUNT; i++) {
    nodes.push({ x: x + SOLDIER_W / 2 - i * 1.8, y: y + 6 + i * 1.6 });
  }
  return nodes;
}

export function createPlayer(
  characterId: CharacterId,
  spawnX: number,
  spawnY: number
): PlayerState {
  const cfg = CHARACTERS[characterId];
  return {
    id: characterId,
    x: spawnX,
    y: spawnY,
    vx: 0,
    vy: 0,
    w: SOLDIER_W,
    h: SOLDIER_H,
    facing: 1,
    onGround: false,
    state: 'idle',
    stateTimer: 0,
    hp: cfg.maxHp,
    maxHp: cfg.maxHp,
    gas: cfg.maxGas,
    maxGas: cfg.maxGas,
    bladeDurability: cfg.maxBladeDurability,
    maxBladeDurability: cfg.maxBladeDurability,
    reserveBlades: cfg.maxReserveBlades,
    maxReserveBlades: cfg.maxReserveBlades,
    focus: cfg.maxFocus,
    maxFocus: cfg.maxFocus,
    focusActive: false,
    rage: 0,
    maxRage: 100,
    titanTimer: 0,
    thunderSpears: 0,
    maxThunderSpears: cfg.maxThunderSpears,
    grapple: {
      active: false,
      anchor: { x: spawnX + SOLDIER_W / 2, y: spawnY + SOLDIER_H / 2 },
      ropeLength: 0,
      targetTitanId: null,
      targetPart: null,
      dualOffset: 0,
    },
    slashCooldown: 0,
    slashTimer: 0,
    slashAngle: 0,
    isSpinSlash: false,
    dashSlashTimer: 0,
    dashTarget: null,
    invulnTimer: 0,
    grabbedByTitanId: null,
    grabTimer: 0,
    devourProgress: 0,
    escapeProgress: 0,
    escapeRequired: PHYSICS.escapeRequired,
    cloakNodes: createInitialCloakNodes(spawnX, spawnY),
    animTime: 0,
    score: 0,
    combo: 0,
    comboTimer: 0,
    maxCombo: 0,
    kills: 0,
    crits: 0,
    damageTaken: 0,
  };
}

function resizePlayerKeepFeet(
  player: PlayerState,
  newW: number,
  newH: number,
  levelWidth: number
): void {
  if (player.w === newW && player.h === newH) return;
  const bottom = player.y + player.h;
  const centerX = player.x + player.w / 2;
  player.w = newW;
  player.h = newH;
  player.x = Math.max(0, Math.min(levelWidth - newW, centerX - newW / 2));
  player.y = bottom - newH;
}

function clampPlayerBounds(
  player: PlayerState,
  levelWidth: number,
  levelHeight: number
): void {
  if (player.x < 0) {
    player.x = 0;
    if (player.vx < 0) player.vx = 0;
  } else if (player.x > levelWidth - player.w) {
    player.x = Math.max(0, levelWidth - player.w);
    if (player.vx > 0) player.vx = 0;
  }

  if (player.y < 0) {
    player.y = 0;
    if (player.vy < 0) player.vy = 0;
  } else if (player.y + player.h > levelHeight) {
    player.y = Math.max(0, levelHeight - player.h);
    if (player.vy > 0) player.vy = 0;
    player.onGround = true;
  }
}

function updateCloakNodes(player: PlayerState, dt: number): void {
  const neckX = player.x + player.w / 2 - player.facing * 3;
  const neckY = player.y + 6;

  while (player.cloakNodes.length < CLOAK_NODE_COUNT) {
    player.cloakNodes.push({ x: neckX, y: neckY });
  }
  if (player.cloakNodes.length > CLOAK_NODE_COUNT) {
    player.cloakNodes.length = CLOAK_NODE_COUNT;
  }

  player.cloakNodes[0].x = neckX;
  player.cloakNodes[0].y = neckY;

  const segLen = 3.2;
  for (let i = 1; i < CLOAK_NODE_COUNT; i++) {
    const prev = player.cloakNodes[i - 1];
    const node = player.cloakNodes[i];

    if (!Number.isFinite(node.x) || !Number.isFinite(node.y)) {
      node.x = prev.x - player.facing * segLen;
      node.y = prev.y + 1;
      continue;
    }

    node.x +=
      (-player.facing * 24 -
        player.vx * 0.08 +
        Math.cos(player.animTime * 9 + i * 0.9) * 10) *
      dt;
    node.y +=
      (28 - player.vy * 0.05 + Math.sin(player.animTime * 12 + i * 1.2) * 14) *
      dt;

    const dx = node.x - prev.x;
    const dy = node.y - prev.y;
    const dist = Math.hypot(dx, dy);

    if (!Number.isFinite(dist) || dist < 1e-4) {
      node.x = prev.x - player.facing * segLen;
      node.y = prev.y + 1;
    } else if (dist > segLen) {
      node.x = prev.x + (dx / dist) * segLen;
      node.y = prev.y + (dy / dist) * segLen;
    }
  }
}

function isStandingOnOneWay(
  player: PlayerState,
  solids: SolidPlatform[]
): boolean {
  const feetY = player.y + player.h;
  for (const solid of solids) {
    const isOneWay = Boolean(solid.oneWay) && solid.kind !== 'ground';
    if (!isOneWay) continue;
    const horizOverlap =
      player.x < solid.x + solid.w && player.x + player.w > solid.x;
    if (horizOverlap && Math.abs(feetY - solid.y) <= 2.5) {
      return true;
    }
  }
  return false;
}

function strikeTitansInCircle(
  center: Vec2,
  radius: number,
  titans: TitanState[],
  damage: number,
  impactSpeed: number,
  isSpinSlash: boolean,
  isAttackTitan: boolean,
  onHitTitan: SlashHitCallback
): boolean {
  let hitAny = false;
  for (const titan of titans) {
    if (titan.aiState === 'dying' || titan.aiState === 'dead') continue;

    let hitPart: TitanPartHitbox | null = null;
    for (const partName of SLASH_PART_PRIORITY) {
      const hb = titan.hitboxes.find(
        (h) => h.active && h.part === partName && distPointToRect(center, h.rect) <= radius
      );
      if (hb) {
        hitPart = hb;
        break;
      }
    }

    if (hitPart) {
      onHitTitan(
        titan,
        hitPart,
        damage,
        impactSpeed,
        isSpinSlash,
        isAttackTitan
      );
      hitAny = true;
    }
  }
  return hitAny;
}

function applyBladeWear(
  player: PlayerState,
  wear: number,
  x: number,
  y: number,
  vfx: VfxCallbacks,
  audio: AudioCallbacks
): void {
  player.bladeDurability = Math.max(0, player.bladeDurability - wear);
  if (player.bladeDurability === 0) {
    audio.playBladeBreak();
    vfx.spawnSparkBurst(x, y, 8);
    vfx.spawnFloatingText(x, y - 12, 'LAME BRISÉE !', '#f87171', 1);
  }
}

function clampVecToRect(pos: Vec2, rect: Rect): Vec2 {
  return {
    x: Math.max(rect.x, Math.min(rect.x + rect.w, pos.x)),
    y: Math.max(rect.y, Math.min(rect.y + rect.h, pos.y)),
  };
}

function updateSupplyStations(
  player: PlayerState,
  supplyStations: SupplyStation[],
  vfx: VfxCallbacks,
  audio: AudioCallbacks,
  dt: number
): void {
  for (const station of supplyStations) {
    station.cooldown = Math.max(0, station.cooldown - dt);
    if (station.cooldown > 0 || player.hp <= 0) continue;

    const px = player.x + player.w / 2;
    const py = player.y + player.h / 2;
    const dist = Math.min(
      Math.hypot(px - station.x, py - (station.y - 10)),
      Math.hypot(px - station.x, py - station.y)
    );
    if (dist > 54) continue;

    const needsRefill =
      player.gas < player.maxGas ||
      player.reserveBlades < player.maxReserveBlades ||
      player.hp < player.maxHp ||
      (station.grantsSpears && player.thunderSpears < player.maxThunderSpears);

    if (!needsRefill) continue;

    player.gas = player.maxGas;
    player.reserveBlades = player.maxReserveBlades;
    if (player.bladeDurability <= 0) {
      player.bladeDurability = player.maxBladeDurability;
    }
    player.hp = Math.min(player.maxHp, player.hp + 30);
    if (station.grantsSpears) {
      player.thunderSpears = player.maxThunderSpears;
    }
    station.cooldown = station.maxCooldown;

    vfx.spawnParticles(station.x, station.y - 8, 10, 'spark', '#4ade80', 80);
    vfx.spawnFloatingText(
      station.x,
      station.y - 20,
      'RAVITAILLEMENT!',
      '#4ade80',
      1
    );
    audio.playReload();
  }
}

export function updatePlayer(
  player: PlayerState,
  input: InputSnapshot,
  solids: SolidPlatform[],
  titans: TitanState[],
  supplyStations: SupplyStation[],
  spears: ThunderSpear[],
  levelWidth: number,
  levelHeight: number,
  vfx: VfxCallbacks,
  audio: AudioCallbacks,
  onHitTitan: SlashHitCallback,
  dt: number,
  worldTimeScale: number
): void {
  if (!Number.isFinite(dt) || dt <= 0) return;
  if (!Number.isFinite(player.vx)) player.vx = 0;
  if (!Number.isFinite(player.vy)) player.vy = 0;

  const cfg = CHARACTERS[player.id];
  player.animTime += dt;

  // Tick supply station cooldowns every frame regardless of player state.
  updateSupplyStations(player, supplyStations, vfx, audio, dt);

  if (player.hp <= 0 || player.state === 'dead') {
    player.hp = 0;
    player.state = 'dead';
    player.grapple.active = false;
    player.focusActive = false;
    player.grabbedByTitanId = null;
    player.dashSlashTimer = 0;
    player.dashTarget = null;
    player.vy = Math.min(PHYSICS.maxFallSpeed, player.vy + PHYSICS.gravity * dt);
    resolvePlatformCollisions(player, solids, dt, false);
    clampPlayerBounds(player, levelWidth, levelHeight);
    updateCloakNodes(player, dt);
    return;
  }

  // Cooldown & status timers.
  if (player.invulnTimer > 0) {
    player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  }
  if (player.slashCooldown > 0) {
    player.slashCooldown = Math.max(0, player.slashCooldown - dt);
  }
  if (player.slashTimer > 0) {
    player.slashTimer = Math.max(0, player.slashTimer - dt);
  }
  if (player.dashSlashTimer > 0) {
    player.dashSlashTimer = Math.max(0, player.dashSlashTimer - dt);
    if (player.dashSlashTimer === 0) {
      player.dashTarget = null;
    }
  }
  if (player.stateTimer > 0) {
    player.stateTimer = Math.max(0, player.stateTimer - dt);
  }
  if (player.comboTimer > 0) {
    player.comboTimer = Math.max(0, player.comboTimer - dt);
    if (player.comboTimer === 0) {
      player.combo = 0;
    }
  }
  if (
    cfg.hasTitanTransform &&
    player.titanTimer <= 0 &&
    player.comboTimer <= 0 &&
    player.rage > 0 &&
    player.rage < player.maxRage
  ) {
    player.rage = Math.max(0, player.rage - PHYSICS.rageDecayRate * dt);
  }

  // Focus Slow-Mo (real-time drain independent of slow-motion worldTimeScale).
  if (input.focusHeld && player.focus > 4 && player.grabbedByTitanId === null) {
    player.focusActive = true;
    const safeTimeScale = Number.isFinite(worldTimeScale)
      ? Math.max(0.1, worldTimeScale)
      : 1;
    const realDt = dt / safeTimeScale;
    player.focus = Math.max(0, player.focus - PHYSICS.focusDrainRate * realDt);
    if (player.focus <= 4) {
      player.focusActive = false;
    }
  } else {
    player.focusActive = false;
    player.focus = Math.min(
      player.maxFocus,
      player.focus + PHYSICS.focusRegenRate * dt
    );
  }

  // Handle Grabbed State -> Lift -> Fatal Devour vs Finger-Cut Escape.
  if (player.grabbedByTitanId !== null) {
    const grabber = titans.find((t) => t.id === player.grabbedByTitanId);
    if (
      !grabber ||
      grabber.aiState === 'dying' ||
      grabber.aiState === 'dead' ||
      grabber.aiState === 'blind' ||
      grabber.aiState === 'kneel' ||
      grabber.aiState === 'recover'
    ) {
      player.grabbedByTitanId = null;
      player.grabTimer = 0;
      player.escapeProgress = 0;
      player.devourProgress = 0;
      player.state = player.onGround ? 'idle' : 'fall';
    } else {
      player.state = 'grabbed';
      player.grapple.active = false;
      player.grapple.targetTitanId = null;
      player.grapple.targetPart = null;
      player.dashSlashTimer = 0;
      player.dashTarget = null;
      player.vx = 0;
      player.vy = 0;
      player.onGround = false;

      if (
        grabber.grabHandPos &&
        Number.isFinite(grabber.grabHandPos.x) &&
        Number.isFinite(grabber.grabHandPos.y)
      ) {
        player.x = grabber.grabHandPos.x - player.w / 2;
        player.y = grabber.grabHandPos.y - player.h / 2;
      } else {
        const handHb = grabber.hitboxes.find((h) => h.part === 'hand');
        const bodyHb = grabber.hitboxes.find((h) => h.part === 'body');
        const holdRect = handHb?.rect ?? bodyHb?.rect;
        if (holdRect) {
          player.x = holdRect.x + holdRect.w / 2 - player.w / 2;
          player.y = holdRect.y + holdRect.h / 2 - player.h / 2;
        } else {
          player.x =
            grabber.x +
            grabber.width / 2 +
            grabber.facing * (grabber.width * 0.35) -
            player.w / 2;
          player.y = grabber.y + grabber.height * 0.35;
        }
      }

      const prevGrabTimer = player.grabTimer;
      player.grabTimer = Math.max(0, player.grabTimer - dt);
      const devourDuration = Math.max(0.1, PHYSICS.grabDevourDuration);
      player.devourProgress = Math.max(
        0,
        Math.min(1, 1 - player.grabTimer / devourDuration)
      );

      vfx.triggerDevourVignette(0.35 + player.devourProgress * 0.65);

      const beatInterval = player.devourProgress > 0.55 ? 0.34 : 0.48;
      if (
        Math.floor(prevGrabTimer / beatInterval) >
        Math.floor(player.grabTimer / beatInterval)
      ) {
        audio.playHeartbeat();
      }

      const hasBlade =
        player.bladeDurability > 0 || player.reserveBlades > 0;
      if (input.slashPressed || input.grapplePressed || input.jumpPressed) {
        if (!hasBlade) {
          if (input.slashPressed) {
            audio.playDeflect();
            vfx.spawnFloatingText(
              player.x + player.w / 2,
              player.y - 10,
              'PLUS DE LAMES !',
              '#f87171',
              1
            );
          }
        } else {
          if (player.bladeDurability <= 0 && player.reserveBlades > 0) {
            player.bladeDurability = player.maxBladeDurability;
            player.reserveBlades -= 1;
            audio.playReload();
          }
          player.escapeProgress += 1;
          vfx.spawnSparkBurst(
            player.x + player.w / 2,
            player.y + player.h / 2,
            4
          );
        }
      }

      if (hasBlade && player.escapeProgress >= player.escapeRequired) {
        const px = player.x + player.w / 2;
        const py = player.y + player.h / 2;
        const sprayAngle = grabber.facing > 0 ? -0.45 : Math.PI + 0.45;

        vfx.spawnGoreChunks(px, py, 4, 'finger');
        vfx.spawnArterialSpray(px, py, sprayAngle, 1.8);
        vfx.spawnSlashArc(px, py, sprayAngle, 34, false, cfg.accentColor);
        vfx.spawnSparkBurst(px, py, 8);
        vfx.spawnFloatingText(
          px,
          player.y - 10,
          'DOIGTS TRANCHÉS!',
          '#facc15',
          1.1
        );
        audio.playFleshSlice(true);

        player.grabbedByTitanId = null;
        player.grabTimer = 0;
        player.escapeProgress = 0;
        player.devourProgress = 0;
        player.invulnTimer = 1.25;
        player.vy = -340;
        player.vx = -grabber.facing * 145;
        player.state = 'jump';

        grabber.aiState = 'recover';
        grabber.aiTimer = 1.4;
      } else if (player.grabTimer <= 0) {
        const mx =
          grabber.mouthPos && Number.isFinite(grabber.mouthPos.x)
            ? grabber.mouthPos.x
            : player.x + player.w / 2;
        const my =
          grabber.mouthPos && Number.isFinite(grabber.mouthPos.y)
            ? grabber.mouthPos.y
            : player.y + player.h / 2;

        grabber.aiState = 'devour';
        grabber.devourTimer = 1.35;

        player.hp = 0;
        player.state = 'dead';
        player.grabbedByTitanId = null;
        player.grabTimer = 0;
        player.escapeProgress = 0;
        player.devourProgress = 1;
        player.x = mx - player.w / 2;
        player.y = my - player.h / 2;

        audio.playDevourCrunch();
        vfx.spawnArterialSpray(mx, my, -Math.PI / 2, 2.6);
        vfx.spawnGoreChunks(mx, my, 12, 'meat');
        vfx.triggerDevourVignette(1.0);
        vfx.flashScreen('#991b1b', 0.72);
        vfx.spawnFloatingText(mx, my - 16, 'DÉVORÉ!', '#ef4444', 1.3);
      }

      clampPlayerBounds(player, levelWidth, levelHeight);
      updateCloakNodes(player, dt);
      return;
    }
  }

  const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);

  // Eren Attack Titan Transformation activation via [F].
  if (
    input.specialPressed &&
    cfg.hasTitanTransform &&
    player.rage >= player.maxRage &&
    player.titanTimer <= 0
  ) {
    player.titanTimer = PHYSICS.titanTransformDuration;
    player.rage = 0;
    player.invulnTimer = 1.2;
    player.grapple.active = false;
    player.grapple.targetTitanId = null;
    player.grapple.targetPart = null;
    player.stateTimer = 0;
    resizePlayerKeepFeet(player, TITAN_W, TITAN_H, levelWidth);
    player.state = 'attack_titan';

    const cx = player.x + player.w / 2;
    vfx.spawnLightning(
      cx,
      Math.max(0, player.y - 160),
      cx,
      player.y + 12,
      '#facc15',
      3
    );
    vfx.flashScreen('#fde047', 0.45);
    vfx.spawnTitanSteam(player.x, player.y, player.w, player.h, 16);
    vfx.spawnFloatingText(
      cx,
      player.y - 12,
      'TITAN ASSAILLANT!',
      '#facc15',
      1.2
    );
    audio.playTransform();

    resolvePlatformCollisions(player, solids, dt, false);
    clampPlayerBounds(player, levelWidth, levelHeight);
    updateCloakNodes(player, dt);
    return;
  }

  // Handle Eren Attack Titan Mode.
  if (player.titanTimer > 0) {
    player.titanTimer = Math.max(0, player.titanTimer - dt);

    if (player.titanTimer > 0) {
      resizePlayerKeepFeet(player, TITAN_W, TITAN_H, levelWidth);
      player.state = 'attack_titan';
      player.grapple.active = false;
      player.grapple.targetTitanId = null;
      player.grapple.targetPart = null;

      if (moveDir !== 0) {
        player.facing = moveDir as 1 | -1;
        const targetVx = moveDir * 195;
        const accel = (player.onGround ? 1200 : 580) * dt;
        if (player.vx < targetVx) {
          player.vx = Math.min(targetVx, player.vx + accel);
        } else if (player.vx > targetVx) {
          player.vx = Math.max(targetVx, player.vx - accel);
        }
      } else if (player.onGround) {
        player.vx *= Math.pow(PHYSICS.groundFriction, dt * 60);
        if (Math.abs(player.vx) < 2) player.vx = 0;
      }

      // Heavy punch on slashPressed (65 dmg, isAttackTitan = true).
      if (input.slashPressed && player.slashCooldown <= 0) {
        const cx = player.x + player.w / 2;
        const cy = player.y + player.h * 0.38;
        const aimDx = input.mouseWorld.x - cx;
        const aimDy = input.mouseWorld.y - cy;
        const aimLen = Math.hypot(aimDx, aimDy);
        const angle =
          Number.isFinite(aimLen) && aimLen > 2
            ? Math.atan2(aimDy, aimDx)
            : player.facing > 0
              ? 0
              : Math.PI;
        if (Number.isFinite(aimDx) && Math.abs(aimDx) > 4) {
          player.facing = aimDx >= 0 ? 1 : -1;
        }

        player.slashAngle = angle;
        player.slashCooldown = 0.34;
        player.slashTimer = 0.22;
        player.isSpinSlash = false;
        player.vx += Math.cos(angle) * 105;

        const punchCenter: Vec2 = {
          x: cx + Math.cos(angle) * 28,
          y: cy + Math.sin(angle) * 20,
        };
        strikeTitansInCircle(
          punchCenter,
          64,
          titans,
          65,
          240,
          false,
          true,
          onHitTitan
        );

        vfx.spawnSlashArc(
          cx + Math.cos(angle) * 20,
          cy + Math.sin(angle) * 16,
          angle,
          54,
          false,
          '#fde047'
        );
        vfx.spawnSparkBurst(punchCenter.x, punchCenter.y, 7);
        audio.playSlash(false);
        audio.playTitanStep(true);
      }

      // Leaping ground smash on jumpPressed.
      if (input.jumpPressed) {
        const fx = player.x + player.w / 2;
        const fy = player.y + player.h;
        if (player.onGround) {
          const leapDir = moveDir !== 0 ? moveDir : player.facing;
          player.vy = -310;
          player.vx += leapDir * 155;
          player.onGround = false;
          player.stateTimer = 0.75; // Armed for landing smash.
          vfx.spawnParticles(fx, fy, 10, 'dust', '#eab308', 110);
          audio.playTitanStep(true);
        } else {
          // Mid-air dive slam.
          player.vy = Math.max(player.vy, 380);
          player.stateTimer = 0.75;
        }
      }

      player.vy = Math.min(PHYSICS.maxFallSpeed, player.vy + PHYSICS.gravity * dt);
      const wasAirborne = !player.onGround;
      resolvePlatformCollisions(player, solids, dt, false);
      clampPlayerBounds(player, levelWidth, levelHeight);

      if (wasAirborne && player.onGround && player.stateTimer > 0) {
        player.stateTimer = 0;
        const fx = player.x + player.w / 2;
        const fy = player.y + player.h;
        vfx.spawnParticles(fx, fy, 16, 'dust', '#eab308', 140);
        vfx.spawnSparkBurst(fx, fy - 4, 10);
        vfx.spawnFloatingText(fx, player.y - 8, 'FRACAS TITAN !', '#fde047', 1);
        audio.playTitanStep(true);
        strikeTitansInCircle(
          { x: fx, y: fy - 18 },
          84,
          titans,
          65,
          240,
          false,
          true,
          onHitTitan
        );
      }

      updateCloakNodes(player, dt);
      return;
    }

    // Reverting back to human soldier safely.
    resizePlayerKeepFeet(player, SOLDIER_W, SOLDIER_H, levelWidth);
    player.invulnTimer = Math.max(player.invulnTimer, 0.8);
    player.stateTimer = 0;
    vfx.spawnTitanSteam(player.x, player.y, TITAN_W, TITAN_H, 12);
  }

  // Ensure soldier dimensions are restored if titanTimer was reset externally.
  if (player.w !== SOLDIER_W || player.h !== SOLDIER_H) {
    resizePlayerKeepFeet(player, SOLDIER_W, SOLDIER_H, levelWidth);
  }

  if (moveDir !== 0) {
    player.facing = moveDir as 1 | -1;
  }

  // Special: Launch Thunder Spear if available.
  if (input.specialPressed && player.thunderSpears > 0) {
    const cx = player.x + player.w / 2;
    const cy = player.y + player.h / 2;
    let dx = input.mouseWorld.x - cx;
    let dy = input.mouseWorld.y - cy;
    let len = Math.hypot(dx, dy);
    if (!Number.isFinite(len) || len < 1e-4) {
      dx = player.facing;
      dy = -0.1;
      len = Math.hypot(dx, dy);
    }
    const ux = dx / len;
    const uy = dy / len;
    const angle = Math.atan2(uy, ux);

    spears.push({
      id: nextThunderSpearId++,
      x: cx,
      y: cy,
      vx: ux * PHYSICS.thunderSpearSpeed,
      vy: uy * PHYSICS.thunderSpearSpeed,
      angle,
      stuckTitanId: null,
      stuckOffset: { x: 0, y: 0 },
      fuseTimer: PHYSICS.thunderSpearFuse,
      exploded: false,
    });

    player.thunderSpears -= 1;
    vfx.spawnGasPuff(cx, cy, -ux * 60, -uy * 60, 6);
    audio.playThunderSpearLaunch();
  }

  // Blade Reload.
  if (
    input.reloadPressed &&
    player.reserveBlades > 0 &&
    player.bladeDurability < player.maxBladeDurability
  ) {
    player.bladeDurability = player.maxBladeDurability;
    player.reserveBlades -= 1;
    player.state = 'reload';
    player.stateTimer = 0.25;
    vfx.spawnSparkBurst(player.x + player.w / 2, player.y + 4, 4);
    vfx.spawnFloatingText(
      player.x + player.w / 2,
      player.y - 10,
      'LAMES RECHARGÉES!',
      '#38bdf8',
      1
    );
    audio.playReload();
  }

  // ODM Grapple fire & anchor tracking.
  if (input.grapplePressed) {
    const origin: Vec2 = {
      x: player.x + player.w / 2,
      y: player.y + player.h / 2,
    };
    const hint = findGrappleAnchor(
      origin,
      input.mouseWorld,
      cfg.grappleRange,
      solids,
      titans
    );

    if (hint.valid) {
      player.grapple.active = true;
      player.grapple.anchor = { x: hint.anchor.x, y: hint.anchor.y };
      player.grapple.ropeLength = Math.max(
        PHYSICS.minRopeLength,
        Math.hypot(hint.anchor.x - origin.x, hint.anchor.y - origin.y)
      );
      player.grapple.dualOffset = (player.grapple.dualOffset + 1) % 2;

      if (hint.isTitan) {
        const match = findTitanPartAtPoint(hint.anchor, titans);
        player.grapple.targetTitanId = match?.titanId ?? null;
        player.grapple.targetPart = match?.part ?? null;
      } else {
        player.grapple.targetTitanId = null;
        player.grapple.targetPart = null;
      }

      if (player.onGround && hint.anchor.y < origin.y - 6) {
        player.onGround = false;
        player.vy = Math.min(player.vy, -35);
      }

      vfx.spawnSparkBurst(hint.anchor.x, hint.anchor.y, 4);
      audio.playGrappleFire();
      audio.playGrappleLatch();
    }
  }

  const wasGrappling = player.grapple.active;
  if (player.grapple.active) {
    if (!input.grappleHeld) {
      // Slingshot release pop when letting go fast in mid-air.
      if (
        !player.onGround &&
        Number.isFinite(player.vx) &&
        Number.isFinite(player.vy) &&
        Math.hypot(player.vx, player.vy) > 160 &&
        player.vy > -180
      ) {
        player.vy = Math.min(player.vy, player.vy - 55);
      }
      player.grapple.active = false;
      player.grapple.targetTitanId = null;
      player.grapple.targetPart = null;
    } else if (player.grapple.targetTitanId !== null) {
      const targetTitan = titans.find(
        (t) => t.id === player.grapple.targetTitanId
      );
      if (
        !targetTitan ||
        targetTitan.aiState === 'dying' ||
        targetTitan.aiState === 'dead'
      ) {
        player.grapple.active = false;
        player.grapple.targetTitanId = null;
        player.grapple.targetPart = null;
      } else {
        const preferredHb =
          targetTitan.hitboxes.find(
            (h) => h.active && h.part === player.grapple.targetPart
          ) ?? targetTitan.hitboxes.find((h) => h.active && h.part === 'body');

        const shiftedAnchor: Vec2 = {
          x: player.grapple.anchor.x + targetTitan.vx * dt,
          y: player.grapple.anchor.y + targetTitan.vy * dt,
        };
        if (preferredHb) {
          player.grapple.anchor = clampVecToRect(shiftedAnchor, preferredHb.rect);
        } else {
          player.grapple.anchor = shiftedAnchor;
        }
      }
    }
  }

  // Drop-through one-way platform vs Jump vs Gas Boost.
  let dropThrough = false;
  if (input.down && input.jumpPressed && player.onGround) {
    if (isStandingOnOneWay(player, solids)) {
      dropThrough = true;
      player.onGround = false;
      player.y += 3;
      player.vy = Math.max(player.vy, 40);
    }
  }

  if (!dropThrough && input.jumpPressed) {
    if (player.onGround && !player.grapple.active) {
      player.vy = -cfg.jumpSpeed;
      player.onGround = false;
      player.state = 'jump';
      vfx.spawnParticles(
        player.x + player.w / 2,
        player.y + player.h,
        4,
        'dust',
        undefined,
        45
      );
    } else if (player.gas >= PHYSICS.gasBoostCost) {
      player.gas -= PHYSICS.gasBoostCost;
      const cx = player.x + player.w / 2;
      const cy = player.y + player.h / 2;
      let dx = input.mouseWorld.x - cx;
      let dy = input.mouseWorld.y - cy;
      let dist = Math.hypot(dx, dy);
      if (!Number.isFinite(dist) || dist < 4) {
        dx = player.facing;
        dy = -0.5;
        dist = Math.hypot(dx, dy);
      }
      const ux = dx / dist;
      const uy = dy / dist;
      const impulse = PHYSICS.gasBoostImpulse * cfg.boostMult;

      const proj = player.vx * ux + player.vy * uy;
      const targetAlong = Math.max(
        impulse,
        Math.min(PHYSICS.maxSpeed, proj + impulse * 0.72)
      );
      const perpX = player.vx - proj * ux;
      const perpY = player.vy - proj * uy;
      player.vx = perpX * 0.45 + ux * targetAlong;
      player.vy = perpY * 0.45 + uy * targetAlong;

      if (Math.abs(ux) > 0.1) {
        player.facing = ux >= 0 ? 1 : -1;
      }
      if (player.onGround && uy < 0) {
        player.onGround = false;
      }

      vfx.spawnGasPuff(cx, cy, -ux * 90, -uy * 90, 8);
      audio.playGasBoost();
    }
  }

  // Movement & Rope Physics.
  if (player.grapple.active) {
    stepOdmRope(player, dt, input.grappleHeld);
    if (moveDir !== 0) {
      player.vx += moveDir * PHYSICS.airAccel * 0.65 * dt;
    }
  } else if (player.onGround) {
    player.gas = Math.min(player.maxGas, player.gas + PHYSICS.gasRegenGround * dt);
    if (moveDir !== 0) {
      const targetVx = moveDir * cfg.moveSpeed;
      const accel = PHYSICS.groundAccel * dt;
      if (player.vx < targetVx) {
        player.vx = Math.min(targetVx, player.vx + accel);
      } else if (player.vx > targetVx) {
        player.vx = Math.max(targetVx, player.vx - accel);
      }
    } else {
      player.vx *= Math.pow(PHYSICS.groundFriction, dt * 60);
      if (Math.abs(player.vx) < 2) player.vx = 0;
    }
  } else {
    if (moveDir > 0 && player.vx < cfg.moveSpeed) {
      player.vx = Math.min(cfg.moveSpeed, player.vx + PHYSICS.airAccel * dt);
    } else if (moveDir < 0 && player.vx > -cfg.moveSpeed) {
      player.vx = Math.max(-cfg.moveSpeed, player.vx - PHYSICS.airAccel * dt);
    }
    player.vx *= Math.pow(PHYSICS.airDrag, dt * 60);
    player.vy = Math.min(PHYSICS.maxFallSpeed, player.vy + PHYSICS.gravity * dt);
  }

  // Clamp velocity caps.
  player.vx = Math.max(-PHYSICS.maxSpeed, Math.min(PHYSICS.maxSpeed, player.vx));
  player.vy = Math.max(
    -PHYSICS.maxSpeed,
    Math.min(PHYSICS.maxFallSpeed, player.vy)
  );
  if (player.grapple.active || player.vy < 0) {
    const totalSpeed = Math.hypot(player.vx, player.vy);
    if (Number.isFinite(totalSpeed) && totalSpeed > PHYSICS.maxSpeed) {
      const s = PHYSICS.maxSpeed / totalSpeed;
      player.vx *= s;
      player.vy *= s;
    }
  }

  // Speed-Scaled Slash, Auto-Reload & Magnetic Aerial Dash-Slash.
  if (input.slashPressed && player.slashCooldown <= 0) {
    const cx = player.x + player.w / 2;
    const cy = player.y + player.h / 2;

    if (player.bladeDurability <= 0) {
      if (player.reserveBlades > 0) {
        player.bladeDurability = player.maxBladeDurability;
        player.reserveBlades -= 1;
        player.slashCooldown = 0.2;
        player.state = 'reload';
        player.stateTimer = 0.2;
        vfx.spawnSparkBurst(cx, player.y + 6, 5);
        vfx.spawnFloatingText(
          cx,
          cy - 14,
          'AUTO-RECHARGE!',
          '#38bdf8',
          1
        );
        audio.playReload();
      } else {
        player.slashCooldown = 0.2;
        vfx.spawnFloatingText(cx, cy - 12, 'RECHARGER [R] !', '#f87171', 1);
        audio.playDeflect();
      }
    } else {
      const aimDx = input.mouseWorld.x - cx;
      const aimDy = input.mouseWorld.y - cy;
      const aimLen = Math.hypot(aimDx, aimDy);
      const hasFiniteAim = Number.isFinite(aimLen) && aimLen > 2;
      const aimUx = hasFiniteAim ? aimDx / aimLen : player.facing;
      const aimUy = hasFiniteAim ? aimDy / aimLen : 0;

      // Scan active living Titan hitboxes within dashSlashRange near player/aim.
      let dashWeakpoint: {
        titan: TitanState;
        hb: TitanPartHitbox;
        center: Vec2;
      } | null = null;

      if (!player.onGround || wasGrappling || player.grapple.active) {
        let bestScore = Infinity;
        for (const titan of titans) {
          if (titan.aiState === 'dying' || titan.aiState === 'dead') continue;
          for (let prio = 0; prio < SLASH_PART_PRIORITY.length; prio++) {
            const partName = SLASH_PART_PRIORITY[prio];
            if (!DASH_WEAKPOINTS.has(partName)) continue;

            for (const hb of titan.hitboxes) {
              if (!hb.active || hb.part !== partName) continue;

              const tx = hb.rect.x + hb.rect.w * 0.5;
              const ty = hb.rect.y + hb.rect.h * 0.5;
              const distRect = distPointToRect({ x: cx, y: cy }, hb.rect);
              if (distRect > PHYSICS.dashSlashRange) continue;

              const toDx = tx - cx;
              const toDy = ty - cy;
              const distCenter = Math.hypot(toDx, toDy);
              const dotAim =
                distCenter > 1e-4
                  ? (toDx / distCenter) * aimUx + (toDy / distCenter) * aimUy
                  : 1;

              if (distRect > 38 && dotAim < 0.45) continue;

              const score = prio * 200 + distRect - dotAim * 28;
              if (score < bestScore) {
                bestScore = score;
                dashWeakpoint = { titan, hb, center: { x: tx, y: ty } };
              }
            }
          }
        }
      }

      if (dashWeakpoint) {
        const targetCenter = dashWeakpoint.center;
        let dx = targetCenter.x - cx;
        let dy = targetCenter.y - cy;
        let distCenter = Math.hypot(dx, dy);
        if (!Number.isFinite(distCenter) || distCenter < 1e-4) {
          dx = aimUx;
          dy = aimUy;
          distCenter = 1;
        }
        const ux = dx / distCenter;
        const uy = dy / distCenter;

        player.dashSlashTimer = 0.14;
        player.dashTarget = { x: targetCenter.x, y: targetCenter.y };
        player.grapple.active = false;
        player.grapple.targetTitanId = null;
        player.grapple.targetPart = null;

        // Lunge briskly toward target unless blocked by non-passThrough ground/wall.
        let maxAdvance = Math.max(0, distCenter - 20);
        if (maxAdvance > 0) {
          const lungeEnd: Vec2 = {
            x: cx + ux * maxAdvance,
            y: cy + uy * maxAdvance,
          };
          for (const solid of solids) {
            const isPassThrough =
              solid.passThrough === true ||
              solid.kind === 'building' ||
              solid.kind === 'tree';
            const isOneWay = Boolean(solid.oneWay) && solid.kind !== 'ground';
            if (isPassThrough || isOneWay) continue;
            const block = segmentIntersectsRect(
              { x: cx, y: cy },
              lungeEnd,
              solid
            );
            if (block.hit) {
              maxAdvance = Math.min(maxAdvance, Math.max(0, block.dist - 8));
            }
          }
          if (maxAdvance > 0) {
            player.x += ux * maxAdvance;
            player.y += uy * maxAdvance;
          }
        }

        const strikeCx = player.x + player.w / 2;
        const strikeCy = player.y + player.h / 2;

        player.vx = ux * PHYSICS.dashSlashSpeed;
        player.vy = uy * PHYSICS.dashSlashSpeed;
        const impactSpeed = Math.max(
          Math.hypot(player.vx, player.vy),
          PHYSICS.dashSlashSpeed,
          300
        );
        const isSpinSlash = cfg.hasSpinSlash && impactSpeed >= 120;
        const damage = Math.round(
          cfg.baseDamage *
            (1 + impactSpeed / 180) *
            (isSpinSlash ? 1.35 : 1)
        );
        const slashAngle = Math.atan2(uy, ux);
        if (Math.abs(ux) > 0.05) {
          player.facing = ux >= 0 ? 1 : -1;
        }

        player.slashAngle = slashAngle;
        player.isSpinSlash = isSpinSlash;
        player.slashCooldown = cfg.slashCooldown;
        player.slashTimer = isSpinSlash ? 0.24 : 0.16;

        const radius = cfg.slashRadius + (isSpinSlash ? 8 : 4);
        const slashCenter: Vec2 = isSpinSlash
          ? { x: strikeCx, y: strikeCy }
          : {
              x: strikeCx + ux * 8,
              y: strikeCy + uy * 8,
            };

        strikeTitansInCircle(
          slashCenter,
          radius,
          titans,
          damage,
          impactSpeed,
          isSpinSlash,
          false,
          onHitTitan
        );

        // Aerial vault bounce so player chains Titan-to-Titan in mid-air.
        player.vx = Math.max(
          -PHYSICS.maxSpeed,
          Math.min(PHYSICS.maxSpeed, player.vx)
        );
        player.vy = Math.max(
          -PHYSICS.maxSpeed,
          Math.min(player.vy, PHYSICS.dashSlashBounceVy)
        );
        player.onGround = false;

        applyBladeWear(
          player,
          cfg.bladeWearPerSlash,
          strikeCx,
          strikeCy,
          vfx,
          audio
        );

        vfx.spawnGasPuff(cx, cy, -ux * 95, -uy * 95, 7);
        vfx.spawnSlashArc(
          strikeCx,
          strikeCy,
          slashAngle,
          radius,
          isSpinSlash,
          cfg.accentColor
        );
        audio.playSlash(isSpinSlash);
      } else {
        const impactSpeed = Math.hypot(player.vx, player.vy);
        const isSpinSlash = cfg.hasSpinSlash && impactSpeed >= 120;
        const damage = Math.round(
          cfg.baseDamage * (1 + impactSpeed / 180) * (isSpinSlash ? 1.35 : 1)
        );

        const slashAngle = hasFiniteAim
          ? Math.atan2(aimDy, aimDx)
          : player.facing > 0
            ? 0
            : Math.PI;
        if (Number.isFinite(aimDx) && Math.abs(aimDx) > 2) {
          player.facing = aimDx >= 0 ? 1 : -1;
        }

        player.slashAngle = slashAngle;
        player.isSpinSlash = isSpinSlash;
        player.slashCooldown = cfg.slashCooldown;
        player.slashTimer = isSpinSlash ? 0.24 : 0.16;

        const radius = cfg.slashRadius + (isSpinSlash ? 8 : 0);
        const slashCenter: Vec2 = isSpinSlash
          ? { x: cx, y: cy }
          : {
              x: cx + Math.cos(slashAngle) * 8,
              y: cy + Math.sin(slashAngle) * 8,
            };

        strikeTitansInCircle(
          slashCenter,
          radius,
          titans,
          damage,
          impactSpeed,
          isSpinSlash,
          false,
          onHitTitan
        );

        applyBladeWear(player, cfg.bladeWearPerSlash, cx, cy, vfx, audio);

        vfx.spawnSlashArc(
          cx,
          cy,
          slashAngle,
          radius,
          isSpinSlash,
          cfg.accentColor
        );
        audio.playSlash(isSpinSlash);
      }
    }
  }

  // Integrate & resolve world collisions.
  resolvePlatformCollisions(player, solids, dt, dropThrough);
  clampPlayerBounds(player, levelWidth, levelHeight);

  // Update semantic player action state for rendering.
  if (player.slashTimer > 0) {
    player.state = 'slash';
  } else if (player.grapple.active) {
    player.state = 'grapple';
  } else if (player.state === 'reload' && player.stateTimer > 0) {
    player.state = 'reload';
  } else if (player.state === 'hurt' && player.stateTimer > 0) {
    player.state = 'hurt';
  } else if (!player.onGround) {
    player.state = player.vy < 0 ? 'jump' : 'fall';
  } else if (Math.abs(player.vx) > 12) {
    player.state = 'run';
  } else {
    player.state = 'idle';
  }

  updateCloakNodes(player, dt);
}
