import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createVfxCallbacks,
  createVfxState,
  updateVfx,
} from '../art/vfx';
import { CHARACTERS, PHYSICS, calculateRank } from '../config';
import { createCamera, updateCamera } from '../engine/camera';
import {
  InputManager,
  JOYSTICK_HOME,
  JOYSTICK_RADIUS,
  TOUCH_CIRCLES,
  type TouchButtonId,
} from '../engine/input';
import { drawTouchControls } from '../ui/hud';
import {
  findGrappleAnchor,
  findTitanPartAtPoint,
  resolvePlatformCollisions,
  stepOdmRope,
} from '../engine/physics';
import { createPlayer, updatePlayer } from '../engine/player';
import { Game } from '../game';
import { getChapterConfig } from '../levels/chapters';
import {
  applySlashToTitan,
  createTitan,
  updateThunderSpears,
  updateTitans,
} from '../titans/titan';
import {
  FIXED_DT,
  NATIVE_HEIGHT,
  NATIVE_WIDTH,
  type AudioCallbacks,
  type HazardProjectile,
  type InputSnapshot,
  type SolidPlatform,
  type ThunderSpear,
  type TitanPartHitbox,
  type TitanState,
  type VfxCallbacks,
} from '../types';
import {
  SAVE_STORAGE_KEY,
  createDefaultSaveData,
  loadSaveData,
  recordChapterClear,
  recordSurvivalResult,
  saveGameData,
} from '../ui/storage';

function makeInput(overrides: Partial<InputSnapshot> = {}): InputSnapshot {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    jumpPressed: false,
    jumpHeld: false,
    grapplePressed: false,
    grappleHeld: false,
    slashPressed: false,
    reloadPressed: false,
    focusHeld: false,
    specialPressed: false,
    pausePressed: false,
    confirmPressed: false,
    mouseScreen: { x: 400, y: 225 },
    mouseWorld: { x: 400, y: 225 },
    mouseMoved: false,
    leftClickScreen: null,
    ...overrides,
  };
}

function makeMockVfx(): VfxCallbacks & {
  texts: string[];
  lightningCount: number;
  flashes: number;
  arterialSprays: number;
  goreChunkCalls: Array<{ count: number; kind?: string }>;
  bloodDecals: number;
  devourVignettes: number[];
} {
  const texts: string[] = [];
  const state = {
    texts,
    lightningCount: 0,
    flashes: 0,
    arterialSprays: 0,
    goreChunkCalls: [] as Array<{ count: number; kind?: string }>,
    bloodDecals: 0,
    devourVignettes: [] as number[],
    spawnParticles: vi.fn(),
    spawnSlashArc: vi.fn(),
    spawnFloatingText: vi.fn((_x: number, _y: number, text: string) => {
      texts.push(text);
    }),
    spawnLightning: vi.fn(() => {
      state.lightningCount += 1;
    }),
    spawnTitanSteam: vi.fn(),
    spawnBloodBurst: vi.fn(),
    spawnArterialSpray: vi.fn(() => {
      state.arterialSprays += 1;
    }),
    spawnGoreChunks: vi.fn(
      (_x: number, _y: number, count: number, kind?: string) => {
        state.goreChunkCalls.push({ count, kind });
      }
    ),
    spawnBloodDecal: vi.fn(() => {
      state.bloodDecals += 1;
    }),
    triggerDevourVignette: vi.fn((intensity = 0.8) => {
      state.devourVignettes.push(intensity);
    }),
    spawnSparkBurst: vi.fn(),
    spawnGasPuff: vi.fn(),
    flashScreen: vi.fn(() => {
      state.flashes += 1;
    }),
  };
  return state;
}

function makeMockAudio(): AudioCallbacks {
  return {
    playGrappleFire: vi.fn(),
    playGrappleLatch: vi.fn(),
    playGasBoost: vi.fn(),
    playSlash: vi.fn(),
    playFleshSlice: vi.fn(),
    playHitCrit: vi.fn(),
    playHitNormal: vi.fn(),
    playDeflect: vi.fn(),
    playBladeBreak: vi.fn(),
    playReload: vi.fn(),
    playTitanStep: vi.fn(),
    playTitanRoar: vi.fn(),
    playTitanDeath: vi.fn(),
    playDevourCrunch: vi.fn(),
    playHeartbeat: vi.fn(),
    playThunderSpearLaunch: vi.fn(),
    playThunderSpearExplode: vi.fn(),
    playPlayerHurt: vi.fn(),
    playTransform: vi.fn(),
    playUiSelect: vi.fn(),
    playUiConfirm: vi.fn(),
  };
}

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

function getPart(
  titan: TitanState,
  part: TitanPartHitbox['part']
): TitanPartHitbox {
  const hb = titan.hitboxes.find((h) => h.part === part);
  if (!hb) {
    throw new Error(`Missing hitbox part ${part} on ${titan.kind}`);
  }
  return hb;
}

function createMockCanvasWithListeners(width = NATIVE_WIDTH, height = NATIVE_HEIGHT) {
  const classSet = new Set<string>();
  const listeners = new Map<string, Array<(e: unknown) => void>>();
  const canvas = {
    width,
    height,
    classList: {
      toggle: (cls: string, force?: boolean) => {
        if (force === undefined) {
          if (classSet.has(cls)) classSet.delete(cls);
          else classSet.add(cls);
        } else if (force) {
          classSet.add(cls);
        } else {
          classSet.delete(cls);
        }
        return classSet.has(cls);
      },
      remove: (cls: string) => {
        classSet.delete(cls);
      },
      contains: (cls: string) => classSet.has(cls),
    },
    addEventListener: vi.fn((type: string, fn: (e: unknown) => void) => {
      const list = listeners.get(type) ?? [];
      list.push(fn);
      listeners.set(type, list);
    }),
    removeEventListener: vi.fn((type: string, fn: (e: unknown) => void) => {
      const list = listeners.get(type) ?? [];
      listeners.set(
        type,
        list.filter((item) => item !== fn)
      );
    }),
    getBoundingClientRect: () => ({
      left: 0,
      top: 0,
      width: width * 2,
      height: height * 2,
    }),
  } as unknown as HTMLCanvasElement;

  const dispatch = (type: string, event: unknown) => {
    for (const fn of listeners.get(type) ?? []) {
      fn(event);
    }
  };

  return { canvas, classSet, dispatch };
}

function createMockCtx() {
  return {
    imageSmoothingEnabled: true,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    globalAlpha: 1,
    lineWidth: 1,
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    scale: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
  } as unknown as CanvasRenderingContext2D;
}

describe('Ailes de la Liberté — Core Mechanics & Integration (v2 HD 800x450)', () => {
  let originalLocalStorageDescriptor: PropertyDescriptor | undefined;

  beforeEach(() => {
    originalLocalStorageDescriptor = Object.getOwnPropertyDescriptor(
      globalThis,
      'localStorage'
    );
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: createMemoryStorage(),
    });
  });

  afterEach(() => {
    if (originalLocalStorageDescriptor) {
      Object.defineProperty(
        globalThis,
        'localStorage',
        originalLocalStorageDescriptor
      );
    } else {
      delete (globalThis as Record<string, unknown>).localStorage;
    }
  });

  it('1. Pass-through buildings & trees allow free horizontal movement while oneWay roofs/branches support and walls block', () => {
    const ch1 = getChapterConfig(1);
    const ch1Phase = ch1.phases[0];
    expect(ch1Phase.width).toBeGreaterThanOrEqual(3200);
    expect(ch1Phase.height).toBeGreaterThanOrEqual(960);

    // Chapter 1: player at street level walks straight across pass-through b_start (x: 160..350)
    const streetPlayer = createPlayer('levi', 130, ch1Phase.groundY - 26);
    const vfx = makeMockVfx();
    const audio = makeMockAudio();

    for (let i = 0; i < 80; i++) {
      updatePlayer(
        streetPlayer,
        makeInput({ right: true }),
        ch1Phase.solids,
        [],
        [],
        [],
        ch1Phase.width,
        ch1Phase.height,
        vfx,
        audio,
        vi.fn(),
        FIXED_DT,
        1
      );
    }
    expect(streetPlayer.x).toBeGreaterThan(360);
    expect(streetPlayer.onGround).toBe(true);

    // Chapter 2: player walks cleanly through colossal pass-through tree_1 (x: 220..300)
    const ch2 = getChapterConfig(2);
    const ch2Phase = ch2.phases[0];
    const forestPlayer = createPlayer('mikasa', 190, ch2Phase.groundY - 26);
    for (let i = 0; i < 50; i++) {
      updatePlayer(
        forestPlayer,
        makeInput({ right: true }),
        ch2Phase.solids,
        [],
        [],
        [],
        ch2Phase.width,
        ch2Phase.height,
        vfx,
        audio,
        vi.fn(),
        FIXED_DT,
        1
      );
    }
    expect(forestPlayer.x).toBeGreaterThan(310);
    expect(forestPlayer.onGround).toBe(true);

    // One-way roof landing & drop-through (r_start at x: 146..364, y: 636)
    const roofWalker = createPlayer('levi', 240, 609.5);
    roofWalker.vy = 60;
    resolvePlatformCollisions(roofWalker, ch1Phase.solids, FIXED_DT, false);
    expect(roofWalker.onGround).toBe(true);
    expect(roofWalker.y + roofWalker.h).toBe(636);

    // Drop through one-way roof with Down + Jump
    updatePlayer(
      roofWalker,
      makeInput({ down: true, jumpPressed: true }),
      ch1Phase.solids,
      [],
      [],
      [],
      ch1Phase.width,
      ch1Phase.height,
      vfx,
      audio,
      vi.fn(),
      FIXED_DT,
      1
    );
    expect(roofWalker.onGround).toBe(false);
    expect(roofWalker.y + roofWalker.h).toBeGreaterThan(636);

    // Solid non-passThrough wall still blocks horizontal travel
    const wallTestSolids: SolidPlatform[] = [
      { id: 'ground', x: 0, y: 890, w: 800, h: 70, kind: 'ground', anchorable: false },
      { id: 'block_wall', x: 300, y: 790, w: 36, h: 100, kind: 'wall', anchorable: true },
    ];
    const blocked = createPlayer('eren', 260, 864);
    for (let i = 0; i < 30; i++) {
      updatePlayer(
        blocked,
        makeInput({ right: true }),
        wallTestSolids,
        [],
        [],
        [],
        800,
        960,
        vfx,
        audio,
        vi.fn(),
        FIXED_DT,
        1
      );
    }
    expect(blocked.x + blocked.w).toBeLessThanOrEqual(300.01);

    // Building facades remain anchorable surfaces for ODM grapple
    const facadeHint = findGrappleAnchor(
      { x: 90, y: 780 },
      { x: 220, y: 740 },
      CHARACTERS.levi.grappleRange,
      ch1Phase.solids,
      []
    );
    expect(facadeHint.valid).toBe(true);
    expect(facadeHint.isTitan).toBe(false);
    expect(facadeHint.anchor.x).toBeGreaterThanOrEqual(159);
  });

  it('2. Long-range assisted ODM grapple, smart cone fallback, upward arc rope physics, slingshot pop & gas boost', () => {
    const ch1 = getChapterConfig(1);
    const ch2 = getChapterConfig(2);

    // Rooftop direct ray hit (r_start at x: 146..364, y: 636)
    const roofHit = findGrappleAnchor(
      { x: 70, y: 680 },
      { x: 190, y: 642 },
      CHARACTERS.levi.grappleRange,
      ch1.phases[0].solids,
      []
    );
    expect(roofHit.valid).toBe(true);
    expect(roofHit.isTitan).toBe(false);

    // Magnetic snap within 36px of rooftop corner (146, 636)
    const snapHit = findGrappleAnchor(
      { x: 60, y: 690 },
      { x: 122, y: 616 },
      CHARACTERS.levi.grappleRange,
      ch1.phases[0].solids,
      []
    );
    expect(snapHit.valid).toBe(true);
    expect(snapHit.isTitan).toBe(false);

    // Smart ±28° cone fallback catches elevated perch even when aim ray misses past snap radius
    const coneSolids: SolidPlatform[] = [
      { x: 0, y: 890, w: 1200, h: 70, kind: 'ground', anchorable: false },
      { x: 320, y: 500, w: 60, h: 14, kind: 'roof', oneWay: true, anchorable: true },
    ];
    const coneHint = findGrappleAnchor(
      { x: 120, y: 620 },
      { x: 350, y: 410 }, // 90px above roof (>36px snap), ~15° off roof center (<28° cone)
      CHARACTERS.levi.grappleRange,
      coneSolids,
      []
    );
    expect(coneHint.valid).toBe(true);
    expect(coneHint.isTitan).toBe(false);
    expect(coneHint.anchor.x).toBeGreaterThanOrEqual(320);
    expect(coneHint.anchor.x).toBeLessThanOrEqual(380);

    // Non-anchorable ground alone rejects grapple
    const groundOnly: SolidPlatform[] = [
      { x: 0, y: 890, w: 1200, h: 70, kind: 'ground', anchorable: false },
    ];
    const groundMiss = findGrappleAnchor(
      { x: 120, y: 780 },
      { x: 240, y: 890 },
      CHARACTERS.levi.grappleRange,
      groundOnly,
      []
    );
    expect(groundMiss.valid).toBe(false);

    // Forest colossal tree trunk latch (tree_1 at x: 220..300, y: 170..1190)
    const treeHit = findGrappleAnchor(
      { x: 100, y: 720 },
      { x: 255, y: 580 },
      CHARACTERS.mikasa.grappleRange,
      ch2.phases[0].solids,
      []
    );
    expect(treeHit.valid).toBe(true);
    expect(treeHit.isTitan).toBe(false);

    // Titan weakpoint latch + player grapple integration
    const titan = createTitan(7, 'normal_14m', 340, 0, 890);
    const nape = getPart(titan, 'nape');
    const napeCenter = {
      x: nape.rect.x + nape.rect.w / 2,
      y: nape.rect.y + nape.rect.h / 2,
    };
    const titanHint = findGrappleAnchor(
      { x: 160, y: 760 },
      napeCenter,
      CHARACTERS.levi.grappleRange,
      groundOnly,
      [titan]
    );
    expect(titanHint.valid).toBe(true);
    expect(titanHint.isTitan).toBe(true);
    expect(titanHint.isWeakpoint).toBe(true);

    const matchedPart = findTitanPartAtPoint(titanHint.anchor, [titan]);
    expect(matchedPart).toEqual({ titanId: titan.id, part: 'nape' });

    const player = createPlayer('levi', 155, 750);
    const vfx = makeMockVfx();
    const audio = makeMockAudio();
    updatePlayer(
      player,
      makeInput({
        grapplePressed: true,
        grappleHeld: true,
        mouseWorld: napeCenter,
      }),
      groundOnly,
      [titan],
      [],
      [],
      1200,
      960,
      vfx,
      audio,
      vi.fn(),
      FIXED_DT,
      1
    );
    expect(player.grapple.active).toBe(true);
    expect(player.grapple.targetTitanId).toBe(titan.id);
    expect(player.grapple.targetPart).toBe('nape');
    expect(audio.playGrappleLatch).toHaveBeenCalledTimes(1);

    // Fluid upward arc winch physics
    const swinger = createPlayer('mikasa', 100, 720);
    swinger.onGround = false;
    swinger.grapple = {
      active: true,
      anchor: { x: 260, y: 560 },
      ropeLength: 230,
      targetTitanId: null,
      targetPart: null,
      dualOffset: 0,
    };
    const initialLen = swinger.grapple.ropeLength;
    for (let i = 0; i < 15; i++) {
      stepOdmRope(swinger, FIXED_DT, true);
    }
    expect(swinger.grapple.ropeLength).toBeLessThan(initialLen);
    expect(swinger.vx).toBeGreaterThan(30);
    expect(swinger.vy).toBeLessThan(0);

    // Airborne gas boost impulse
    const gasBefore = swinger.gas;
    const speedBefore = Math.hypot(swinger.vx, swinger.vy);
    updatePlayer(
      swinger,
      makeInput({
        jumpPressed: true,
        grappleHeld: true,
        mouseWorld: { x: 520, y: 540 },
      }),
      groundOnly,
      [],
      [],
      [],
      1200,
      960,
      vfx,
      audio,
      vi.fn(),
      FIXED_DT,
      1
    );
    const speedAfter = Math.hypot(swinger.vx, swinger.vy);
    expect(swinger.gas).toBeCloseTo(gasBefore - PHYSICS.gasBoostCost, 5);
    expect(speedAfter).toBeGreaterThan(speedBefore);
    expect(speedAfter).toBeLessThanOrEqual(PHYSICS.maxSpeed + 0.01);
    expect(audio.playGasBoost).toHaveBeenCalledTimes(1);

    // Slingshot release pop when letting go fast in mid-air
    const slinger = createPlayer('levi', 300, 580);
    slinger.onGround = false;
    slinger.vx = 240;
    slinger.vy = -30;
    slinger.grapple = {
      active: true,
      anchor: { x: 420, y: 450 },
      ropeLength: 180,
      targetTitanId: null,
      targetPart: null,
      dualOffset: 0,
    };
    updatePlayer(
      slinger,
      makeInput({ grappleHeld: false }),
      groundOnly,
      [],
      [],
      [],
      1200,
      960,
      vfx,
      audio,
      vi.fn(),
      FIXED_DT,
      1
    );
    expect(slinger.grapple.active).toBe(false);
    // -30 - 55 pop + ~9 gravity*dt => ~-76
    expect(slinger.vy).toBeLessThan(-65);
  });

  it('3. Magnetic Aerial Dash-Slash locks Titan nape, surges, deals boosted critical damage, and vaults upward', () => {
    const solids: SolidPlatform[] = [
      { x: 0, y: 890, w: 1400, h: 70, kind: 'ground', anchorable: false },
    ];
    const titan = createTitan(15, 'normal_14m', 420, 0, 890);
    const nape = getPart(titan, 'nape');
    const napeCenter = {
      x: nape.rect.x + nape.rect.w / 2,
      y: nape.rect.y + nape.rect.h / 2,
    };

    // Place airborne soldier ~110px from nape (inside dashSlashRange = 145px)
    const levi = createPlayer('levi', napeCenter.x - 110, napeCenter.y - 10);
    levi.onGround = false;
    levi.vx = 40;
    levi.vy = 20;
    levi.grapple.active = true;
    levi.grapple.anchor = { x: napeCenter.x, y: napeCenter.y - 40 };
    levi.grapple.ropeLength = 120;

    const vfx = makeMockVfx();
    const audio = makeMockAudio();
    let capturedImpactSpeed = 0;

    updatePlayer(
      levi,
      makeInput({
        slashPressed: true,
        grappleHeld: true,
        mouseWorld: napeCenter,
      }),
      solids,
      [titan],
      [],
      [],
      1400,
      960,
      vfx,
      audio,
      (t, part, dmg, impactSpeed, isSpin, isAttackTitan) => {
        capturedImpactSpeed = impactSpeed;
        applySlashToTitan(
          t,
          part,
          levi,
          dmg,
          impactSpeed,
          isSpin,
          isAttackTitan,
          vfx,
          audio,
          createCamera()
        );
      },
      FIXED_DT,
      1
    );

    expect(levi.dashSlashTimer).toBeGreaterThan(0);
    expect(levi.dashTarget).not.toBeNull();
    expect(levi.grapple.active).toBe(false);
    expect(capturedImpactSpeed).toBeGreaterThanOrEqual(PHYSICS.dashSlashSpeed);
    expect(titan.hp).toBe(0);
    expect(titan.aiState).toBe('dying');
    expect(levi.kills).toBe(1);
    expect(levi.crits).toBe(1);
    // Upward aerial vault bounce (dashSlashBounceVy = -225)
    expect(levi.vy).toBeLessThanOrEqual(PHYSICS.dashSlashBounceVy + 20);
    expect(audio.playFleshSlice).toHaveBeenCalled();

    // Wall blocks Dash-Slash lunge so player never tunnels past solid wall
    const blockedSolids: SolidPlatform[] = [
      { x: 0, y: 890, w: 1400, h: 70, kind: 'ground', anchorable: false },
      { x: napeCenter.x - 50, y: 650, w: 30, h: 240, kind: 'wall', anchorable: true },
    ];
    const titan2 = createTitan(16, 'normal_14m', 420, 0, 890);
    const blockedStriker = createPlayer('mikasa', napeCenter.x - 105, napeCenter.y - 10);
    blockedStriker.onGround = false;
    updatePlayer(
      blockedStriker,
      makeInput({ slashPressed: true, mouseWorld: napeCenter }),
      blockedSolids,
      [titan2],
      [],
      [],
      1400,
      960,
      vfx,
      audio,
      vi.fn(),
      FIXED_DT,
      1
    );
    expect(blockedStriker.x + blockedStriker.w).toBeLessThanOrEqual(
      napeCenter.x - 50 + 0.01
    );
  });

  it('4. Speed-scaled slash damage, critical nape kill refunds, eye blind (4s), leg kneel (4.5s), auto-reload & R reload', () => {
    const solids: SolidPlatform[] = [
      { x: 0, y: 890, w: 1400, h: 70, kind: 'ground', anchorable: false },
    ];
    const vfx = makeMockVfx();
    const audio = makeMockAudio();

    // Speed scaling inside updatePlayer (grounded slash so Dash-Slash doesn't equalize impactSpeed)
    const slowTitan = createTitan(1, 'deviant_alpha', 320, 0, 890);
    const slowLegs = getPart(slowTitan, 'legs');
    const slowPlayer = createPlayer('mikasa', slowLegs.rect.x - 10, 864);
    slowPlayer.onGround = true;
    slowPlayer.vx = 0;
    let slowDamage = 0;
    updatePlayer(
      slowPlayer,
      makeInput({
        slashPressed: true,
        mouseWorld: {
          x: slowLegs.rect.x + slowLegs.rect.w / 2,
          y: slowLegs.rect.y + slowLegs.rect.h / 2,
        },
      }),
      solids,
      [slowTitan],
      [],
      [],
      1400,
      960,
      vfx,
      audio,
      (_t, _p, dmg) => {
        slowDamage = dmg;
      },
      FIXED_DT,
      1
    );

    const fastTitan = createTitan(2, 'deviant_alpha', 320, 0, 890);
    const fastLegs = getPart(fastTitan, 'legs');
    const fastPlayer = createPlayer('mikasa', fastLegs.rect.x - 10, 864);
    fastPlayer.onGround = true;
    fastPlayer.vx = 280;
    let fastDamage = 0;
    updatePlayer(
      fastPlayer,
      makeInput({
        slashPressed: true,
        mouseWorld: {
          x: fastLegs.rect.x + fastLegs.rect.w / 2,
          y: fastLegs.rect.y + fastLegs.rect.h / 2,
        },
      }),
      solids,
      [fastTitan],
      [],
      [],
      1400,
      960,
      vfx,
      audio,
      (_t, _p, dmg) => {
        fastDamage = dmg;
      },
      FIXED_DT,
      1
    );
    expect(fastDamage).toBeGreaterThan(slowDamage);

    // Critical nape kill + ODM kill gas/focus refunds
    const titanNape = createTitan(3, 'normal_14m', 400, 0, 890);
    const killer = createPlayer('levi', 390, 725);
    killer.vx = 220;
    killer.gas = 60;
    killer.focus = 50;
    const napeResult = applySlashToTitan(
      titanNape,
      getPart(titanNape, 'nape'),
      killer,
      90,
      220,
      false,
      false,
      vfx,
      audio,
      createCamera()
    );
    expect(napeResult).toEqual({ killed: true, crit: true, deflected: false });
    expect(titanNape.hp).toBe(0);
    expect(titanNape.aiState).toBe('dying');
    expect(killer.kills).toBe(1);
    expect(killer.crits).toBe(1);
    expect(killer.gas).toBe(60 + PHYSICS.killGasRefund);
    expect(killer.focus).toBe(50 + PHYSICS.killFocusRefund);
    expect(audio.playHitCrit).toHaveBeenCalled();

    // Eye blind for 4.0s
    const titanBlind = createTitan(4, 'normal_14m', 400, 0, 890);
    const striker = createPlayer('mikasa', 380, 720);
    applySlashToTitan(
      titanBlind,
      getPart(titanBlind, 'eyes'),
      striker,
      45,
      110,
      false,
      false,
      vfx,
      audio
    );
    expect(titanBlind.aiState).toBe('blind');
    expect(titanBlind.blindTimer).toBe(4.0);

    updateTitans([titanBlind], striker, solids, [], vfx, audio, 2.0, 890);
    expect(titanBlind.aiState).toBe('blind');
    expect(titanBlind.blindTimer).toBeCloseTo(2.0, 5);

    updateTitans([titanBlind], striker, solids, [], vfx, audio, 2.1, 890);
    expect(titanBlind.aiState).toBe('chase');

    // Leg kneel for 4.5s lowers nape Y
    const titanKneel = createTitan(5, 'normal_14m', 400, 0, 890);
    const standingNapeY = getPart(titanKneel, 'nape').rect.y;
    applySlashToTitan(
      titanKneel,
      getPart(titanKneel, 'legs'),
      striker,
      45,
      110,
      false,
      false,
      vfx,
      audio
    );
    expect(titanKneel.aiState).toBe('kneel');
    expect(titanKneel.kneelTimer).toBe(4.5);
    expect(getPart(titanKneel, 'nape').rect.y).toBeGreaterThan(standingNapeY);

    // Blade wear -> break -> auto-reload on slashPressed when reserves remain -> manual R reload
    const bladePlayer = createPlayer('eren', 200, 864);
    const onHit = vi.fn();
    const wear = CHARACTERS.eren.bladeWearPerSlash;
    const slashesToBreak = Math.ceil(bladePlayer.maxBladeDurability / wear);

    for (let i = 0; i < slashesToBreak; i++) {
      bladePlayer.slashCooldown = 0;
      updatePlayer(
        bladePlayer,
        makeInput({ slashPressed: true, mouseWorld: { x: 240, y: 864 } }),
        solids,
        [],
        [],
        [],
        1400,
        960,
        vfx,
        audio,
        onHit,
        FIXED_DT,
        1
      );
    }
    expect(bladePlayer.bladeDurability).toBe(0);
    expect(audio.playBladeBreak).toHaveBeenCalledTimes(1);

    // Wait for slash recovery, then next slash with broken blade & reserveBlades > 0 triggers AUTO-RECHARGE!
    for (let i = 0; i < 16; i++) {
      updatePlayer(
        bladePlayer,
        makeInput(),
        solids,
        [],
        [],
        [],
        1400,
        960,
        vfx,
        audio,
        onHit,
        FIXED_DT,
        1
      );
    }
    const reserveBeforeAuto = bladePlayer.reserveBlades;
    updatePlayer(
      bladePlayer,
      makeInput({ slashPressed: true, mouseWorld: { x: 240, y: 864 } }),
      solids,
      [],
      [],
      [],
      1400,
      960,
      vfx,
      audio,
      onHit,
      FIXED_DT,
      1
    );
    expect(bladePlayer.bladeDurability).toBe(bladePlayer.maxBladeDurability);
    expect(bladePlayer.reserveBlades).toBe(reserveBeforeAuto - 1);
    expect(bladePlayer.state).toBe('reload');
    expect(vfx.texts).toContain('AUTO-RECHARGE!');
    expect(audio.playReload).toHaveBeenCalledTimes(1);

    // With 0 durability AND 0 reserves, slash deflects without hitting Titans
    bladePlayer.bladeDurability = 0;
    bladePlayer.reserveBlades = 0;
    bladePlayer.slashCooldown = 0;
    const nearbyTitan = createTitan(10, 'normal_7m', 210, 0, 890);
    updatePlayer(
      bladePlayer,
      makeInput({ slashPressed: true, mouseWorld: { x: 220, y: 840 } }),
      solids,
      [nearbyTitan],
      [],
      [],
      1400,
      960,
      vfx,
      audio,
      onHit,
      FIXED_DT,
      1
    );
    expect(onHit).not.toHaveBeenCalled();
    expect(audio.playDeflect).toHaveBeenCalled();

    // Manual [R] reload restores durability when a reserve blade is available
    bladePlayer.bladeDurability = 35;
    bladePlayer.reserveBlades = 2;
    bladePlayer.slashTimer = 0;
    bladePlayer.slashCooldown = 0;
    updatePlayer(
      bladePlayer,
      makeInput({ reloadPressed: true }),
      solids,
      [],
      [],
      [],
      1400,
      960,
      vfx,
      audio,
      onHit,
      FIXED_DT,
      1
    );
    expect(bladePlayer.bladeDurability).toBe(bladePlayer.maxBladeDurability);
    expect(bladePlayer.reserveBlades).toBe(1);
    expect(bladePlayer.state).toBe('reload');
    expect(audio.playReload).toHaveBeenCalledTimes(2);
  });

  it('5. Deadly Street Grab -> Fatal Devour vs 3-tap Finger-Cut Escape & hand counter-cut', () => {
    const solids: SolidPlatform[] = [
      { x: 0, y: 890, w: 1400, h: 70, kind: 'ground', anchorable: false },
    ];

    // Path A: Street-level Titan grabs soldier -> lifts to mouthPos -> Fatal Devour
    const titanA = createTitan(11, 'normal_14m', 420, 0, 890);
    const victim = createPlayer('eren', 410, 864);
    victim.bladeDurability = 0;
    victim.reserveBlades = 0;
    const vfxA = makeMockVfx();
    const audioA = makeMockAudio();

    for (let step = 0; step < 65; step++) {
      updateTitans([titanA], victim, solids, [], vfxA, audioA, FIXED_DT, 890);
      if (victim.grabbedByTitanId === titanA.id) break;
    }
    expect(victim.grabbedByTitanId).toBe(titanA.id);
    expect(titanA.aiState).toBe('grab_hold');

    const startHandY = titanA.grabHandPos.y;
    for (let i = 0; i < 40; i++) {
      updatePlayer(
        victim,
        makeInput(),
        solids,
        [titanA],
        [],
        [],
        1400,
        960,
        vfxA,
        audioA,
        vi.fn(),
        FIXED_DT,
        1
      );
      updateTitans([titanA], victim, solids, [], vfxA, audioA, FIXED_DT, 890);
    }
    expect(victim.devourProgress).toBeGreaterThan(0.25);
    expect(titanA.grabHandPos.y).toBeLessThan(startHandY);
    expect(vfxA.devourVignettes.length).toBeGreaterThan(0);
    expect(audioA.playHeartbeat).toHaveBeenCalled();

    // Advance remaining timer to fatal devour
    for (let i = 0; i < 95; i++) {
      if (victim.state === 'dead') break;
      updatePlayer(
        victim,
        makeInput(),
        solids,
        [titanA],
        [],
        [],
        1400,
        960,
        vfxA,
        audioA,
        vi.fn(),
        FIXED_DT,
        1
      );
      updateTitans([titanA], victim, solids, [], vfxA, audioA, FIXED_DT, 890);
    }
    expect(victim.hp).toBe(0);
    expect(victim.state).toBe('dead');
    expect(victim.devourProgress).toBe(1);
    expect(titanA.aiState).toBe('devour');
    expect(audioA.playDevourCrunch).toHaveBeenCalled();
    expect(vfxA.arterialSprays).toBeGreaterThan(0);
    expect(vfxA.goreChunkCalls.some((c) => c.kind === 'meat')).toBe(true);
    expect(vfxA.texts).toContain('DÉVORÉ!');

    // After devour animation finishes (~1.35s), Titan returns to patrol
    updateTitans([titanA], victim, solids, [], vfxA, audioA, 1.5, 890);
    expect(titanA.aiState).toBe('patrol');

    // Path B: 3-tap Finger-Cut Escape when soldier has blades
    const titanB = createTitan(12, 'normal_14m', 420, 0, 890);
    titanB.aiState = 'grab_hold';
    titanB.aiTimer = PHYSICS.grabDevourDuration + 0.15;
    const escaper = createPlayer('mikasa', 410, 820);
    escaper.grabbedByTitanId = titanB.id;
    escaper.grabTimer = PHYSICS.grabDevourDuration;
    escaper.escapeProgress = 0;
    escaper.state = 'grabbed';
    const vfxB = makeMockVfx();
    const audioB = makeMockAudio();

    expect(escaper.escapeRequired).toBe(3);
    for (let tap = 0; tap < escaper.escapeRequired; tap++) {
      updatePlayer(
        escaper,
        makeInput({ slashPressed: true }),
        solids,
        [titanB],
        [],
        [],
        1400,
        960,
        vfxB,
        audioB,
        vi.fn(),
        FIXED_DT,
        1
      );
    }
    expect(escaper.grabbedByTitanId).toBeNull();
    expect(escaper.invulnTimer).toBeGreaterThan(0.9);
    expect(escaper.vy).toBeLessThan(0);
    expect(escaper.state).toBe('jump');
    expect(titanB.aiState).toBe('recover');
    expect(vfxB.texts).toContain('DOIGTS TRANCHÉS!');
    expect(vfxB.goreChunkCalls.some((c) => c.kind === 'finger')).toBe(true);
    expect(audioB.playFleshSlice).toHaveBeenCalledWith(true);

    // Path C: Counter-cut on active Titan hand hitbox immediately breaks grab
    const titanC = createTitan(13, 'normal_14m', 500, 0, 890);
    titanC.aiState = 'grab_hold';
    titanC.aiTimer = 1.6;
    titanC.hitboxes = titanC.hitboxes.map((hb) =>
      hb.part === 'hand' ? { ...hb, active: true } : hb
    );
    escaper.grabbedByTitanId = titanC.id;
    escaper.state = 'grabbed';

    applySlashToTitan(
      titanC,
      getPart(titanC, 'hand'),
      escaper,
      55,
      140,
      false,
      false,
      vfxB,
      audioB
    );
    expect(escaper.grabbedByTitanId).toBeNull();
    expect(titanC.aiState).toBe('recover');
  });

  it('6. Visceral Gore Engine: bloodDecals cap <= 240, goreChunks landing decals, arterial spray, devourVignette, and goreLevel persistence', () => {
    const solids: SolidPlatform[] = [
      { x: 0, y: 890, w: 1400, h: 70, kind: 'ground', anchorable: false },
    ];

    const vfxExtreme = createVfxState('extreme');
    const cbExtreme = createVfxCallbacks(vfxExtreme);

    // Cap persistent bloodDecals cleanly at <= 240
    for (let i = 0; i < 320; i++) {
      cbExtreme.spawnBloodDecal(100 + (i % 800), 890, 14);
    }
    expect(vfxExtreme.bloodDecals.length).toBeLessThanOrEqual(240);
    expect(vfxExtreme.bloodDecals.length).toBe(240);

    // Arterial spray & gore chunks
    vfxExtreme.bloodDecals = [];
    cbExtreme.spawnArterialSpray(300, 740, 0.2, 2.0);
    expect(vfxExtreme.particles.some((p) => p.kind === 'blood')).toBe(true);

    cbExtreme.spawnGoreChunks(300, 860, 6, 'finger');
    expect(vfxExtreme.goreChunks.length).toBe(6);
    expect(vfxExtreme.goreChunks.every((c) => c.kind === 'finger')).toBe(true);

    // Simulate falling gore chunks landing on groundY = 890 and stamping bloodDecals
    for (let step = 0; step < 60; step++) {
      updateVfx(vfxExtreme, FIXED_DT, solids, 890);
    }
    expect(vfxExtreme.bloodDecals.length).toBeGreaterThan(0);

    // Devour vignette activation & decay
    cbExtreme.triggerDevourVignette(0.9);
    expect(vfxExtreme.devourVignette).toBeCloseTo(0.9, 5);
    updateVfx(vfxExtreme, 0.25, solids, 890);
    expect(vfxExtreme.devourVignette).toBeLessThan(0.9);

    // Moderate gore reduces spray/chunk counts compared to extreme
    const vfxModerate = createVfxState('moderate');
    const cbModerate = createVfxCallbacks(vfxModerate);
    cbModerate.spawnGoreChunks(300, 860, 6, 'meat');
    expect(vfxModerate.goreChunks.length).toBeLessThan(6);

    // SaveData migration adds default goreLevel='extreme' for legacy saves, and persists 'moderate'
    localStorage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({
        chapters: {
          '1': { unlocked: true, completed: true, bestRank: 'A', bestScore: 2000, bestTimeSec: 90 },
        },
        keyLayout: 'qwerty',
        selectedCharacter: 'mikasa',
      })
    );
    const migrated = loadSaveData();
    expect(migrated.goreLevel).toBe('extreme');
    expect(migrated.keyLayout).toBe('qwerty');
    expect(migrated.chapters['2'].unlocked).toBe(true);

    saveGameData({ ...migrated, goreLevel: 'moderate' });
    expect(loadSaveData().goreLevel).toBe('moderate');
  });

  it('7. Eren Attack Titan (46x92), Female Titan crystal guard, Armored Titan Thunder Spears, and Colossal Titan (340x440) steam cover', () => {
    const solids: SolidPlatform[] = [
      { x: 0, y: 890, w: 1600, h: 70, kind: 'ground', anchorable: false },
    ];
    const eren = createPlayer('eren', 200, 864);
    const vfx = makeMockVfx();
    const audio = makeMockAudio();

    for (let i = 0; i < 2; i++) {
      const fodder = createTitan(20 + i, 'normal_7m', 260, 0, 890);
      applySlashToTitan(
        fodder,
        getPart(fodder, 'nape'),
        eren,
        90,
        210,
        false,
        false,
        vfx,
        audio
      );
    }
    expect(eren.rage).toBe(100);

    updatePlayer(
      eren,
      makeInput({ specialPressed: true }),
      solids,
      [],
      [],
      [],
      1600,
      960,
      vfx,
      audio,
      vi.fn(),
      FIXED_DT,
      1
    );
    expect(eren.state).toBe('attack_titan');
    expect(eren.titanTimer).toBe(PHYSICS.titanTransformDuration);
    expect(eren.rage).toBe(0);
    expect(eren.w).toBe(46);
    expect(eren.h).toBe(92);
    expect(audio.playTransform).toHaveBeenCalledTimes(1);
    expect(vfx.lightningCount).toBeGreaterThan(0);

    // Punch Armored Titan directly through armor!
    const armored = createTitan(25, 'armored_titan', 245, 0, 890);
    const armoredHpBefore = armored.hp;
    eren.slashCooldown = 0;
    updatePlayer(
      eren,
      makeInput({
        slashPressed: true,
        mouseWorld: { x: armored.x + 30, y: armored.y + 45 },
      }),
      solids,
      [armored],
      [],
      [],
      1600,
      960,
      vfx,
      audio,
      (t, part, dmg, spd, isSpin, isAttackTitan) => {
        applySlashToTitan(
          t,
          part,
          eren,
          dmg,
          spd,
          isSpin,
          isAttackTitan,
          vfx,
          audio
        );
      },
      FIXED_DT,
      1
    );
    expect(armored.hp).toBeLessThan(armoredHpBefore);

    // Reverting back to human soldier (14x26) after 12s duration
    eren.titanTimer = FIXED_DT * 0.5;
    updatePlayer(
      eren,
      makeInput(),
      solids,
      [],
      [],
      [],
      1600,
      960,
      vfx,
      audio,
      vi.fn(),
      FIXED_DT,
      1
    );
    expect(eren.titanTimer).toBe(0);
    expect(eren.w).toBe(14);
    expect(eren.h).toBe(26);
    expect(eren.state).not.toBe('attack_titan');

    // Female Titan crystal guard deflects & shatters on leg/eye strike
    const female = createTitan(30, 'female_titan', 600, 0, 1190);
    const mikasa = createPlayer('mikasa', 570, 1000);
    expect(female.crystalActive).toBe(true);
    const hpStart = female.hp;
    const deflected = applySlashToTitan(
      female,
      getPart(female, 'nape'),
      mikasa,
      95,
      180,
      false,
      false,
      vfx,
      audio
    );
    expect(deflected).toEqual({ killed: false, crit: false, deflected: true });
    expect(female.hp).toBe(hpStart);

    applySlashToTitan(
      female,
      getPart(female, 'legs'),
      mikasa,
      70,
      150,
      false,
      false,
      vfx,
      audio
    );
    expect(female.crystalActive).toBe(false);
    expect(female.aiState).toBe('kneel');

    const hpBeforeCrit = female.hp;
    const crit = applySlashToTitan(
      female,
      getPart(female, 'nape'),
      mikasa,
      95,
      180,
      false,
      false,
      vfx,
      audio
    );
    expect(crit).toEqual({ killed: false, crit: true, deflected: false });
    expect(female.hp).toBeLessThan(hpBeforeCrit);

    // Armored Titan armor break via 3 Thunder Spears (380 armorHp vs 3*160 = 480)
    const armored2 = createTitan(40, 'armored_titan', 420, 0, 890);
    const levi = createPlayer('levi', 280, 740);
    levi.thunderSpears = 3;
    levi.maxThunderSpears = 3;
    const spears: ThunderSpear[] = [];

    const blocked = applySlashToTitan(
      armored2,
      getPart(armored2, 'nape'),
      levi,
      65,
      130,
      false,
      false,
      vfx,
      audio
    );
    expect(blocked.deflected).toBe(true);
    expect(armored2.armorHp).toBeGreaterThan(340);

    const aimArmored = {
      x: armored2.x + armored2.width / 2,
      y: armored2.y + armored2.height / 2,
    };
    for (let shot = 0; shot < 3; shot++) {
      updatePlayer(
        levi,
        makeInput({ specialPressed: true, mouseWorld: aimArmored }),
        solids,
        [armored2],
        [],
        spears,
        1600,
        960,
        vfx,
        audio,
        vi.fn(),
        FIXED_DT,
        1
      );
    }
    expect(spears.length).toBe(3);
    expect(levi.thunderSpears).toBe(0);

    for (let step = 0; step < 70; step++) {
      updateThunderSpears(
        spears,
        [armored2],
        levi,
        vfx,
        audio,
        FIXED_DT,
        createCamera()
      );
    }
    expect(audio.playThunderSpearExplode).toHaveBeenCalledTimes(3);
    expect(armored2.armorHp).toBe(0);
    expect(armored2.aiState).toBe('kneel');
    expect(armored2.hp).toBeLessThan(armored2.maxHp);

    const postBreak = applySlashToTitan(
      armored2,
      getPart(armored2, 'nape'),
      levi,
      65,
      130,
      false,
      false,
      vfx,
      audio
    );
    expect(postBreak.deflected).toBe(false);
    expect(postBreak.crit).toBe(true);

    // Colossal Titan (340x440 at x=780, y=140) steam pushback & wall cover on Wall Maria Rampart (y=560 parapet)
    const ch3 = getChapterConfig(3);
    const rampart = ch3.phases[1];
    const colossal = createTitan(50, 'colossal_titan', 780, 0, rampart.groundY);
    expect(colossal.width).toBe(340);
    expect(colossal.height).toBe(440);
    colossal.aiState = 'steam';
    colossal.steamActive = true;
    colossal.steamTimer = 2.0;

    const hazards: HazardProjectile[] = [];
    // Exposed player airborne above parapet shields (x=620, y=420)
    const exposed = createPlayer('mikasa', 620, 420);
    exposed.grapple.active = true;
    exposed.grapple.anchor = { x: 450, y: 200 };
    exposed.grapple.ropeLength = 240;
    const exposedHpBefore = exposed.hp;

    updateTitans(
      [colossal],
      exposed,
      rampart.solids,
      hazards,
      vfx,
      audio,
      FIXED_DT,
      rampart.groundY
    );
    expect(exposed.grapple.active).toBe(false);
    expect(exposed.vx).toBeLessThan(0);
    expect(exposed.hp).toBeLessThan(exposedHpBefore);

    // Shielded player standing behind shield_left_inner (x: 560..596, y: 506..560)
    const shielded = createPlayer('mikasa', 536, 534);
    shielded.grapple.active = true;
    shielded.grapple.anchor = { x: 450, y: 200 };
    shielded.grapple.ropeLength = 340;
    const shieldedHpBefore = shielded.hp;

    updateTitans(
      [colossal],
      shielded,
      rampart.solids,
      hazards,
      vfx,
      audio,
      FIXED_DT,
      rampart.groundY
    );
    expect(shielded.grapple.active).toBe(true);
    expect(shielded.vx).toBe(0);
    expect(shielded.hp).toBe(shieldedHpBefore);
  });

  it('8. Dynamic Camera Zoom (0.78x-1.0x) & InputManager zoomed mouseWorld projection', () => {
    const cam = createCamera(0, 0);
    expect(cam.zoom).toBe(1);

    const flyer = createPlayer('levi', 800, 260);
    flyer.vx = 510;
    flyer.vy = -180;
    const colossal = createTitan(70, 'colossal_titan', 780, 0, 1030);

    for (let i = 0; i < 60; i++) {
      updateCamera(
        cam,
        flyer,
        { x: 960, y: 260 },
        1900,
        1100,
        FIXED_DT,
        [colossal]
      );
    }
    expect(cam.zoom).toBeGreaterThanOrEqual(0.78);
    expect(cam.zoom).toBeLessThan(0.9);

    // Calm ground camera converges toward ~0.94
    const walker = createPlayer('eren', 300, 864);
    const calmCam = createCamera(0, 0);
    for (let i = 0; i < 90; i++) {
      updateCamera(
        calmCam,
        walker,
        { x: 400, y: 864 },
        3600,
        960,
        FIXED_DT,
        []
      );
    }
    expect(calmCam.zoom).toBeCloseTo(0.94, 2);

    // InputManager maps pointer coordinates into 800x450 and applies camera.zoom to mouseWorld
    const origWin = Object.getOwnPropertyDescriptor(globalThis, 'window');
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
    });
    const { canvas, dispatch } = createMockCanvasWithListeners(NATIVE_WIDTH, NATIVE_HEIGHT);
    const inputMgr = new InputManager(canvas);
    try {
      // rect is 1600x900 -> client (800, 450) maps to native (400, 225)
      dispatch('mousemove', { clientX: 800, clientY: 450 });
      const zoomedCam = { ...createCamera(120, 80), zoom: 0.8 };
      const snap = inputMgr.getSnapshot(zoomedCam);
      expect(snap.mouseScreen).toEqual({ x: 400, y: 225 });
      expect(snap.mouseWorld.x).toBeCloseTo(120 + 400 / 0.8, 5);
      expect(snap.mouseWorld.y).toBeCloseTo(80 + 225 / 0.8, 5);

      // Zero/NaN zoom falls back safely to 1
      const badCam = { ...createCamera(50, 25), zoom: Number.NaN };
      const safeSnap = inputMgr.getSnapshot(badCam);
      expect(safeSnap.mouseWorld).toEqual({ x: 450, y: 250 });
    } finally {
      inputMgr.destroy();
      if (origWin) {
        Object.defineProperty(globalThis, 'window', origWin);
      } else {
        delete (globalThis as Record<string, unknown>).window;
      }
    }
  });

  it('9. Rank calculation, progression, Game integration (800x450 zoom render, Pause toggle_gore, groundDanger, Ch3, Survival)', () => {
    expect(calculateRank(4500, 14, 12, 75, 10)).toBe('S');
    expect(calculateRank(4500, 14, 12, 75, 90)).toBe('A');
    expect(calculateRank(1800, 7, 5, 125, 25)).toBe('A');
    expect(calculateRank(1200, 4, 3, 140, 35)).toBe('B');
    expect(calculateRank(100, 1, 0, 260, 90)).toBe('C');
    expect(calculateRank(0, 0, 0, 60, 0)).toBe('C');

    const initial = loadSaveData();
    expect(initial.chapters['1'].unlocked).toBe(true);
    expect(initial.chapters['2'].unlocked).toBe(false);
    expect(initial.chapters['3'].unlocked).toBe(false);
    expect(initial.goreLevel).toBe('extreme');

    let save = recordChapterClear(initial, 1, 'A', 2200, 95);
    expect(save.chapters['1'].completed).toBe(true);
    expect(save.chapters['2'].unlocked).toBe(true);

    save = recordChapterClear(save, 2, 'S', 3400, 82);
    save = recordChapterClear(save, 2, 'C', 1100, 140);
    expect(save.chapters['3'].unlocked).toBe(true);
    expect(save.chapters['2'].bestRank).toBe('S');

    save = recordSurvivalResult(save, 7, 4200);
    save = recordSurvivalResult(save, 4, 2100);
    expect(save.survivalBestWave).toBe(7);
    expect(save.survivalBestScore).toBe(4200);

    saveGameData(save);
    expect(loadSaveData()).toEqual(save);

    localStorage.setItem(SAVE_STORAGE_KEY, '{corrupt json');
    expect(loadSaveData()).toEqual(createDefaultSaveData());

    // Full Game Integration
    const { canvas: mockCanvas, classSet } = createMockCanvasWithListeners(
      NATIVE_WIDTH,
      NATIVE_HEIGHT
    );
    const mockCtx = createMockCtx();
    const game = new Game(mockCanvas, mockCtx);
    try {
      expect(game.getScreen()).toBe('title');
      expect(classSet.has('cursor-none')).toBe(false);
      game.render();

      // Title -> Controls -> Back -> Select
      game['handleButtonAction']('controls', false);
      expect(game.getScreen()).toBe('controls');
      game.render();
      game['handleButtonAction']('back', false);
      expect(game.getScreen()).toBe('title');

      game['handleButtonAction']('campaign', false);
      expect(game.getScreen()).toBe('select');
      game.render();

      // Chapter 1 intro -> skip -> playing -> focus slow-mo -> tutorial completes
      game.startMission(1, 'levi');
      expect(game.getScreen()).toBe('dialogue');
      expect(classSet.has('cursor-none')).toBe(false);
      game.render();
      game['handleButtonAction']('skip', false);
      expect(game.getScreen()).toBe('playing');
      expect(classSet.has('cursor-none')).toBe(true);

      const ch1Player = game.getPlayer();
      ch1Player.vx = 140;
      ch1Player.x = 660;
      game['stepGameplay'](FIXED_DT, makeInput({ focusHeld: true }));
      const worldTimeBeforeFocus = game['worldTime'];
      game['stepGameplay'](FIXED_DT, makeInput({ focusHeld: true }));
      game.render();
      expect(mockCtx.scale).toHaveBeenCalled();
      expect(game.getPlayer().focusActive).toBe(true);
      expect(game['worldTime'] - worldTimeBeforeFocus).toBeCloseTo(
        FIXED_DT * PHYSICS.focusTimeScale,
        6
      );
      expect(game['chapter'].tutorialSteps.every((s) => s.completed)).toBe(true);

      // groundDanger HUD snapshot check when near street level & Titan within 280px
      const ch1Phase = game['currentPhase']();
      ch1Player.y = ch1Phase.groundY - ch1Player.h;
      const nearbyStreetTitan = createTitan(
        777,
        'normal_14m',
        ch1Player.x + 120,
        0,
        ch1Phase.groundY
      );
      game['titans'].push(nearbyStreetTitan);
      const dangerHud = game['buildHudSnapshot'](null);
      expect(dangerHud.groundDanger).toBe(true);
      expect(dangerHud.goreLevel).toBe('extreme');
      expect(dangerHud.devourProgress).toBe(0);

      // High on roof clears groundDanger
      ch1Player.y = ch1Phase.groundY - 260;
      expect(game['buildHudSnapshot'](null).groundDanger).toBe(false);

      // Pause -> toggle_gore + keyboard nav across all 7 pause buttons -> Controls -> Back -> Paused -> Resume
      game['setScreen']('paused');
      expect(classSet.has('cursor-none')).toBe(false);
      game.render();
      expect(game['lastButtons'].map((b) => b.id)).toEqual([
        'resume',
        'restart',
        'toggle_layout',
        'toggle_audio',
        'toggle_gore',
        'controls',
        'menu',
      ]);

      // Step keyboard focus down 5 times: resume -> restart -> toggle_layout -> toggle_audio -> toggle_gore
      for (let i = 0; i < 5; i++) {
        game['handleMenuKeyboard'](makeInput(), {
          up: false,
          down: true,
          left: false,
          right: false,
        });
      }
      expect(game['hoverId']).toBe('toggle_gore');
      game['handleMenuKeyboard'](makeInput({ confirmPressed: true }), {
        up: false,
        down: false,
        left: false,
        right: false,
      });
      expect(game.getSaveData().goreLevel).toBe('moderate');
      expect(game['vfx'].goreLevel).toBe('moderate');
      expect(loadSaveData().goreLevel).toBe('moderate');

      // Toggle gore back to extreme
      game['handleButtonAction']('toggle_gore', false);
      expect(game.getSaveData().goreLevel).toBe('extreme');
      expect(game['vfx'].goreLevel).toBe('extreme');

      game['handleButtonAction']('controls', false);
      expect(game.getScreen()).toBe('controls');
      game.render();
      game['handleButtonAction']('toggle_layout', false);
      expect(game.getSaveData().keyLayout).toBe('qwerty');
      game['handleButtonAction']('back', false);
      expect(game.getScreen()).toBe('paused');
      game['handleButtonAction']('resume', false);
      expect(game.getScreen()).toBe('playing');
      expect(classSet.has('cursor-none')).toBe(true);

      // Chapter 3 Phase 0 -> Phase 1 Double Climax transition
      game.startMission(3, 'mikasa');
      const ch3Player = game.getPlayer();
      ch3Player.score = 1850;
      ch3Player.kills = 5;
      ch3Player.crits = 4;
      ch3Player.hp = 35;
      ch3Player.gas = 12;
      ch3Player.bladeDurability = 15;
      ch3Player.thunderSpears = 0;

      game['pendingSpawns'].forEach((s) => {
        s.spawned = true;
      });
      game['titans'] = [];
      game['setScreen']('playing');
      game.update(FIXED_DT);
      expect(game.getStateSnapshot().boss?.kind).toBe('armored_titan');
      expect(game.getScreen()).toBe('dialogue');

      game['finishDialogue']();
      const armored = game.getTitans().find((t) => t.kind === 'armored_titan')!;
      armored.aiState = 'dead';
      game.update(FIXED_DT);

      const phase1Snap = game.getStateSnapshot();
      expect(phase1Snap.phaseIndex).toBe(1);
      expect(phase1Snap.score).toBe(1850);
      expect(phase1Snap.kills).toBe(5);
      expect(phase1Snap.crits).toBe(4);
      expect(phase1Snap.player.hp).toBe(phase1Snap.player.maxHp);
      expect(phase1Snap.player.gas).toBe(CHARACTERS.mikasa.maxGas);
      expect(phase1Snap.player.thunderSpears).toBe(
        CHARACTERS.mikasa.maxThunderSpears
      );
      expect(phase1Snap.boss?.kind).toBe('colossal_titan');
      expect(phase1Snap.zoom).toBeLessThan(1.0);
      expect(phase1Snap.zoom).toBeGreaterThanOrEqual(0.78);
      expect(game.getScreen()).toBe('dialogue');
      game.render();

      game['finishDialogue']();
      const colossal = game.getTitans().find((t) => t.kind === 'colossal_titan')!;
      colossal.aiState = 'dead';
      game.update(FIXED_DT);
      expect(game.getSaveData().chapters['3'].completed).toBe(true);
      expect(game.getScreen()).toBe('dialogue');
      game['handleButtonAction']('skip', false);
      expect(game.getScreen()).toBe('chapter_complete');
      game.render();

      // Survival waves & game over persistence
      game.startMission('survival', 'eren');
      expect(game.getScreen()).toBe('playing');
      expect(game.getStateSnapshot().waveNumber).toBe(1);
      expect(game.getPlayer().thunderSpears).toBe(0);

      for (let w = 1; w <= 2; w++) {
        game['pendingSpawns'].forEach((s) => {
          s.spawned = true;
        });
        game['titans'] = [];
        game.update(FIXED_DT);
      }
      expect(game.getStateSnapshot().waveNumber).toBe(3);
      expect(game.getPlayer().thunderSpears).toBe(
        CHARACTERS.eren.maxThunderSpears
      );

      game.getPlayer().score = 2750;
      game.getPlayer().hp = 0;
      game.getPlayer().state = 'dead';
      for (let f = 0; f < 60; f++) {
        game.update(FIXED_DT);
      }
      expect(game.getScreen()).toBe('game_over');
      expect(classSet.has('cursor-none')).toBe(false);
      game.render();
      expect(game.getSaveData().survivalBestWave).toBe(3);
      expect(game.getSaveData().survivalBestScore).toBe(2750);
    } finally {
      game.destroy();
    }
  });

  it('Exposes read-only window.__AOT_GAME__ debug getter with zoom, goreLevel, and devourProgress', () => {
    const origWindowDesc = Object.getOwnPropertyDescriptor(globalThis, 'window');
    const mockWindow: Record<string, unknown> = {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: mockWindow,
    });

    const game = new Game();
    try {
      const desc = Object.getOwnPropertyDescriptor(mockWindow, '__AOT_GAME__');
      expect(desc).toBeDefined();
      expect(typeof desc?.get).toBe('function');
      expect(desc?.set).toBeUndefined();

      game.startMission(1, 'levi');
      const snap = mockWindow.__AOT_GAME__ as ReturnType<
        Game['getStateSnapshot']
      >;
      expect(snap.screen).toBe('dialogue');
      expect(snap.chapterId).toBe(1);
      expect(snap.player.id).toBe('levi');
      expect(snap.zoom).toBeGreaterThanOrEqual(0.78);
      expect(snap.zoom).toBeLessThanOrEqual(1.0);
      expect(snap.goreLevel).toBe('extreme');
      expect(snap.player.devourProgress).toBe(0);
      expect(snap.titansAlive).toBe(0);
    } finally {
      game.destroy();
      expect('__AOT_GAME__' in mockWindow).toBe(false);
      if (origWindowDesc) {
        Object.defineProperty(globalThis, 'window', origWindowDesc);
      } else {
        delete (globalThis as Record<string, unknown>).window;
      }
    }
  });

  it('Resilience against NaN and non-positive dt across Game, physics, player, titans, camera, and VFX', () => {
    const solids: SolidPlatform[] = [
      { x: 0, y: 890, w: 1200, h: 70, kind: 'ground', anchorable: false },
    ];
    const player = createPlayer('levi', 180, 740);
    player.grapple.active = true;
    player.grapple.anchor = { x: 300, y: 600 };
    player.grapple.ropeLength = 180;
    const titan = createTitan(99, 'normal_14m', 420, 0, 890);
    const cam = createCamera(0, 0);
    const vfxState = createVfxState('extreme');
    const vfx = makeMockVfx();
    const audio = makeMockAudio();

    for (const badDt of [0, -0.016, Number.NaN, Number.POSITIVE_INFINITY]) {
      stepOdmRope(player, badDt, true);
      updatePlayer(
        player,
        makeInput({ right: true, focusHeld: true }),
        solids,
        [titan],
        [],
        [],
        1200,
        960,
        vfx,
        audio,
        vi.fn(),
        badDt,
        Number.NaN
      );
      updateTitans([titan], player, solids, [], vfx, audio, badDt, 890);
      updateVfx(vfxState, badDt, solids, 890);
      updateCamera(
        cam,
        player,
        { x: 300, y: 740 },
        1200,
        960,
        badDt,
        [titan]
      );

      expect(Number.isFinite(player.x)).toBe(true);
      expect(Number.isFinite(player.y)).toBe(true);
      expect(Number.isFinite(player.vx)).toBe(true);
      expect(Number.isFinite(player.vy)).toBe(true);
      expect(Number.isFinite(titan.x)).toBe(true);
      expect(Number.isFinite(titan.y)).toBe(true);
      expect(Number.isFinite(cam.zoom)).toBe(true);
      expect(Number.isFinite(cam.x)).toBe(true);
    }

    const game = new Game();
    try {
      game.startMission(1, 'mikasa');
      game['finishDialogue']();
      for (const badDt of [0, -0.5, Number.NaN, Number.POSITIVE_INFINITY]) {
        game.update(badDt);
        const snap = game.getStateSnapshot();
        expect(Number.isFinite(snap.elapsedSec)).toBe(true);
        expect(Number.isFinite(snap.player.x)).toBe(true);
        expect(Number.isFinite(snap.player.y)).toBe(true);
        expect(Number.isFinite(snap.zoom)).toBe(true);
      }
    } finally {
      game.destroy();
    }
  });

  it('10. Pro Two-Thumb Twin-Stick + Radial Circular touch controls: joystick, smart & 360° ODM, open-sky grapple, focus toggle, HUD rendering & Game integration', () => {
    const origWin = Object.getOwnPropertyDescriptor(globalThis, 'window');
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        getComputedStyle: () => ({ objectFit: 'contain' }),
      },
    });

    const { canvas, dispatch } = createMockCanvasWithListeners(
      NATIVE_WIDTH,
      NATIVE_HEIGHT
    );
    // Simulate a wider 20:9 Samsung Galaxy A55 landscape viewport (1000x450 -> 100px horizontal letterbox each side)
    canvas.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 1000,
        height: 450,
      }) as DOMRect;

    const inputMgr = new InputManager(canvas);
    const cam = createCamera(0, 0);
    const circleCenter = (id: TouchButtonId) => ({
      x: TOUCH_CIRCLES[id].cx,
      y: TOUCH_CIRCLES[id].cy,
    });

    try {
      // Desktop mode by default until first touch
      expect(inputMgr.isTouchActive()).toBe(false);
      expect(inputMgr.getTouchHudState().active).toBe(false);

      // 1. Menu touch mode: touchstart sets mouseScreen & leftClickScreen without grapple
      inputMgr.setGameplayTouchMode(false);
      const preventDefault = vi.fn();
      dispatch('touchstart', {
        preventDefault,
        touches: [{ identifier: 10, clientX: 500, clientY: 225 }],
      });
      expect(preventDefault).toHaveBeenCalledTimes(1);
      expect(inputMgr.isTouchActive()).toBe(true);
      expect(inputMgr.getTouchHudState().active).toBe(false);

      const menuSnap = inputMgr.getSnapshot(cam);
      expect(menuSnap.mouseScreen).toEqual({ x: 400, y: 225 });
      expect(menuSnap.leftClickScreen).toEqual({ x: 400, y: 225 });
      expect(menuSnap.grapplePressed).toBe(false);
      expect(menuSnap.grappleHeld).toBe(false);
      inputMgr.endFrame();

      // Finger still held across transition into gameplay must NOT fire stray grapple
      inputMgr.setGameplayTouchMode(true);
      const transitionSnap = inputMgr.getSnapshot(cam);
      expect(transitionSnap.grapplePressed).toBe(false);
      expect(transitionSnap.grappleHeld).toBe(false);

      // Release finger
      dispatch('touchend', { preventDefault: vi.fn(), touches: [] });
      inputMgr.endFrame();
      expect(inputMgr.getTouchHudState().active).toBe(true);

      // 2. Left-Thumb Floating 360° Analog Joystick & rooftop drop-through flick
      // Touch in top-left panel (y < 72) does NOT capture joystick or trigger grapple
      inputMgr.applyTouchPointersForTest([{ id: 1, x: 120, y: 40 }]);
      expect(inputMgr.getTouchHudState().joyActive).toBe(false);
      expect(inputMgr.getSnapshot(cam).grapplePressed).toBe(false);
      inputMgr.applyTouchPointersForTest([]);
      inputMgr.endFrame();

      // Floating joystick base starts at touch pos (160, 340) inside [62..220] x [280..392]
      inputMgr.applyTouchPointersForTest([{ id: 1, x: 160, y: 340 }]);
      let joyHud = inputMgr.getTouchHudState();
      expect(joyHud.joyActive).toBe(true);
      expect(joyHud.joyBase).toEqual({ x: 160, y: 340 });
      expect(joyHud.joyKnob).toEqual({ x: 160, y: 340 });
      expect(joyHud.joyVec).toEqual({ x: 0, y: 0 });
      inputMgr.endFrame();

      // Drag left beyond radius -> clamped to JOYSTICK_RADIUS (46)
      inputMgr.applyTouchPointersForTest([{ id: 1, x: 90, y: 340 }]);
      joyHud = inputMgr.getTouchHudState();
      expect(joyHud.joyKnob).toEqual({ x: 160 - JOYSTICK_RADIUS, y: 340 });
      expect(joyHud.joyVec.x).toBeCloseTo(-1, 5);
      let s = inputMgr.getSnapshot(cam);
      expect(s.left).toBe(true);
      expect(s.right).toBe(false);
      expect(s.grapplePressed).toBe(false);
      inputMgr.endFrame();

      // Drag up-right -> right & up active
      inputMgr.applyTouchPointersForTest([{ id: 1, x: 185, y: 315 }]);
      s = inputMgr.getSnapshot(cam);
      expect(s.right).toBe(true);
      expect(s.up).toBe(true);
      expect(s.down).toBe(false);
      inputMgr.endFrame();

      // Moderate down (0.58 < joyVec.y <= 0.78): down = true, jumpPressed = false
      inputMgr.applyTouchPointersForTest([{ id: 1, x: 160, y: 340 + 30 }]); // 30/46 = 0.652
      s = inputMgr.getSnapshot(cam);
      expect(s.down).toBe(true);
      expect(s.jumpPressed).toBe(false);
      inputMgr.endFrame();

      // Freshly cross joyVec.y > 0.78 -> down = true AND jumpPressed = true!
      inputMgr.applyTouchPointersForTest([{ id: 1, x: 160, y: 340 + 40 }]); // 40/46 = 0.87
      s = inputMgr.getSnapshot(cam);
      expect(s.down).toBe(true);
      expect(s.jumpPressed).toBe(true);
      inputMgr.endFrame();

      // Holding > 0.78 on next frame keeps down = true, jumpPressed = false
      s = inputMgr.getSnapshot(cam);
      expect(s.down).toBe(true);
      expect(s.jumpPressed).toBe(false);

      // Release joystick -> resets to JOYSTICK_HOME
      inputMgr.applyTouchPointersForTest([]);
      inputMgr.endFrame();
      joyHud = inputMgr.getTouchHudState();
      expect(joyHud.joyActive).toBe(false);
      expect(joyHud.joyBase).toEqual(JOYSTICK_HOME);
      expect(joyHud.joyKnob).toEqual(JOYSTICK_HOME);

      // Base clamping when starting outside [62..220] x [280..392]
      inputMgr.applyTouchPointersForTest([{ id: 1, x: 290, y: 200 }]);
      joyHud = inputMgr.getTouchHudState();
      expect(joyHud.joyActive).toBe(true);
      expect(joyHud.joyBase).toEqual({ x: 220, y: 280 });
      expect(
        Math.hypot(
          joyHud.joyKnob.x - joyHud.joyBase.x,
          joyHud.joyKnob.y - joyHud.joyBase.y
        )
      ).toBeCloseTo(JOYSTICK_RADIUS, 4);
      inputMgr.applyTouchPointersForTest([]);
      inputMgr.endFrame();

      // 3. Right-Thumb Twin-Stick ODM: smart auto-aim (<10px) + edge angle preservation + 360° drag (>=10px)
      inputMgr.setPlayerScreenAnchor({ x: 400, y: 225 }, 1);
      // Tap inside odm hit padding (r + 6)
      inputMgr.applyTouchPointersForTest([
        { id: 2, x: TOUCH_CIRCLES.odm.cx + 4, y: TOUCH_CIRCLES.odm.cy },
      ]);
      s = inputMgr.getSnapshot(cam);
      let hudState = inputMgr.getTouchHudState();
      expect(s.grapplePressed).toBe(true);
      expect(s.grappleHeld).toBe(true);
      expect(hudState.odmDragActive).toBe(false);
      expect(hudState.pressedButtons.has('odm')).toBe(true);
      // Smart auto-aim ~38° upward-forward (right)
      const smartAngleRight = Math.atan2(
        s.mouseScreen.y - 225,
        s.mouseScreen.x - 400
      );
      expect((smartAngleRight * 180) / Math.PI).toBeCloseTo(-38, 1);
      inputMgr.endFrame();

      // Smart auto-aim follows joystick X direction left even when playerFacing is +1
      inputMgr.applyTouchPointersForTest([
        { id: 1, x: 96, y: 362 },
        { id: 2, x: TOUCH_CIRCLES.odm.cx, y: TOUCH_CIRCLES.odm.cy },
      ]);
      inputMgr.applyTouchPointersForTest([
        { id: 1, x: 64, y: 362 },
        { id: 2, x: TOUCH_CIRCLES.odm.cx, y: TOUCH_CIRCLES.odm.cy },
      ]);
      s = inputMgr.getSnapshot(cam);
      const smartAngleLeft = Math.atan2(
        s.mouseScreen.y - 225,
        s.mouseScreen.x - 400
      );
      expect((smartAngleLeft * 180) / Math.PI).toBeCloseTo(-142, 1);
      inputMgr.applyTouchPointersForTest([]);
      inputMgr.endFrame();

      // Edge angle preservation when playerScreenAnchor is near top-right edge
      inputMgr.setPlayerScreenAnchor({ x: 700, y: 90 }, 1);
      inputMgr.applyTouchPointersForTest([{ id: 2, ...circleCenter('odm') }]);
      s = inputMgr.getSnapshot(cam);
      expect(s.mouseScreen.x).toBeLessThanOrEqual(NATIVE_WIDTH);
      expect(s.mouseScreen.y).toBeGreaterThanOrEqual(0);
      const edgeAngle = Math.atan2(s.mouseScreen.y - 90, s.mouseScreen.x - 700);
      expect((edgeAngle * 180) / Math.PI).toBeCloseTo(-38, 1);
      inputMgr.endFrame();

      // Twin-Stick 360° drag (>= 10px) aims along exact drag angle and clamps odmKnob within r
      inputMgr.setPlayerScreenAnchor({ x: 400, y: 225 }, 1);
      inputMgr.applyTouchPointersForTest([
        {
          id: 2,
          x: TOUCH_CIRCLES.odm.cx - 60,
          y: TOUCH_CIRCLES.odm.cy + 60,
        },
      ]);
      s = inputMgr.getSnapshot(cam);
      hudState = inputMgr.getTouchHudState();
      expect(hudState.odmDragActive).toBe(true);
      expect(
        Math.hypot(
          hudState.odmKnob.x - TOUCH_CIRCLES.odm.cx,
          hudState.odmKnob.y - TOUCH_CIRCLES.odm.cy
        )
      ).toBeCloseTo(TOUCH_CIRCLES.odm.r, 4);
      const dragAngle = Math.atan2(
        s.mouseScreen.y - 225,
        s.mouseScreen.x - 400
      );
      expect((dragAngle * 180) / Math.PI).toBeCloseTo(135, 1);
      inputMgr.applyTouchPointersForTest([]);
      inputMgr.endFrame();

      // 4. Open-sky direct grapple (x >= 340 outside all TOUCH_CIRCLES)
      const openSkyAim = { x: 460, y: 140 };
      inputMgr.applyTouchPointersForTest([{ id: 3, ...openSkyAim }]);
      s = inputMgr.getSnapshot(cam);
      expect(s.grapplePressed).toBe(true);
      expect(s.grappleHeld).toBe(true);
      expect(s.mouseScreen).toEqual(openSkyAim);
      inputMgr.applyTouchPointersForTest([]);
      inputMgr.endFrame();

      // 5. Circular action buttons (slash, boost, focus toggle, special, reload, pause)
      // SLASH
      inputMgr.applyTouchPointersForTest([{ id: 1, ...circleCenter('slash') }]);
      s = inputMgr.getSnapshot(cam);
      expect(s.slashPressed).toBe(true);
      expect(s.grapplePressed).toBe(false);
      expect(s.mouseScreen).toEqual(openSkyAim);
      inputMgr.endFrame();
      expect(inputMgr.getSnapshot(cam).slashPressed).toBe(false);
      inputMgr.applyTouchPointersForTest([]);
      inputMgr.endFrame();

      // BOOST
      inputMgr.applyTouchPointersForTest([{ id: 1, ...circleCenter('boost') }]);
      s = inputMgr.getSnapshot(cam);
      expect(s.jumpPressed).toBe(true);
      expect(s.jumpHeld).toBe(true);
      expect(s.grapplePressed).toBe(false);
      inputMgr.endFrame();
      s = inputMgr.getSnapshot(cam);
      expect(s.jumpPressed).toBe(false);
      expect(s.jumpHeld).toBe(true);
      inputMgr.applyTouchPointersForTest([]);
      inputMgr.endFrame();
      expect(inputMgr.getSnapshot(cam).jumpHeld).toBe(false);

      // FOCUS toggle (tap -> ON even after release; tap again -> OFF; clearTouchFocusToggle clears)
      inputMgr.applyTouchPointersForTest([{ id: 1, ...circleCenter('focus') }]);
      expect(inputMgr.getSnapshot(cam).focusHeld).toBe(true);
      expect(inputMgr.getTouchHudState().focusToggled).toBe(true);
      inputMgr.applyTouchPointersForTest([]);
      inputMgr.endFrame();
      expect(inputMgr.getSnapshot(cam).focusHeld).toBe(true);
      // Second tap toggles OFF
      inputMgr.applyTouchPointersForTest([{ id: 1, ...circleCenter('focus') }]);
      expect(inputMgr.getSnapshot(cam).focusHeld).toBe(false);
      expect(inputMgr.getTouchHudState().focusToggled).toBe(false);
      inputMgr.applyTouchPointersForTest([]);
      inputMgr.endFrame();
      // Tap ON then clearTouchFocusToggle()
      inputMgr.applyTouchPointersForTest([{ id: 1, ...circleCenter('focus') }]);
      expect(inputMgr.getSnapshot(cam).focusHeld).toBe(true);
      inputMgr.applyTouchPointersForTest([]);
      inputMgr.endFrame();
      inputMgr.clearTouchFocusToggle();
      expect(inputMgr.getSnapshot(cam).focusHeld).toBe(false);

      // SPECIAL
      inputMgr.applyTouchPointersForTest([{ id: 1, ...circleCenter('special') }]);
      expect(inputMgr.getSnapshot(cam).specialPressed).toBe(true);
      expect(inputMgr.getSnapshot(cam).grapplePressed).toBe(false);
      inputMgr.applyTouchPointersForTest([]);
      inputMgr.endFrame();

      // RELOAD
      inputMgr.applyTouchPointersForTest([{ id: 1, ...circleCenter('reload') }]);
      expect(inputMgr.getSnapshot(cam).reloadPressed).toBe(true);
      expect(inputMgr.getSnapshot(cam).grapplePressed).toBe(false);
      inputMgr.applyTouchPointersForTest([]);
      inputMgr.endFrame();

      // PAUSE
      inputMgr.applyTouchPointersForTest([{ id: 1, ...circleCenter('pause') }]);
      expect(inputMgr.getSnapshot(cam).pausePressed).toBe(true);
      expect(inputMgr.getSnapshot(cam).grapplePressed).toBe(false);
      inputMgr.applyTouchPointersForTest([]);
      inputMgr.endFrame();

      // 6. Multi-touch: hold joystick right + drag Twin-Stick ODM + tap SLASH simultaneously
      inputMgr.applyTouchPointersForTest([
        { id: 1, x: 96, y: 362 },
        { id: 2, x: TOUCH_CIRCLES.odm.cx, y: TOUCH_CIRCLES.odm.cy },
      ]);
      inputMgr.endFrame();
      inputMgr.applyTouchPointersForTest([
        { id: 1, x: 136, y: 362 },
        { id: 2, x: TOUCH_CIRCLES.odm.cx + 22, y: TOUCH_CIRCLES.odm.cy - 22 },
        { id: 3, ...circleCenter('slash') },
      ]);
      s = inputMgr.getSnapshot(cam);
      expect(s.right).toBe(true);
      expect(s.grappleHeld).toBe(true);
      expect(s.slashPressed).toBe(true);
      const multiAimAngle = Math.atan2(
        s.mouseScreen.y - 225,
        s.mouseScreen.x - 400
      );
      expect((multiAimAngle * 180) / Math.PI).toBeCloseTo(-45, 1);
      inputMgr.endFrame();

      // Release ODM while keeping joystick held right
      inputMgr.applyTouchPointersForTest([{ id: 1, x: 136, y: 362 }]);
      s = inputMgr.getSnapshot(cam);
      expect(s.right).toBe(true);
      expect(s.grappleHeld).toBe(false);
    } finally {
      inputMgr.destroy();
    }

    // 7. Full Game integration: desktop clean -> touch title tap -> mobile tutorial -> focus auto-clear -> drawTouchControls zero fillText -> pause circle
    const { canvas: gameCanvas, dispatch: gameDispatch } =
      createMockCanvasWithListeners(NATIVE_WIDTH, NATIVE_HEIGHT);
    const mockCtx = createMockCtx();
    const game = new Game(gameCanvas, mockCtx);
    try {
      expect(game.getScreen()).toBe('title');
      game.render();
      const campaignBtn = game['lastButtons'].find((b) => b.id === 'campaign')!;
      expect(campaignBtn).toBeDefined();

      // Desktop render first (no touch active): playing renders without touch controls & desktop tutorial
      game.startMission(1, 'levi');
      game['handleButtonAction']('skip', false);
      expect(game.getScreen()).toBe('playing');
      expect(game['input'].isTouchActive()).toBe(false);
      expect(game['buildHudSnapshot'](null).tutorialText).toContain('TOITS');
      (mockCtx.fillRect as ReturnType<typeof vi.fn>).mockClear();
      game.render();
      const desktopRectCount = (mockCtx.fillRect as ReturnType<typeof vi.fn>).mock
        .calls.length;

      // Return to title, tap 'campaign' via touchstart -> transitions to 'select'
      game['setScreen']('title');
      game.render();
      gameDispatch('touchstart', {
        preventDefault: vi.fn(),
        touches: [
          {
            identifier: 1,
            clientX: (campaignBtn.rect.x + campaignBtn.rect.w / 2) * 2,
            clientY: (campaignBtn.rect.y + campaignBtn.rect.h / 2) * 2,
          },
        ],
      });
      game.update(FIXED_DT);
      expect(game['input'].isTouchActive()).toBe(true);
      expect(game.getScreen()).toBe('select');
      gameDispatch('touchend', { preventDefault: vi.fn(), touches: [] });

      // Start Chapter 1 playing with touch active: mobile tutorial text & touch HUD render
      game.startMission(1, 'levi');
      game['handleButtonAction']('skip', false);
      expect(game.getScreen()).toBe('playing');
      expect(game['buildHudSnapshot'](null).tutorialText).toBe(
        'JOYSTICK GAUCHE : BOUGER - BOUTON ODM : GRAPPIN - COUP : NUQUE !'
      );

      // Focus toggle clears automatically when player.focus <= 4
      gameDispatch('touchstart', {
        preventDefault: vi.fn(),
        touches: [
          {
            identifier: 4,
            clientX: TOUCH_CIRCLES.focus.cx * 2,
            clientY: TOUCH_CIRCLES.focus.cy * 2,
          },
        ],
      });
      game.update(FIXED_DT);
      expect(game['input'].getTouchHudState().focusToggled).toBe(true);
      gameDispatch('touchend', { preventDefault: vi.fn(), touches: [] });
      game.getPlayer().focus = 3;
      game.update(FIXED_DT);
      expect(game['input'].getTouchHudState().focusToggled).toBe(false);

      // Render with touch active (plus active ODM drag + grabbed + low blades)
      game.getPlayer().bladeDurability = 10;
      (mockCtx.fillRect as ReturnType<typeof vi.fn>).mockClear();
      game.render();
      const touchRectCount = (mockCtx.fillRect as ReturnType<typeof vi.fn>).mock
        .calls.length;

      // Verify drawTouchControls draws pixel circles & icons with zero fillText/strokeText
      const controlsCtx = {
        ...createMockCtx(),
        fillText: vi.fn(),
        strokeText: vi.fn(),
      } as unknown as CanvasRenderingContext2D;
      drawTouchControls(
        controlsCtx,
        {
          active: true,
          joyActive: true,
          joyBase: { x: 110, y: 350 },
          joyKnob: { x: 140, y: 340 },
          joyVec: { x: 0.65, y: -0.22 },
          odmDragActive: true,
          odmKnob: {
            x: TOUCH_CIRCLES.odm.cx + 22,
            y: TOUCH_CIRCLES.odm.cy - 22,
          },
          pressedButtons: new Set<TouchButtonId>(['odm', 'slash']),
          focusToggled: true,
        },
        true,
        true,
        true,
        true
      );
      const controlsRectCount = (
        controlsCtx.fillRect as ReturnType<typeof vi.fn>
      ).mock.calls.length;
      expect(controlsRectCount).toBeGreaterThan(200);
      expect(
        (controlsCtx as unknown as { fillText: ReturnType<typeof vi.fn> }).fillText
      ).not.toHaveBeenCalled();
      expect(
        (controlsCtx as unknown as { strokeText: ReturnType<typeof vi.fn> })
          .strokeText
      ).not.toHaveBeenCalled();
      expect(touchRectCount).toBeGreaterThan(desktopRectCount);

      // Tap PAUSE circular zone -> pauses game cleanly
      const pausePos = circleCenter('pause');
      gameDispatch('touchstart', {
        preventDefault: vi.fn(),
        touches: [
          {
            identifier: 5,
            clientX: pausePos.x * 2,
            clientY: pausePos.y * 2,
          },
        ],
      });
      game.update(FIXED_DT);
      expect(game.getScreen()).toBe('paused');
    } finally {
      game.destroy();
      if (origWin) {
        Object.defineProperty(globalThis, 'window', origWin);
      } else {
        delete (globalThis as Record<string, unknown>).window;
      }
    }
  });
});
