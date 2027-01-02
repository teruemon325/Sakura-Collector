import { advanceResearch, nextWish, type ResearchId } from '../game/garden';
import { count, list, record } from '../game/read';
import type { SaveData } from '../game/types';
import { type VisitorId, type VisitResult, VISITORS, welcomeVisitor } from '../game/visitors';
import { COURSES, bigTotal } from './courses';
import type { Course, Walk } from './world';

/** What a player has done on each course. Only finished courses have a `best`. */
export interface WalkRecord {
  /** Quickest walk, in steps of 1/60 s. */
  best?: number;
  /** Which big blossoms were ever found, by their order on the course. */
  bigs: number[];
}
export type WalkLog = Partial<Record<Course['id'], WalkRecord>>;

export function readWalkLog(raw: unknown): WalkLog {
  const log: WalkLog = {};
  for (const course of COURSES) {
    const entry = record(record(raw)[course.id]);
    const best = count(entry.best);
    const bigs = Array.from({ length: bigTotal(course) }, (_, i) => i).filter((i) => list(entry.bigs).includes(i));
    if (best || bigs.length) log[course.id] = { ...(best && { best }), bigs };
  }
  return log;
}

export const finished = (log: WalkLog, course: Course) => log[course.id]?.best !== undefined;
/** A course opens once the one before it has been finished. */
export const isOpen = (log: WalkLog, course: Course) => {
  const before = COURSES[COURSES.indexOf(course) - 1];
  return !before || finished(log, before) || finished(log, course);
};

/** Big blossoms found on this walk, by their order on the course. */
export const foundBigs = (walk: Walk) =>
  walk.course.petals.flatMap((petal, i) => (petal.big ? [walk.got[i]] : [])).flatMap((got, order) => (got ? [order] : []));

/** Petals and big blossoms are kept however the walk ends; `petals` are those not yet handed over. */
export function keepWalk(save: SaveData, walk: Walk, petals: number): SaveData {
  const old = save.walk[walk.course.id];
  const bigs = [...new Set([...(old?.bigs ?? []), ...foundBigs(walk)])].sort();
  return {
    ...save,
    totalPetals: save.totalPetals + petals,
    walk: old || bigs.length ? { ...save.walk, [walk.course.id]: { ...old, bigs } } : save.walk,
  };
}

export interface WalkResult {
  before: number;
  after: number;
  newBest: boolean;
  visit: VisitResult | null;
  research: { id: ResearchId; name: string } | null;
}

/** Reaching the party counts as one played round: a visitor may come, and wishes and research move on. */
export function finishWalk(current: SaveData, walk: Walk, petals: number, random = Math.random): { save: SaveData; result: WalkResult } {
  const kept = keepWalk(current, walk, petals);
  const id = walk.course.id;
  const old = current.walk[id]?.best;
  const newBest = old === undefined || walk.steps < old;
  const { log, visit } = welcomeVisitor(current.visitors, {
    mode: 'NORMAL', treeGrowth: current.garden.growth, petalsCollected: walk.petals,
    // Walks have no combo; five is what an ordinary round needs to attract anybody.
    maxCombo: 5,
  }, random);
  const { garden, finished: research } = visit ? advanceResearch(nextWish(current.garden)) : { garden: current.garden, finished: null };
  const save: SaveData = {
    ...kept,
    totalPetals: kept.totalPetals + (visit?.gift ?? 0),
    walk: { ...kept.walk, [id]: { bigs: kept.walk[id]?.bigs ?? [], best: newBest ? walk.steps : old } },
    visitors: log,
    garden,
  };
  return { save, result: { before: current.totalPetals, after: save.totalPetals, newBest, visit, research } };
}

/** Four guests for the party: friends from the visitor book, or those who come to anyone. */
export function partyGuests(save: SaveData, random = Math.random): VisitorId[] {
  const shuffle = <T,>(items: T[]) => items.map((item) => [random(), item] as const).sort((a, b) => a[0] - b[0]).map(([, item]) => item);
  const met = VISITORS.map(({ id }) => id).filter((id) => save.visitors.visits[id]);
  const common = (['CAT', 'SPARROW', 'FROG'] as VisitorId[]).filter((id) => !met.includes(id));
  return [...shuffle(met), ...common].slice(0, 4);
}
