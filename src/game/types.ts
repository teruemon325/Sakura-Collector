import type { GardenState } from './garden';
import type { VisitorLog } from './visitors';
import type { WalkLog } from '../walk/log';

export type GameState = 'START' | 'COUNTDOWN' | 'PLAYING' | 'PAUSED' | 'GAMEOVER' | 'WALK';

export type GameMode = 'NORMAL' | 'ENDLESS' | 'STORM';

export type ControlMode = 'BUTTONS' | 'SLIDE';

export type ItemType = 'PETAL' | 'HEART' | 'HAIL' | 'MAGNET' | 'CLOCK' | 'SPEED';

export type SkinId = 'CLASSIC' | 'SAKURA_MOCHI' | 'MATCHA' | 'YOZAKURA' | 'GOLDEN' | 'SPIRIT';

export type EndlessWaveEvent = 'NORMAL' | 'BREEZE' | 'HAIL_TRIAL' | 'GOLDEN_SHOWER';

export type EndlessUpgradeId =
  | 'WIDE_BASKET'
  | 'SOFT_MAGNET'
  | 'SHIELD_PETAL'
  | 'DASH_BREAKER'
  | 'WIND_BOOTS'
  | 'FEVER_MASTER'
  | 'HEART_BLOOM'
  | 'GOLDEN_LUCK';

export interface EndlessUpgradeDef {
  id: EndlessUpgradeId;
  name: string;
  maxLevel: number;
  accentBg: string;
  accentText: string;
  accentBorder: string;
  getDescription: (nextLevel: number, isFullLives: boolean) => string;
}

export interface UpgradeChoice {
  id: EndlessUpgradeId;
  name: string;
  nextLevel: number;
  maxLevel: number;
  description: string;
  accentBg: string;
  accentText: string;
  accentBorder: string;
}

export interface SkinDef {
  id: SkinId;
  name: string;
  subtitle: string;
  unlockHint: string;
  /** Petals it costs in the shop; skins without a price are earned. */
  price?: number;
  checkUnlock: (stats: { bestScoreAny: number }) => boolean;
  colors: {
    bodyDay: string;
    bodyNight: string;
    armsDay: string;
    armsNight: string;
    basketDay: string;
    basketNight: string;
    basketLineDay: string;
    basketLineNight: string;
    /** Dyed with the rainbow ink. */
    rainbowBody?: boolean;
    rainbowBasket?: boolean;
    faceScreen: string;
    eyesDay: string;
    eyesNight: string;
    cheek: string;
    accent?: string;
    aura?: string;
  };
}

export interface RankEntry {
  id: string;
  score: number;
  maxCombo: number;
  skin: SkinId;
  date: string;
  durationSec?: number;
  waveReached?: number;
}

export interface SaveData {
  highScores: Record<GameMode, number>;
  rankings: Record<GameMode, RankEntry[]>;
  /** Petals in hand. Collecting adds to them, caring for the tree and shopping take from them. */
  totalPetals: number;
  unlockedSkins: SkinId[];
  selectedSkin: SkinId;
  selectedMode: GameMode;
  controlMode: ControlMode;
  isMuted: boolean;
  vibration: boolean;
  visitors: VisitorLog;
  garden: GardenState;
  walk: WalkLog;
}

export interface ActiveBuffs {
  feverUntil: number;
  magnetUntil: number;
  speedUntil: number;
}

export interface HudSnapshot {
  score: number;
  timeLeft: number;
  elapsed: number;
  lives: number;
  maxLives: number;
  combo: number;
  comboRemaining: number;
  maxCombo: number;
  feverCharge: number; // 0 to 1
  isFever: boolean;
  feverRemaining: number;
  magnetRemaining: number;
  speedRemaining: number;
  dashRemainingMs: number;
  windStrength: number; // -1 to 1
  phaseName: '朝' | '夕暮れ' | '夜桜';
  // Endless wave progression
  wave: number;
  waveProgress: number;
  waveGoal: number;
  waveEvent: EndlessWaveEvent;
  waveEventLabel: string;
  hasShield: boolean;
  upgradeCount: number;
}

export const CANVAS_WIDTH = 400;
export const CANVAS_HEIGHT = 500;
export const GROUND_HEIGHT = 42;
export const GAME_DURATION_SECONDS = 60;
export const FIRST_WAVE_GOAL = 15;
export const COMBO_WINDOW_MS = 3000;
export function comboMultiplier(combo: number) {
  return combo >= 20 ? 2 : combo >= 10 ? 1.5 : 1;
}

// Jumps taken after this much footing may earn the air-chain bonus.
export const AIMED_JUMP_REST_MS = 150;
export const MAX_AIR_BONUS = 3;
export const MAX_EXTRA_SECONDS = 20;
export const FEVER_THRESHOLD = 15;
export const FEVER_DURATION_MS = 8000;
export const MAGNET_DURATION_MS = 7000;
export const SPEED_DURATION_MS = 7000;
export const DASH_COOLDOWN_MS = 850;
export const DASH_DURATION_MS = 160;
export const ENDLESS_MAX_LIVES = 3;
export const ENDLESS_MAX_LIVES_CAP = 5;

export const WAVE_EVENT_LABELS: Record<EndlessWaveEvent, string> = {
  NORMAL: '穏やかな春',
  BREEZE: '春一番ウェーブ',
  HAIL_TRIAL: '氷雨の試練',
  GOLDEN_SHOWER: '黄金の桜吹雪',
};

export const ENDLESS_UPGRADES: EndlessUpgradeDef[] = [
  {
    id: 'WIDE_BASKET',
    name: 'おおきな竹籠',
    maxLevel: 3,
    accentBg: 'bg-amber-50',
    accentText: 'text-amber-700',
    accentBorder: 'border-amber-200',
    getDescription: (lv) => `籠のキャッチ幅が大きく広がる（現在 +${lv * 22}%）`,
  },
  {
    id: 'SOFT_MAGNET',
    name: '桜のひきよせ',
    maxLevel: 3,
    accentBg: 'bg-purple-50',
    accentText: 'text-purple-700',
    accentBorder: 'border-purple-200',
    getDescription: (lv) =>
      lv === 1
        ? '常に周囲の花びらをそっと籠へ引き寄せる'
        : `常時ひきよせの範囲と強さがさらにアップ（Lv.${lv}）`,
  },
  {
    id: 'SHIELD_PETAL',
    name: '花びらバリア',
    maxLevel: 2,
    accentBg: 'bg-pink-50',
    accentText: 'text-pink-700',
    accentBorder: 'border-pink-200',
    getDescription: () => '雹のダメージを1回だけ自動でガードするバリアを張る',
  },
  {
    id: 'DASH_BREAKER',
    name: '雹はじきダッシュ',
    maxLevel: 1,
    accentBg: 'bg-sky-50',
    accentText: 'text-sky-700',
    accentBorder: 'border-sky-200',
    getDescription: () => 'ダッシュ中に雹へ体当たりすると弾き飛ばして +3点！',
  },
  {
    id: 'WIND_BOOTS',
    name: '春風ステップ',
    maxLevel: 3,
    accentBg: 'bg-emerald-50',
    accentText: 'text-emerald-700',
    accentBorder: 'border-emerald-200',
    getDescription: (lv) => `移動スピードUP＆ダッシュの待ち時間を短縮（Lv.${lv}）`,
  },
  {
    id: 'FEVER_MASTER',
    name: '満開の極み',
    maxLevel: 3,
    accentBg: 'bg-orange-50',
    accentText: 'text-orange-700',
    accentBorder: 'border-orange-200',
    getDescription: (lv) => `フィーバーゲージが溜まりやすく、持続時間も延長（Lv.${lv}）`,
  },
  {
    id: 'HEART_BLOOM',
    name: '命のつぼみ',
    maxLevel: 2,
    accentBg: 'bg-rose-50',
    accentText: 'text-rose-700',
    accentBorder: 'border-rose-200',
    getDescription: () => 'ライフの上限が1つ増え、ハートも1つ回復する',
  },
  {
    id: 'GOLDEN_LUCK',
    name: '幸運のつぼみ',
    maxLevel: 3,
    accentBg: 'bg-yellow-50',
    accentText: 'text-yellow-700',
    accentBorder: 'border-yellow-200',
    getDescription: (lv) => `レアハートや特殊アイテムの出現率がアップ（Lv.${lv}）`,
  },
];

export const MODE_META: Record<
  GameMode,
  {
    label: string;
    shortLabel: string;
    summary: string;
    ruleBadge: string;
  }
> = {
  NORMAL: {
    label: 'ノーマル',
    shortLabel: '60秒',
    summary: '朝・夕・夜の60秒間で、桜の花びらをたっぷり集める王道モード。',
    ruleBadge: '60秒タイムアタック',
  },
  ENDLESS: {
    label: 'エンドレス',
    shortLabel: '進化',
    summary: '動きながらキャッチして進化！ウェーブ突破でパワーアップし、ハートも1つ回復。',
    ruleBadge: 'ウェーブ進化・ライフ制',
  },
  STORM: {
    label: '桜嵐モード',
    shortLabel: '激ムズ',
    summary: '強い春風と速い雹が吹き荒れる60秒。花びらもレアアイテムも大量出現！',
    ruleBadge: '高難度・高得点',
  },
};

export const SKINS: SkinDef[] = [
  {
    id: 'CLASSIC',
    name: 'クラシック',
    subtitle: 'おなじみのカゴロボ',
    unlockHint: '初期から使えます',
    checkUnlock: () => true,
    colors: {
      bodyDay: '#fff7f7',
      bodyNight: '#ccc9f0',
      armsDay: '#abb5ec',
      armsNight: '#8a8bc9',
      basketDay: '#e99a41',
      basketNight: '#aa5627',
      basketLineDay: '#78350f',
      basketLineNight: '#451a03',
      faceScreen: '#222c60',
      eyesDay: '#22d3ee',
      eyesNight: '#67e8f9',
      cheek: '#f472b6',
    },
  },
  {
    id: 'SAKURA_MOCHI',
    name: 'さくらもち',
    subtitle: '春色ピンク＆桜の葉',
    unlockHint: 'お店で買えます',
    price: 150,
    checkUnlock: () => false,
    colors: {
      bodyDay: '#f9a8d4',
      bodyNight: '#db2777',
      armsDay: '#4ade80',
      armsNight: '#15803d',
      basketDay: '#d97706',
      basketNight: '#92400e',
      basketLineDay: '#92400e',
      basketLineNight: '#451a03',
      faceScreen: '#3b1c2a',
      eyesDay: '#fef08a',
      eyesNight: '#fef9c3',
      cheek: '#fb7185',
      accent: '#22c55e',
    },
  },
  {
    id: 'MATCHA',
    name: '抹茶わびさび',
    subtitle: '京都の茶室スタイル',
    unlockHint: 'お店で買えます',
    price: 300,
    checkUnlock: () => false,
    colors: {
      bodyDay: '#65a30d',
      bodyNight: '#3f6212',
      armsDay: '#4d7c0f',
      armsNight: '#365314',
      basketDay: '#57534e',
      basketNight: '#292524',
      basketLineDay: '#292524',
      basketLineNight: '#1c1917',
      faceScreen: '#1c1917',
      eyesDay: '#fde047',
      eyesNight: '#fef08a',
      cheek: '#fda4af',
      accent: '#eab308',
    },
  },
  {
    id: 'YOZAKURA',
    name: '夜桜ネオン',
    subtitle: '夜に映える幻想モデル',
    unlockHint: 'お店で買えます',
    price: 600,
    checkUnlock: () => false,
    colors: {
      bodyDay: '#4338ca',
      bodyNight: '#312e81',
      armsDay: '#6366f1',
      armsNight: '#4f46e5',
      basketDay: '#581c87',
      basketNight: '#3b0764',
      basketLineDay: '#a855f7',
      basketLineNight: '#c084fc',
      faceScreen: '#0f172a',
      eyesDay: '#f472b6',
      eyesNight: '#fbcfe8',
      cheek: '#e879f9',
      accent: '#f472b6',
      aura: 'rgba(244, 114, 182, 0.35)',
    },
  },
  {
    id: 'GOLDEN',
    name: '黄金の招き',
    subtitle: '祝祭のゴールドボディ',
    unlockHint: '1プレイで 150点以上',
    checkUnlock: ({ bestScoreAny }) => bestScoreAny >= 150,
    colors: {
      bodyDay: '#eab308',
      bodyNight: '#ca8a04',
      armsDay: '#f59e0b',
      armsNight: '#b45309',
      basketDay: '#dc2626',
      basketNight: '#991b1b',
      basketLineDay: '#fef08a',
      basketLineNight: '#fde047',
      faceScreen: '#292524',
      eyesDay: '#fef08a',
      eyesNight: '#ffffff',
      cheek: '#f87171',
      accent: '#fef08a',
      aura: 'rgba(250, 204, 21, 0.35)',
    },
  },
  {
    id: 'SPIRIT',
    name: '桜の精霊',
    subtitle: '伝説のパールホワイト',
    unlockHint: '1プレイで250点以上、またはお店で',
    price: 1000,
    checkUnlock: ({ bestScoreAny }) => bestScoreAny >= 250,
    colors: {
      bodyDay: '#fff1f2',
      bodyNight: '#ffe4e6',
      armsDay: '#fda4af',
      armsNight: '#fb7185',
      basketDay: '#f43f5e',
      basketNight: '#e11d48',
      basketLineDay: '#fecdd3',
      basketLineNight: '#fda4af',
      faceScreen: '#4c0519',
      eyesDay: '#fde047',
      eyesNight: '#fef08a',
      cheek: '#fb7185',
      accent: '#fda4af',
      aura: 'rgba(255, 183, 197, 0.5)',
    },
  },
];

export function getSkinById(id: SkinId): SkinDef {
  return SKINS.find((s) => s.id === id) || SKINS[0];
}

export type BloomGrade = 'C' | 'B' | 'A' | 'S' | 'S+';

export interface BloomRank {
  grade: BloomGrade;
  title: string;
  message: string;
  stampBg: string;
  stampBorder: string;
  stampText: string;
  gradeColor: string;
  nextTitle: string | null;
  pointsToNext: number;
}

const BLOOM_TIERS: Array<{
  minScore: Record<GameMode, number>;
  grade: BloomGrade;
  title: string;
  message: string;
  stampBg: string;
  stampBorder: string;
  stampText: string;
  gradeColor: string;
}> = [
  {
    minScore: { NORMAL: 0, STORM: 0, ENDLESS: 0 },
    grade: 'C',
    title: 'つぼみ見習い',
    message: 'まずは籠の上で連続キャッチを狙ってみよう！',
    stampBg: 'bg-rose-50',
    stampBorder: 'border-rose-300',
    stampText: 'text-rose-500',
    gradeColor: 'text-rose-400',
  },
  {
    minScore: { NORMAL: 150, STORM: 300, ENDLESS: 150 },
    grade: 'B',
    title: '三分咲き',
    message: 'いい調子！桜吹雪フィーバーを繋げよう！',
    stampBg: 'bg-pink-50',
    stampBorder: 'border-pink-400',
    stampText: 'text-pink-600',
    gradeColor: 'text-pink-500',
  },
  {
    minScore: { NORMAL: 500, STORM: 900, ENDLESS: 500 },
    grade: 'A',
    title: '五分咲き',
    message: '春の風を味方につけたね！満開まであと少し！',
    stampBg: 'bg-pink-50',
    stampBorder: 'border-pink-500',
    stampText: 'text-pink-700',
    gradeColor: 'text-pink-600',
  },
  {
    minScore: { NORMAL: 1300, STORM: 2000, ENDLESS: 1500 },
    grade: 'S',
    title: '満開マスター',
    message: '素晴らしい！見事な満開の桜を咲かせたよ！',
    stampBg: 'bg-rose-50',
    stampBorder: 'border-rose-600',
    stampText: 'text-rose-700',
    gradeColor: 'text-rose-600',
  },
  {
    minScore: { NORMAL: 2600, STORM: 3600, ENDLESS: 4000 },
    grade: 'S+',
    title: '伝説の夜桜',
    message: '圧巻の腕前！桜の精霊もほほえんでいるよ！',
    stampBg: 'bg-amber-50',
    stampBorder: 'border-amber-500',
    stampText: 'text-amber-700',
    gradeColor: 'text-amber-600',
  },
];

/** Lowest score of each bloom rank, C to S+. */
export const BLOOM_THRESHOLDS = Object.fromEntries(
  (['NORMAL', 'ENDLESS', 'STORM'] as const).map((mode) => [mode, BLOOM_TIERS.map((tier) => tier.minScore[mode])]),
) as Record<GameMode, number[]>;

export function getBloomRank(score: number, mode: GameMode): BloomRank {
  let idx = 0;
  for (let i = BLOOM_TIERS.length - 1; i >= 0; i--) {
    if (score >= BLOOM_TIERS[i].minScore[mode]) {
      idx = i;
      break;
    }
  }
  const tier = BLOOM_TIERS[idx];
  const next = BLOOM_TIERS[idx + 1] ?? null;
  return {
    grade: tier.grade,
    title: tier.title,
    message: tier.message,
    stampBg: tier.stampBg,
    stampBorder: tier.stampBorder,
    stampText: tier.stampText,
    gradeColor: tier.gradeColor,
    nextTitle: next ? next.title : null,
    pointsToNext: next ? Math.max(1, next.minScore[mode] - score) : 0,
  };
}
