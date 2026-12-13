/**
 * Shared types and constants for Ailes de la Liberté.
 */

export const NATIVE_WIDTH = 800;
export const NATIVE_HEIGHT = 450;
export const FIXED_DT = 1 / 60;

export interface Vec2 {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type CharacterId = 'levi' | 'mikasa' | 'eren';

export interface CharacterConfig {
  id: CharacterId;
  name: string;
  title: string;
  description: string;
  specialName: string;
  specialDesc: string;
  maxHp: number;
  maxGas: number;
  maxBladeDurability: number;
  maxReserveBlades: number;
  maxFocus: number;
  maxThunderSpears: number;
  moveSpeed: number;
  jumpSpeed: number;
  grappleRange: number;
  reelAccel: number;
  boostMult: number;
  baseDamage: number;
  bladeWearPerSlash: number;
  slashRadius: number;
  slashCooldown: number;
  hasSpinSlash: boolean;
  hasTitanTransform: boolean;
  cloakColor: string;
  scarfColor?: string;
  hairColor: string;
  accentColor: string;
}

export type ChapterId = 1 | 2 | 3 | 'survival';
export type BiomeId = 'shiganshina' | 'forest' | 'wall_maria';
export type KeyLayout = 'azerty' | 'qwerty';
export type GoreLevel = 'extreme' | 'moderate';
export type Rank = 'S' | 'A' | 'B' | 'C';

export type GameScreen =
  | 'title'
  | 'select'
  | 'dialogue'
  | 'playing'
  | 'paused'
  | 'chapter_complete'
  | 'game_over'
  | 'controls';

export interface SolidPlatform {
  id?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'building' | 'roof' | 'tree' | 'branch' | 'wall' | 'ground';
  oneWay?: boolean;
  passThrough?: boolean;
  anchorable: boolean;
  style?: string;
}

export interface SupplyStation {
  id: number;
  x: number;
  y: number;
  cooldown: number;
  maxCooldown: number;
  grantsSpears: boolean;
}

export type TitanKind =
  | 'normal_7m'
  | 'normal_14m'
  | 'abnormal'
  | 'crawler'
  | 'deviant_alpha'
  | 'female_titan'
  | 'armored_titan'
  | 'colossal_titan';

export type TitanPartName = 'nape' | 'eyes' | 'legs' | 'body' | 'hand';

export interface TitanPartHitbox {
  part: TitanPartName;
  rect: Rect;
  active: boolean;
  armored?: boolean;
  crystallized?: boolean;
}

export type TitanAIState =
  | 'patrol'
  | 'chase'
  | 'windup'
  | 'attack'
  | 'grab_hold'
  | 'devour'
  | 'recover'
  | 'kneel'
  | 'blind'
  | 'steam'
  | 'dying'
  | 'dead';

export interface TitanState {
  id: number;
  kind: TitanKind;
  name: string;
  isBoss: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  armorHp: number;
  maxArmorHp: number;
  crystalActive: boolean;
  crystalTimer: number;
  aiState: TitanAIState;
  aiTimer: number;
  attackTelegraph: number;
  blindTimer: number;
  kneelTimer: number;
  hurtTimer: number;
  steamActive: boolean;
  steamTimer: number;
  deathTimer: number;
  animTime: number;
  hitboxes: TitanPartHitbox[];
  grabHandPos: Vec2;
  mouthPos: Vec2;
  devourTimer: number;
  targetX: number;
  phase: number;
}

export interface GrappleState {
  active: boolean;
  anchor: Vec2;
  ropeLength: number;
  targetTitanId: number | null;
  targetPart: TitanPartName | null;
  dualOffset: number;
}

export type PlayerActionState =
  | 'idle'
  | 'run'
  | 'jump'
  | 'fall'
  | 'grapple'
  | 'slash'
  | 'grabbed'
  | 'reload'
  | 'titan_transform'
  | 'attack_titan'
  | 'hurt'
  | 'dead';

export interface PlayerState {
  id: CharacterId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  onGround: boolean;
  state: PlayerActionState;
  stateTimer: number;
  hp: number;
  maxHp: number;
  gas: number;
  maxGas: number;
  bladeDurability: number;
  maxBladeDurability: number;
  reserveBlades: number;
  maxReserveBlades: number;
  focus: number;
  maxFocus: number;
  focusActive: boolean;
  rage: number;
  maxRage: number;
  titanTimer: number;
  thunderSpears: number;
  maxThunderSpears: number;
  grapple: GrappleState;
  slashCooldown: number;
  slashTimer: number;
  slashAngle: number;
  isSpinSlash: boolean;
  dashSlashTimer: number;
  dashTarget: Vec2 | null;
  invulnTimer: number;
  grabbedByTitanId: number | null;
  grabTimer: number;
  devourProgress: number;
  escapeProgress: number;
  escapeRequired: number;
  cloakNodes: Vec2[];
  animTime: number;
  score: number;
  combo: number;
  comboTimer: number;
  maxCombo: number;
  kills: number;
  crits: number;
  damageTaken: number;
}

export interface ThunderSpear {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  stuckTitanId: number | null;
  stuckOffset: Vec2;
  fuseTimer: number;
  exploded: boolean;
}

export interface HazardProjectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  kind: 'rubble' | 'shockwave' | 'steam_wave';
  life: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity?: number;
  kind?: 'dust' | 'steam' | 'spark' | 'blood' | 'ember' | 'gas';
}

export interface SlashArc {
  x: number;
  y: number;
  angle: number;
  radius: number;
  isSpin: boolean;
  color: string;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export interface LightningBolt {
  points: Vec2[];
  color: string;
  life: number;
  maxLife: number;
  width: number;
}

export interface BloodDecal {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  alpha: number;
  drips?: number;
}

export interface GoreChunk {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  color: string;
  accent: string;
  life: number;
  maxLife: number;
  kind: 'nape_flesh' | 'finger' | 'bone' | 'meat';
}

export interface VfxState {
  particles: Particle[];
  slashArcs: SlashArc[];
  floatingTexts: FloatingText[];
  lightningBolts: LightningBolt[];
  bloodDecals: BloodDecal[];
  goreChunks: GoreChunk[];
  devourVignette: number;
  goreLevel: GoreLevel;
  flashAlpha: number;
  flashColor: string;
}

export type PortraitId =
  | 'erwin'
  | 'levi'
  | 'mikasa'
  | 'eren'
  | 'annie'
  | 'reiner'
  | 'bertholdt';

export interface DialogueLine {
  speaker: string;
  portrait: PortraitId;
  text: string;
}

export interface TutorialStep {
  id: string;
  triggerX?: number;
  textAzerty: string;
  textQwerty: string;
  completed: boolean;
}

export interface WaveSpawnEntry {
  kind: TitanKind;
  x: number;
  delay?: number;
}

export interface WaveConfig {
  waveNumber: number;
  title?: string;
  spawns: WaveSpawnEntry[];
  grantsSpears?: boolean;
}

export interface ChapterPhaseConfig {
  id: string;
  biome: BiomeId;
  width: number;
  height: number;
  spawn: Vec2;
  groundY: number;
  solids: SolidPlatform[];
  supplyStations: SupplyStation[];
  waves: WaveConfig[];
  bossKind?: TitanKind;
  bossDialogue?: DialogueLine[];
  grantsThunderSpears?: boolean;
}

export interface ChapterConfig {
  id: ChapterId;
  title: string;
  subtitle: string;
  description: string;
  biome: BiomeId;
  phases: ChapterPhaseConfig[];
  introDialogues: DialogueLine[];
  outroDialogues: DialogueLine[];
  tutorialSteps: TutorialStep[];
}

export interface ChapterProgress {
  unlocked: boolean;
  completed: boolean;
  bestRank: Rank | null;
  bestScore: number;
  bestTimeSec: number | null;
}

export interface SaveData {
  chapters: Record<'1' | '2' | '3', ChapterProgress>;
  survivalBestWave: number;
  survivalBestScore: number;
  keyLayout: KeyLayout;
  goreLevel: GoreLevel;
  volume: number;
  muted: boolean;
  selectedCharacter: CharacterId;
}

export interface InputSnapshot {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jumpPressed: boolean;
  jumpHeld: boolean;
  grapplePressed: boolean;
  grappleHeld: boolean;
  slashPressed: boolean;
  reloadPressed: boolean;
  focusHeld: boolean;
  specialPressed: boolean;
  pausePressed: boolean;
  confirmPressed: boolean;
  mouseScreen: Vec2;
  mouseWorld: Vec2;
  mouseMoved: boolean;
  leftClickScreen: Vec2 | null;
}

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
  targetZoom: number;
  shake: number;
  hitstopTimer: number;
  targetX: number;
  targetY: number;
}

export interface GrappleTargetHint {
  valid: boolean;
  anchor: Vec2;
  isTitan: boolean;
  isWeakpoint: boolean;
}

export interface HudSnapshot {
  player: PlayerState;
  titans: TitanState[];
  boss: TitanState | null;
  chapterId: ChapterId;
  chapterTitle: string;
  phaseIndex: number;
  waveNumber: number;
  totalWaves: number;
  elapsedSec: number;
  tutorialText: string | null;
  grappleHint: GrappleTargetHint | null;
  grabWarning: boolean;
  devourProgress: number;
  goreLevel: GoreLevel;
  groundDanger: boolean;
  objectiveText: string;
  isAttackTitan: boolean;
}

export interface VfxCallbacks {
  spawnParticles(
    x: number,
    y: number,
    count: number,
    kind: NonNullable<Particle['kind']>,
    color?: string,
    speed?: number
  ): void;
  spawnSlashArc(
    x: number,
    y: number,
    angle: number,
    radius: number,
    isSpin: boolean,
    color?: string
  ): void;
  spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color?: string,
    scale?: number
  ): void;
  spawnLightning(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color?: string,
    width?: number
  ): void;
  spawnTitanSteam(
    x: number,
    y: number,
    width: number,
    height: number,
    count?: number
  ): void;
  spawnBloodBurst(x: number, y: number, angle: number, count?: number): void;
  spawnArterialSpray(x: number, y: number, angle: number, intensity?: number): void;
  spawnGoreChunks(x: number, y: number, count: number, kind?: GoreChunk['kind']): void;
  spawnBloodDecal(x: number, y: number, radius?: number): void;
  triggerDevourVignette(intensity?: number): void;
  spawnSparkBurst(x: number, y: number, count?: number): void;
  spawnGasPuff(x: number, y: number, vx: number, vy: number, count?: number): void;
  flashScreen(color: string, alpha: number): void;
}

export interface AudioCallbacks {
  playGrappleFire(): void;
  playGrappleLatch(): void;
  playGasBoost(): void;
  playSlash(isSpin?: boolean): void;
  playFleshSlice(heavy?: boolean): void;
  playHitCrit(): void;
  playHitNormal(): void;
  playDeflect(): void;
  playBladeBreak(): void;
  playReload(): void;
  playTitanStep(heavy?: boolean): void;
  playTitanRoar(isBoss?: boolean): void;
  playTitanDeath(): void;
  playDevourCrunch(): void;
  playHeartbeat(): void;
  playThunderSpearLaunch(): void;
  playThunderSpearExplode(): void;
  playPlayerHurt(): void;
  playTransform(): void;
  playUiSelect(): void;
  playUiConfirm(): void;
}

export interface UiButtonHitRect {
  id: string;
  rect: Rect;
  label?: string;
  disabled?: boolean;
}

export interface BiomePalette {
  id: BiomeId;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  sunOrMoon: string;
  farSilhouette: string;
  midSilhouette: string;
  wallStone: string;
  wallShadow: string;
  groundTop: string;
  groundFill: string;
  groundAccent: string;
  buildingWall: string;
  buildingShadow: string;
  roofColor: string;
  roofHighlight: string;
  woodDark: string;
  woodLight: string;
  foliageDark: string;
  foliageLight: string;
  ambientMist: string;
}
