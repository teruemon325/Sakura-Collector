import { BLOOM_THRESHOLDS, GameMode } from './types';

/** Lifetime title for skill. It comes from the three best scores, so nothing extra is saved. */
export interface PlayerTitle {
  at: number;
  name: string;
  message: string;
}

export const PLAYER_TITLES: PlayerTitle[] = [
  { at: 0, name: '花びら見習い', message: 'まずは1枚から。名人への道のはじまり！' },
  { at: 25, name: 'かけだしキャッチャー', message: 'カゴロボとの息が合ってきたね。' },
  { at: 60, name: '花びら集め上手', message: '花びらの動きが見えてきた！' },
  { at: 100, name: 'そよ風の使い手', message: '風の流れを読めるようになったね。' },
  { at: 140, name: '一人前キャッチャー', message: 'どこに出しても恥ずかしくない腕前！' },
  { at: 180, name: '桜吹雪の達人', message: '舞うように集める姿は、まさに達人。' },
  { at: 220, name: 'さくらキャッチ師範', message: 'みんながお手本にしたくなる技！' },
  { at: 255, name: 'さくらキャッチ名人', message: 'ついに名人！その名は春風にのって広がるよ。' },
  { at: 300, name: '伝説の名人', message: '3つのモードを極めた、ただひとりの伝説。' },
];

export const TITLE_MODES: GameMode[] = ['NORMAL', 'ENDLESS', 'STORM'];

/** 0 to 100 for one mode: 25 for each bloom rank, and every new best moves it. */
export function modeSkill(mode: GameMode, best: number): number {
  const steps = BLOOM_THRESHOLDS[mode];
  for (let i = 1; i < steps.length; i++) {
    if (best < steps[i]) return Math.floor((i - 1 + (best - steps[i - 1]) / (steps[i] - steps[i - 1])) * 25);
  }
  return 100;
}

export function getPlayerTitle(highScores: Record<GameMode, number>) {
  const skill = TITLE_MODES.reduce((sum, mode) => sum + modeSkill(mode, highScores[mode]), 0);
  let index = 0;
  while (index + 1 < PLAYER_TITLES.length && skill >= PLAYER_TITLES[index + 1].at) index++;
  const title = PLAYER_TITLES[index];
  const next = PLAYER_TITLES[index + 1] ?? null;
  return { skill, index, title, next, ratio: next ? (skill - title.at) / (next.at - title.at) : 1 };
}
