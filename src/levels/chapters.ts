import type {
  BiomeId,
  ChapterConfig,
  ChapterId,
  SolidPlatform,
  TitanKind,
  WaveConfig,
  WaveSpawnEntry,
} from '../types';

export const CHAPTER_SUMMARIES: Array<{
  id: ChapterId;
  title: string;
  subtitle: string;
  description: string;
  biome: BiomeId;
}> = [
  {
    id: 1,
    title: 'La Chute de Shiganshina',
    subtitle: 'Chapitre 1 — Brèche du Mur Maria',
    description:
      'Maîtrisez l’Équipement Tridimensionnel sur les toits de Shiganshina, repoussez les vagues de Titans et éliminez le Déviant Alpha.',
    biome: 'shiganshina',
  },
  {
    id: 2,
    title: 'La Forêt des Arbres Géants',
    subtitle: 'Chapitre 2 — 57e Expédition Extra-Muros',
    description:
      'Voltigez entre les cimes colossales pour tendre une embuscade et percer la garde cristalline du Titan Féminin.',
    biome: 'forest',
  },
  {
    id: 3,
    title: 'Assaut sur le Mur Maria',
    subtitle: 'Chapitre 3 — Double Affrontement',
    description:
      'Brisez l’armure du Titan Cuirassé aux Lances Foudroyantes puis affrontez le Titan Colossal au sommet du Mur Maria.',
    biome: 'wall_maria',
  },
  {
    id: 'survival',
    title: 'Mode Survie — Shiganshina',
    subtitle: 'Défense Infinie du District',
    description:
      'Affrontez des vagues incessantes de Titans toujours plus rapides et terrassez un Boss toutes les 3 vagues.',
    biome: 'shiganshina',
  },
];

function makeBuilding(
  id: string,
  x: number,
  groundY: number,
  w: number,
  h: number,
  style?: string
): SolidPlatform {
  return {
    id,
    x,
    y: groundY - h,
    w,
    h,
    kind: 'building',
    passThrough: true,
    anchorable: true,
    style,
  };
}

function makeRoof(
  id: string,
  x: number,
  y: number,
  w: number,
  h = 14
): SolidPlatform {
  return {
    id,
    x,
    y,
    w,
    h,
    kind: 'roof',
    oneWay: true,
    anchorable: true,
  };
}

function makeBranch(
  id: string,
  x: number,
  y: number,
  w: number,
  h = 16
): SolidPlatform {
  return {
    id,
    x,
    y,
    w,
    h,
    kind: 'branch',
    oneWay: true,
    anchorable: true,
  };
}

function buildShiganshinaSolids(width: number, groundY: number): SolidPlatform[] {
  const solids: SolidPlatform[] = [
    {
      id: 'ground',
      x: 0,
      y: groundY,
      w: width,
      h: 70,
      kind: 'ground',
      anchorable: false,
    },
    // West Gatehouse & Starter Rooftop (spawn at x:240, y:610 -> feet at y:636)
    makeBuilding('b_west_gatehouse', 30, groundY, 104, 210),
    makeRoof('r_west_gatehouse', 20, groundY - 224, 124),

    makeBuilding('b_start', 160, groundY, 190, 240),
    makeRoof('r_start', 146, groundY - 254, 218),
    makeRoof('r_start_balcony', 350, groundY - 164, 58, 10),

    // West Tavern + Awning
    makeBuilding('b_tavern', 420, groundY, 190, 310),
    makeRoof('r_tavern_awning', 372, groundY - 190, 48, 10),
    makeRoof('r_tavern', 404, groundY - 324, 222),

    // Guild Row & Watch House
    makeBuilding('b_guild', 680, groundY, 170, 200),
    makeRoof('r_guild', 666, groundY - 214, 198),

    makeBuilding('b_watch', 910, groundY, 165, 360),
    makeRoof('r_watch_balcony', 856, groundY - 230, 54, 10),
    makeRoof('r_watch', 896, groundY - 374, 193),

    // Bakery & Archive
    makeBuilding('b_bakery', 1140, groundY, 160, 150),
    makeRoof('r_bakery', 1128, groundY - 164, 184),

    makeBuilding('b_archive', 1350, groundY, 165, 280),
    makeRoof('r_archive', 1336, groundY - 294, 193),

    // Grand Central Clocktower (h = 540, y = 350)
    makeBuilding('b_clocktower', 1590, groundY, 120, 540, 'clocktower'),
    makeRoof('r_clock_low', 1536, groundY - 180, 56, 12),
    makeRoof('r_clock_mid', 1708, groundY - 330, 58, 12),
    makeRoof('r_clock_belfry', 1546, groundY - 440, 50, 10),
    makeRoof('r_clock_top', 1574, groundY - 554, 152),

    // Market Square & Garrison Barracks
    makeBuilding('b_market', 1800, groundY, 210, 220),
    makeRoof('r_market_awning', 1756, groundY - 130, 46, 10),
    makeRoof('r_market', 1784, groundY - 234, 242),

    makeBuilding('b_barracks', 2070, groundY, 185, 320),
    makeRoof('r_barracks', 2054, groundY - 334, 217),
    makeRoof('r_barracks_balcony', 2253, groundY - 206, 52, 10),

    makeBuilding('b_manor', 2330, groundY, 165, 190),
    makeRoof('r_manor', 2316, groundY - 204, 193),

    // Cathedral Nave & Soaring Steeple (h = 610, y = 280)
    makeBuilding('b_cathedral_nave', 2545, groundY, 200, 300, 'cathedral'),
    makeRoof('r_cathedral_nave', 2530, groundY - 314, 230),
    makeBuilding('b_cathedral_steeple', 2595, groundY, 100, 610, 'cathedral'),
    makeRoof('r_cathedral_mid', 2542, groundY - 450, 54, 12),
    makeRoof('r_cathedral_top', 2580, groundY - 624, 130),

    // East Residence & Gatehouse Inn
    makeBuilding('b_east_residence', 2820, groundY, 180, 260),
    makeRoof('r_east_residence', 2806, groundY - 274, 208),

    makeBuilding('b_gatehouse', 3050, groundY, 150, 200),
    makeRoof('r_gatehouse_balcony', 3006, groundY - 130, 46, 10),
    makeRoof('r_gatehouse', 3036, groundY - 214, 178),
  ];

  if (width >= 3550) {
    solids.push(
      makeBuilding('b_east_bastion', 3255, groundY, 135, 250),
      makeRoof('r_east_bastion', 3242, groundY - 264, 160)
    );
  }

  // Outer Wall Maria Gate Fortress at far right
  solids.push(
    {
      id: 'wall_maria_gate',
      x: width - 140,
      y: 80,
      w: 140,
      h: groundY - 80,
      kind: 'wall',
      anchorable: true,
    },
    makeRoof('gate_ledge_low', width - 204, groundY - 190, 66, 12),
    makeRoof('gate_ledge_high', width - 204, groundY - 360, 66, 12)
  );

  return solids;
}

function buildForestSolids(width: number, groundY: number): SolidPlatform[] {
  const solids: SolidPlatform[] = [
    {
      id: 'ground',
      x: 0,
      y: groundY,
      w: width,
      h: 70,
      kind: 'ground',
      anchorable: false,
    },
  ];

  // 10 Colossal pass-through redwood trunks (h = 1020, topY = 170)
  const trees: Array<{ x: number; w: number }> = [
    { x: 220, w: 80 },
    { x: 600, w: 88 },
    { x: 990, w: 76 },
    { x: 1390, w: 94 },
    { x: 1790, w: 82 },
    { x: 2190, w: 98 },
    { x: 2600, w: 84 },
    { x: 3000, w: 90 },
    { x: 3410, w: 78 },
    { x: 3820, w: 86 },
  ];

  const treeHeight = 1020;
  const topY = groundY - treeHeight;

  trees.forEach((tree, idx) => {
    solids.push({
      id: `tree_${idx + 1}`,
      x: tree.x,
      y: topY,
      w: tree.w,
      h: treeHeight,
      kind: 'tree',
      passThrough: true,
      anchorable: true,
    });
  });

  // Rich staggered canopy boughs (oneWay: true) spanning y = 260 to y = 960
  const branches: Array<{ x: number; y: number; w: number }> = [
    // Tree 1 (spawn bough at y = 606 right under { x: 260, y: 580 })
    { x: 110, y: 940, w: 165 },
    { x: 245, y: 770, w: 185 },
    { x: 180, y: 606, w: 190 },
    { x: 120, y: 440, w: 175 },
    { x: 230, y: 280, w: 175 },

    // Tree 2
    { x: 510, y: 960, w: 180 },
    { x: 645, y: 800, w: 185 },
    { x: 560, y: 640, w: 200 },
    { x: 420, y: 530, w: 165 },
    { x: 640, y: 470, w: 180 },
    { x: 540, y: 300, w: 185 },

    // Tree 3
    { x: 910, y: 910, w: 175 },
    { x: 1025, y: 740, w: 195 },
    { x: 920, y: 570, w: 190 },
    { x: 1030, y: 400, w: 185 },
    { x: 940, y: 260, w: 175 },

    // Tree 4
    { x: 1310, y: 950, w: 185 },
    { x: 1445, y: 780, w: 190 },
    { x: 1350, y: 610, w: 210 },
    { x: 1450, y: 440, w: 190 },
    { x: 1330, y: 275, w: 185 },

    // Tree 5
    { x: 1710, y: 920, w: 180 },
    { x: 1835, y: 750, w: 190 },
    { x: 1610, y: 510, w: 165 },
    { x: 1730, y: 580, w: 195 },
    { x: 1830, y: 410, w: 190 },
    { x: 1740, y: 260, w: 185 },

    // Tree 6 (Giant Central Redwood)
    { x: 2110, y: 960, w: 190 },
    { x: 2245, y: 790, w: 195 },
    { x: 2150, y: 620, w: 210 },
    { x: 2255, y: 450, w: 195 },
    { x: 2140, y: 280, w: 195 },

    // Tree 7
    { x: 2520, y: 930, w: 180 },
    { x: 2645, y: 760, w: 190 },
    { x: 2540, y: 590, w: 195 },
    { x: 2810, y: 520, w: 165 },
    { x: 2645, y: 420, w: 190 },
    { x: 2550, y: 265, w: 185 },

    // Tree 8
    { x: 2920, y: 955, w: 185 },
    { x: 3055, y: 785, w: 190 },
    { x: 2950, y: 615, w: 200 },
    { x: 3050, y: 445, w: 190 },
    { x: 2945, y: 285, w: 185 },

    // Tree 9
    { x: 3330, y: 915, w: 175 },
    { x: 3445, y: 745, w: 185 },
    { x: 3370, y: 575, w: 200 },
    { x: 3445, y: 405, w: 185 },
    { x: 3350, y: 260, w: 180 },

    // Tree 10
    { x: 3740, y: 950, w: 180 },
    { x: 3865, y: 780, w: 185 },
    { x: 3770, y: 600, w: 195 },
    { x: 3860, y: 430, w: 185 },
    { x: 3770, y: 275, w: 180 },
  ];

  branches.forEach((b, idx) => {
    solids.push(makeBranch(`branch_${idx + 1}`, b.x, b.y, b.w));
  });

  return solids;
}

function buildWallMariaPlazaSolids(width: number, groundY: number): SolidPlatform[] {
  return [
    {
      id: 'ground',
      x: 0,
      y: groundY,
      w: width,
      h: 70,
      kind: 'ground',
      anchorable: false,
    },
    // Starter Ruin Bastion (spawn at x:240, y:600 -> feet at y:626)
    makeBuilding('ruin_start_house', 165, groundY, 180, 250, 'ruin'),
    makeRoof('ruin_start_roof', 150, groundY - 264, 210),

    // Ruined Barracks & West Plaza
    makeBuilding('ruin_barrack', 465, groundY, 190, 230, 'ruin'),
    makeRoof('ruin_barrack_roof', 450, groundY - 244, 220),

    // Tall West Watchtower (pass-through)
    makeBuilding('ruin_tower_left', 780, groundY, 96, 500, 'watchtower'),
    makeRoof('ruin_tower_left_ledge', 744, groundY - 240, 168, 12),
    makeRoof('ruin_tower_left_mid', 752, groundY - 380, 152, 12),
    makeRoof('ruin_tower_left_top', 762, groundY - 514, 132),

    // Mid Ruined Manor
    makeBuilding('ruin_mid_house', 1075, groundY, 180, 210, 'ruin'),
    makeRoof('ruin_mid_roof', 1060, groundY - 224, 210),

    // Central Shattered Belltower & Ruin Arch
    makeBuilding('ruin_arch_west', 1360, groundY, 110, 270, 'ruin'),
    makeRoof('ruin_arch_west_roof', 1346, groundY - 284, 138),

    makeBuilding('ruin_belltower_center', 1510, groundY, 112, 580, 'clocktower'),
    makeRoof('ruin_belltower_low', 1480, groundY - 250, 172, 12),
    makeRoof('ruin_belltower_mid', 1488, groundY - 410, 156, 12),
    makeRoof('ruin_belltower_top', 1496, groundY - 594, 140),

    // East Garrison House
    makeBuilding('ruin_east_house', 1775, groundY, 180, 260, 'ruin'),
    makeRoof('ruin_east_roof', 1760, groundY - 274, 210),

    // Tall East Watchtower (pass-through)
    makeBuilding('ruin_tower_right', 2160, groundY, 100, 520, 'watchtower'),
    makeRoof('ruin_tower_right_low', 2124, groundY - 260, 172, 12),
    makeRoof('ruin_tower_right_mid', 2132, groundY - 400, 156, 12),
    makeRoof('ruin_tower_right_top', 2142, groundY - 534, 136),

    // Far Breached Quarter
    makeBuilding('ruin_far_house', 2525, groundY, 190, 220, 'ruin'),
    makeRoof('ruin_far_roof', 2510, groundY - 234, 220),

    makeBuilding('ruin_gate_quarters', 2810, groundY, 155, 290, 'ruin'),
    makeRoof('ruin_gate_quarters_roof', 2796, groundY - 304, 183),

    // Inner Wall Maria Gate Boundary
    {
      id: 'wall_maria_inner_gate',
      x: width - 160,
      y: 120,
      w: 160,
      h: groundY - 120,
      kind: 'wall',
      anchorable: true,
    },
    makeRoof('inner_gate_ledge_low', width - 224, groundY - 210, 66, 12),
    makeRoof('inner_gate_ledge_high', width - 224, groundY - 380, 66, 12),
  ];
}

function buildWallMariaRampartSolids(width: number, groundY: number): SolidPlatform[] {
  return [
    {
      id: 'ground',
      x: 0,
      y: groundY,
      w: width,
      h: 70,
      kind: 'ground',
      anchorable: false,
    },
    // Wide elevated Wall Maria parapet deck at y = 560 (oneWay so scouts can drop to under-deck shelter)
    {
      id: 'parapet_deck',
      x: 40,
      y: 560,
      w: 1820,
      h: 24,
      kind: 'wall',
      oneWay: true,
      anchorable: true,
    },
    // Solid stone steam-cover battlements along the parapet (block Colossal Titan's Scorching Steam Blast!)
    {
      id: 'shield_left_outer',
      x: 260,
      y: 506,
      w: 36,
      h: 54,
      kind: 'wall',
      passThrough: false,
      anchorable: true,
    },
    {
      id: 'shield_left_inner',
      x: 560,
      y: 506,
      w: 36,
      h: 54,
      kind: 'wall',
      passThrough: false,
      anchorable: true,
    },
    {
      id: 'shield_right_inner',
      x: 1304,
      y: 506,
      w: 36,
      h: 54,
      kind: 'wall',
      passThrough: false,
      anchorable: true,
    },
    {
      id: 'shield_right_outer',
      x: 1604,
      y: 506,
      w: 36,
      h: 54,
      kind: 'wall',
      passThrough: false,
      anchorable: true,
    },
    // Wooden scaffolding below parapet deck linking groundY=1030 back up to y=560
    makeBranch('scaff_left_low', 120, 890, 240),
    makeBranch('scaff_left_mid', 260, 770, 260),
    makeBranch('scaff_left_high', 420, 660, 260),
    makeBranch('scaff_center_shelter', 820, 740, 260),
    makeBranch('scaff_right_high', 1220, 660, 260),
    makeBranch('scaff_right_mid', 1380, 770, 260),
    makeBranch('scaff_right_low', 1540, 890, 240),

    // Tall pass-through grapple crane towers reaching y = 190..200 above the Colossal Titan's skull & nape
    {
      id: 'grapple_tower_far_left',
      x: 140,
      y: 200,
      w: 40,
      h: 360,
      kind: 'building',
      passThrough: true,
      anchorable: true,
      style: 'crane',
    },
    makeRoof('grapple_tower_far_left_mid', 112, 370, 96, 12),
    makeRoof('grapple_tower_far_left_top', 112, 200, 96, 12),

    {
      id: 'grapple_tower_mid_left',
      x: 430,
      y: 190,
      w: 40,
      h: 370,
      kind: 'building',
      passThrough: true,
      anchorable: true,
      style: 'crane',
    },
    makeRoof('grapple_tower_mid_left_mid', 402, 350, 96, 12),
    makeRoof('grapple_tower_mid_left_top', 402, 190, 96, 12),

    {
      id: 'grapple_tower_mid_right',
      x: 1430,
      y: 190,
      w: 40,
      h: 370,
      kind: 'building',
      passThrough: true,
      anchorable: true,
      style: 'crane',
    },
    makeRoof('grapple_tower_mid_right_mid', 1402, 350, 96, 12),
    makeRoof('grapple_tower_mid_right_top', 1402, 190, 96, 12),

    {
      id: 'grapple_tower_far_right',
      x: 1720,
      y: 200,
      w: 40,
      h: 360,
      kind: 'building',
      passThrough: true,
      anchorable: true,
      style: 'crane',
    },
    makeRoof('grapple_tower_far_right_mid', 1692, 370, 96, 12),
    makeRoof('grapple_tower_far_right_top', 1692, 200, 96, 12),
  ];
}

function buildChapter1(): ChapterConfig {
  const width = 3600;
  const height = 960;
  const groundY = 890;

  return {
    id: 1,
    title: 'La Chute de Shiganshina',
    subtitle: 'Chapitre 1 — Brèche du Mur Maria',
    description:
      'Maîtrisez l’Équipement Tridimensionnel sur les toits de Shiganshina et repoussez l’invasion.',
    biome: 'shiganshina',
    phases: [
      {
        id: 'shiganshina_streets',
        biome: 'shiganshina',
        width,
        height,
        spawn: { x: 240, y: 610 },
        groundY,
        solids: buildShiganshinaSolids(width, groundY),
        supplyStations: [
          { id: 1, x: 515, y: 566, cooldown: 0, maxCooldown: 18, grantsSpears: false },
          { id: 2, x: 1432, y: 596, cooldown: 0, maxCooldown: 18, grantsSpears: false },
          { id: 3, x: 2162, y: 556, cooldown: 0, maxCooldown: 18, grantsSpears: false },
          { id: 4, x: 2910, y: 616, cooldown: 0, maxCooldown: 18, grantsSpears: false },
        ],
        waves: [
          {
            waveNumber: 1,
            title: 'Avant-garde de la Brèche',
            spawns: [
              { kind: 'normal_7m', x: 640, delay: 0 },
              { kind: 'normal_7m', x: 1060, delay: 1.0 },
              { kind: 'normal_14m', x: 1520, delay: 1.8 },
            ],
          },
          {
            waveNumber: 2,
            title: 'Invasion du District',
            spawns: [
              { kind: 'normal_7m', x: 580, delay: 0 },
              { kind: 'normal_14m', x: 1180, delay: 0.8 },
              { kind: 'abnormal', x: 1860, delay: 1.5 },
              { kind: 'normal_7m', x: 2380, delay: 2.1 },
              { kind: 'normal_14m', x: 2880, delay: 2.8 },
            ],
          },
          {
            waveNumber: 3,
            title: 'Assaut des Déviants',
            spawns: [
              { kind: 'abnormal', x: 740, delay: 0 },
              { kind: 'crawler', x: 1320, delay: 0.7 },
              { kind: 'normal_14m', x: 1940, delay: 1.4 },
              { kind: 'abnormal', x: 2540, delay: 2.0 },
              { kind: 'crawler', x: 3020, delay: 2.6 },
            ],
          },
        ],
        bossKind: 'deviant_alpha',
        bossDialogue: [
          {
            speaker: 'Major Erwin',
            portrait: 'erwin',
            text: 'Attention ! Un Déviant colossal vient de franchir la place centrale ! Visez sa nuque en pleine accélération !',
          },
          {
            speaker: 'Caporal-Chef Livaï',
            portrait: 'levi',
            text: 'Un seul instant d’hésitation et il vous écrase. Prenez de la hauteur sur le beffroi et découpez-le proprement.',
          },
        ],
      },
    ],
    introDialogues: [
      {
        speaker: 'Major Erwin',
        portrait: 'erwin',
        text: 'Soldats du Bataillon d’Exploration ! La porte de Shiganshina est tombée. Tenez les toits et nettoyez le secteur !',
      },
      {
        speaker: 'Caporal-Chef Livaï',
        portrait: 'levi',
        text: 'Vérifiez la pression de vos bonbonnes et économisez vos lames. Seule une entaille nette dans la nuque achève un Titan.',
      },
      {
        speaker: 'Mikasa Ackerman',
        portrait: 'mikasa',
        text: 'Je couvre le flanc ouest. Eren, reste en mouvement et utilise les façades pour prendre de l’élan.',
      },
      {
        speaker: 'Eren Jäger',
        portrait: 'eren',
        text: 'Compris ! On ne leur laissera pas un pouce de terrain ! En avant !',
      },
    ],
    outroDialogues: [
      {
        speaker: 'Eren Jäger',
        portrait: 'eren',
        text: 'Le Déviant Alpha est à terre ! La voie vers la porte intérieure est dégagée !',
      },
      {
        speaker: 'Mikasa Ackerman',
        portrait: 'mikasa',
        text: 'Beau travail. Mais ce n’était que l’avant-garde... la 57e Expédition nous attend hors des murs.',
      },
      {
        speaker: 'Major Erwin',
        portrait: 'erwin',
        text: 'Regroupement général ! En route vers la Forêt des Arbres Géants !',
      },
    ],
    tutorialSteps: [
      {
        id: 'move',
        triggerX: 0,
        textAzerty: 'TOITS & MOUVEMENT : [Z Q S D] ou Flèches — [ESPACE] Sauter (Évitez la rue mortelle !)',
        textQwerty: 'TOITS & MOUVEMENT : [W A S D] ou Flèches — [ESPACE] Sauter (Évitez la rue mortelle !)',
        completed: false,
      },
      {
        id: 'grapple',
        triggerX: 260,
        textAzerty: 'GRAPPIN ODM : Maintenez [CLIC GAUCHE] sur toits et façades pour traverser les airs',
        textQwerty: 'GRAPPIN ODM : Maintenez [CLIC GAUCHE] sur toits et façades pour traverser les airs',
        completed: false,
      },
      {
        id: 'boost_nape',
        triggerX: 420,
        textAzerty: 'DASH-COUPE AÉRIEN : [ESPACE] en vol pour booster, [CLIC DROIT / E] sur la NUQUE rouge !',
        textQwerty: 'DASH-COUPE AÉRIEN : [ESPACE] en vol pour booster, [CLIC DROIT / E] sur la NUQUE rouge !',
        completed: false,
      },
      {
        id: 'focus_reload',
        triggerX: 600,
        textAzerty: 'SURVIE : [MAJ] Focus ralenti — [R] Recharger — En bas les Titans vous dévorent !',
        textQwerty: 'SURVIE : [MAJ] Focus ralenti — [R] Recharger — En bas les Titans vous dévorent !',
        completed: false,
      },
    ],
  };
}

function buildChapter2(): ChapterConfig {
  const width = 4200;
  const height = 1260;
  const groundY = 1190;

  return {
    id: 2,
    title: 'La Forêt des Arbres Géants',
    subtitle: 'Chapitre 2 — 57e Expédition Extra-Muros',
    description:
      'Voltigez entre les arbres séculaires pour piéger le Titan Féminin.',
    biome: 'forest',
    phases: [
      {
        id: 'giant_trees_forest',
        biome: 'forest',
        width,
        height,
        spawn: { x: 260, y: 580 },
        groundY,
        solids: buildForestSolids(width, groundY),
        supplyStations: [
          { id: 1, x: 660, y: 640, cooldown: 0, maxCooldown: 18, grantsSpears: false },
          { id: 2, x: 1455, y: 610, cooldown: 0, maxCooldown: 18, grantsSpears: false },
          { id: 3, x: 2255, y: 620, cooldown: 0, maxCooldown: 18, grantsSpears: false },
          { id: 4, x: 3470, y: 575, cooldown: 0, maxCooldown: 18, grantsSpears: false },
        ],
        waves: [
          {
            waveNumber: 1,
            title: 'Meute de la Canopée',
            spawns: [
              { kind: 'crawler', x: 740, delay: 0 },
              { kind: 'abnormal', x: 1280, delay: 0.7 },
              { kind: 'crawler', x: 1980, delay: 1.4 },
              { kind: 'abnormal', x: 2680, delay: 2.0 },
              { kind: 'crawler', x: 3340, delay: 2.6 },
            ],
          },
          {
            waveNumber: 2,
            title: 'Embuscade Sous les Branches',
            spawns: [
              { kind: 'abnormal', x: 680, delay: 0 },
              { kind: 'normal_14m', x: 1240, delay: 0.6 },
              { kind: 'crawler', x: 1820, delay: 1.2 },
              { kind: 'abnormal', x: 2420, delay: 1.8 },
              { kind: 'normal_14m', x: 3060, delay: 2.4 },
              { kind: 'crawler', x: 3620, delay: 2.9 },
            ],
          },
        ],
        bossKind: 'female_titan',
        bossDialogue: [
          {
            speaker: 'Annie Leonhart',
            portrait: 'annie',
            text: '...Vous auriez dû faire demi-tour tant que la formation tenait encore.',
          },
          {
            speaker: 'Caporal-Chef Livaï',
            portrait: 'levi',
            text: 'Elle durcit sa nuque avec du cristal ! Aveuglez ses yeux ou tranchez ses tendons pour briser sa garde !',
          },
        ],
      },
    ],
    introDialogues: [
      {
        speaker: 'Major Erwin',
        portrait: 'erwin',
        text: 'Bataillon, pénétrez dans la Forêt des Arbres Géants ! Utilisez les troncs colossaux pour prendre l’avantage en altitude.',
      },
      {
        speaker: 'Mikasa Ackerman',
        portrait: 'mikasa',
        text: 'Attention aux Quadrupèdes qui foncent au ras du sol et aux Déviants capables de bondir jusqu’aux branches.',
      },
      {
        speaker: 'Caporal-Chef Livaï',
        portrait: 'levi',
        text: 'Notre vraie proie rôde dans la brume. Restez sur vos gardes et préparez vos lames.',
      },
    ],
    outroDialogues: [
      {
        speaker: 'Caporal-Chef Livaï',
        portrait: 'levi',
        text: 'La garde cristalline a cédé. Le Titan Féminin est neutralisé.',
      },
      {
        speaker: 'Major Erwin',
        portrait: 'erwin',
        text: 'Le mystère s’éclaircit, mais les véritables traîtres nous attendent sur le Mur Maria ! Préparez les Lances Foudroyantes !',
      },
    ],
    tutorialSteps: [],
  };
}

function buildChapter3(): ChapterConfig {
  const plazaWidth = 3200;
  const plazaHeight = 960;
  const plazaGroundY = 890;

  const rampartWidth = 1900;
  const rampartHeight = 1100;
  const rampartGroundY = 1030;

  return {
    id: 3,
    title: 'Assaut sur le Mur Maria',
    subtitle: 'Chapitre 3 — Double Affrontement',
    description:
      'Terrassez le Titan Cuirassé puis affrontez le Titan Colossal au sommet du Mur Maria.',
    biome: 'wall_maria',
    phases: [
      {
        id: 'wall_maria_plaza',
        biome: 'wall_maria',
        width: plazaWidth,
        height: plazaHeight,
        spawn: { x: 240, y: 600 },
        groundY: plazaGroundY,
        grantsThunderSpears: true,
        solids: buildWallMariaPlazaSolids(plazaWidth, plazaGroundY),
        supplyStations: [
          { id: 1, x: 560, y: 646, cooldown: 0, maxCooldown: 15, grantsSpears: true },
          { id: 2, x: 1165, y: 666, cooldown: 0, maxCooldown: 15, grantsSpears: true },
          { id: 3, x: 1865, y: 616, cooldown: 0, maxCooldown: 15, grantsSpears: true },
          { id: 4, x: 2620, y: 656, cooldown: 0, maxCooldown: 15, grantsSpears: true },
        ],
        waves: [
          {
            waveNumber: 1,
            title: 'Avant-garde du Mur',
            grantsSpears: true,
            spawns: [
              { kind: 'abnormal', x: 760, delay: 0 },
              { kind: 'crawler', x: 1280, delay: 0.7 },
              { kind: 'normal_14m', x: 1880, delay: 1.3 },
              { kind: 'abnormal', x: 2420, delay: 1.9 },
              { kind: 'crawler', x: 2780, delay: 2.4 },
            ],
          },
        ],
        bossKind: 'armored_titan',
        bossDialogue: [
          {
            speaker: 'Reiner Braun',
            portrait: 'reiner',
            text: 'Vous ne passerez pas cette place, même avec vos nouvelles lances !',
          },
          {
            speaker: 'Eren Jäger',
            portrait: 'eren',
            text: 'Reiner ! Cette fois, je vais briser ton armure de mes propres mains !',
          },
          {
            speaker: 'Caporal-Chef Livaï',
            portrait: 'levi',
            text: 'Tirez les Lances Foudroyantes avec [F] pour faire sauter son blindage, ou frappez à vitesse maximale !',
          },
        ],
      },
      {
        id: 'wall_maria_rampart',
        biome: 'wall_maria',
        width: rampartWidth,
        height: rampartHeight,
        spawn: { x: 340, y: 510 },
        groundY: rampartGroundY,
        grantsThunderSpears: true,
        solids: buildWallMariaRampartSolids(rampartWidth, rampartGroundY),
        supplyStations: [
          { id: 1, x: 200, y: 560, cooldown: 0, maxCooldown: 14, grantsSpears: true },
          { id: 2, x: 950, y: 740, cooldown: 0, maxCooldown: 14, grantsSpears: true },
          { id: 3, x: 1690, y: 560, cooldown: 0, maxCooldown: 14, grantsSpears: true },
        ],
        waves: [],
        bossKind: 'colossal_titan',
        bossDialogue: [
          {
            speaker: 'Bertholdt Hoover',
            portrait: 'bertholdt',
            text: 'Il faut que cela se termine ici... Personne ne survivra à ma vapeur brûlante !',
          },
          {
            speaker: 'Mikasa Ackerman',
            portrait: 'mikasa',
            text: 'Planquez-vous derrière les créneaux de pierre quand il libère sa vapeur ! Utilisez les tours pour viser sa nuque !',
          },
          {
            speaker: 'Caporal-Chef Livaï',
            portrait: 'levi',
            text: 'C’est l’heure du coup final. Donnez tout ce que vous avez pour l’humanité !',
          },
        ],
      },
    ],
    introDialogues: [
      {
        speaker: 'Major Erwin',
        portrait: 'erwin',
        text: 'Voici la reconquête du Mur Maria ! Équipez vos Lances Foudroyantes [F] pour percer l’armure de Reiner !',
      },
      {
        speaker: 'Eren Jäger',
        portrait: 'eren',
        text: 'Reiner et Bertholdt nous attendent au bout des ruines. Offrons nos cœurs au Bataillon !',
      },
    ],
    outroDialogues: [
      {
        speaker: 'Eren Jäger',
        portrait: 'eren',
        text: 'Le Titan Colossal s’effondre... Shiganshina et le Mur Maria sont de nouveau à nous !',
      },
      {
        speaker: 'Mikasa Ackerman',
        portrait: 'mikasa',
        text: 'Nous avons survécu à l’enfer. Regarde le ciel, Eren... le monde au-delà des murs nous attend.',
      },
      {
        speaker: 'Major Erwin',
        portrait: 'erwin',
        text: 'Gloire aux soldats tombés au combat ! Aujourd’hui, l’humanité reprend sa liberté !',
      },
    ],
    tutorialSteps: [],
  };
}

function buildSurvival(): ChapterConfig {
  const width = 3400;
  const height = 960;
  const groundY = 890;

  return {
    id: 'survival',
    title: 'Mode Survie — Shiganshina',
    subtitle: 'Défense Infinie du District',
    description:
      'Survivez vague après vague et terrassez les Boss qui surgissent toutes les 3 vagues.',
    biome: 'shiganshina',
    phases: [
      {
        id: 'survival_arena',
        biome: 'shiganshina',
        width,
        height,
        spawn: { x: 240, y: 610 },
        groundY,
        solids: buildShiganshinaSolids(width, groundY),
        supplyStations: [
          { id: 1, x: 515, y: 566, cooldown: 0, maxCooldown: 16, grantsSpears: false },
          { id: 2, x: 1432, y: 596, cooldown: 0, maxCooldown: 16, grantsSpears: false },
          { id: 3, x: 2162, y: 556, cooldown: 0, maxCooldown: 16, grantsSpears: false },
          { id: 4, x: 2910, y: 616, cooldown: 0, maxCooldown: 16, grantsSpears: false },
        ],
        waves: [generateSurvivalWave(1, width, groundY)],
      },
    ],
    introDialogues: [],
    outroDialogues: [],
    tutorialSteps: [],
  };
}

/**
 * Returns a fresh clone of the requested chapter configuration so mutable run state resets cleanly.
 */
export function getChapterConfig(id: ChapterId): ChapterConfig {
  switch (id) {
    case 1:
      return buildChapter1();
    case 2:
      return buildChapter2();
    case 3:
      return buildChapter3();
    case 'survival':
      return buildSurvival();
  }
}

/**
 * Generates an escalating Survival wave, spawning a rotating Boss every 3rd wave.
 */
export function generateSurvivalWave(
  waveNumber: number,
  width: number,
  _groundY: number
): WaveConfig {
  const safeWave = Math.max(1, Math.floor(waveNumber));
  const minX = 320;
  const maxX = Math.max(620, width - 300);
  const span = maxX - minX;

  const totalNormal = Math.min(11, 2 + safeWave);
  const spawns: WaveSpawnEntry[] = [];
  const pool: TitanKind[] =
    safeWave === 1
      ? ['normal_7m', 'normal_7m', 'abnormal']
      : safeWave === 2
        ? ['normal_7m', 'normal_14m', 'abnormal', 'crawler']
        : ['normal_7m', 'normal_14m', 'abnormal', 'crawler', 'abnormal'];

  for (let i = 0; i < totalNormal; i++) {
    const ratio = (i + 0.5) / totalNormal;
    const x = Math.round(minX + span * ratio);
    const kind = pool[(i + safeWave) % pool.length];
    spawns.push({
      kind,
      x,
      delay: Number((i * 0.75).toFixed(2)),
    });
  }

  const isBossWave = safeWave % 3 === 0;
  if (isBossWave) {
    const bossCycle: TitanKind[] = [
      'deviant_alpha',
      'female_titan',
      'armored_titan',
    ];
    const bossKind = bossCycle[(Math.floor(safeWave / 3) - 1) % bossCycle.length];
    spawns.push({
      kind: bossKind,
      x: Math.round(width * 0.62),
      delay: 1.5,
    });
  }

  return {
    waveNumber: safeWave,
    title: isBossWave
      ? `Vague ${safeWave} — Alerte Boss !`
      : `Vague ${safeWave}`,
    spawns,
    grantsSpears: safeWave >= 3,
  };
}
