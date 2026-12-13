import { drawBackground, drawPlatforms } from './art/backgrounds';
import {
  drawHazard,
  drawPlayer,
  drawSupplyStation,
  drawThunderSpear,
  drawTitan,
} from './art/sprites';
import {
  createVfxCallbacks,
  createVfxState,
  drawBloodDecals,
  drawVfx,
  drawVfxOverlay,
  updateVfx,
} from './art/vfx';
import { SoundEngine, type MusicTrack } from './audio/soundEngine';
import { CHARACTERS, PHYSICS, calculateRank } from './config';
import { addShake, createCamera, updateCamera } from './engine/camera';
import { InputManager } from './engine/input';
import { findGrappleAnchor } from './engine/physics';
import { createPlayer, updatePlayer } from './engine/player';
import { generateSurvivalWave, getChapterConfig } from './levels/chapters';
import {
  applySlashToTitan,
  createTitan,
  updateHazards,
  updateThunderSpears,
  updateTitans,
} from './titans/titan';
import {
  FIXED_DT,
  NATIVE_HEIGHT,
  NATIVE_WIDTH,
  type AudioCallbacks,
  type CameraState,
  type ChapterConfig,
  type ChapterId,
  type ChapterPhaseConfig,
  type CharacterId,
  type DialogueLine,
  type GameScreen,
  type GoreLevel,
  type HazardProjectile,
  type HudSnapshot,
  type InputSnapshot,
  type PlayerState,
  type Rank,
  type SaveData,
  type ThunderSpear,
  type TitanState,
  type UiButtonHitRect,
  type Vec2,
  type VfxCallbacks,
  type VfxState,
  type WaveConfig,
  type WaveSpawnEntry,
} from './types';
import { drawCrosshair, drawHud, drawTouchControls } from './ui/hud';
import {
  drawControlsOverlay,
  drawDialogueOverlay,
  drawPauseOverlay,
  drawResultOverlay,
  drawSelectScreen,
  drawTitleScreen,
} from './ui/screens';
import {
  loadSaveData,
  recordChapterClear,
  recordSurvivalResult,
  saveGameData,
} from './ui/storage';

interface PendingSpawn extends WaveSpawnEntry {
  delay: number;
  spawned: boolean;
}

type DialogueMode = 'intro' | 'boss' | 'outro';

export interface GameDebugSnapshot {
  screen: GameScreen;
  chapterId: ChapterId;
  phaseIndex: number;
  waveNumber: number;
  score: number;
  kills: number;
  crits: number;
  elapsedSec: number;
  fps: number;
  zoom: number;
  goreLevel: GoreLevel;
  player: {
    id: CharacterId;
    x: number;
    y: number;
    vx: number;
    vy: number;
    hp: number;
    maxHp: number;
    gas: number;
    bladeDurability: number;
    reserveBlades: number;
    focus: number;
    rage: number;
    titanTimer: number;
    thunderSpears: number;
    state: PlayerState['state'];
    grabbedByTitanId: number | null;
    devourProgress: number;
    grappleActive: boolean;
  };
  boss: {
    kind: TitanState['kind'];
    name: string;
    hp: number;
    maxHp: number;
    armorHp: number;
    crystalActive: boolean;
    aiState: TitanState['aiState'];
  } | null;
  titansAlive: number;
}

const TITLE_BUTTON_IDS = ['campaign', 'survival', 'controls', 'toggle_layout'] as const;
const PAUSE_BUTTON_IDS = [
  'resume',
  'restart',
  'toggle_layout',
  'toggle_audio',
  'toggle_gore',
  'controls',
  'menu',
] as const;

export class Game {
  private readonly canvas: HTMLCanvasElement | null;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly input: InputManager;
  private readonly soundEngine: SoundEngine;

  private saveData: SaveData;
  private screen: GameScreen = 'title';
  private controlsReturnScreen: 'title' | 'paused' = 'title';

  private selectedChar: CharacterId;
  private selectedChapter: ChapterId = 1;

  private chapterId: ChapterId = 1;
  private characterId: CharacterId = 'levi';
  private chapter: ChapterConfig;
  private phaseIndex = 0;
  private waveIndex = 0;
  private waveNumber = 1;
  private waveElapsed = 0;
  private elapsedSec = 0;
  private bossSpawned = false;
  private nextTitanId = 1;

  private player: PlayerState;
  private titans: TitanState[] = [];
  private pendingSpawns: PendingSpawn[] = [];
  private hazards: HazardProjectile[] = [];
  private spears: ThunderSpear[] = [];
  private camera: CameraState;
  private vfx: VfxState;
  private vfxCallbacks: VfxCallbacks;
  private readonly audioCallbacks: AudioCallbacks;

  private dialogueQueue: DialogueLine[] = [];
  private dialogueIndex = 0;
  private dialogueMode: DialogueMode = 'intro';

  private lastRank: Rank | null = null;
  private gameOverTimer = 0;
  private maxPlayerX = 0;
  private tutorialMoved = false;
  private tutorialGrappled = false;
  private tutorialSlashed = false;
  private tutorialMastery = false;

  private accumulator = 0;
  private uiTime = 0;
  private worldTime = 0;
  private focusVisualAlpha = 0;
  private fps = 60;
  private fpsSampleTime = 0;
  private fpsFrameCount = 0;

  private hoverId: string | null = null;
  private titleSelectedIndex = 0;
  private keyboardFocusActive = false;
  private lastButtons: UiButtonHitRect[] = [];
  private lastMouseScreen: Vec2 = { x: NATIVE_WIDTH / 2, y: NATIVE_HEIGHT / 2 };
  private suppressGrappleUntilRelease = false;
  private unlockedOnTouch = false;
  private prevNav = { up: false, down: false, left: false, right: false };

  private readonly handleUnlockGesture = (): void => {
    this.soundEngine.unlock();
  };

  constructor(canvas?: HTMLCanvasElement, ctx?: CanvasRenderingContext2D) {
    this.canvas = canvas ?? null;
    this.ctx =
      ctx ??
      (this.canvas && typeof this.canvas.getContext === 'function'
        ? this.canvas.getContext('2d', { alpha: false })
        : null);

    if (this.ctx) {
      this.ctx.imageSmoothingEnabled = false;
    }

    this.input = new InputManager(canvas);
    this.soundEngine = new SoundEngine();
    this.saveData = loadSaveData();
    this.selectedChar = this.saveData.selectedCharacter;

    this.soundEngine.setVolume(this.saveData.volume);
    this.soundEngine.setMuted(this.saveData.muted);
    this.soundEngine.setMusicTrack('title');

    this.chapter = getChapterConfig(1);
    const initialPhase = this.chapter.phases[0];
    this.player = createPlayer(
      this.selectedChar,
      initialPhase.spawn.x,
      initialPhase.spawn.y
    );
    this.camera = createCamera(0, 0);
    this.vfx = createVfxState(this.saveData.goreLevel);
    this.vfxCallbacks = createVfxCallbacks(this.vfx);
    this.audioCallbacks = {
      playGrappleFire: () => this.soundEngine.playGrappleFire(),
      playGrappleLatch: () => this.soundEngine.playGrappleLatch(),
      playGasBoost: () => this.soundEngine.playGasBoost(),
      playSlash: (isSpin) => this.soundEngine.playSlash(isSpin),
      playFleshSlice: (heavy) => this.soundEngine.playFleshSlice(heavy),
      playHitCrit: () => this.soundEngine.playHitCrit(),
      playHitNormal: () => this.soundEngine.playHitNormal(),
      playDeflect: () => this.soundEngine.playDeflect(),
      playBladeBreak: () => this.soundEngine.playBladeBreak(),
      playReload: () => this.soundEngine.playReload(),
      playTitanStep: (heavy) => this.soundEngine.playTitanStep(heavy),
      playTitanRoar: (isBoss) => this.soundEngine.playTitanRoar(isBoss),
      playTitanDeath: () => this.soundEngine.playTitanDeath(),
      playDevourCrunch: () => this.soundEngine.playDevourCrunch(),
      playHeartbeat: () => this.soundEngine.playHeartbeat(),
      playThunderSpearLaunch: () => this.soundEngine.playThunderSpearLaunch(),
      playThunderSpearExplode: () => this.soundEngine.playThunderSpearExplode(),
      playPlayerHurt: () => this.soundEngine.playPlayerHurt(),
      playTransform: () => this.soundEngine.playTransform(),
      playUiSelect: () => this.soundEngine.playUiSelect(),
      playUiConfirm: () => this.soundEngine.playUiConfirm(),
    };

    this.bindGestureUnlock();
    this.registerDebugGlobal();
    this.syncCursorClass();
    this.input.setGameplayTouchMode(this.screen === 'playing');
  }

  private bindGestureUnlock(): void {
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('pointerdown', this.handleUnlockGesture, { passive: true });
      window.addEventListener('keydown', this.handleUnlockGesture, { passive: true });
      window.addEventListener('touchstart', this.handleUnlockGesture, { passive: true });
    }
    if (this.canvas && typeof this.canvas.addEventListener === 'function') {
      this.canvas.addEventListener('mousedown', this.handleUnlockGesture, { passive: true });
      this.canvas.addEventListener('touchstart', this.handleUnlockGesture, { passive: true });
    }
  }

  private registerDebugGlobal(): void {
    if (typeof window === 'undefined') return;
    try {
      Object.defineProperty(window, '__AOT_GAME__', {
        configurable: true,
        enumerable: true,
        get: () => this.getStateSnapshot(),
      });
    } catch {
      // Ignore if window is frozen/non-configurable in tests.
    }
  }

  public destroy(): void {
    this.input.destroy();
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('pointerdown', this.handleUnlockGesture);
      window.removeEventListener('keydown', this.handleUnlockGesture);
      window.removeEventListener('touchstart', this.handleUnlockGesture);
      try {
        delete (window as unknown as Record<string, unknown>).__AOT_GAME__;
      } catch {
        // Ignore cleanup failure.
      }
    }
    if (this.canvas && typeof this.canvas.removeEventListener === 'function') {
      this.canvas.removeEventListener('mousedown', this.handleUnlockGesture);
      this.canvas.removeEventListener('touchstart', this.handleUnlockGesture);
    }
    if (this.canvas && this.canvas.classList) {
      this.canvas.classList.remove('cursor-none');
    }
  }

  public getScreen(): GameScreen {
    return this.screen;
  }

  public getSaveData(): SaveData {
    return this.saveData;
  }

  public getPlayer(): PlayerState {
    return this.player;
  }

  public getTitans(): TitanState[] {
    return this.titans;
  }

  public getCamera(): CameraState {
    return this.camera;
  }

  public getStateSnapshot(): GameDebugSnapshot {
    const boss = this.getActiveBoss();
    const titansAlive = this.titans.filter(
      (t) => t.aiState !== 'dying' && t.aiState !== 'dead'
    ).length;

    return {
      screen: this.screen,
      chapterId: this.chapterId,
      phaseIndex: this.phaseIndex,
      waveNumber: this.waveNumber,
      score: this.player.score,
      kills: this.player.kills,
      crits: this.player.crits,
      elapsedSec: this.elapsedSec,
      fps: this.fps,
      zoom: this.camera.zoom,
      goreLevel: this.saveData.goreLevel,
      player: {
        id: this.player.id,
        x: this.player.x,
        y: this.player.y,
        vx: this.player.vx,
        vy: this.player.vy,
        hp: this.player.hp,
        maxHp: this.player.maxHp,
        gas: this.player.gas,
        bladeDurability: this.player.bladeDurability,
        reserveBlades: this.player.reserveBlades,
        focus: this.player.focus,
        rage: this.player.rage,
        titanTimer: this.player.titanTimer,
        thunderSpears: this.player.thunderSpears,
        state: this.player.state,
        grabbedByTitanId: this.player.grabbedByTitanId,
        devourProgress: this.player.devourProgress,
        grappleActive: this.player.grapple.active,
      },
      boss: boss
        ? {
            kind: boss.kind,
            name: boss.name,
            hp: boss.hp,
            maxHp: boss.maxHp,
            armorHp: boss.armorHp,
            crystalActive: boss.crystalActive,
            aiState: boss.aiState,
          }
        : null,
      titansAlive,
    };
  }

  private currentPhase(): ChapterPhaseConfig {
    return this.chapter.phases[this.phaseIndex] ?? this.chapter.phases[0];
  }

  private getActiveBoss(): TitanState | null {
    return (
      this.titans.find((t) => t.isBoss && t.aiState !== 'dead') ?? null
    );
  }

  private getMaxWalkableX(phase: ChapterPhaseConfig): number {
    let maxX = phase.width - 8;
    for (const solid of phase.solids) {
      if (solid.id === 'wall_maria_gate' || solid.id === 'wall_maria_inner_gate') {
        maxX = Math.min(maxX, solid.x - 4);
      }
    }
    return maxX;
  }

  private syncCursorClass(): void {
    if (this.canvas && this.canvas.classList) {
      this.canvas.classList.toggle('cursor-none', this.screen === 'playing');
    }
  }

  private setScreen(next: GameScreen): void {
    this.screen = next;
    this.hoverId = null;
    this.keyboardFocusActive = false;
    this.syncCursorClass();
    this.input.setGameplayTouchMode(next === 'playing');

    if (next === 'title' || next === 'select') {
      this.soundEngine.setMusicTrack('title');
    } else if (next === 'playing') {
      this.syncGameplayMusic();
    }
  }

  private syncGameplayMusic(): void {
    const boss = this.getActiveBoss();
    if (boss) {
      this.soundEngine.setMusicTrack('boss');
      return;
    }
    const phase = this.currentPhase();
    this.soundEngine.setMusicTrack(this.getPhaseBaseTrack(phase));
  }

  private getPhaseBaseTrack(phase: ChapterPhaseConfig): MusicTrack {
    return phase.biome === 'forest' ? 'forest' : 'shiganshina';
  }

  public startMission(
    chapterId: ChapterId,
    characterId: CharacterId = this.selectedChar
  ): void {
    this.chapterId = chapterId;
    this.characterId = characterId;
    this.selectedChar = characterId;
    this.selectedChapter = chapterId;
    this.chapter = getChapterConfig(chapterId);
    this.phaseIndex = 0;
    this.elapsedSec = 0;
    this.lastRank = null;
    this.gameOverTimer = 0;
    this.nextTitanId = 1;
    this.focusVisualAlpha = 0;
    this.tutorialMoved = false;
    this.tutorialGrappled = false;
    this.tutorialSlashed = false;
    this.tutorialMastery = false;

    this.vfx = createVfxState(this.saveData.goreLevel);
    this.vfxCallbacks = createVfxCallbacks(this.vfx);

    const phase = this.currentPhase();
    this.setupPhaseArena(phase, null);

    if (this.chapter.introDialogues.length > 0) {
      this.soundEngine.setMusicTrack(this.getPhaseBaseTrack(phase));
      this.openDialogue(this.chapter.introDialogues, 'intro');
    } else {
      this.setScreen('playing');
      this.vfxCallbacks.flashScreen('#ffffff', 0.12);
      if (this.chapterId === 'survival') {
        this.vfxCallbacks.spawnFloatingText(
          this.player.x + this.player.w / 2,
          this.player.y - 18,
          `VAGUE ${this.waveNumber}`,
          '#fbbf24',
          1.15
        );
      }
    }
  }

  private setupPhaseArena(
    phase: ChapterPhaseConfig,
    preservedStats: {
      score: number;
      kills: number;
      crits: number;
      combo: number;
      comboTimer: number;
      maxCombo: number;
      damageTaken: number;
      rage: number;
    } | null
  ): void {
    this.titans = [];
    this.pendingSpawns = [];
    this.hazards = [];
    this.spears = [];
    this.bossSpawned = false;
    this.waveIndex = 0;
    this.waveNumber = 1;
    this.waveElapsed = 0;

    this.player = createPlayer(this.characterId, phase.spawn.x, phase.spawn.y);
    if (preservedStats) {
      this.player.score = preservedStats.score;
      this.player.kills = preservedStats.kills;
      this.player.crits = preservedStats.crits;
      this.player.combo = preservedStats.combo;
      this.player.comboTimer = preservedStats.comboTimer;
      this.player.maxCombo = preservedStats.maxCombo;
      this.player.damageTaken = preservedStats.damageTaken;
      this.player.rage = preservedStats.rage;
    }

    if (phase.grantsThunderSpears) {
      this.player.thunderSpears = this.player.maxThunderSpears;
    }

    this.vfx.goreLevel = this.saveData.goreLevel;
    this.maxPlayerX = this.player.x;
    this.camera = createCamera(0, 0);
    const lookTarget: Vec2 =
      phase.bossKind === 'colossal_titan'
        ? { x: Math.round(phase.width / 2), y: phase.spawn.y - 160 }
        : { x: this.player.x + 120, y: this.player.y };
    updateCamera(
      this.camera,
      this.player,
      lookTarget,
      phase.width,
      phase.height,
      10,
      this.titans
    );
    if (phase.bossKind === 'colossal_titan') {
      const zoom =
        Number.isFinite(this.camera.zoom) && this.camera.zoom > 0
          ? this.camera.zoom
          : 1;
      const viewW = NATIVE_WIDTH / zoom;
      const viewH = NATIVE_HEIGHT / zoom;
      this.camera.x = Math.max(0, Math.min(phase.width - viewW, 210));
      this.camera.y = Math.max(0, Math.min(phase.height - viewH, 125));
      this.camera.targetX = this.camera.x;
      this.camera.targetY = this.camera.y;
    }

    if (phase.waves.length > 0) {
      this.startWave(phase.waves[0], phase);
    } else if (phase.bossKind) {
      this.spawnPhaseBoss(phase);
    }
    this.syncInputPlayerAnchor();
  }

  private syncInputPlayerAnchor(): void {
    const zoom =
      Number.isFinite(this.camera.zoom) && this.camera.zoom > 0
        ? this.camera.zoom
        : 1;
    const pScreenX = (this.player.x + this.player.w / 2 - this.camera.x) * zoom;
    const pScreenY = (this.player.y + this.player.h / 2 - this.camera.y) * zoom;
    this.input.setPlayerScreenAnchor(
      { x: pScreenX, y: pScreenY },
      this.player.facing
    );
  }

  private startWave(wave: WaveConfig, phase: ChapterPhaseConfig): void {
    this.waveNumber = wave.waveNumber;
    this.waveElapsed = 0;
    this.pendingSpawns = wave.spawns.map((entry) => ({
      ...entry,
      delay: entry.delay ?? 0,
      spawned: false,
    }));

    if (wave.grantsSpears) {
      this.player.thunderSpears = this.player.maxThunderSpears;
      for (const station of phase.supplyStations) {
        station.grantsSpears = true;
      }
    }

    const hasBossSpawn = wave.spawns.some(
      (s) =>
        s.kind === 'deviant_alpha' ||
        s.kind === 'female_titan' ||
        s.kind === 'armored_titan' ||
        s.kind === 'colossal_titan'
    );
    if (hasBossSpawn) {
      this.soundEngine.setMusicTrack('boss');
    } else {
      this.soundEngine.setMusicTrack(this.getPhaseBaseTrack(phase));
    }
  }

  private spawnPhaseBoss(phase: ChapterPhaseConfig): void {
    if (!phase.bossKind || this.bossSpawned) return;
    this.bossSpawned = true;

    let bossX: number;
    if (phase.bossKind === 'colossal_titan') {
      bossX = Math.round(phase.width / 2 - 170);
    } else {
      const maxArenaX = this.getMaxWalkableX(phase) - 130;
      bossX = this.player.x + 300;
      if (bossX > maxArenaX) {
        bossX = Math.max(120, this.player.x - 300);
      }
      bossX = Math.max(120, Math.min(maxArenaX, Math.round(bossX)));
    }

    const boss = createTitan(
      this.nextTitanId++,
      phase.bossKind,
      bossX,
      0,
      phase.groundY
    );
    boss.facing =
      this.player.x + this.player.w / 2 >= boss.x + boss.width / 2 ? 1 : -1;
    this.titans.push(boss);

    if (phase.bossKind === 'colossal_titan') {
      updateCamera(
        this.camera,
        this.player,
        { x: boss.x + boss.width * 0.5, y: boss.y + boss.height * 0.35 },
        phase.width,
        phase.height,
        10,
        this.titans
      );
      const zoom =
        Number.isFinite(this.camera.zoom) && this.camera.zoom > 0
          ? this.camera.zoom
          : 1;
      const viewW = NATIVE_WIDTH / zoom;
      const viewH = NATIVE_HEIGHT / zoom;
      this.camera.x = Math.max(0, Math.min(phase.width - viewW, 210));
      this.camera.y = Math.max(0, Math.min(phase.height - viewH, 125));
      this.camera.targetX = this.camera.x;
      this.camera.targetY = this.camera.y;
    }

    addShake(this.camera, 6);
    this.soundEngine.playTitanRoar(true);
    this.soundEngine.setMusicTrack('boss');

    if (phase.bossDialogue && phase.bossDialogue.length > 0) {
      this.openDialogue(phase.bossDialogue, 'boss');
    } else {
      this.vfxCallbacks.spawnFloatingText(
        boss.x + boss.width / 2,
        boss.y - 14,
        boss.name.toUpperCase(),
        '#ef4444',
        1.15
      );
    }
  }

  private openDialogue(lines: DialogueLine[], mode: DialogueMode): void {
    if (lines.length === 0) return;
    this.dialogueQueue = lines;
    this.dialogueIndex = 0;
    this.dialogueMode = mode;
    this.setScreen('dialogue');
  }

  private advanceDialogue(): void {
    if (this.dialogueIndex + 1 < this.dialogueQueue.length) {
      this.dialogueIndex += 1;
      return;
    }
    this.finishDialogue();
  }

  private finishDialogue(): void {
    this.dialogueQueue = [];
    this.dialogueIndex = 0;

    if (this.dialogueMode === 'outro') {
      this.setScreen('chapter_complete');
      return;
    }

    this.setScreen('playing');
    if (this.dialogueMode === 'boss') {
      const boss = this.getActiveBoss();
      if (boss) {
        this.vfxCallbacks.spawnFloatingText(
          boss.x + boss.width / 2,
          boss.y - 12,
          boss.name.toUpperCase(),
          '#fbbf24',
          1.15
        );
      }
    }
  }

  private transitionToNextPhase(): void {
    const preserved = {
      score: this.player.score,
      kills: this.player.kills,
      crits: this.player.crits,
      combo: this.player.combo,
      comboTimer: this.player.comboTimer,
      maxCombo: this.player.maxCombo,
      damageTaken: this.player.damageTaken,
      rage: this.player.rage,
    };

    this.phaseIndex += 1;
    const nextPhase = this.currentPhase();
    this.vfx = createVfxState(this.saveData.goreLevel);
    this.vfxCallbacks = createVfxCallbacks(this.vfx);

    this.setupPhaseArena(nextPhase, preserved);

    const boltX = Math.round(nextPhase.width / 2);
    this.vfxCallbacks.flashScreen('#fef08a', 0.85);
    this.vfxCallbacks.spawnLightning(boltX, 0, boltX, 540, '#fde047', 4);
    this.vfxCallbacks.spawnLightning(
      boltX - 72,
      0,
      boltX - 24,
      510,
      '#fb923c',
      3
    );
    this.vfxCallbacks.spawnTitanSteam(boltX - 170, 140, 340, 400, 28);
    addShake(this.camera, 10);
    this.soundEngine.playTransform();
  }

  private completeChapter(): void {
    this.lastRank = calculateRank(
      this.player.score,
      this.player.kills,
      this.player.crits,
      this.elapsedSec,
      this.player.damageTaken
    );

    if (this.chapterId === 1 || this.chapterId === 2 || this.chapterId === 3) {
      this.saveData = recordChapterClear(
        this.saveData,
        this.chapterId,
        this.lastRank,
        this.player.score,
        this.elapsedSec
      );
      saveGameData(this.saveData);
    }

    this.soundEngine.setMusicTrack('victory');
    if (this.chapter.outroDialogues.length > 0) {
      this.openDialogue(this.chapter.outroDialogues, 'outro');
    } else {
      this.setScreen('chapter_complete');
    }
  }

  private triggerGameOver(): void {
    if (this.chapterId === 'survival') {
      this.saveData = recordSurvivalResult(
        this.saveData,
        this.waveNumber,
        this.player.score
      );
      saveGameData(this.saveData);
    }
    this.soundEngine.setMusicTrack('none');
    this.setScreen('game_over');
  }

  public update(rawDt: number): void {
    const safeRawDt = Number.isFinite(rawDt) ? Math.max(0, Math.min(0.05, rawDt)) : 0;

    if (safeRawDt > 0) {
      this.fpsFrameCount += 1;
      this.fpsSampleTime += safeRawDt;
      if (this.fpsSampleTime >= 0.5) {
        this.fps = Math.round(this.fpsFrameCount / this.fpsSampleTime);
        this.fpsFrameCount = 0;
        this.fpsSampleTime = 0;
      }
    }

    this.soundEngine.update(safeRawDt);

    this.accumulator += safeRawDt;
    let steps = 0;
    while (this.accumulator >= FIXED_DT - 1e-7 && steps < 5) {
      this.fixedStep(FIXED_DT);
      this.accumulator -= FIXED_DT;
      if (this.accumulator < 0) this.accumulator = 0;
      this.input.endFrame();
      steps += 1;
    }
  }

  private fixedStep(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    this.uiTime += dt;
    this.input.setGameplayTouchMode(this.screen === 'playing');
    if (this.input.isTouchActive() && !this.unlockedOnTouch) {
      this.unlockedOnTouch = true;
      this.soundEngine.unlock();
    }
    if (this.screen === 'playing') {
      this.syncInputPlayerAnchor();
    }
    const input = this.input.getSnapshot(this.camera);
    this.lastMouseScreen = { x: input.mouseScreen.x, y: input.mouseScreen.y };

    const navEdges = {
      up: input.up && !this.prevNav.up,
      down: input.down && !this.prevNav.down,
      left: input.left && !this.prevNav.left,
      right: input.right && !this.prevNav.right,
    };
    this.prevNav = {
      up: input.up,
      down: input.down,
      left: input.left,
      right: input.right,
    };

    if (this.screen !== 'playing') {
      this.handleNonPlayingStep(dt, input, navEdges);
      return;
    }

    if (input.pausePressed) {
      this.soundEngine.playUiSelect();
      this.setScreen('paused');
      return;
    }

    this.stepGameplay(dt, input);
  }

  private handleNonPlayingStep(
    dt: number,
    input: InputSnapshot,
    navEdges: { up: boolean; down: boolean; left: boolean; right: boolean }
  ): void {
    if (this.screen === 'dialogue') {
      this.worldTime += dt;
      const phase = this.currentPhase();
      updateVfx(this.vfx, dt, phase.solids, phase.groundY);
      if (this.camera.shake > 0) {
        this.camera.shake = Math.max(
          0,
          this.camera.shake * Math.exp(-10 * dt) - 4 * dt
        );
      }
      if (input.leftClickScreen) {
        const hit = this.findButtonAt(input.leftClickScreen);
        if (hit && hit.id === 'skip') {
          this.handleButtonAction('skip', input.grappleHeld);
        } else {
          this.handleButtonAction('next', input.grappleHeld);
        }
        return;
      }
      if (input.confirmPressed) {
        this.handleButtonAction('next', false);
        return;
      }
      if (input.pausePressed) {
        this.handleButtonAction('skip', false);
        return;
      }
      return;
    }

    if (input.mouseMoved) {
      const hovered = this.findButtonAt(input.mouseScreen);
      this.hoverId = hovered ? hovered.id : null;
      this.keyboardFocusActive = false;
      if (this.screen === 'title' && hovered) {
        const idx = TITLE_BUTTON_IDS.indexOf(
          hovered.id as (typeof TITLE_BUTTON_IDS)[number]
        );
        if (idx >= 0) this.titleSelectedIndex = idx;
      }
    }

    if (input.leftClickScreen) {
      const clicked = this.findButtonAt(input.leftClickScreen);
      if (clicked) {
        this.handleButtonAction(clicked.id, input.grappleHeld);
        return;
      }
    }

    this.handleMenuKeyboard(input, navEdges);
  }

  private handleMenuKeyboard(
    input: InputSnapshot,
    navEdges: { up: boolean; down: boolean; left: boolean; right: boolean }
  ): void {
    if (this.screen === 'title') {
      if (navEdges.up || navEdges.left) {
        this.titleSelectedIndex =
          (this.titleSelectedIndex + TITLE_BUTTON_IDS.length - 1) %
          TITLE_BUTTON_IDS.length;
        this.hoverId = null;
        this.keyboardFocusActive = true;
        this.soundEngine.playUiSelect();
      } else if (navEdges.down || navEdges.right) {
        this.titleSelectedIndex =
          (this.titleSelectedIndex + 1) % TITLE_BUTTON_IDS.length;
        this.hoverId = null;
        this.keyboardFocusActive = true;
        this.soundEngine.playUiSelect();
      }
      if (input.confirmPressed) {
        const target =
          this.hoverId ?? TITLE_BUTTON_IDS[this.titleSelectedIndex];
        this.handleButtonAction(target, false);
      }
      return;
    }

    if (this.screen === 'select') {
      const enabledIds = this.getEnabledButtonIds([
        'char_levi',
        'char_mikasa',
        'char_eren',
        'chapter_1',
        'chapter_survival',
        'launch',
        'back',
      ]);
      if (navEdges.up || navEdges.left) {
        this.stepFocus(enabledIds, -1);
      } else if (navEdges.down || navEdges.right) {
        this.stepFocus(enabledIds, 1);
      }
      if (input.pausePressed) {
        this.handleButtonAction('back', false);
        return;
      }
      if (input.confirmPressed) {
        const target =
          this.keyboardFocusActive && this.hoverId ? this.hoverId : 'launch';
        this.handleButtonAction(target, false);
      }
      return;
    }

    if (this.screen === 'paused') {
      const items = [...PAUSE_BUTTON_IDS];
      if (navEdges.up) {
        this.stepFocus(items, -1);
      } else if (navEdges.down) {
        this.stepFocus(items, 1);
      }
      if (input.pausePressed) {
        this.handleButtonAction('resume', false);
        return;
      }
      if (input.confirmPressed) {
        const target = this.hoverId ?? 'resume';
        this.handleButtonAction(target, false);
      }
      return;
    }

    if (this.screen === 'controls') {
      const items = ['toggle_layout', 'back'];
      if (navEdges.up || navEdges.down || navEdges.left || navEdges.right) {
        this.stepFocus(items, 1);
      }
      if (input.pausePressed) {
        this.handleButtonAction('back', false);
        return;
      }
      if (input.confirmPressed) {
        const target = this.hoverId ?? 'back';
        this.handleButtonAction(target, false);
      }
      return;
    }

    if (this.screen === 'chapter_complete' || this.screen === 'game_over') {
      const fallback =
        this.screen === 'chapter_complete' &&
        (this.chapterId === 1 || this.chapterId === 2)
          ? ['replay', 'next_chapter', 'menu']
          : ['replay', 'menu'];
      const items = this.getEnabledButtonIds(fallback);
      if (navEdges.left || navEdges.up) {
        this.stepFocus(items, -1);
      } else if (navEdges.right || navEdges.down) {
        this.stepFocus(items, 1);
      }
      if (input.pausePressed) {
        this.handleButtonAction('menu', false);
        return;
      }
      if (input.confirmPressed) {
        const defaultAction = items.includes('next_chapter')
          ? 'next_chapter'
          : 'replay';
        const target =
          this.keyboardFocusActive && this.hoverId
            ? this.hoverId
            : defaultAction;
        this.handleButtonAction(target, false);
      }
    }
  }

  private getEnabledButtonIds(fallback: string[]): string[] {
    const fromRender = this.lastButtons
      .filter((b) => !b.disabled)
      .map((b) => b.id);
    return fromRender.length > 0 ? fromRender : fallback;
  }

  private stepFocus(ids: string[], delta: number): void {
    if (ids.length === 0) return;
    const currentIdx = this.hoverId ? ids.indexOf(this.hoverId) : -1;
    const nextIdx =
      currentIdx === -1
        ? delta > 0
          ? 0
          : ids.length - 1
        : (currentIdx + delta + ids.length) % ids.length;
    this.hoverId = ids[nextIdx];
    this.keyboardFocusActive = true;
    this.soundEngine.playUiSelect();
  }

  private findButtonAt(pos: Vec2): UiButtonHitRect | null {
    for (const btn of this.lastButtons) {
      if (btn.disabled) continue;
      const r = btn.rect;
      if (
        pos.x >= r.x &&
        pos.x <= r.x + r.w &&
        pos.y >= r.y &&
        pos.y <= r.y + r.h
      ) {
        return btn;
      }
    }
    return null;
  }

  private handleButtonAction(id: string, grappleHeldOnClick: boolean): void {
    switch (id) {
      case 'campaign':
        this.soundEngine.playUiConfirm();
        if (this.selectedChapter === 'survival') {
          this.selectedChapter = 1;
        }
        this.setScreen('select');
        break;
      case 'survival':
        this.soundEngine.playUiConfirm();
        this.selectedChapter = 'survival';
        this.setScreen('select');
        break;
      case 'controls':
        this.soundEngine.playUiConfirm();
        this.controlsReturnScreen =
          this.screen === 'paused' ? 'paused' : 'title';
        this.setScreen('controls');
        break;
      case 'toggle_layout':
        this.soundEngine.playUiSelect();
        this.saveData = {
          ...this.saveData,
          keyLayout: this.saveData.keyLayout === 'azerty' ? 'qwerty' : 'azerty',
        };
        saveGameData(this.saveData);
        break;
      case 'toggle_audio':
        this.saveData = {
          ...this.saveData,
          muted: !this.saveData.muted,
        };
        this.soundEngine.setMuted(this.saveData.muted);
        saveGameData(this.saveData);
        if (!this.saveData.muted) {
          this.soundEngine.playUiSelect();
        }
        break;
      case 'toggle_gore':
        this.saveData = {
          ...this.saveData,
          goreLevel:
            this.saveData.goreLevel === 'extreme' ? 'moderate' : 'extreme',
        };
        this.vfx.goreLevel = this.saveData.goreLevel;
        saveGameData(this.saveData);
        this.soundEngine.playUiConfirm();
        break;
      case 'char_levi':
      case 'char_mikasa':
      case 'char_eren': {
        const cid = id.slice(5) as CharacterId;
        this.selectedChar = cid;
        this.saveData = { ...this.saveData, selectedCharacter: cid };
        saveGameData(this.saveData);
        this.soundEngine.playUiSelect();
        break;
      }
      case 'chapter_1':
      case 'chapter_2':
      case 'chapter_3': {
        const num = Number(id.slice(8)) as 1 | 2 | 3;
        const key = String(num) as '1' | '2' | '3';
        if (this.saveData.chapters[key].unlocked) {
          this.selectedChapter = num;
          this.soundEngine.playUiSelect();
        }
        break;
      }
      case 'chapter_survival':
        this.selectedChapter = 'survival';
        this.soundEngine.playUiSelect();
        break;
      case 'back':
        this.soundEngine.playUiSelect();
        if (this.screen === 'controls') {
          this.setScreen(this.controlsReturnScreen);
        } else {
          this.setScreen('title');
        }
        break;
      case 'launch': {
        if (this.selectedChapter !== 'survival') {
          const key = String(this.selectedChapter) as '1' | '2' | '3';
          if (!this.saveData.chapters[key].unlocked) return;
        }
        this.soundEngine.playUiConfirm();
        this.suppressGrappleUntilRelease = grappleHeldOnClick;
        this.startMission(this.selectedChapter, this.selectedChar);
        break;
      }
      case 'skip':
        this.soundEngine.playUiSelect();
        this.suppressGrappleUntilRelease = grappleHeldOnClick;
        this.finishDialogue();
        break;
      case 'next':
        this.soundEngine.playUiSelect();
        this.suppressGrappleUntilRelease = grappleHeldOnClick;
        this.advanceDialogue();
        break;
      case 'resume':
        this.soundEngine.playUiConfirm();
        this.suppressGrappleUntilRelease = grappleHeldOnClick;
        this.setScreen('playing');
        break;
      case 'restart':
      case 'replay':
        this.soundEngine.playUiConfirm();
        this.suppressGrappleUntilRelease = grappleHeldOnClick;
        this.startMission(this.chapterId, this.characterId);
        break;
      case 'next_chapter':
        this.soundEngine.playUiConfirm();
        this.suppressGrappleUntilRelease = grappleHeldOnClick;
        if (this.chapterId === 1) {
          this.startMission(2, this.characterId);
        } else if (this.chapterId === 2) {
          this.startMission(3, this.characterId);
        }
        break;
      case 'menu':
        this.soundEngine.playUiSelect();
        this.setScreen('title');
        break;
    }
  }

  private stepGameplay(dt: number, rawInput: InputSnapshot): void {
    let input = rawInput;
    if (this.suppressGrappleUntilRelease) {
      if (!rawInput.grappleHeld) {
        this.suppressGrappleUntilRelease = false;
      } else {
        input = {
          ...rawInput,
          grapplePressed: false,
          grappleHeld: false,
        };
      }
    }

    const focusTarget = this.player.focusActive ? 1 : 0;
    this.focusVisualAlpha +=
      (focusTarget - this.focusVisualAlpha) * Math.min(1, 10 * dt);

    if (this.camera.hitstopTimer > 0) {
      this.camera.hitstopTimer = Math.max(0, this.camera.hitstopTimer - dt);
      if (this.camera.shake > 0) {
        this.camera.shake = Math.max(
          0,
          this.camera.shake * Math.exp(-10 * dt) - 4 * dt
        );
      }
      return;
    }

    const worldTimeScale = this.player.focusActive ? PHYSICS.focusTimeScale : 1;
    const worldDt = dt * worldTimeScale;
    this.worldTime += worldDt;

    if (this.player.state !== 'dead' && this.player.hp > 0) {
      this.elapsedSec += dt;
    }

    const phase = this.currentPhase();
    const maxWalkableX = this.getMaxWalkableX(phase);

    this.processPendingSpawns(worldDt, phase);

    updatePlayer(
      this.player,
      input,
      phase.solids,
      this.titans,
      phase.supplyStations,
      this.spears,
      maxWalkableX,
      phase.height,
      this.vfxCallbacks,
      this.audioCallbacks,
      (titan, part, damage, impactSpeed, isSpinSlash, isAttackTitan) => {
        applySlashToTitan(
          titan,
          part,
          this.player,
          damage,
          impactSpeed,
          isSpinSlash,
          isAttackTitan,
          this.vfxCallbacks,
          this.audioCallbacks,
          this.camera
        );
      },
      worldDt,
      worldTimeScale
    );

    if (this.player.focus <= 4) {
      this.input.clearTouchFocusToggle();
    }

    updateTitans(
      this.titans,
      this.player,
      phase.solids,
      this.hazards,
      this.vfxCallbacks,
      this.audioCallbacks,
      worldDt,
      phase.groundY
    );

    // Keep ground Titans inside walkable arena bounds in front of outer gate walls.
    for (const titan of this.titans) {
      if (titan.kind === 'colossal_titan') continue;
      const limitX = Math.max(8, maxWalkableX - titan.width);
      if (titan.x > limitX) {
        titan.x = limitX;
        if (titan.vx > 0) titan.vx = 0;
      }
    }

    updateThunderSpears(
      this.spears,
      this.titans,
      this.player,
      this.vfxCallbacks,
      this.audioCallbacks,
      worldDt,
      this.camera
    );

    updateHazards(
      this.hazards,
      this.player,
      phase.solids,
      this.vfxCallbacks,
      this.audioCallbacks,
      worldDt
    );

    updateVfx(this.vfx, worldDt, phase.solids, phase.groundY);

    updateCamera(
      this.camera,
      this.player,
      input.mouseWorld,
      phase.width,
      phase.height,
      dt,
      this.titans
    );

    this.syncInputPlayerAnchor();
    if (this.input.getTouchHudState().pressedButtons.has('odm')) {
      const refreshed = this.input.getSnapshot(this.camera);
      this.lastMouseScreen = {
        x: refreshed.mouseScreen.x,
        y: refreshed.mouseScreen.y,
      };
    }

    this.updateTutorialProgress();

    if (this.player.hp <= 0 || this.player.state === 'dead') {
      this.gameOverTimer += dt;
      if (this.gameOverTimer >= 0.85) {
        this.triggerGameOver();
      }
      return;
    }

    this.checkWaveAndPhaseProgress(phase);
  }

  private processPendingSpawns(worldDt: number, phase: ChapterPhaseConfig): void {
    if (this.pendingSpawns.length === 0) return;
    this.waveElapsed += worldDt;

    for (const entry of this.pendingSpawns) {
      if (entry.spawned || this.waveElapsed < entry.delay) continue;
      entry.spawned = true;
      const titan = createTitan(
        this.nextTitanId++,
        entry.kind,
        entry.x,
        0,
        phase.groundY
      );
      titan.facing =
        this.player.x + this.player.w / 2 >= titan.x + titan.width / 2
          ? 1
          : -1;
      this.titans.push(titan);
      if (titan.isBoss) {
        this.soundEngine.playTitanRoar(true);
        this.soundEngine.setMusicTrack('boss');
      }
    }
  }

  private checkWaveAndPhaseProgress(phase: ChapterPhaseConfig): void {
    const allSpawned = this.pendingSpawns.every((s) => s.spawned);
    if (!allSpawned) return;

    const anyNotDead = this.titans.some((t) => t.aiState !== 'dead');
    if (anyNotDead) return;

    this.titans = [];

    if (this.chapterId === 'survival') {
      this.waveNumber += 1;
      const nextWave = generateSurvivalWave(
        this.waveNumber,
        phase.width,
        phase.groundY
      );
      this.startWave(nextWave, phase);
      this.vfxCallbacks.spawnFloatingText(
        this.player.x + this.player.w / 2,
        this.player.y - 16,
        nextWave.title?.toUpperCase() ?? `VAGUE ${this.waveNumber}`,
        '#fbbf24',
        1.15
      );
      this.soundEngine.playTitanRoar(this.waveNumber % 3 === 0);
      return;
    }

    if (this.waveIndex + 1 < phase.waves.length) {
      this.waveIndex += 1;
      const nextWave = phase.waves[this.waveIndex];
      this.startWave(nextWave, phase);
      this.vfxCallbacks.spawnFloatingText(
        this.player.x + this.player.w / 2,
        this.player.y - 16,
        nextWave.title?.toUpperCase() ?? `VAGUE ${nextWave.waveNumber}`,
        '#fbbf24',
        1.1
      );
      return;
    }

    if (phase.bossKind && !this.bossSpawned) {
      this.spawnPhaseBoss(phase);
      return;
    }

    if (this.phaseIndex + 1 < this.chapter.phases.length) {
      this.transitionToNextPhase();
      return;
    }

    this.completeChapter();
  }

  private updateTutorialProgress(): void {
    if (this.chapterId !== 1 || this.chapter.tutorialSteps.length === 0) {
      return;
    }

    this.maxPlayerX = Math.max(this.maxPlayerX, this.player.x);
    if (Math.abs(this.player.vx) > 20 || !this.player.onGround) {
      this.tutorialMoved = true;
    }
    if (this.player.grapple.active) {
      this.tutorialGrappled = true;
    }
    if (
      this.player.slashTimer > 0 ||
      this.player.kills > 0 ||
      this.player.crits > 0
    ) {
      this.tutorialSlashed = true;
    }
    if (this.player.focusActive || this.player.state === 'reload') {
      this.tutorialMastery = true;
    }

    for (const step of this.chapter.tutorialSteps) {
      if (step.completed) continue;
      switch (step.id) {
        case 'move':
          if (this.tutorialMoved || this.maxPlayerX >= 320) {
            step.completed = true;
          }
          break;
        case 'grapple':
          if (
            (this.tutorialGrappled && this.maxPlayerX >= 260) ||
            this.maxPlayerX >= 450
          ) {
            step.completed = true;
          }
          break;
        case 'boost_nape':
          if (
            (this.tutorialSlashed && this.maxPlayerX >= 420) ||
            this.maxPlayerX >= 620
          ) {
            step.completed = true;
          }
          break;
        case 'focus_reload':
          if (
            (this.tutorialMastery && this.maxPlayerX >= 600) ||
            this.waveNumber >= 2
          ) {
            step.completed = true;
          }
          break;
      }
    }
  }

  private getActiveTutorialText(): string | null {
    if (this.chapterId !== 1 || this.chapter.tutorialSteps.length === 0) {
      return null;
    }
    const step = this.chapter.tutorialSteps.find(
      (s) => !s.completed && this.maxPlayerX >= (s.triggerX ?? 0)
    );
    if (!step) return null;
    if (this.input.isTouchActive()) {
      return 'JOYSTICK GAUCHE : BOUGER - BOUTON ODM : GRAPPIN - COUP : NUQUE !';
    }
    return this.saveData.keyLayout === 'azerty'
      ? step.textAzerty
      : step.textQwerty;
  }

  private buildGrappleHint() {
    if (
      this.screen !== 'playing' ||
      this.player.state === 'dead' ||
      this.player.titanTimer > 0
    ) {
      return null;
    }
    const phase = this.currentPhase();
    const cfg = CHARACTERS[this.player.id];
    const origin: Vec2 = {
      x: this.player.x + this.player.w / 2,
      y: this.player.y + this.player.h / 2,
    };
    const zoom =
      Number.isFinite(this.camera.zoom) && this.camera.zoom > 0
        ? this.camera.zoom
        : 1;
    const mouseWorld: Vec2 = {
      x: this.camera.x + this.lastMouseScreen.x / zoom,
      y: this.camera.y + this.lastMouseScreen.y / zoom,
    };
    return findGrappleAnchor(
      origin,
      mouseWorld,
      cfg.grappleRange,
      phase.solids,
      this.titans
    );
  }

  private buildHudSnapshot(
    grappleHint: ReturnType<Game['buildGrappleHint']>
  ): HudSnapshot {
    const phase = this.currentPhase();
    const boss = this.getActiveBoss();
    const titansAlive = this.titans.filter(
      (t) => t.aiState !== 'dying' && t.aiState !== 'dead'
    ).length;

    let objectiveText = 'ÉLIMINEZ LES TITANS';
    if (boss) {
      objectiveText = `VAINCRE ${boss.name.toUpperCase()}`;
    } else if (this.chapterId === 'survival' && titansAlive > 0) {
      objectiveText = `${titansAlive} TITAN${titansAlive > 1 ? 'S' : ''} ACTIF${titansAlive > 1 ? 'S' : ''}`;
    }

    const playerCx = this.player.x + this.player.w * 0.5;
    const isNearGround =
      this.player.state !== 'dead' &&
      this.player.state !== 'attack_titan' &&
      this.player.grabbedByTitanId === null &&
      this.player.y + this.player.h > phase.groundY - 140;
    const groundDanger =
      isNearGround &&
      this.titans.some((t) => {
        if (
          t.kind === 'colossal_titan' ||
          t.aiState === 'dying' ||
          t.aiState === 'dead' ||
          t.aiState === 'blind' ||
          t.aiState === 'kneel' ||
          t.aiState === 'devour'
        ) {
          return false;
        }
        return Math.abs(t.x + t.width * 0.5 - playerCx) <= 280;
      });

    return {
      player: this.player,
      titans: this.titans,
      boss,
      chapterId: this.chapterId,
      chapterTitle: this.chapter.title,
      phaseIndex: this.phaseIndex,
      waveNumber: this.waveNumber,
      totalWaves: Math.max(1, phase.waves.length),
      elapsedSec: this.elapsedSec,
      tutorialText: this.getActiveTutorialText(),
      grappleHint,
      grabWarning: this.player.grabbedByTitanId !== null,
      devourProgress: this.player.devourProgress,
      goreLevel: this.saveData.goreLevel,
      groundDanger,
      objectiveText,
      isAttackTitan:
        this.player.titanTimer > 0 || this.player.state === 'attack_titan',
    };
  }

  public render(): void {
    const ctx = this.ctx;
    if (!ctx) return;

    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0b0d12';
    ctx.fillRect(0, 0, NATIVE_WIDTH, NATIVE_HEIGHT);

    if (this.screen === 'title') {
      this.lastButtons = drawTitleScreen(
        ctx,
        this.saveData,
        this.hoverId,
        this.titleSelectedIndex,
        this.uiTime
      );
      return;
    }

    if (this.screen === 'select') {
      this.lastButtons = drawSelectScreen(
        ctx,
        this.saveData,
        this.selectedChar,
        this.selectedChapter,
        this.hoverId,
        this.uiTime
      );
      return;
    }

    if (this.screen === 'controls' && this.controlsReturnScreen === 'title') {
      drawTitleScreen(
        ctx,
        this.saveData,
        null,
        this.titleSelectedIndex,
        this.uiTime
      );
      this.lastButtons = drawControlsOverlay(
        ctx,
        this.saveData.keyLayout,
        this.hoverId
      );
      return;
    }

    const grappleHint = this.buildGrappleHint();
    this.renderWorld(ctx, grappleHint);

    if (this.screen === 'playing') {
      const hud = this.buildHudSnapshot(grappleHint);
      const touchActive = this.input.isTouchActive();
      drawHud(ctx, hud, this.saveData.keyLayout, this.uiTime, touchActive);
      drawCrosshair(ctx, this.lastMouseScreen, grappleHint, this.uiTime);
      if (touchActive) {
        const charCfg = CHARACTERS[this.player.id];
        const canSpecial = charCfg.hasTitanTransform
          ? this.player.rage >= this.player.maxRage &&
            this.player.titanTimer <= 0
          : this.player.thunderSpears > 0;
        const bladesLow =
          this.player.bladeDurability <=
            this.player.maxBladeDurability * 0.25 &&
          this.player.titanTimer <= 0;
        const isGrabbed = this.player.grabbedByTitanId !== null;
        drawTouchControls(
          ctx,
          this.input.getTouchHudState(),
          canSpecial,
          this.player.focusActive,
          bladesLow,
          isGrabbed
        );
      }
      this.lastButtons = [];
      return;
    }

    if (this.screen === 'dialogue') {
      const line =
        this.dialogueQueue[this.dialogueIndex] ?? this.dialogueQueue[0];
      if (line) {
        this.lastButtons = drawDialogueOverlay(
          ctx,
          line,
          this.dialogueIndex,
          this.dialogueQueue.length,
          this.uiTime
        );
      } else {
        this.lastButtons = [];
      }
      return;
    }

    if (this.screen === 'paused') {
      const hud = this.buildHudSnapshot(null);
      drawHud(
        ctx,
        hud,
        this.saveData.keyLayout,
        this.uiTime,
        this.input.isTouchActive()
      );
      this.lastButtons = drawPauseOverlay(ctx, this.saveData, this.hoverId);
      return;
    }

    if (this.screen === 'controls') {
      this.lastButtons = drawControlsOverlay(
        ctx,
        this.saveData.keyLayout,
        this.hoverId
      );
      return;
    }

    if (this.screen === 'chapter_complete') {
      this.lastButtons = drawResultOverlay(
        ctx,
        true,
        this.chapterId,
        this.lastRank,
        this.player.score,
        this.player.kills,
        this.player.crits,
        this.elapsedSec,
        this.waveNumber,
        this.hoverId,
        this.uiTime
      );
      return;
    }

    if (this.screen === 'game_over') {
      this.lastButtons = drawResultOverlay(
        ctx,
        false,
        this.chapterId,
        null,
        this.player.score,
        this.player.kills,
        this.player.crits,
        this.elapsedSec,
        this.waveNumber,
        this.hoverId,
        this.uiTime
      );
    }
  }

  private renderWorld(
    ctx: CanvasRenderingContext2D,
    grappleHint: ReturnType<Game['buildGrappleHint']>
  ): void {
    const phase = this.currentPhase();
    const zoom =
      Number.isFinite(this.camera.zoom) && this.camera.zoom > 0
        ? this.camera.zoom
        : 1;
    const viewW = NATIVE_WIDTH / zoom;
    const viewH = NATIVE_HEIGHT / zoom;
    const maxCamX = Math.max(0, phase.width - viewW);
    const maxCamY = Math.max(0, phase.height - viewH);

    let renderCam: CameraState =
      this.camera.zoom === zoom ? this.camera : { ...this.camera, zoom };
    if (
      this.camera.shake > 0.15 &&
      (this.screen === 'playing' || this.screen === 'dialogue')
    ) {
      const sx = (Math.random() * 2 - 1) * this.camera.shake;
      const sy = (Math.random() * 2 - 1) * this.camera.shake;
      renderCam = {
        ...renderCam,
        x: Math.max(0, Math.min(maxCamX, this.camera.x + sx)),
        y: Math.max(0, Math.min(maxCamY, this.camera.y + sy)),
      };
    }

    ctx.save();
    ctx.scale(zoom, zoom);

    drawBackground(
      ctx,
      phase.biome,
      renderCam,
      phase.width,
      phase.height,
      this.worldTime
    );

    const showWeakpointHint = Boolean(
      this.player.focusActive ||
        this.player.grapple.active ||
        (grappleHint && grappleHint.valid && grappleHint.isWeakpoint)
    );

    for (const titan of this.titans) {
      if (titan.kind === 'colossal_titan') {
        drawTitan(ctx, titan, renderCam, this.worldTime, showWeakpointHint);
      }
    }

    drawPlatforms(
      ctx,
      phase.solids,
      phase.biome,
      renderCam,
      this.worldTime
    );

    drawBloodDecals(ctx, this.vfx, renderCam);

    for (const station of phase.supplyStations) {
      drawSupplyStation(ctx, station, renderCam, this.worldTime);
    }

    for (const titan of this.titans) {
      if (titan.kind !== 'colossal_titan') {
        drawTitan(ctx, titan, renderCam, this.worldTime, showWeakpointHint);
      }
    }

    drawPlayer(ctx, this.player, renderCam, this.worldTime);

    for (const spear of this.spears) {
      drawThunderSpear(ctx, spear, renderCam, this.worldTime);
    }

    for (const hazard of this.hazards) {
      drawHazard(ctx, hazard, renderCam, this.worldTime);
    }

    drawVfx(ctx, this.vfx, renderCam, 0);

    ctx.restore();

    drawVfxOverlay(ctx, this.vfx, this.focusVisualAlpha);
  }
}
