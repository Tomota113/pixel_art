import type {
  BiomeId,
  BiomePalette,
  CharacterConfig,
  CharacterId,
  Rank,
} from './types';

export const CHARACTERS: Record<CharacterId, CharacterConfig> = {
  levi: {
    id: 'levi',
    name: 'Livaï Ackerman',
    title: 'Caporal-Chef — Le Soldat le Plus Fort',
    description:
      'Agilité maximale et taille tourbillonnante meurtrière avec une usure minimale des lames.',
    specialName: 'Taille Tourbillon / Lances Foudroyantes',
    specialDesc:
      'Entaille rotative 360° infligeant de multiples coups critiques en plein vol.',
    maxHp: 100,
    maxGas: 120,
    maxBladeDurability: 100,
    maxReserveBlades: 4,
    maxFocus: 120,
    maxThunderSpears: 2,
    moveSpeed: 210,
    jumpSpeed: 335,
    grappleRange: 410,
    reelAccel: 1120,
    boostMult: 1.28,
    baseDamage: 54,
    bladeWearPerSlash: 5,
    slashRadius: 56,
    slashCooldown: 0.19,
    hasSpinSlash: true,
    hasTitanTransform: false,
    cloakColor: '#2c4c38',
    hairColor: '#171922',
    accentColor: '#94b8d0',
  },
  mikasa: {
    id: 'mikasa',
    name: 'Mikasa Ackerman',
    title: 'Prodige de la 104e Brigade',
    description:
      'Dégâts de base +35%, grappin longue portée et propulsion gazeuse surpuissante.',
    specialName: 'Assaut Écarlate / Lances Foudroyantes',
    specialDesc:
      'Grappin étendu à 450 px et poussée de gaz dévastatrice pour trancher la nuque.',
    maxHp: 110,
    maxGas: 120,
    maxBladeDurability: 100,
    maxReserveBlades: 4,
    maxFocus: 110,
    maxThunderSpears: 2,
    moveSpeed: 195,
    jumpSpeed: 325,
    grappleRange: 450,
    reelAccel: 1080,
    boostMult: 1.42,
    baseDamage: 68,
    bladeWearPerSlash: 8,
    slashRadius: 54,
    slashCooldown: 0.23,
    hasSpinSlash: false,
    hasTitanTransform: false,
    cloakColor: '#2c4c38',
    scarfColor: '#b91c1c',
    hairColor: '#141720',
    accentColor: '#ef4444',
  },
  eren: {
    id: 'eren',
    name: 'Eren Jäger',
    title: 'Porteur du Titan Assaillant',
    description:
      'Profil équilibré capable de libérer la rage du Titan Assaillant au combat.',
    specialName: 'Titan Assaillant',
    specialDesc:
      'Quand la Rage est pleine, se transforme en Titan Assaillant pendant 12 s.',
    maxHp: 120,
    maxGas: 115,
    maxBladeDurability: 100,
    maxReserveBlades: 4,
    maxFocus: 110,
    maxThunderSpears: 2,
    moveSpeed: 185,
    jumpSpeed: 315,
    grappleRange: 390,
    reelAccel: 1020,
    boostMult: 1.18,
    baseDamage: 50,
    bladeWearPerSlash: 9,
    slashRadius: 52,
    slashCooldown: 0.25,
    hasSpinSlash: false,
    hasTitanTransform: true,
    cloakColor: '#2c4c38',
    hairColor: '#4c3425',
    accentColor: '#34d399',
  },
};

export const PHYSICS = {
  gravity: 540,
  maxFallSpeed: 540,
  maxSpeed: 560,
  groundAccel: 1350,
  airAccel: 580,
  groundFriction: 0.84,
  airDrag: 0.994,
  grappleMaxRange: 410,
  reelAccel: 1080,
  swingTension: 0.94,
  ropePullSpeed: 260,
  minRopeLength: 26,
  gasBoostImpulse: 310,
  gasBoostCost: 7,
  gasBurnRate: 10,
  gasRegenGround: 22,
  killGasRefund: 25,
  killFocusRefund: 22,
  dashSlashRange: 145,
  dashSlashSpeed: 640,
  dashSlashBounceVy: -225,
  grabDevourDuration: 1.85,
  escapeRequired: 3,
  focusTimeScale: 0.30,
  focusDrainRate: 24,
  focusRegenRate: 14,
  hitstopKill: 0.085,
  hitstopCrit: 0.055,
  hitstopDeflect: 0.04,
  invulnDuration: 0.95,
  comboTimeout: 4.8,
  ragePerKill: 34,
  ragePerCrit: 18,
  rageDecayRate: 2.2,
  titanTransformDuration: 12,
  thunderSpearSpeed: 580,
  thunderSpearFuse: 0.55,
  thunderSpearRadius: 84,
  thunderSpearDamage: 185,
  thunderSpearArmorDamage: 160,
} as const;

export const PALETTES: Record<BiomeId, BiomePalette> = {
  shiganshina: {
    id: 'shiganshina',
    skyTop: '#24344d',
    skyMid: '#4c627e',
    skyBottom: '#c98a63',
    sunOrMoon: '#f7d08a',
    farSilhouette: '#364459',
    midSilhouette: '#485063',
    wallStone: '#8c8376',
    wallShadow: '#5e564d',
    groundTop: '#7b6d5b',
    groundFill: '#4d4237',
    groundAccent: '#9b8d79',
    buildingWall: '#d6c8b2',
    buildingShadow: '#9e8e78',
    roofColor: '#9c4a38',
    roofHighlight: '#c4684f',
    woodDark: '#4a3325',
    woodLight: '#73513a',
    foliageDark: '#2f4b32',
    foliageLight: '#497044',
    ambientMist: '#e8b68c',
  },
  forest: {
    id: 'forest',
    skyTop: '#162825',
    skyMid: '#26443d',
    skyBottom: '#577a66',
    sunOrMoon: '#cde6c7',
    farSilhouette: '#1d342e',
    midSilhouette: '#254038',
    wallStone: '#45544e',
    wallShadow: '#2b3632',
    groundTop: '#3e5c3a',
    groundFill: '#243625',
    groundAccent: '#587b4e',
    buildingWall: '#59483b',
    buildingShadow: '#382c24',
    roofColor: '#2d4732',
    roofHighlight: '#466c49',
    woodDark: '#36271f',
    woodLight: '#5a4232',
    foliageDark: '#1c3826',
    foliageLight: '#366442',
    ambientMist: '#8eb89e',
  },
  wall_maria: {
    id: 'wall_maria',
    skyTop: '#1c1528',
    skyMid: '#582936',
    skyBottom: '#c95c38',
    sunOrMoon: '#ff9e5e',
    farSilhouette: '#2a1d2d',
    midSilhouette: '#402631',
    wallStone: '#998e82',
    wallShadow: '#5f554e',
    groundTop: '#7a6c60',
    groundFill: '#453b35',
    groundAccent: '#b09f8d',
    buildingWall: '#7f7268',
    buildingShadow: '#4d443e',
    roofColor: '#663c35',
    roofHighlight: '#8f5548',
    woodDark: '#3c2a24',
    woodLight: '#63463a',
    foliageDark: '#303429',
    foliageLight: '#4d523e',
    ambientMist: '#df7b54',
  },
};

/**
 * Computes the end-of-chapter rank from combat performance metrics.
 */
export function calculateRank(
  score: number,
  kills: number,
  crits: number,
  timeSec: number,
  damageTaken: number
): Rank {
  const safeScore = Math.max(0, score);
  const safeKills = Math.max(0, kills);
  const safeCrits = Math.max(0, crits);
  const safeTime = Math.max(1, timeSec);
  const safeDmg = Math.max(0, damageTaken);

  if (safeScore <= 0 && safeKills <= 0) {
    return 'C';
  }

  const critRatio = safeKills > 0 ? Math.min(1.5, safeCrits / safeKills) : 0;
  const timeBonus = Math.max(-25, Math.min(30, (150 - safeTime) * 0.3));
  const damagePenalty = Math.min(55, safeDmg * 0.25);

  const rating =
    safeScore / 65 +
    safeKills * 4 +
    safeCrits * 4 +
    critRatio * 20 +
    timeBonus -
    damagePenalty;

  if (rating >= 115 && safeDmg <= 60) {
    return 'S';
  }
  if (rating >= 75) {
    return 'A';
  }
  if (rating >= 38) {
    return 'B';
  }
  return 'C';
}
