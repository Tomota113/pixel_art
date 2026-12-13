import type {
  ChapterProgress,
  CharacterId,
  GoreLevel,
  KeyLayout,
  Rank,
  SaveData,
} from '../types';

export const SAVE_STORAGE_KEY = 'ailes_liberte_save_v1';

const RANK_ORDER: Record<Rank, number> = {
  C: 1,
  B: 2,
  A: 3,
  S: 4,
};

function createChapterProgress(unlocked: boolean): ChapterProgress {
  return {
    unlocked,
    completed: false,
    bestRank: null,
    bestScore: 0,
    bestTimeSec: null,
  };
}

function cloneSaveData(data: SaveData): SaveData {
  return {
    chapters: {
      '1': { ...data.chapters['1'] },
      '2': { ...data.chapters['2'] },
      '3': { ...data.chapters['3'] },
    },
    survivalBestWave: data.survivalBestWave,
    survivalBestScore: data.survivalBestScore,
    keyLayout: data.keyLayout,
    goreLevel: data.goreLevel,
    volume: data.volume,
    muted: data.muted,
    selectedCharacter: data.selectedCharacter,
  };
}

function isRank(value: unknown): value is Rank {
  return value === 'S' || value === 'A' || value === 'B' || value === 'C';
}

function isCharacterId(value: unknown): value is CharacterId {
  return value === 'levi' || value === 'mikasa' || value === 'eren';
}

function isKeyLayout(value: unknown): value is KeyLayout {
  return value === 'azerty' || value === 'qwerty';
}

function isGoreLevel(value: unknown): value is GoreLevel {
  return value === 'extreme' || value === 'moderate';
}

function sanitizeChapterProgress(
  raw: unknown,
  defaultUnlocked: boolean
): ChapterProgress {
  if (!raw || typeof raw !== 'object') {
    return createChapterProgress(defaultUnlocked);
  }
  const obj = raw as Record<string, unknown>;
  const bestRank = isRank(obj.bestRank) ? obj.bestRank : null;
  const bestScore =
    typeof obj.bestScore === 'number' && Number.isFinite(obj.bestScore)
      ? Math.max(0, Math.round(obj.bestScore))
      : 0;
  const bestTimeSec =
    typeof obj.bestTimeSec === 'number' &&
    Number.isFinite(obj.bestTimeSec) &&
    obj.bestTimeSec >= 0
      ? obj.bestTimeSec
      : null;

  return {
    unlocked: defaultUnlocked ? true : Boolean(obj.unlocked),
    completed: Boolean(obj.completed),
    bestRank,
    bestScore,
    bestTimeSec,
  };
}

function getStorage(): Storage | null {
  try {
    if (typeof globalThis === 'undefined') return null;
    if (!('localStorage' in globalThis)) return null;
    const storage = globalThis.localStorage;
    if (!storage || typeof storage.getItem !== 'function') return null;
    return storage;
  } catch {
    return null;
  }
}

export function createDefaultSaveData(): SaveData {
  return {
    chapters: {
      '1': createChapterProgress(true),
      '2': createChapterProgress(false),
      '3': createChapterProgress(false),
    },
    survivalBestWave: 0,
    survivalBestScore: 0,
    keyLayout: 'azerty',
    goreLevel: 'extreme',
    volume: 0.65,
    muted: false,
    selectedCharacter: 'levi',
  };
}

export function loadSaveData(): SaveData {
  const defaults = createDefaultSaveData();
  const storage = getStorage();
  if (!storage) {
    return defaults;
  }

  try {
    const raw = storage.getItem(SAVE_STORAGE_KEY);
    if (!raw) {
      return defaults;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return defaults;
    }
    const obj = parsed as Record<string, unknown>;
    const rawChapters =
      obj.chapters && typeof obj.chapters === 'object'
        ? (obj.chapters as Record<string, unknown>)
        : {};

    const c1 = sanitizeChapterProgress(rawChapters['1'], true);
    const c2 = sanitizeChapterProgress(rawChapters['2'], false);
    const c3 = sanitizeChapterProgress(rawChapters['3'], false);
    if (c1.completed) c2.unlocked = true;
    if (c2.completed) c3.unlocked = true;

    const volume =
      typeof obj.volume === 'number' && Number.isFinite(obj.volume)
        ? Math.max(0, Math.min(1, obj.volume))
        : defaults.volume;

    return {
      chapters: {
        '1': c1,
        '2': c2,
        '3': c3,
      },
      survivalBestWave:
        typeof obj.survivalBestWave === 'number' &&
        Number.isFinite(obj.survivalBestWave)
          ? Math.max(0, Math.floor(obj.survivalBestWave))
          : 0,
      survivalBestScore:
        typeof obj.survivalBestScore === 'number' &&
        Number.isFinite(obj.survivalBestScore)
          ? Math.max(0, Math.round(obj.survivalBestScore))
          : 0,
      keyLayout: isKeyLayout(obj.keyLayout)
        ? obj.keyLayout
        : defaults.keyLayout,
      goreLevel: isGoreLevel(obj.goreLevel)
        ? obj.goreLevel
        : defaults.goreLevel,
      volume,
      muted: typeof obj.muted === 'boolean' ? obj.muted : defaults.muted,
      selectedCharacter: isCharacterId(obj.selectedCharacter)
        ? obj.selectedCharacter
        : defaults.selectedCharacter,
    };
  } catch {
    return defaults;
  }
}

export function saveGameData(data: SaveData): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or security errors
  }
}

function pickBestRank(current: Rank | null, candidate: Rank): Rank {
  if (!current) return candidate;
  return RANK_ORDER[candidate] > RANK_ORDER[current] ? candidate : current;
}

export function recordChapterClear(
  data: SaveData,
  chapterId: 1 | 2 | 3,
  rank: Rank,
  score: number,
  timeSec: number
): SaveData {
  const next = cloneSaveData(data);
  const key = String(chapterId) as '1' | '2' | '3';
  const prev = next.chapters[key];

  const cleanScore = Number.isFinite(score) ? Math.max(0, Math.round(score)) : 0;
  const cleanTime = Number.isFinite(timeSec) ? Math.max(0, timeSec) : 0;

  next.chapters[key] = {
    unlocked: true,
    completed: true,
    bestRank: pickBestRank(prev.bestRank, rank),
    bestScore: Math.max(prev.bestScore, cleanScore),
    bestTimeSec:
      prev.bestTimeSec === null
        ? cleanTime
        : Math.min(prev.bestTimeSec, cleanTime),
  };

  if (chapterId === 1) {
    next.chapters['2'].unlocked = true;
  } else if (chapterId === 2) {
    next.chapters['3'].unlocked = true;
  }

  return next;
}

export function recordSurvivalResult(
  data: SaveData,
  wave: number,
  score: number
): SaveData {
  const next = cloneSaveData(data);
  const cleanWave = Number.isFinite(wave) ? Math.max(0, Math.floor(wave)) : 0;
  const cleanScore = Number.isFinite(score) ? Math.max(0, Math.round(score)) : 0;

  next.survivalBestWave = Math.max(next.survivalBestWave, cleanWave);
  next.survivalBestScore = Math.max(next.survivalBestScore, cleanScore);
  return next;
}
