import { advanceResearch, newGarden, nextWish, readGarden, ResearchId } from './garden';
import { getPlayerTitle } from './playerTitle';
import { emptyVisitorLog, readVisitorLog, VisitResult, welcomeVisitor } from './visitors';
import { GameMode, RankEntry, SaveData, SkinId, SKINS } from './types';
import { currentUserId, saveKey, userExists } from './users';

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
};

/** Petals for a step up in the player title. */
export const TITLE_GIFT = 100;

const MODES: GameMode[] = ['NORMAL', 'ENDLESS', 'STORM'];

// A damaged save must never keep the game from opening: keep what is sound, drop the rest.
const count = (value: unknown) => (typeof value === 'number' && value > 0 && Number.isFinite(value) ? value : 0);
const list = <T>(value: T[] | undefined): T[] => (Array.isArray(value) ? value : []);
const ranking = (value: RankEntry[] | undefined) =>
  list(value).filter((entry) => typeof entry?.score === 'number' && typeof entry.maxCombo === 'number');

export function loadSaveData(userId = currentUserId()): SaveData {
  try {
    const raw = localStorage.getItem(saveKey(userId));
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const petals = count(parsed.totalPetals);
    const unlockedSkins = Array.from(new Set<SkinId>(['CLASSIC', ...list(parsed.unlockedSkins).filter((id) => SKINS.some((s) => s.id === id))]));
    const merged: SaveData = {
      highScores: {
        NORMAL: count(parsed.highScores?.NORMAL),
        ENDLESS: count(parsed.highScores?.ENDLESS),
        STORM: count(parsed.highScores?.STORM),
      },
      rankings: {
        NORMAL: ranking(parsed.rankings?.NORMAL),
        ENDLESS: ranking(parsed.rankings?.ENDLESS),
        STORM: ranking(parsed.rankings?.STORM),
      },
      totalPetals: petals,
      unlockedSkins,
      selectedSkin: unlockedSkins.find((id) => id === parsed.selectedSkin) ?? 'CLASSIC',
      selectedMode: MODES.find((mode) => mode === parsed.selectedMode) ?? 'NORMAL',
      controlMode: parsed.controlMode === 'SLIDE' ? 'SLIDE' : 'BUTTONS',
      isMuted: Boolean(parsed.isMuted),
      vibration: parsed.vibration !== false,
      visitors: readVisitorLog(parsed.visitors),
      garden: readGarden(parsed.garden, petals),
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
  save.totalPetals > 0 || save.garden.growth > 0 || Object.values(save.highScores).some((score) => score > 0);

export function persistSaveData(data: SaveData): void {
  const userId = currentUserId();
  // Deleted from another tab: do not bring the save back.
  if (!userExists(userId)) return;
  try {
    localStorage.setItem(saveKey(userId), JSON.stringify(data));
  } catch {
    // Ignore quota or private-mode errors
  }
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
