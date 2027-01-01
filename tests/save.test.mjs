// Saves shared by several tabs, and saves that are damaged. Each "tab" is its own copy of the game's modules.
import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const KEY = 'sakura_collector_save_v2';
const USERS = 'sakura_collector_users_v1';
const store = new Map();
let full = false;
globalThis.localStorage = {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => {
    if (full) throw new Error('full');
    store.set(key, String(value));
  },
  removeItem: (key) => store.delete(key),
  key: (i) => [...store.keys()][i] ?? null,
  get length() { return store.size; },
};

async function openTab() {
  const vite = await createServer({
    configFile: false, logLevel: 'error',
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, watch: null },
  });
  after(() => vite.close());
  const load = (name) => vite.ssrLoadModule(`/src/game/${name}.ts`);
  return { ...(await load('storage')), ...(await load('users')), ...(await load('garden')) };
}
const [a, b] = await Promise.all([openTab(), openTab()]);

const put = (data, key = KEY) => store.set(key, JSON.stringify(data));
const stored = (key = KEY) => JSON.parse(store.get(key));
const reload = (...tabs) => tabs.forEach((tab) => tab.forgetCurrentUser());
const round = { mode: 'NORMAL', score: 40, petalsCollected: 30, maxCombo: 9, skin: 'CLASSIC', durationSec: 60 };

beforeEach(() => {
  full = false;
  store.clear();
  reload(a, b);
});

for (const who of ['guest', 'registered player']) {
  test(`an older tab never winds back the progress of a ${who}`, () => {
    const key = who === 'guest' ? KEY : `${KEY}:u1`;
    if (who !== 'guest') put({ users: [{ id: 'u1', name: 'はな' }], active: 'u1' }, USERS);
    put({ totalPetals: 150, garden: { growth: 150, wish: null } }, key);
    a.loadSaveData();
    b.loadSaveData(); // both tabs are open with the same state

    a.changeSave((save) => a.applyCare(save, 'WATER'));
    const cared = a.loadSaveData();
    assert.equal(cared.totalPetals, 130);
    assert.ok(cared.garden.growth > 150);

    for (const setting of [{ selectedMode: 'ENDLESS' }, { isMuted: true }, { vibration: false }, { controlMode: 'SLIDE' }]) {
      b.changeSave((save) => ({ ...save, ...setting }));
    }
    assert.deepEqual(a.loadSaveData(), { ...cared, selectedMode: 'ENDLESS', isMuted: true, vibration: false, controlMode: 'SLIDE' });
  });
}

test('research, shopping, results and guests of two tabs add up', () => {
  put({ totalPetals: 3000, garden: { growth: 1200, wish: 'WATER' } });
  a.loadSaveData();
  b.loadSaveData();
  a.changeSave((save) => a.startResearch(save, 'JUICE')); // 400
  b.changeSave((save) => b.buyDecor(save, 'DANGO')); // 120
  a.changeSave((save) => a.buyAccessory(save, 'RIBBON')); // 200
  const { nextSave, visit, titleGift } = b.recordGameResult(b.latestSave(), round);
  const end = a.latestSave();
  assert.deepEqual(end, JSON.parse(JSON.stringify(nextSave)));
  assert.equal(end.totalPetals, 3000 - 400 - 120 - 200 + 30 + visit.gift + titleGift);
  assert.deepEqual(end.garden.decor, ['DANGO']);
  assert.deepEqual(end.garden.accessories, ['RIBBON']);
  assert.deepEqual(end.garden.products, ['JUICE']);
  assert.equal(end.rankings.NORMAL.length, 1);
  assert.equal(end.visitors.visits[visit.id], 1);
  a.recordGameResult(a.latestSave(), { ...round, score: 60 });
  assert.deepEqual(b.latestSave().rankings.NORMAL.map(({ score }) => score), [60, 40]);
});

test('petals are never spent twice from two tabs', () => {
  put({ totalPetals: 130, garden: { growth: 0 } });
  a.loadSaveData();
  b.loadSaveData();
  a.changeSave((save) => a.buyDecor(save, 'DANGO'));
  b.changeSave((save) => b.buyDecor(save, 'DANGO')); // owned by now
  b.changeSave((save) => b.applyCare(save, 'FERTILIZER')); // 40, but only 10 are left
  assert.equal(stored().totalPetals, 10);
  assert.deepEqual(stored().garden.decor, ['DANGO']);
  assert.equal(stored().garden.growth, 0);
});

test('tabs of different players never mix', () => {
  put({ totalPetals: 5 });
  const hana = a.addUser('はな', JSON.stringify({ totalPetals: 10 }), false).user;
  const sora = b.addUser('そら', JSON.stringify({ totalPetals: 20 }), false).user;
  a.bankPetals(a.latestSave(), 1);
  b.bankPetals(b.latestSave(), 2);
  a.changeSave((save) => ({ ...save, selectedMode: 'STORM' }));
  assert.equal(stored(`${KEY}:${hana.id}`).totalPetals, 11);
  assert.equal(stored(`${KEY}:${sora.id}`).totalPetals, 22);
  assert.equal(stored(`${KEY}:${sora.id}`).selectedMode, 'NORMAL');
  assert.equal(stored().totalPetals, 5);
});

test('progress moved from the guest to a player does not come back in another tab', () => {
  put({ totalPetals: 480, highScores: { NORMAL: 90 }, garden: { growth: 300 } });
  b.loadSaveData(); // still shows the guest
  const moved = a.loadSaveData(null);
  const { user } = a.addUser('はな', JSON.stringify(moved), true);
  b.changeSave((save) => ({ ...save, selectedMode: 'ENDLESS' }));
  b.bankPetals(b.latestSave(), 7); // petals of a round in progress are new ones
  assert.deepEqual(a.loadSaveData(user.id), moved);
  assert.equal(b.loadSaveData(null).totalPetals, 7);
  assert.equal(b.loadSaveData(null).garden.growth, 0);
  assert.equal(b.loadSaveData(null).highScores.NORMAL, 0);
});

test('a deleted player is not brought back by a tab that still plays as them', () => {
  const { user } = a.addUser('はな', JSON.stringify({ totalPetals: 100 }), false);
  reload(b);
  assert.equal(b.currentUserId(), user.id);
  a.deleteUser(user.id);
  b.changeSave((save) => ({ ...save, selectedMode: 'ENDLESS' }));
  b.recordGameResult(b.latestSave(), round);
  assert.equal(store.has(`${KEY}:${user.id}`), false);
  assert.deepEqual(b.listUsers(), []);
  assert.equal(b.loadSaveData(null).totalPetals, 0);
});

test('with full storage play goes on, and the next save that works keeps everything', () => {
  put({ totalPetals: 100 });
  full = true;
  a.bankPetals(a.latestSave(), 5);
  assert.equal(a.isUnsaved(), true);
  a.bankPetals(a.latestSave(), 5);
  assert.equal(a.latestSave().totalPetals, 110);
  assert.equal(stored().totalPetals, 100);
  full = false;
  a.changeSave((save) => ({ ...save, isMuted: true }));
  assert.equal(a.isUnsaved(), false);
  assert.equal(stored().totalPetals, 110);

  // Newer progress from another tab wins over what could not be stored
  full = true;
  a.bankPetals(a.latestSave(), 5);
  full = false;
  b.bankPetals(b.latestSave(), 50);
  assert.equal(a.latestSave().totalPetals, 160);
});

test('a damaged ranking loses only what cannot be mended', () => {
  const good = { id: 'n0', score: 88, maxCombo: 12, date: '1/1', skin: 'CLASSIC', durationSec: 75 };
  put({
    totalPetals: 321, highScores: { NORMAL: null, ENDLESS: 50 },
    rankings: {
      NORMAL: [
        { id: 'n1', score: 34, maxCombo: 10, date: {}, skin: 'CLASSIC' }, good,
        { id: 'n1', score: 20, maxCombo: -3, date: null, skin: { x: 1 }, durationSec: 'long', waveReached: [] },
        { id: 'bad', score: '99' }, { id: 'neg', score: -5 }, null, 'text', [],
      ],
      ENDLESS: { length: 3 }, STORM: null,
    },
  });
  const save = a.loadSaveData();
  assert.deepEqual(save.rankings.NORMAL, [
    good,
    { id: 'n1', score: 34, maxCombo: 10, date: '', skin: 'CLASSIC' },
    { id: save.rankings.NORMAL[2].id, score: 20, maxCombo: 0, date: '', skin: 'CLASSIC' },
  ]);
  assert.equal(new Set(save.rankings.NORMAL.map(({ id }) => id)).size, 3);
  assert.deepEqual([save.rankings.ENDLESS, save.rankings.STORM], [[], []]);
  assert.deepEqual(save.highScores, { NORMAL: 88, ENDLESS: 50, STORM: 0 });
  assert.equal(save.totalPetals, 321);
});

test('a damaged garden and guest book keep everything that is sound', () => {
  store.set(KEY, `{"totalPetals":700,"isMuted":true,"garden":{"growth":"big","wish":{},"softSoil":1e999,"decor":["DANGO","BRIDGE",5],
    "placed":["BRIDGE","KOINOBORI"],"accessories":{"0":"RIBBON"},"varieties":["KAWAZU"],"variety":7,"tools":{"WATER":99,"SOIL":-1},
    "research":{"id":"SHIDARE","left":-4},"products":"INK","inks":null,"dye":5},
    "visitors":{"visits":{"CAT":3,"FROG":-2,"FOX":"9"},"recent":["CAT",["CAT"],{},"constructor","CAT","FROG"],"repeats":1e999,"served":{},"treats":[]}}`);
  const { garden, visitors, totalPetals, isMuted } = a.loadSaveData();
  assert.equal(garden.growth, 3000); // a garden with the bridge stood at least in full bloom
  assert.deepEqual(garden.decor, ['DANGO', 'BRIDGE']);
  assert.deepEqual(garden.placed, ['BRIDGE']);
  assert.deepEqual(garden.varieties, ['SOMEI', 'KAWAZU']);
  assert.deepEqual(garden.tools, { WATER: 2 });
  assert.deepEqual(garden.research, { id: 'SHIDARE', left: 1 });
  assert.deepEqual([garden.softSoil, garden.wish, garden.accessories, garden.products, garden.inks], [0, null, [], [], []]);
  assert.deepEqual(visitors, { visits: { CAT: 3 }, recent: ['CAT'], repeats: 0, treats: {}, served: [] });
  assert.deepEqual([totalPetals, isMuted], [700, true]);
});

test('a damaged original is put aside before it is replaced, a sound one is not', () => {
  const aside = 'sakura_collector_damaged_v1';
  put({ totalPetals: 9, rankings: { NORMAL: [{ id: 'x', score: 3, maxCombo: 1, date: '1/1', skin: 'CLASSIC' }] } });
  a.bankPetals(a.latestSave(), 1);
  a.bankPetals(a.latestSave(), 1);
  assert.equal(store.has(aside), false);

  store.set(KEY, '{"totalPetals": 5000, "gard');
  assert.equal(a.loadSaveData().totalPetals, 0);
  assert.equal(store.get(KEY), '{"totalPetals": 5000, "gard'); // looking changes nothing
  a.bankPetals(a.latestSave(), 1);
  a.bankPetals(a.latestSave(), 1);
  assert.equal(store.get(aside), '{"totalPetals": 5000, "gard');
  assert.equal(stored().totalPetals, 2);
});

test('players are found again when their list is damaged', () => {
  put({ totalPetals: 11 }, `${KEY}:u1`);
  put({ totalPetals: 22 }, `${KEY}:u2`);
  put({ users: [{ id: 'u1', name: 'はな' }, { id: 'u2', name: {} }, null], active: 'u1' }, USERS);
  assert.deepEqual(a.listUsers(), [{ id: 'u1', name: 'はな' }, { id: 'u2', name: 'プレイヤー1' }]);
  assert.equal(a.currentUserId(), 'u1');
  store.set(USERS, '{"users":[{"id"');
  reload(a);
  assert.equal(a.currentUserId(), null);
  a.switchUser('u2');
  assert.equal(a.loadSaveData().totalPetals, 22);
  assert.equal(stored(USERS).users.length, 2); // the repaired list is stored
  a.deleteUser('u1');
  reload(a);
  assert.deepEqual(a.listUsers().map(({ id }) => id), ['u2']);
});

test('saves of earlier versions keep their progress', () => {
  // Before the garden, visitors and controls existed
  put({
    highScores: { NORMAL: 120, ENDLESS: 0, STORM: 0 }, totalPetals: 480, unlockedSkins: ['CLASSIC'], selectedSkin: 'CLASSIC', selectedMode: 'NORMAL', isMuted: true,
    rankings: { NORMAL: [{ id: '1', score: 120, maxCombo: 8, skin: 'CLASSIC', date: '12/31' }], ENDLESS: [], STORM: [] },
  });
  const save = a.loadSaveData();
  assert.equal(save.totalPetals, 480);
  assert.equal(save.garden.growth, 480);
  assert.equal(save.highScores.NORMAL, 120);
  assert.deepEqual(save.rankings.NORMAL, [{ id: '1', score: 120, maxCombo: 8, skin: 'CLASSIC', date: '12/31' }]);
  a.changeSave((latest) => latest);
  assert.deepEqual(b.loadSaveData(), save);
});
