// What the walk gives the save: every petal counts once, and nothing else in it changes.
import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const store = new Map();
globalThis.localStorage = {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
  key: (i) => [...store.keys()][i] ?? null,
  get length() { return store.size; },
};
const vite = await createServer({
  configFile: false, logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, watch: null },
});
after(() => vite.close());
const { loadSaveData, persistSaveData } = await vite.ssrLoadModule('/src/game/storage.ts');
const { COURSES } = await vite.ssrLoadModule('/src/walk/courses.ts');
const { finishWalk, isOpen, keepWalk, partyGuests } = await vite.ssrLoadModule('/src/walk/log.ts');
const { newWalk } = await vite.ssrLoadModule('/src/walk/world.ts');
const KEY = 'sakura_collector_save_v2';
beforeEach(() => store.clear());

/** A walk that picked up `petals` petals and the given big blossoms. */
function walked(course, petals, bigs = [], steps = 4000) {
  const walk = { ...newWalk(course), petals, bigs: bigs.length, steps };
  const places = course.petals.flatMap((petal, i) => (petal.big ? [i] : []));
  bigs.forEach((order) => { walk.got[places[order]] = true; });
  return walk;
}

test('an older save opens with no walks and loses nothing', () => {
  store.set(KEY, JSON.stringify({ totalPetals: 777, highScores: { NORMAL: 50 }, selectedMode: 'STORM' }));
  const save = loadSaveData();
  assert.deepEqual(save.walk, {});
  assert.equal(save.totalPetals, 777);
  persistSaveData(save);
  assert.equal([...store.keys()].length, 1);
});

test('petals in hand grow by exactly what was picked up, plus a visitor gift', () => {
  const save = { ...loadSaveData(), totalPetals: 100 };
  const walk = walked(COURSES[0], 92, [1]);
  const early = keepWalk(save, walk, 60); // the page was hidden on the way
  assert.equal(early.totalPetals, 160);
  const { save: next, result } = finishWalk(early, walk, 32);
  assert.ok(result.visit);
  assert.equal(next.totalPetals, 100 + 92 + result.visit.gift);
  assert.equal(result.after, next.totalPetals);
  assert.deepEqual(next.highScores, save.highScores);
  assert.deepEqual(next.rankings, save.rankings);
  assert.equal(next.selectedMode, save.selectedMode);
});

test('a walk without real play attracts nobody', () => {
  const { save, result } = finishWalk(loadSaveData(), walked(COURSES[0], 5), 5);
  assert.equal(result.visit, null);
  assert.equal(save.totalPetals, 5);
});

test('courses open one after another, and the best walk and blossoms stay', () => {
  let save = loadSaveData();
  assert.deepEqual(COURSES.map((course) => isOpen(save.walk, course)), [true, false, false]);
  save = finishWalk(save, walked(COURSES[0], 30, [2], 4000), 30).save;
  assert.deepEqual(COURSES.map((course) => isOpen(save.walk, course)), [true, true, false]);
  const slower = finishWalk(save, walked(COURSES[0], 30, [0], 5000), 30);
  assert.equal(slower.result.newBest, false);
  persistSaveData(slower.save);
  assert.deepEqual(loadSaveData().walk, { MORNING: { best: 4000, bigs: [0, 2] } });
});

test('damaged walk records are mended', () => {
  for (const walk of [null, 5, 'x', [], { MORNING: 3, DUSK: { best: -4, bigs: [9, 'a', 1, 1] }, MOON: { best: 1 } }]) {
    store.set(KEY, JSON.stringify({ totalPetals: 9, walk }));
    const save = loadSaveData();
    assert.equal(save.totalPetals, 9);
    assert.deepEqual(save.walk, walk?.DUSK ? { DUSK: { bigs: [1] } } : {});
  }
});

test('only friends and everyday guests wait at the party', () => {
  const save = loadSaveData();
  assert.deepEqual(partyGuests(save).sort(), ['CAT', 'FROG', 'SPARROW']);
  save.visitors.visits = { OWL: 1, FOX: 2, CAT: 1, DEER: 1, RABBIT: 1 };
  const guests = partyGuests(save);
  assert.equal(new Set(guests).size, 4);
  assert.ok(guests.every((id) => save.visitors.visits[id]));
});
