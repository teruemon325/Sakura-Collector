import { advanceResearch, newGarden, nextWish, readGarden, ResearchId } from './garden';
import { getPlayerTitle } from './playerTitle';
import { emptyVisitorLog, readVisitorLog, VisitResult, welcomeVisitor } from './visitors';
import { GameMode, RankEntry, SaveData, SkinId, SKINS } from './types';
import { count, intact, list, record } from './read';
import { backupKey, currentUserId, saveKey, userExists } from './users';
import { readWalkLog } from '../walk/log';

const DEFAULT_SAVE: SaveData = {
  highScores: {
    NORMAL: 0,
    ENDLESS: 0,
    STORM: 0,
  },
  rankings: {
    NORMAL: [],
    ENDLESS: [],
    STORM: [],
  },
  totalPetals: 0,
  unlockedSkins: ['CLASSIC'],
  selectedSkin: 'CLASSIC',
  selectedMode: 'NORMAL',
  controlMode: 'BUTTONS',
  isMuted: false,
  vibration: true,
  visitors: emptyVisitorLog(),
  garden: newGarden(),
  walk: {},
};

/** Petals for a step up in the player title. */
export const TITLE_GIFT = 100;

const MODES: GameMode[] = ['NORMAL', 'ENDLESS', 'STORM'];

/** An entry without a score is no result; any other damaged part of it is mended. */
function readRanking(value: unknown): RankEntry[] {
  const ids = new Set<string>();
  return list(value)
    .map(record)
    .filter((entry) => count(entry.score) > 0)
    .map((entry, i) => {
      const id = typeof entry.id === 'string' && entry.id && !ids.has(entry.id) ? entry.id : `restored-${i}`;
      ids.add(id);
      return {
        id,
        score: count(entry.score),
        maxCombo: count(entry.maxCombo),
        skin: SKINS.find((skin) => skin.id === entry.skin)?.id ?? 'CLASSIC',
        date: typeof entry.date === 'string' ? entry.date.slice(0, 20) : '',
        ...(count(entry.durationSec) && { durationSec: count(entry.durationSec) }),
        ...(count(entry.waveReached) && { waveReached: count(entry.waveReached) }),
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}

function readRaw(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export const loadSaveData = (userId = currentUserId()): SaveData => parseSave(readRaw(saveKey(userId)));

// A damaged save must never keep the game from opening: keep what is sound, drop the rest.
function parseSave(raw: string | null): SaveData {
  try {
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = record(JSON.parse(raw)) as Partial<SaveData>;
    const rankings = {
      NORMAL: readRanking(parsed.rankings?.NORMAL),
      ENDLESS: readRanking(parsed.rankings?.ENDLESS),
      STORM: readRanking(parsed.rankings?.STORM),
    };
    const best = (mode: GameMode) => Math.max(count(parsed.highScores?.[mode]), rankings[mode][0]?.score ?? 0);
    const petals = count(parsed.totalPetals);
    const unlockedSkins = Array.from(new Set<SkinId>(['CLASSIC', ...SKINS.map((skin) => skin.id).filter((id) => list(parsed.unlockedSkins).includes(id))]));
    const merged: SaveData = {
      highScores: {
        NORMAL: best('NORMAL'),
        ENDLESS: best('ENDLESS'),
        STORM: best('STORM'),
      },
      rankings,
      totalPetals: petals,
      unlockedSkins,
      selectedSkin: unlockedSkins.find((id) => id === parsed.selectedSkin) ?? 'CLASSIC',
      selectedMode: MODES.find((mode) => mode === parsed.selectedMode) ?? 'NORMAL',
      controlMode: parsed.controlMode === 'SLIDE' ? 'SLIDE' : 'BUTTONS',
      isMuted: Boolean(parsed.isMuted),
      vibration: parsed.vibration !== false,
      visitors: readVisitorLog(parsed.visitors),
      garden: readGarden(parsed.garden, petals),
      walk: readWalkLog(parsed.walk),
    };
    return merged;
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

/** A first save for a new player who starts over, keeping only how the device is set up. */
export function freshSave({ isMuted, vibration, controlMode }: SaveData): SaveData {
  return { ...structuredClone(DEFAULT_SAVE), isMuted, vibration, controlMode };
}

export const hasProgress = (save: SaveData) =>
  save.totalPetals > 0 || Object.keys(save.walk).length > 0 || save.garden.growth > 0 || Object.values(save.highScores).some((score) => score > 0);

/** Progress the browser refused to store, and what was stored at that time. */
let unsaved: { userId: string | null; stored: string | null; data: SaveData } | null = null;

export const isUnsaved = () => unsaved !== null && unsaved.userId === currentUserId();

/**
 * The newest progress, including what other tabs have saved. Every change starts from here and is
 * stored in the same step, so a tab can never write back an older state it still shows.
 */
export function latestSave(): SaveData {
  const stored = readRaw(saveKey(currentUserId()));
  return unsaved && isUnsaved() && unsaved.stored === stored ? unsaved.data : parseSave(stored);
}

/** Before a damaged save is replaced, put the original aside. */
function keepDamaged(userId: string | null, stored: string | null) {
  if (!stored) return;
  let raw: unknown;
  try {
    raw = JSON.parse(stored);
  } catch { /* Not readable at all. */ }
  if (raw === undefined || !intact(raw, parseSave(stored))) localStorage.setItem(backupKey(userId), stored);
}

export function persistSaveData(data: SaveData): void {
  const userId = currentUserId();
  // Deleted from another tab: do not bring the save back.
  if (!userExists(userId)) return;
  const stored = readRaw(saveKey(userId));
  try {
    keepDamaged(userId, stored);
    localStorage.setItem(saveKey(userId), JSON.stringify(data));
    unsaved = null;
  } catch {
    // Storage is full or blocked: play on with the progress in memory and store it with the next change.
    unsaved = { userId, stored, data };
  }
}

/** Make one change to the newest progress and store it. */
export function changeSave(change: (latest: SaveData) => SaveData): SaveData {
  const next = change(latestSave());
  persistSaveData(next);
  return next;
}

/** Keep the petals of a round that ends early; its score is not ranked. */
export function bankPetals(current: SaveData, petals: number): SaveData {
  if (petals <= 0) return current;
  const totalPetals = current.totalPetals + petals;
  const next = { ...current, totalPetals };
  persistSaveData(next);
  return next;
}

export function recordGameResult(
  current: SaveData,
  params: {
    mode: GameMode;
    score: number;
    petalsCollected: number;
    maxCombo: number;
    skin: SkinId;
    durationSec: number;
    waveReached?: number;
  }
): {
  visit: VisitResult | null;
  titleGift: number;
  finished: { id: ResearchId; name: string } | null;
  nextSave: SaveData;
  isNewRecord: boolean;
  newlyUnlockedSkins: SkinId[];
  rankPosition: number | null;
} {
  const { mode, score, petalsCollected, maxCombo, skin, durationSec, waveReached } = params;
  const prevBest = current.highScores[mode] ?? 0;
  const isNewRecord = score > prevBest && score > 0;

  const nextHighScores: Record<GameMode, number> = {
    ...current.highScores,
    [mode]: Math.max(prevBest, score),
  };

  const entry: RankEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    score,
    maxCombo,
    skin,
    date: new Date().toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' }),
    durationSec,
    waveReached: mode === 'ENDLESS' ? waveReached : undefined,
  };

  const existingList = current.rankings[mode] ?? [];
  const nextList = score > 0
    ? [...existingList, entry].sort((a, b) => b.score - a.score).slice(0, 5)
    : existingList;

  const rankIndex = nextList.findIndex((r) => r.id === entry.id);
  const rankPosition = rankIndex >= 0 ? rankIndex + 1 : null;

  const bestScoreAny = Math.max(
    nextHighScores.NORMAL,
    nextHighScores.ENDLESS,
    nextHighScores.STORM,
    score
  );

  const newlyUnlockedSkins: SkinId[] = [];
  const nextUnlocked = new Set<SkinId>(current.unlockedSkins);
  for (const s of SKINS) {
    if (!nextUnlocked.has(s.id) && s.checkUnlock({ bestScoreAny })) {
      nextUnlocked.add(s.id);
      newlyUnlockedSkins.push(s.id);
    }
  }

  const { log, visit } = welcomeVisitor(current.visitors, {
    mode, petalsCollected, maxCombo, waveReached, treeGrowth: current.garden.growth,
  });
  const titleGift = TITLE_GIFT
    * (getPlayerTitle(nextHighScores).index - getPlayerTitle(current.highScores).index);

  // The same real play that brings a visitor also moves the tree's wish and the research.
  const { garden, finished } = visit ? advanceResearch(nextWish(current.garden)) : { garden: current.garden, finished: null };

  const nextSave: SaveData = {
    ...current,
    highScores: nextHighScores,
    rankings: {
      ...current.rankings,
      [mode]: nextList,
    },
    totalPetals: current.totalPetals + petalsCollected + titleGift + (visit?.gift ?? 0),
    unlockedSkins: Array.from(nextUnlocked),
    visitors: log,
    garden,
  };

  persistSaveData(nextSave);

  return {
    visit,
    titleGift,
    finished,
    nextSave,
    isNewRecord,
    newlyUnlockedSkins,
    rankPosition,
  };
}
