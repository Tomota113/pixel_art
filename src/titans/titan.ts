import { PHYSICS } from '../config';
import type {
  AudioCallbacks,
  CameraState,
  HazardProjectile,
  PlayerState,
  Rect,
  SolidPlatform,
  ThunderSpear,
  TitanKind,
  TitanPartHitbox,
  TitanState,
  Vec2,
  VfxCallbacks,
} from '../types';

interface TitanSpec {
  name: string;
  isBoss: boolean;
  width: number;
  height: number;
  hp: number;
  speed: number;
  armorHp: number;
  crystalActive: boolean;
  swipeDamage: number;
}

const TITAN_SPECS: Record<TitanKind, TitanSpec> = {
  normal_7m: {
    name: 'Titan 7m',
    isBoss: false,
    width: 58,
    height: 116,
    hp: 75,
    speed: 76,
    armorHp: 0,
    crystalActive: false,
    swipeDamage: 26,
  },
  normal_14m: {
    name: 'Titan 14m',
    isBoss: false,
    width: 88,
    height: 188,
    hp: 110,
    speed: 66,
    armorHp: 0,
    crystalActive: false,
    swipeDamage: 34,
  },
  abnormal: {
    name: 'Titan Déviant',
    isBoss: false,
    width: 74,
    height: 156,
    hp: 95,
    speed: 128,
    armorHp: 0,
    crystalActive: false,
    swipeDamage: 30,
  },
  crawler: {
    name: 'Titan Quadrupède',
    isBoss: false,
    width: 112,
    height: 64,
    hp: 85,
    speed: 140,
    armorHp: 0,
    crystalActive: false,
    swipeDamage: 26,
  },
  deviant_alpha: {
    name: 'Déviant Alpha',
    isBoss: true,
    width: 102,
    height: 214,
    hp: 360,
    speed: 115,
    armorHp: 0,
    crystalActive: false,
    swipeDamage: 38,
  },
  female_titan: {
    name: 'Titan Féminin',
    isBoss: true,
    width: 92,
    height: 208,
    hp: 580,
    speed: 135,
    armorHp: 0,
    crystalActive: true,
    swipeDamage: 40,
  },
  armored_titan: {
    name: 'Titan Cuirassé',
    isBoss: true,
    width: 116,
    height: 222,
    hp: 600,
    speed: 104,
    armorHp: 380,
    crystalActive: false,
    swipeDamage: 42,
  },
  colossal_titan: {
    name: 'Titan Colossal',
    isBoss: true,
    width: 340,
    height: 440,
    hp: 860,
    speed: 0,
    armorHp: 0,
    crystalActive: false,
    swipeDamage: 48,
  },
};

const STREET_GRAB_HEIGHT_THRESHOLD = 135;
const DEVOUR_DURATION = 1.35;

let nextHazardId = 1;

function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function pointInOrNearRect(px: number, py: number, r: Rect, pad: number): boolean {
  return (
    px >= r.x - pad &&
    px <= r.x + r.w + pad &&
    py >= r.y - pad &&
    py <= r.y + r.h + pad
  );
}

function segmentIntersectsRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  r: Rect
): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const checks: Array<[number, number]> = [
    [-dx, x1 - r.x],
    [dx, r.x + r.w - x1],
    [-dy, y1 - r.y],
    [dy, r.y + r.h - y1],
  ];

  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-8) {
      if (q < 0) {
        return false;
      }
    } else {
      const t = q / p;
      if (p < 0) {
        if (t > t1) return false;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
    }
  }
  return t0 <= t1;
}

function applyCameraImpact(
  camera: CameraState | undefined,
  shake: number,
  hitstop: number
): void {
  if (!camera) return;
  camera.shake = Math.max(camera.shake, shake);
  camera.hitstopTimer = Math.max(camera.hitstopTimer, hitstop);
}

function releaseGrabIfHeldBy(titanId: number, player: PlayerState): void {
  if (player.grabbedByTitanId !== titanId) return;
  player.grabbedByTitanId = null;
  player.grabTimer = 0;
  player.escapeProgress = 0;
  player.devourProgress = 0;
  if (player.state === 'grabbed') {
    player.state = 'fall';
  }
}

function killTitan(
  titan: TitanState,
  player: PlayerState,
  vfx: VfxCallbacks,
  audio: AudioCallbacks
): void {
  titan.hp = 0;
  titan.aiState = 'dying';
  titan.deathTimer = 1.6;
  titan.vx = 0;
  titan.vy = 0;
  titan.steamActive = false;
  titan.attackTelegraph = 0;
  titan.devourTimer = 0;
  player.kills += 1;
  player.rage = Math.min(player.maxRage, player.rage + PHYSICS.ragePerKill);
  player.gas = Math.min(player.maxGas, player.gas + PHYSICS.killGasRefund);
  player.focus = Math.min(player.maxFocus, player.focus + PHYSICS.killFocusRefund);
  player.score += titan.isBoss ? 1000 : 180;
  releaseGrabIfHeldBy(titan.id, player);
  audio.playTitanDeath();
  vfx.spawnTitanSteam(titan.x, titan.y, titan.width, titan.height, 22);
  updateTitanHitboxes(titan, player);
}

function applyDamageToPlayer(
  player: PlayerState,
  damage: number,
  knockVx: number,
  knockVy: number,
  vfx: VfxCallbacks,
  audio: AudioCallbacks,
  flashAlpha = 0.28
): void {
  if (
    !Number.isFinite(damage) ||
    damage <= 0 ||
    player.invulnTimer > 0 ||
    player.state === 'attack_titan' ||
    player.state === 'titan_transform' ||
    player.state === 'dead'
  ) {
    return;
  }

  const safeDamage = Math.round(damage);
  const safeKnockVx = Number.isFinite(knockVx) ? knockVx : 0;
  const safeKnockVy = Number.isFinite(knockVy) ? knockVy : 0;

  player.hp = Math.max(0, player.hp - safeDamage);
  player.damageTaken += safeDamage;
  player.invulnTimer = PHYSICS.invulnDuration;
  player.vx = safeKnockVx;
  player.vy = safeKnockVy;
  player.combo = 0;
  player.comboTimer = 0;
  player.grapple.active = false;
  player.grapple.targetTitanId = null;
  player.grapple.targetPart = null;
  player.state = player.hp <= 0 ? 'dead' : 'hurt';
  player.stateTimer = 0.28;
  audio.playPlayerHurt();
  vfx.flashScreen('#ef4444', flashAlpha);
  vfx.spawnFloatingText(
    player.x + player.w * 0.5,
    player.y - 12,
    `-${safeDamage}`,
    '#ef4444',
    1
  );
}

function triggerFatalDevour(
  titan: TitanState,
  player: PlayerState,
  vfx: VfxCallbacks,
  audio: AudioCallbacks,
  groundY: number
): void {
  titan.aiState = 'devour';
  titan.devourTimer = DEVOUR_DURATION;
  titan.vx = 0;
  titan.attackTelegraph = 0;

  player.hp = 0;
  player.state = 'dead';
  player.grabbedByTitanId = null;
  player.grabTimer = 0;
  player.devourProgress = 1;
  player.vx = 0;
  player.vy = 0;

  audio.playDevourCrunch();
  vfx.spawnArterialSpray(titan.mouthPos.x, titan.mouthPos.y, -Math.PI * 0.5, 2.6);
  vfx.spawnGoreChunks(titan.mouthPos.x, titan.mouthPos.y, 12, 'meat');
  vfx.spawnBloodDecal(titan.mouthPos.x, groundY, 24);
  vfx.triggerDevourVignette(1.0);
  vfx.flashScreen('#991b1b', 0.72);
  vfx.spawnFloatingText(
    titan.mouthPos.x,
    titan.mouthPos.y - 16,
    'DÉVORÉ!',
    '#ef4444',
    1.3
  );
}

function isPlayerShieldedFromSteam(
  player: PlayerState,
  titan: TitanState,
  solids: SolidPlatform[]
): boolean {
  const playerCx = player.x + player.w * 0.5;
  const playerCy = player.y + player.h * 0.5;
  const titanCx = titan.x + titan.width * 0.5;
  const steamOriginY = titan.y + titan.height * 0.48;

  for (const solid of solids) {
    if (solid.kind === 'ground' || solid.passThrough) continue;

    // Solid battlements / stone cover sitting on the rampart block horizontal line-of-sight.
    if (!solid.oneWay) {
      if (
        segmentIntersectsRect(
          titanCx,
          steamOriginY,
          playerCx,
          playerCy,
          solid
        )
      ) {
        return true;
      }
      const betweenX =
        (titanCx <= solid.x && playerCx >= solid.x + solid.w) ||
        (titanCx >= solid.x + solid.w && playerCx <= solid.x);
      const verticalCover =
        player.y + player.h > solid.y + 2 && player.y < solid.y + solid.h;
      if (betweenX && verticalCover) {
        return true;
      }
    } else if (
      solid.kind === 'wall' &&
      player.y >= solid.y + solid.h - 2 &&
      playerCx >= solid.x &&
      playerCx <= solid.x + solid.w
    ) {
      // Ducking onto scaffolding underneath the Wall Maria parapet deck also shelters from steam.
      return true;
    }
  }
  return false;
}

function computeGrabLiftT(titan: TitanState, player?: PlayerState): number {
  const raw =
    player && player.grabbedByTitanId === titan.id
      ? 1 - player.grabTimer / PHYSICS.grabDevourDuration
      : 1 - titan.aiTimer / (PHYSICS.grabDevourDuration + 0.15);
  return Math.max(0, Math.min(1, raw));
}

function interpolateGrabLift(
  start: Vec2,
  mouth: Vec2,
  t: number,
  arcLift: number
): Vec2 {
  const ease = t * t * (3 - 2 * t);
  return {
    x: Math.round(start.x + (mouth.x - start.x) * ease),
    y: Math.round(
      start.y + (mouth.y - start.y) * ease - Math.sin(t * Math.PI) * arcLift
    ),
  };
}

/**
 * Spawns a Titan instance initialized with species dimensions, boss flags, and world hitboxes.
 */
export function createTitan(
  id: number,
  kind: TitanKind,
  x: number,
  y: number,
  groundY: number
): TitanState {
  const spec = TITAN_SPECS[kind];
  let spawnY = groundY - spec.height;

  if (kind === 'colossal_titan') {
    // Anchor the Colossal Titan behind Wall Maria so head & nape tower cleanly above the y=560 parapet up to y=140.
    const defaultColossalY =
      groundY >= 900
        ? Math.max(40, groundY - spec.height - 450)
        : groundY >= 380
          ? Math.max(24, groundY - spec.height - Math.round((groundY - 340) * 0.75))
          : groundY - spec.height;
    spawnY =
      y > 0 && y < groundY - spec.height - 20 ? y : defaultColossalY;
  } else if (y > 0 && y < groundY - spec.height) {
    spawnY = y;
  }

  const titan: TitanState = {
    id,
    kind,
    name: spec.name,
    isBoss: spec.isBoss,
    x,
    y: spawnY,
    vx: 0,
    vy: 0,
    width: spec.width,
    height: spec.height,
    facing: -1,
    hp: spec.hp,
    maxHp: spec.hp,
    armorHp: spec.armorHp,
    maxArmorHp: spec.armorHp,
    crystalActive: spec.crystalActive,
    crystalTimer: kind === 'female_titan' ? 5.5 : 0,
    aiState: 'chase',
    aiTimer: kind === 'colossal_titan' ? 1.4 : 0.8,
    attackTelegraph: 0,
    blindTimer: 0,
    kneelTimer: 0,
    hurtTimer: 0,
    steamActive: false,
    steamTimer: 0,
    deathTimer: 0,
    animTime: 0,
    hitboxes: [],
    grabHandPos: {
      x: x + Math.round(spec.width * 0.5),
      y: spawnY + Math.round(spec.height * 0.45),
    },
    mouthPos: {
      x: x + Math.round(spec.width * 0.5),
      y: spawnY + Math.round(spec.height * 0.16),
    },
    devourTimer: 0,
    targetX: x,
    phase: 0,
  };

  updateTitanHitboxes(titan);
  return titan;
}

/**
 * Recomputes world-space multi-part hitboxes, mouthPos, and grabHandPos for the Titan's current pose.
 */
export function updateTitanHitboxes(
  titan: TitanState,
  player?: PlayerState
): void {
  const alive = titan.aiState !== 'dying' && titan.aiState !== 'dead';
  const isArmored = titan.kind === 'armored_titan' && titan.armorHp > 0;
  const isCrystallized = titan.kind === 'female_titan' && titan.crystalActive;
  const x = titan.x;
  const y = titan.y;
  const w = titan.width;
  const h = titan.height;

  if (!alive) {
    titan.mouthPos = {
      x: Math.round(x + w * 0.5),
      y: Math.round(y + h * 0.17),
    };
    titan.grabHandPos = {
      x: Math.round(x + w * 0.5),
      y: Math.round(y + h * 0.48),
    };
    titan.hitboxes = [
      { part: 'nape', rect: { x, y, w: 0, h: 0 }, active: false },
      { part: 'eyes', rect: { x, y, w: 0, h: 0 }, active: false },
      { part: 'legs', rect: { x, y, w: 0, h: 0 }, active: false },
      { part: 'body', rect: { x, y, w: 0, h: 0 }, active: false },
      { part: 'hand', rect: { x, y, w: 0, h: 0 }, active: false },
    ];
    return;
  }

  if (titan.kind === 'colossal_titan') {
    const isSwinging =
      titan.aiState === 'windup' || titan.aiState === 'attack';
    const napeW = 52;
    const napeH = 48;
    const napeX = titan.facing === 1 ? x + 104 : x + w - 104 - napeW;
    const eyesW = 54;
    const eyesH = 28;
    const eyesX = titan.facing === 1 ? x + 174 : x + w - 174 - eyesW;

    titan.mouthPos = {
      x: Math.round(titan.facing === 1 ? x + 194 : x + w - 194),
      y: Math.round(y + 68),
    };

    const p =
      titan.aiState === 'attack' && titan.phase % 3 === 0
        ? 1 - Math.max(0, Math.min(1, titan.aiTimer / 0.65))
        : 0;
    const sweepHandRect: Rect =
      titan.aiState === 'attack' && titan.phase % 3 === 0
        ? {
            x:
              titan.facing === 1
                ? Math.round(x + 150 + 380 * p)
                : Math.round(x + 72 - 380 * p),
            y: y + 328,
            w: 118,
            h: 98,
          }
        : {
            x: titan.facing === 1 ? x + 230 : x - 20,
            y: y + 190,
            w: 120,
            h: 88,
          };

    titan.grabHandPos = {
      x: Math.round(sweepHandRect.x + sweepHandRect.w * 0.5),
      y: Math.round(sweepHandRect.y + sweepHandRect.h * 0.5),
    };

    titan.hitboxes = [
      {
        part: 'nape',
        rect: { x: napeX, y: y + 22, w: napeW, h: napeH },
        active: true,
      },
      {
        part: 'eyes',
        rect: { x: eyesX, y: y + 34, w: eyesW, h: eyesH },
        active: true,
      },
      {
        part: 'body',
        rect: { x: x + 38, y: y + 108, w: 118, h: 284 },
        active: true,
      },
      {
        part: 'body',
        rect: { x: x + 184, y: y + 108, w: 118, h: 284 },
        active: true,
      },
      {
        part: 'legs',
        rect: { x: x + 70, y: y + 392, w: 200, h: 48 },
        active: false,
      },
      {
        part: 'hand',
        rect: sweepHandRect,
        active: isSwinging && titan.phase % 3 === 0,
      },
    ];
    return;
  }

  if (titan.kind === 'crawler') {
    const isAttackPose =
      titan.aiState === 'windup' ||
      titan.aiState === 'attack' ||
      titan.aiState === 'grab_hold';
    const napeW = 32;
    const napeX = titan.facing === 1 ? x + 28 : x + w - 28 - napeW;
    const eyesW = 26;
    const eyesX = titan.facing === 1 ? x + w - 30 : x + 4;

    titan.mouthPos = {
      x: Math.round(titan.facing === 1 ? x + w - 16 : x + 16),
      y: Math.round(y + 28),
    };

    const handW = 38;
    const handH = 32;
    let handRect: Rect = {
      x: titan.facing === 1 ? x + w - 18 : x - 20,
      y: y + 22,
      w: handW,
      h: handH,
    };

    if (titan.aiState === 'grab_hold') {
      const startPos: Vec2 = {
        x: titan.facing === 1 ? x + w + 8 : x - 8,
        y: y + h - 18,
      };
      const t = computeGrabLiftT(titan, player);
      titan.grabHandPos = interpolateGrabLift(startPos, titan.mouthPos, t, 8);
      handRect = {
        x: Math.round(titan.grabHandPos.x - handW * 0.5),
        y: Math.round(titan.grabHandPos.y - handH * 0.5),
        w: handW,
        h: handH,
      };
    } else if (titan.aiState === 'devour') {
      titan.grabHandPos = { x: titan.mouthPos.x, y: titan.mouthPos.y + 4 };
    } else {
      titan.grabHandPos = {
        x: Math.round(handRect.x + handRect.w * 0.5),
        y: Math.round(handRect.y + handRect.h * 0.5),
      };
    }

    titan.hitboxes = [
      {
        part: 'nape',
        rect: { x: napeX, y: y + 4, w: napeW, h: 20 },
        active: true,
      },
      {
        part: 'eyes',
        rect: { x: eyesX, y: y + 10, w: eyesW, h: 18 },
        active: true,
      },
      {
        part: 'legs',
        rect: { x: x + 10, y: y + 38, w: w - 20, h: 26 },
        active: true,
      },
      {
        part: 'body',
        rect: { x: x + 14, y: y + 16, w: w - 28, h: 32 },
        active: true,
      },
      {
        part: 'hand',
        rect: handRect,
        active: isAttackPose,
      },
    ];
    return;
  }

  // Humanoid Titans (7m, 14m, abnormal, deviant_alpha, female_titan, armored_titan)
  const kneeling = titan.aiState === 'kneel';
  const top = kneeling ? y + Math.round(h * 0.36) : y;
  const eh = kneeling ? Math.round(h * 0.64) : h;

  const napeW = Math.max(22, Math.round(w * 0.38));
  const napeH = Math.max(20, Math.round(eh * 0.16));
  const napeX =
    titan.facing === 1
      ? x + Math.round(w * 0.08)
      : x + w - Math.round(w * 0.08) - napeW;
  const napeY = top + Math.round(eh * 0.11);

  const eyesW = Math.max(20, Math.round(w * 0.36));
  const eyesH = Math.max(16, Math.round(eh * 0.11));
  const eyesX =
    titan.facing === 1
      ? x + w - eyesW - Math.round(w * 0.06)
      : x + Math.round(w * 0.06);
  const eyesY = top + Math.round(eh * 0.05);

  titan.mouthPos = {
    x: Math.round(
      titan.facing === 1 ? x + w * 0.72 : x + w * 0.28
    ),
    y: Math.round(top + eh * 0.17),
  };

  const legsX = x + Math.round(w * 0.14);
  const legsW = Math.round(w * 0.72);
  const legsY = y + Math.round(h * 0.66);
  const legsH = Math.round(h * 0.34);

  const bodyX = x + Math.round(w * 0.14);
  const bodyW = Math.round(w * 0.72);
  const bodyY = top + Math.round(eh * 0.25);
  const bodyH = Math.round(eh * 0.44);

  const isHandActive =
    titan.aiState === 'windup' ||
    titan.aiState === 'attack' ||
    titan.aiState === 'grab_hold';
  const isStreetGrab = titan.phase === 2;
  const handW = Math.max(26, Math.round(w * 0.68));
  const handH = isStreetGrab
    ? Math.max(34, Math.round(eh * 0.36))
    : Math.max(26, Math.round(eh * 0.28));

  let handRect: Rect;
  if (titan.aiState === 'grab_hold') {
    const startPos: Vec2 = {
      x: titan.facing === 1 ? x + w * 0.92 : x + w * 0.08,
      y: top + Math.round(eh * 0.62),
    };
    const t = computeGrabLiftT(titan, player);
    titan.grabHandPos = interpolateGrabLift(
      startPos,
      titan.mouthPos,
      t,
      Math.round(eh * 0.06)
    );
    handRect = {
      x: Math.round(titan.grabHandPos.x - handW * 0.5),
      y: Math.round(titan.grabHandPos.y - handH * 0.5),
      w: handW,
      h: handH,
    };
  } else if (titan.aiState === 'devour') {
    titan.grabHandPos = { x: titan.mouthPos.x, y: titan.mouthPos.y + 4 };
    handRect = {
      x: Math.round(titan.grabHandPos.x - handW * 0.5),
      y: Math.round(titan.grabHandPos.y - handH * 0.5),
      w: handW,
      h: handH,
    };
  } else {
    const handX =
      titan.aiState === 'windup'
        ? titan.facing === 1
          ? x + Math.round(w * 0.46)
          : x + Math.round(w * 0.54) - handW
        : titan.facing === 1
          ? x + w - 8
          : x + 8 - handW;
    const handY = isStreetGrab
      ? titan.aiState === 'windup'
        ? top + Math.round(eh * 0.48)
        : top + eh - handH
      : titan.aiState === 'windup'
        ? top + Math.round(eh * 0.22)
        : top + Math.round(eh * 0.34);

    handRect = { x: handX, y: handY, w: handW, h: handH };
    titan.grabHandPos = isHandActive
      ? {
          x: Math.round(handRect.x + handRect.w * 0.5),
          y: Math.round(handRect.y + handRect.h * 0.5),
        }
      : {
          x: Math.round(titan.facing === 1 ? x + w * 0.78 : x + w * 0.22),
          y: Math.round(top + eh * 0.56),
        };
  }

  titan.hitboxes = [
    {
      part: 'nape',
      rect: { x: napeX, y: napeY, w: napeW, h: napeH },
      active: true,
      armored: isArmored,
      crystallized: isCrystallized,
    },
    {
      part: 'eyes',
      rect: { x: eyesX, y: eyesY, w: eyesW, h: eyesH },
      active: true,
    },
    {
      part: 'legs',
      rect: { x: legsX, y: legsY, w: legsW, h: legsH },
      active: true,
      armored: isArmored,
    },
    {
      part: 'body',
      rect: { x: bodyX, y: bodyY, w: bodyW, h: bodyH },
      active: true,
      armored: isArmored,
    },
    {
      part: 'hand',
      rect: handRect,
      active: isHandActive,
    },
  ];
}

/**
 * Applies a player slash or Attack Titan strike against a specific Titan hitbox part.
 */
export function applySlashToTitan(
  titan: TitanState,
  part: TitanPartHitbox,
  player: PlayerState,
  damage: number,
  impactSpeed: number,
  isSpinSlash: boolean,
  isAttackTitan: boolean,
  vfx: VfxCallbacks,
  audio: AudioCallbacks,
  camera?: CameraState
): { killed: boolean; crit: boolean; deflected: boolean } {
  if (
    !Number.isFinite(damage) ||
    damage <= 0 ||
    titan.aiState === 'dying' ||
    titan.aiState === 'dead' ||
    !part.active
  ) {
    return { killed: false, crit: false, deflected: false };
  }

  const safeImpactSpeed = Number.isFinite(impactSpeed) ? impactSpeed : 0;
  const hx = part.rect.x + part.rect.w * 0.5;
  const hy = part.rect.y + part.rect.h * 0.5;
  const decalY =
    titan.kind === 'colossal_titan'
      ? titan.y + titan.height - 20
      : titan.y + titan.height;

  if (part.part === 'nape') {
    if (
      titan.kind === 'female_titan' &&
      titan.crystalActive &&
      !isAttackTitan &&
      !isSpinSlash &&
      titan.aiState !== 'kneel' &&
      titan.aiState !== 'blind' &&
      titan.aiState !== 'recover'
    ) {
      audio.playDeflect();
      vfx.spawnSparkBurst(hx, hy, 14);
      vfx.spawnFloatingText(hx, hy - 14, 'CRISTAL!', '#7dd3fc', 1);
      applyCameraImpact(camera, 2.8, PHYSICS.hitstopDeflect);
      return { killed: false, crit: false, deflected: true };
    }

    if (
      titan.kind === 'armored_titan' &&
      titan.armorHp > 0 &&
      !isAttackTitan &&
      safeImpactSpeed < 220
    ) {
      const armorChip = Math.round(damage * 0.25);
      titan.armorHp = Math.max(0, titan.armorHp - armorChip);
      audio.playDeflect();
      vfx.spawnSparkBurst(hx, hy, 14);
      vfx.spawnFloatingText(hx, hy - 14, 'ARMURE!', '#fbbf24', 1);
      if (titan.armorHp <= 0) {
        titan.aiState = 'kneel';
        titan.kneelTimer = 4.5;
        vfx.spawnFloatingText(
          titan.x + titan.width * 0.5,
          titan.y - 12,
          'ARMURE BRISÉE!',
          '#fde047',
          1.2
        );
        updateTitanHitboxes(titan, player);
      }
      applyCameraImpact(camera, 3.2, PHYSICS.hitstopDeflect);
      return { killed: false, crit: false, deflected: true };
    }

    // Critical nape strike
    if (!titan.isBoss) {
      if (
        damage >= titan.hp ||
        safeImpactSpeed >= 130 ||
        isAttackTitan ||
        isSpinSlash
      ) {
        titan.hp = 0;
      } else {
        titan.hp = Math.max(0, titan.hp - Math.round(damage * 1.45));
      }
    } else {
      const mult = isAttackTitan || isSpinSlash ? 1.8 : 1.45;
      titan.hp = Math.max(0, titan.hp - Math.round(damage * mult));
    }

    const killed = titan.hp <= 0;
    titan.hurtTimer = 0.25;
    player.crits += 1;
    player.combo += 1;
    player.comboTimer = PHYSICS.comboTimeout;
    player.maxCombo = Math.max(player.maxCombo, player.combo);
    player.rage = Math.min(player.maxRage, player.rage + PHYSICS.ragePerCrit);

    const comboMult = 1 + Math.min(2, (player.combo - 1) * 0.15);
    player.score += Math.round((titan.isBoss ? 260 : 120) * comboMult);

    const slashAngle =
      Number.isFinite(player.vx) && player.vx < 0 ? Math.PI - 0.25 : 0.25;
    vfx.spawnBloodBurst(hx, hy, slashAngle, killed ? 24 : 16);
    vfx.spawnArterialSpray(hx, hy, slashAngle, titan.isBoss ? 1.8 : 2.3);
    vfx.spawnGoreChunks(hx, hy, killed ? 7 : 3, 'nape_flesh');
    vfx.spawnBloodDecal(hx, decalY, 22);
    vfx.spawnFloatingText(hx, hy - 18, 'NUQUE CRITIQUE!', '#f87171', 1.2);
    audio.playFleshSlice(true);
    audio.playHitCrit();

    if (killed) {
      killTitan(titan, player, vfx, audio);
      applyCameraImpact(camera, titan.isBoss ? 9 : 6, PHYSICS.hitstopKill);
      return { killed: true, crit: true, deflected: false };
    }

    applyCameraImpact(camera, 4.5, PHYSICS.hitstopCrit);
    updateTitanHitboxes(titan, player);
    return { killed: false, crit: true, deflected: false };
  }

  if (part.part === 'eyes') {
    titan.hp = Math.max(0, titan.hp - Math.round(damage * 0.5));
    titan.blindTimer = 4.0;
    titan.aiState = 'blind';
    titan.crystalActive = false;
    titan.hurtTimer = 0.25;
    titan.vx = 0;
    titan.phase = 0;
    releaseGrabIfHeldBy(titan.id, player);

    player.combo += 1;
    player.comboTimer = PHYSICS.comboTimeout;
    player.maxCombo = Math.max(player.maxCombo, player.combo);
    player.score += 65;

    const sprayAngle = titan.facing === 1 ? 0.2 : Math.PI - 0.2;
    vfx.spawnBloodBurst(hx, hy, sprayAngle, 12);
    vfx.spawnArterialSpray(hx, hy, sprayAngle, 1.35);
    vfx.spawnFloatingText(hx, hy - 14, 'AVEUGLÉ!', '#fde047', 1.05);
    audio.playFleshSlice(false);
    audio.playHitNormal();
    applyCameraImpact(camera, 3.5, PHYSICS.hitstopCrit * 0.7);

    if (titan.hp <= 0) {
      killTitan(titan, player, vfx, audio);
      return { killed: true, crit: false, deflected: false };
    }
    updateTitanHitboxes(titan, player);
    return { killed: false, crit: false, deflected: false };
  }

  if (part.part === 'legs') {
    const legDmg = Math.round(damage * 0.6);
    if (titan.kind === 'armored_titan' && titan.armorHp > 0) {
      titan.armorHp = Math.max(0, titan.armorHp - Math.round(damage * 0.7));
    }
    titan.hp = Math.max(0, titan.hp - legDmg);
    titan.kneelTimer = 4.5;
    titan.aiState = 'kneel';
    titan.crystalActive = false;
    titan.hurtTimer = 0.25;
    titan.vx = 0;
    titan.phase = 0;

    player.combo += 1;
    player.comboTimer = PHYSICS.comboTimeout;
    player.maxCombo = Math.max(player.maxCombo, player.combo);
    player.score += 75;

    vfx.spawnBloodBurst(hx, hy, -Math.PI * 0.5, 14);
    vfx.spawnArterialSpray(hx, hy, -Math.PI * 0.5, 1.6);
    vfx.spawnGoreChunks(hx, hy, 4, 'meat');
    vfx.spawnBloodDecal(hx, decalY, 18);
    vfx.spawnFloatingText(hx, hy - 14, 'À GENOUX!', '#fb923c', 1.05);
    if (titan.kind === 'armored_titan' && titan.armorHp <= 0) {
      vfx.spawnFloatingText(
        titan.x + titan.width * 0.5,
        titan.y - 12,
        'ARMURE BRISÉE!',
        '#fde047',
        1.2
      );
    }
    audio.playFleshSlice(false);
    audio.playHitNormal();
    applyCameraImpact(camera, 4.5, PHYSICS.hitstopCrit * 0.65);

    if (titan.hp <= 0) {
      killTitan(titan, player, vfx, audio);
      return { killed: true, crit: false, deflected: false };
    }
    updateTitanHitboxes(titan, player);
    return { killed: false, crit: false, deflected: false };
  }

  if (part.part === 'hand') {
    titan.hp = Math.max(0, titan.hp - Math.round(damage * 0.55));
    titan.hurtTimer = 0.25;

    const brokeGrab =
      titan.aiState === 'grab_hold' || titan.aiState === 'windup';
    if (brokeGrab) {
      titan.aiState = 'recover';
      titan.aiTimer = 1.05;
      titan.attackTelegraph = 0;
      titan.phase = 0;
      if (player.grabbedByTitanId === titan.id) {
        releaseGrabIfHeldBy(titan.id, player);
        player.invulnTimer = 0.95;
      }
      vfx.spawnGoreChunks(hx, hy, 4, 'finger');
      vfx.spawnFloatingText(hx, hy - 12, 'INTERROMPU!', '#60a5fa', 1.05);
    }

    player.score += 50;
    vfx.spawnBloodBurst(hx, hy, -Math.PI * 0.5, 10);
    vfx.spawnArterialSpray(hx, hy, -Math.PI * 0.5, brokeGrab ? 1.5 : 1.0);
    audio.playFleshSlice(brokeGrab);
    audio.playHitNormal();
    applyCameraImpact(camera, 2.8, 0.035);

    if (titan.hp <= 0) {
      killTitan(titan, player, vfx, audio);
      return { killed: true, crit: false, deflected: false };
    }
    updateTitanHitboxes(titan, player);
    return { killed: false, crit: false, deflected: false };
  }

  // Body hit
  if (titan.kind === 'armored_titan' && titan.armorHp > 0 && !isAttackTitan) {
    titan.armorHp = Math.max(0, titan.armorHp - Math.round(damage * 0.35));
    titan.hp = Math.max(0, titan.hp - Math.round(damage * 0.1));
    audio.playDeflect();
    vfx.spawnSparkBurst(hx, hy, 10);
    vfx.spawnFloatingText(hx, hy - 10, 'ARMURE!', '#fbbf24', 0.95);
    if (titan.armorHp <= 0) {
      titan.aiState = 'kneel';
      titan.kneelTimer = 4.5;
      vfx.spawnFloatingText(
        titan.x + titan.width * 0.5,
        titan.y - 12,
        'ARMURE BRISÉE!',
        '#fde047',
        1.2
      );
      updateTitanHitboxes(titan, player);
    }
    if (titan.hp <= 0) {
      killTitan(titan, player, vfx, audio);
      return { killed: true, crit: false, deflected: false };
    }
    return { killed: false, crit: false, deflected: true };
  }

  const bodyDmg = Math.max(
    4,
    Math.round(damage * (isAttackTitan ? 0.65 : 0.28))
  );
  titan.hp = Math.max(0, titan.hp - bodyDmg);
  titan.hurtTimer = 0.15;
  player.score += 25;
  vfx.spawnBloodBurst(hx, hy, -Math.PI * 0.5, 8);
  vfx.spawnArterialSpray(hx, hy, -Math.PI * 0.5, 0.9);
  audio.playFleshSlice(false);
  audio.playHitNormal();

  if (titan.hp <= 0) {
    killTitan(titan, player, vfx, audio);
    return { killed: true, crit: false, deflected: false };
  }
  updateTitanHitboxes(titan, player);
  return { killed: false, crit: false, deflected: false };
}

function resolveArenaWidth(solids: SolidPlatform[], titanCx: number): number {
  let maxW = Math.max(1900, titanCx + 950);
  for (const s of solids) {
    if (s.kind === 'ground') {
      maxW = Math.max(maxW, s.x + s.w);
    }
  }
  return maxW;
}

function updateColossalTitan(
  titan: TitanState,
  player: PlayerState,
  solids: SolidPlatform[],
  hazards: HazardProjectile[],
  vfx: VfxCallbacks,
  audio: AudioCallbacks,
  dt: number
): void {
  const spec = TITAN_SPECS.colossal_titan;
  const titanCx = titan.x + titan.width * 0.5;
  const playerCx = player.x + player.w * 0.5;
  titan.vx = 0;
  titan.vy = 0;

  if (
    titan.aiState !== 'windup' &&
    titan.aiState !== 'attack' &&
    titan.aiState !== 'steam'
  ) {
    titan.facing = playerCx >= titanCx ? 1 : -1;
  }

  if (titan.aiState === 'blind') {
    titan.steamActive = false;
    titan.blindTimer -= dt;
    if (titan.blindTimer <= 0) {
      titan.aiState = 'chase';
      titan.aiTimer = 1.4;
    }
    return;
  }

  if (titan.aiState === 'kneel') {
    titan.steamActive = false;
    titan.kneelTimer -= dt;
    if (titan.kneelTimer <= 0) {
      titan.aiState = 'chase';
      titan.aiTimer = 1.4;
    }
    return;
  }

  if (titan.aiState === 'recover') {
    titan.steamActive = false;
    titan.aiTimer -= dt;
    if (titan.aiTimer <= 0) {
      titan.aiState = 'chase';
      titan.aiTimer = 1.2;
    }
    return;
  }

  if (titan.aiState === 'patrol' || titan.aiState === 'chase') {
    titan.aiState = 'chase';
    titan.steamActive = false;
    titan.attackTelegraph = 0;
    titan.aiTimer -= dt;
    if (titan.aiTimer <= 0) {
      const cycle = titan.phase % 3;
      if (cycle === 0) {
        // (a) Sweeping Arm Slam telegraph across Wall Maria parapet
        titan.facing = playerCx >= titanCx ? 1 : -1;
        titan.aiState = 'windup';
        titan.aiTimer = 1.15;
        titan.attackTelegraph = 1.15;
        audio.playTitanRoar(true);
        vfx.spawnFloatingText(titanCx, titan.y + 84, 'BALAYAGE!', '#ef4444', 1.2);
      } else if (cycle === 1) {
        // (b) Burning Rubble Rain
        titan.aiState = 'attack';
        titan.aiTimer = 1.65;
        titan.attackTelegraph = 0;
        audio.playTitanRoar(true);
        vfx.spawnFloatingText(
          titanCx,
          titan.y + 52,
          'PLUIE DE DÉBRIS!',
          '#fb923c',
          1.2
        );
      } else {
        // (c) Scorching Steam Blast telegraph
        titan.aiState = 'windup';
        titan.aiTimer = 1.2;
        titan.attackTelegraph = 1.2;
        audio.playTitanRoar(true);
        vfx.spawnFloatingText(
          titanCx,
          titan.y + 60,
          'VAPEUR BRÛLANTE!',
          '#fbbf24',
          1.25
        );
      }
    }
    return;
  }

  if (titan.aiState === 'windup') {
    titan.aiTimer -= dt;
    titan.attackTelegraph = Math.max(0, titan.aiTimer);
    if (Math.random() < dt * 14) {
      vfx.spawnTitanSteam(titan.x, titan.y + 40, titan.width, 180, 3);
    }

    if (titan.aiTimer <= 0) {
      titan.attackTelegraph = 0;
      if (titan.phase % 3 === 0) {
        titan.aiState = 'attack';
        titan.aiTimer = 0.65;
        audio.playTitanStep(true);
      } else {
        titan.aiState = 'steam';
        titan.steamActive = true;
        titan.steamTimer = 2.8;
        titan.aiTimer = 2.8;
        audio.playTitanRoar(true);
      }
    }
    return;
  }

  if (titan.aiState === 'attack') {
    const prevTimer = titan.aiTimer;
    titan.aiTimer -= dt;

    if (titan.phase % 3 === 0) {
      // Sweeping Arm Slam across ramparts
      updateTitanHitboxes(titan, player);
      const hand = titan.hitboxes.find((h) => h.part === 'hand' && h.active);
      const playerRect: Rect = {
        x: player.x,
        y: player.y,
        w: player.w,
        h: player.h,
      };
      if (hand && rectsOverlap(hand.rect, playerRect)) {
        applyDamageToPlayer(
          player,
          spec.swipeDamage,
          titan.facing * 290,
          -210,
          vfx,
          audio
        );
      }
      if (titan.aiTimer <= 0) {
        titan.phase += 1;
        titan.aiState = 'recover';
        titan.aiTimer = 1.8;
      }
    } else {
      // Burning Rubble Rain — spawn periodic rubble falling across the wide Wall Maria deck
      const arenaWidth = resolveArenaWidth(solids, titanCx);
      const prevTick = Math.floor(prevTimer / 0.22);
      const nextTick = Math.floor(Math.max(0, titan.aiTimer) / 0.22);
      if (nextTick < prevTick) {
        const offset = (Math.random() - 0.5) * 1240;
        const spawnX = Math.max(60, Math.min(arenaWidth - 60, titanCx + offset));
        hazards.push({
          id: nextHazardId++,
          x: spawnX,
          y: Math.max(12, titan.y - 38),
          vx: (playerCx - spawnX) * 0.14 + (Math.random() - 0.5) * 50,
          vy: 180 + Math.random() * 75,
          radius: 12,
          damage: 22,
          kind: 'rubble',
          life: 5.0,
        });
      }
      if (titan.aiTimer <= 0) {
        titan.phase += 1;
        titan.aiState = 'recover';
        titan.aiTimer = 1.6;
      }
    }
    return;
  }

  if (titan.aiState === 'steam') {
    titan.steamActive = true;
    titan.steamTimer -= dt;
    titan.aiTimer = titan.steamTimer;

    if (Math.random() < dt * 32) {
      vfx.spawnTitanSteam(
        titan.x - 60,
        titan.y + 20,
        titan.width + 120,
        titan.height * 0.72,
        4
      );
    }

    if (
      player.state !== 'dead' &&
      !isPlayerShieldedFromSteam(player, titan, solids)
    ) {
      if (player.grapple.active) {
        player.grapple.active = false;
        player.grapple.targetTitanId = null;
        player.grapple.targetPart = null;
      }
      const pushDir = playerCx >= titanCx ? 1 : -1;
      player.vx += pushDir * 680 * dt;
      player.vy -= 120 * dt;

      if (
        Math.abs(playerCx - titanCx) < 460 &&
        player.y + player.h > titan.y - 30
      ) {
        applyDamageToPlayer(
          player,
          14,
          pushDir * 240,
          -140,
          vfx,
          audio,
          0.22
        );
      }
    }

    if (titan.steamTimer <= 0) {
      titan.steamActive = false;
      titan.phase += 1;
      titan.aiState = 'recover';
      titan.aiTimer = 2.0;
    }
  }
}

function beginGrabHold(
  titan: TitanState,
  player: PlayerState,
  vfx: VfxCallbacks,
  audio: AudioCallbacks
): void {
  player.grabbedByTitanId = titan.id;
  player.grabTimer = PHYSICS.grabDevourDuration;
  player.escapeRequired = PHYSICS.escapeRequired;
  player.escapeProgress = 0;
  player.devourProgress = 0;
  player.state = 'grabbed';
  player.grapple.active = false;
  player.grapple.targetTitanId = null;
  player.grapple.targetPart = null;

  titan.aiState = 'grab_hold';
  titan.aiTimer = PHYSICS.grabDevourDuration + 0.15;
  titan.phase = 0;
  titan.vx = 0;

  audio.playPlayerHurt();
  vfx.triggerDevourVignette(0.45);
  vfx.spawnFloatingText(
    player.x + player.w * 0.5,
    player.y - 16,
    'ATTRAPÉ!',
    '#ef4444',
    1.2
  );
  updateTitanHitboxes(titan, player);
}

function updateGroundTitan(
  titan: TitanState,
  player: PlayerState,
  hazards: HazardProjectile[],
  vfx: VfxCallbacks,
  audio: AudioCallbacks,
  dt: number,
  groundY: number
): void {
  const spec = TITAN_SPECS[titan.kind];
  const titanCx = titan.x + titan.width * 0.5;
  const playerCx = player.x + player.w * 0.5;
  const dx = playerCx - titanCx;
  const absDx = Math.abs(dx);
  const dy = Math.abs(
    player.y + player.h * 0.5 - (titan.y + titan.height * 0.5)
  );
  const onGround = titan.y >= groundY - titan.height - 1;

  // Periodic crystal regeneration for Female Titan
  if (titan.kind === 'female_titan') {
    if (
      !titan.crystalActive &&
      titan.aiState !== 'kneel' &&
      titan.aiState !== 'blind' &&
      titan.aiState !== 'recover' &&
      titan.aiState !== 'devour'
    ) {
      titan.crystalTimer -= dt;
      if (titan.crystalTimer <= 0) {
        titan.crystalActive = true;
        titan.crystalTimer = 6.5;
        vfx.spawnFloatingText(
          titanCx,
          titan.y - 14,
          'CRISTALLISATION!',
          '#7dd3fc',
          1.05
        );
      }
    }
  }

  // Gravity & horizontal movement
  titan.vy += PHYSICS.gravity * dt;
  titan.x += titan.vx * dt;
  titan.y += titan.vy * dt;

  if (titan.x < 8) {
    titan.x = 8;
    if (titan.vx < 0) titan.vx = 0;
  }

  if (titan.y >= groundY - titan.height) {
    const hardLanding = titan.vy > 180;
    titan.y = groundY - titan.height;
    titan.vy = 0;
    if (hardLanding) {
      audio.playTitanStep(titan.isBoss || titan.kind === 'normal_14m');
      vfx.spawnParticles(titanCx, groundY, 10, 'dust', undefined, 95);
    }
  }

  // Devour horror state after eating a soldier
  if (titan.aiState === 'devour') {
    titan.vx = 0;
    titan.attackTelegraph = 0;
    titan.devourTimer = Math.max(0, titan.devourTimer - dt);
    if (Math.random() < dt * 16) {
      vfx.spawnBloodBurst(
        titan.mouthPos.x,
        titan.mouthPos.y + 4,
        Math.PI * 0.5 + (Math.random() - 0.5) * 0.4,
        3
      );
    }
    if (Math.random() < dt * 4) {
      vfx.spawnBloodDecal(
        titan.mouthPos.x + (Math.random() - 0.5) * 18,
        groundY,
        14
      );
    }
    if (titan.devourTimer <= 0) {
      titan.aiState = 'patrol';
      titan.aiTimer = 0.8;
    }
    return;
  }

  // Grab hold state: smoothly lifts soldier toward mouthPos
  if (titan.aiState === 'grab_hold') {
    titan.vx = 0;
    titan.aiTimer -= dt;
    if (player.grabbedByTitanId !== titan.id || player.state === 'dead') {
      titan.aiState = 'recover';
      titan.aiTimer = 0.9;
      titan.phase = 0;
      return;
    }
    if (player.grabTimer <= 0 || titan.aiTimer <= 0) {
      triggerFatalDevour(titan, player, vfx, audio, groundY);
    }
    return;
  }

  if (titan.aiState === 'blind') {
    titan.vx *= Math.pow(0.05, dt);
    titan.blindTimer -= dt;
    if (titan.blindTimer <= 0) {
      titan.aiState = 'chase';
      titan.aiTimer = 0.5;
    }
    return;
  }

  if (titan.aiState === 'kneel') {
    titan.vx *= Math.pow(0.05, dt);
    titan.kneelTimer -= dt;
    if (titan.kneelTimer <= 0) {
      titan.aiState = 'chase';
      titan.aiTimer = 0.5;
    }
    return;
  }

  if (titan.aiState === 'recover') {
    titan.vx *= Math.pow(0.08, dt);
    titan.aiTimer -= dt;
    if (titan.aiTimer <= 0) {
      titan.aiState = 'chase';
      titan.phase = 0;
      titan.aiTimer = 0.65;
    }
    return;
  }

  if (titan.aiState === 'patrol' || titan.aiState === 'chase') {
    if (player.state === 'dead') {
      titan.aiState = 'patrol';
      titan.attackTelegraph = 0;
      if (onGround) {
        titan.vx =
          Math.sin(titan.animTime * 0.7 + titan.id) * spec.speed * 0.28;
        if (Math.abs(titan.vx) > 2) {
          titan.facing = titan.vx >= 0 ? 1 : -1;
        }
      }
      return;
    }

    titan.aiState = 'chase';
    titan.attackTelegraph = 0;
    titan.facing = dx >= 0 ? 1 : -1;
    if (onGround) {
      titan.vx = titan.facing * spec.speed;
    }
    titan.aiTimer -= dt;

    const playerNearGround =
      player.y + player.h > groundY - STREET_GRAB_HEIGHT_THRESHOLD;
    const canGrabPlayer =
      player.state !== 'attack_titan' &&
      player.state !== 'titan_transform' &&
      player.invulnTimer <= 0 &&
      player.grabbedByTitanId === null;
    const strikeReach = titan.width * 0.85 + 38;

    // Deadly Street Grab Priority when soldier lingers near street level
    if (
      playerNearGround &&
      canGrabPlayer &&
      absDx <= strikeReach + 24 &&
      player.y + player.h >= titan.y + titan.height * 0.2
    ) {
      titan.phase = 2;
      titan.aiState = 'windup';
      titan.aiTimer = 0.45;
      titan.attackTelegraph = 0.45;
      titan.vx *= 0.2;
      return;
    }

    // Armored Titan bull-rush charge setup
    if (
      titan.kind === 'armored_titan' &&
      onGround &&
      titan.aiTimer <= 0 &&
      absDx >= 130 &&
      absDx <= 480
    ) {
      titan.phase = 1;
      titan.aiState = 'windup';
      titan.aiTimer = 0.65;
      titan.attackTelegraph = 0.65;
      titan.vx = 0;
      audio.playTitanRoar(true);
      vfx.spawnFloatingText(titanCx, titan.y - 14, 'CHARGE!', '#fbbf24', 1.15);
      return;
    }

    // Female Titan martial jump kick toward airborne or mid-range player
    if (
      titan.kind === 'female_titan' &&
      onGround &&
      titan.aiTimer <= 0 &&
      absDx >= 100 &&
      absDx <= 340 &&
      player.y < titan.y + titan.height * 0.35
    ) {
      titan.vy = -430;
      titan.vx = titan.facing * 260;
      titan.phase = 0;
      titan.aiState = 'windup';
      titan.aiTimer = 0.45;
      titan.attackTelegraph = 0.45;
      audio.playTitanRoar(true);
      return;
    }

    // Abnormal & Deviant Alpha erratic high leaps
    if (
      (titan.kind === 'abnormal' || titan.kind === 'deviant_alpha') &&
      onGround &&
      titan.aiTimer <= 0 &&
      (player.y + player.h < groundY - 60 || (absDx >= 110 && absDx <= 350))
    ) {
      titan.vy = titan.kind === 'deviant_alpha' ? -450 : -390;
      titan.vx = titan.facing * (spec.speed * 1.75);
      titan.aiTimer = 1.9 + Math.random() * 0.9;
      audio.playTitanRoar(titan.isBoss);
      return;
    }

    // Close-range aerial / elevated melee swipe windup
    if (absDx <= strikeReach && dy <= titan.height * 0.65 + 48) {
      titan.phase = 0;
      titan.aiState = 'windup';
      titan.aiTimer = titan.kind === 'female_titan' ? 0.42 : 0.52;
      titan.attackTelegraph = titan.aiTimer;
      titan.vx *= 0.25;
    }
    return;
  }

  if (titan.aiState === 'windup') {
    if (onGround) {
      titan.vx *= Math.pow(0.08, dt);
    }
    titan.aiTimer -= dt;
    titan.attackTelegraph = Math.max(0, titan.aiTimer);
    if (titan.aiTimer <= 0) {
      titan.attackTelegraph = 0;
      titan.aiState = 'attack';
      if (titan.kind === 'armored_titan' && titan.phase === 1) {
        titan.aiTimer = 0.95;
        titan.vx = titan.facing * 290;
      } else if (titan.phase === 2) {
        titan.aiTimer = 0.36;
        if (onGround) {
          titan.vx = titan.facing * Math.max(95, spec.speed * 0.85);
        }
      } else {
        titan.aiTimer = 0.34;
        if (
          onGround &&
          (titan.kind === 'abnormal' ||
            titan.kind === 'deviant_alpha' ||
            titan.kind === 'female_titan' ||
            titan.kind === 'crawler')
        ) {
          titan.vx = titan.facing * Math.max(120, spec.speed * 1.15);
        }
      }
    }
    return;
  }

  if (titan.aiState === 'attack') {
    titan.aiTimer -= dt;

    // Armored Titan bull-rush + ground pound shockwaves
    if (titan.kind === 'armored_titan' && titan.phase === 1) {
      titan.vx = titan.facing * 290;
      if (Math.random() < dt * 18) {
        vfx.spawnParticles(titanCx, groundY, 3, 'dust', undefined, 80);
      }

      const bodyRect: Rect = {
        x: titan.x - 6,
        y: titan.y + 12,
        w: titan.width + 12,
        h: titan.height - 12,
      };
      const playerRect: Rect = {
        x: player.x,
        y: player.y,
        w: player.w,
        h: player.h,
      };
      if (rectsOverlap(bodyRect, playerRect)) {
        applyDamageToPlayer(
          player,
          spec.swipeDamage,
          titan.facing * 290,
          -210,
          vfx,
          audio
        );
      }

      if (titan.aiTimer <= 0) {
        audio.playTitanStep(true);
        vfx.spawnParticles(titanCx, groundY, 16, 'dust', undefined, 145);
        for (const dir of [-1, 1] as const) {
          hazards.push({
            id: nextHazardId++,
            x: titanCx + dir * 28,
            y: groundY - 12,
            vx: dir * 270,
            vy: 0,
            radius: 16,
            damage: 28,
            kind: 'shockwave',
            life: 2.0,
          });
        }
        titan.phase = 0;
        titan.vx = 0;
        titan.aiState = 'recover';
        titan.aiTimer = 1.25;
      }
      return;
    }

    // Standard melee swipe or street-level grab
    updateTitanHitboxes(titan, player);
    const hand = titan.hitboxes.find((h) => h.part === 'hand' && h.active);
    const playerRect: Rect = {
      x: player.x,
      y: player.y,
      w: player.w,
      h: player.h,
    };

    if (
      hand &&
      rectsOverlap(hand.rect, playerRect) &&
      player.invulnTimer <= 0 &&
      player.state !== 'attack_titan' &&
      player.state !== 'titan_transform' &&
      player.state !== 'dead' &&
      player.grabbedByTitanId === null
    ) {
      const isDedicatedGrab = titan.phase === 2;
      const canGrab =
        isDedicatedGrab ||
        (titan.kind !== 'crawler' &&
          titan.kind !== 'armored_titan' &&
          Math.random() < 0.42);

      if (canGrab) {
        beginGrabHold(titan, player, vfx, audio);
        return;
      }

      applyDamageToPlayer(
        player,
        spec.swipeDamage,
        titan.facing * 250,
        -195,
        vfx,
        audio
      );
    }

    if (titan.aiTimer <= 0) {
      titan.phase = 0;
      titan.aiState = 'recover';
      titan.aiTimer =
        titan.kind === 'crawler'
          ? 0.65
          : titan.kind === 'female_titan'
            ? 0.95
            : 0.85;
    }
  }
}

/**
 * Advances Titan AI, movement, boss mechanics, and hitbox updates for all Titans.
 */
export function updateTitans(
  titans: TitanState[],
  player: PlayerState,
  solids: SolidPlatform[],
  hazards: HazardProjectile[],
  vfx: VfxCallbacks,
  audio: AudioCallbacks,
  dt: number,
  groundY: number
): void {
  if (!Number.isFinite(dt) || dt <= 0) return;

  for (const titan of titans) {
    titan.animTime += dt;
    if (titan.hurtTimer > 0) {
      titan.hurtTimer = Math.max(0, titan.hurtTimer - dt);
    }

    if (titan.aiState === 'dead') {
      updateTitanHitboxes(titan, player);
      continue;
    }

    if (titan.aiState === 'dying') {
      titan.deathTimer -= dt;
      if (Math.random() < dt * 16) {
        vfx.spawnTitanSteam(titan.x, titan.y, titan.width, titan.height, 3);
      }
      if (titan.deathTimer <= 0) {
        titan.deathTimer = 0;
        titan.aiState = 'dead';
      }
      updateTitanHitboxes(titan, player);
      continue;
    }

    if (titan.kind === 'colossal_titan') {
      updateColossalTitan(titan, player, solids, hazards, vfx, audio, dt);
    } else {
      updateGroundTitan(titan, player, hazards, vfx, audio, dt, groundY);
    }

    updateTitanHitboxes(titan, player);
  }
}

/**
 * Updates active boss projectiles (burning rubble, shockwaves, steam waves) and player collisions.
 */
export function updateHazards(
  hazards: HazardProjectile[],
  player: PlayerState,
  solids: SolidPlatform[],
  vfx: VfxCallbacks,
  audio: AudioCallbacks,
  dt: number
): void {
  if (!Number.isFinite(dt) || dt <= 0) return;

  const playerRect: Rect = {
    x: player.x,
    y: player.y,
    w: player.w,
    h: player.h,
  };

  for (let i = hazards.length - 1; i >= 0; i--) {
    const h = hazards[i];
    h.life -= dt;

    if (h.kind === 'rubble') {
      h.vy += 320 * dt;
    }
    h.x += h.vx * dt;
    h.y += h.vy * dt;

    if (h.kind === 'rubble' && Math.random() < dt * 14) {
      vfx.spawnParticles(h.x, h.y, 1, 'ember', '#fb923c', 36);
    } else if (h.kind === 'shockwave' && Math.random() < dt * 20) {
      vfx.spawnParticles(h.x, h.y, 1, 'dust', '#d6d3d1', 50);
    }

    const hazardRect: Rect = {
      x: h.x - h.radius,
      y: h.y - h.radius,
      w: h.radius * 2,
      h: h.radius * 2,
    };

    if (player.grabbedByTitanId === null && rectsOverlap(hazardRect, playerRect)) {
      const knockDir =
        Number.isFinite(h.vx) && h.vx !== 0
          ? Math.sign(h.vx)
          : player.facing * -1;
      applyDamageToPlayer(
        player,
        h.damage,
        knockDir * 210,
        -180,
        vfx,
        audio,
        0.28
      );
      vfx.spawnSparkBurst(h.x, h.y, 8);
      hazards.splice(i, 1);
      continue;
    }

    if (h.kind === 'rubble') {
      let hitSolid = false;
      for (const s of solids) {
        if (s.passThrough || s.kind === 'building' || s.kind === 'tree') {
          continue;
        }
        if (rectsOverlap(hazardRect, s)) {
          hitSolid = true;
          break;
        }
      }
      if (hitSolid) {
        vfx.spawnParticles(h.x, h.y, 8, 'dust', '#9ca3af', 85);
        hazards.splice(i, 1);
        continue;
      }
    }

    if (h.life <= 0) {
      hazards.splice(i, 1);
    }
  }
}

/**
 * Advances flying Thunder Spears, sticks them into Titans, ticks fuse timers, and triggers AoE explosions.
 */
export function updateThunderSpears(
  spears: ThunderSpear[],
  titans: TitanState[],
  player: PlayerState,
  vfx: VfxCallbacks,
  audio: AudioCallbacks,
  dt: number,
  camera?: CameraState
): void {
  if (!Number.isFinite(dt) || dt <= 0) return;

  for (let i = spears.length - 1; i >= 0; i--) {
    const spear = spears[i];
    if (spear.exploded) {
      spears.splice(i, 1);
      continue;
    }

    if (spear.stuckTitanId === null) {
      spear.x += spear.vx * dt;
      spear.y += spear.vy * dt;
      spear.vy += 45 * dt;
      spear.angle = Math.atan2(spear.vy, spear.vx);

      if (Math.random() < dt * 25) {
        vfx.spawnParticles(spear.x, spear.y, 1, 'steam', '#e5e7eb', 24);
      }

      // Check impact against living Titans
      for (const titan of titans) {
        if (titan.aiState === 'dying' || titan.aiState === 'dead') continue;
        const titanBox: Rect = {
          x: titan.x,
          y: titan.y,
          w: titan.width,
          h: titan.height,
        };
        const hitBody = pointInOrNearRect(spear.x, spear.y, titanBox, 6);
        const hitPart = titan.hitboxes.some(
          (hb) => hb.active && pointInOrNearRect(spear.x, spear.y, hb.rect, 8)
        );
        if (hitBody || hitPart) {
          spear.stuckTitanId = titan.id;
          spear.stuckOffset = {
            x: spear.x - titan.x,
            y: spear.y - titan.y,
          };
          spear.fuseTimer =
            spear.fuseTimer > 0
              ? Math.min(spear.fuseTimer, PHYSICS.thunderSpearFuse)
              : PHYSICS.thunderSpearFuse;
          vfx.spawnSparkBurst(spear.x, spear.y, 8);
          audio.playGrappleLatch();
          break;
        }
      }

      if (
        spear.stuckTitanId === null &&
        (spear.x < -300 || spear.x > 4600 || spear.y < -600 || spear.y > 2000)
      ) {
        spears.splice(i, 1);
      }
      continue;
    }

    // Embedded in Titan: follow Titan and tick fuse
    const targetTitan = titans.find((t) => t.id === spear.stuckTitanId);
    if (targetTitan && targetTitan.aiState !== 'dead') {
      spear.x = targetTitan.x + spear.stuckOffset.x;
      spear.y = targetTitan.y + spear.stuckOffset.y;
    }

    spear.fuseTimer -= dt;
    if (Math.random() < dt * 18) {
      vfx.spawnSparkBurst(spear.x, spear.y, 2);
    }

    if (spear.fuseTimer <= 0) {
      spear.exploded = true;
      audio.playThunderSpearExplode();
      audio.playFleshSlice(true);
      vfx.spawnParticles(spear.x, spear.y, 28, 'ember', '#fb923c', 220);
      vfx.spawnSparkBurst(spear.x, spear.y, 22);
      vfx.spawnTitanSteam(spear.x - 42, spear.y - 42, 84, 84, 16);
      vfx.spawnArterialSpray(spear.x, spear.y, -Math.PI * 0.5, 2.0);
      vfx.spawnGoreChunks(spear.x, spear.y, 6, 'bone');
      vfx.spawnGoreChunks(spear.x, spear.y, 6, 'meat');
      vfx.flashScreen('#fde047', 0.28);
      applyCameraImpact(camera, 10, PHYSICS.hitstopKill);

      const blastRect: Rect = {
        x: spear.x - PHYSICS.thunderSpearRadius,
        y: spear.y - PHYSICS.thunderSpearRadius,
        w: PHYSICS.thunderSpearRadius * 2,
        h: PHYSICS.thunderSpearRadius * 2,
      };

      for (const titan of titans) {
        if (titan.aiState === 'dying' || titan.aiState === 'dead') continue;
        const titanRect: Rect = {
          x: titan.x,
          y: titan.y,
          w: titan.width,
          h: titan.height,
        };
        if (
          titan.id !== spear.stuckTitanId &&
          !rectsOverlap(blastRect, titanRect)
        ) {
          continue;
        }

        if (titan.armorHp > 0) {
          titan.armorHp = Math.max(
            0,
            titan.armorHp - PHYSICS.thunderSpearArmorDamage
          );
          if (titan.armorHp <= 0) {
            vfx.spawnSparkBurst(
              titan.x + titan.width * 0.5,
              titan.y + titan.height * 0.4,
              18
            );
            vfx.spawnFloatingText(
              titan.x + titan.width * 0.5,
              titan.y - 14,
              'ARMURE BRISÉE!',
              '#fde047',
              1.2
            );
          }
        }

        titan.hp = Math.max(0, titan.hp - PHYSICS.thunderSpearDamage);
        titan.crystalActive = false;
        titan.hurtTimer = 0.35;
        player.combo += 1;
        player.comboTimer = PHYSICS.comboTimeout;
        player.maxCombo = Math.max(player.maxCombo, player.combo);
        player.score += 220;

        const decalY =
          titan.kind === 'colossal_titan'
            ? titan.y + titan.height - 20
            : titan.y + titan.height;
        vfx.spawnBloodDecal(titan.x + titan.width * 0.5, decalY, 20);
        vfx.spawnFloatingText(
          spear.x,
          spear.y - 16,
          'LANCE FOUDROYANTE!',
          '#fde047',
          1.2
        );

        if (titan.hp <= 0) {
          killTitan(titan, player, vfx, audio);
        } else if (titan.kind !== 'colossal_titan') {
          titan.aiState = 'kneel';
          titan.kneelTimer = 4.5;
          titan.vx = 0;
          updateTitanHitboxes(titan, player);
        }
      }
    }
  }
}
