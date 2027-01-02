// Run with node --test. Vite resolves the engine's image imports without a browser.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, watch: null },
});
after(() => vite.close());
const { SakuraGameEngine } = await vite.ssrLoadModule('/src/game/engine.ts');
const { bankPetals, loadSaveData, recordGameResult } = await vite.ssrLoadModule('/src/game/storage.ts');
const { newGarden, applyCare, careOffer, nextWish, buyDecor, buyAccessory, buySkin, toggleDecor, toggleAccessory, startResearch, advanceResearch, researchPlan, graft } = await vite.ssrLoadModule('/src/game/garden.ts');
const { getTreeRings, getTreeProgress, getTreeGrowth } = await vite.ssrLoadModule('/src/game/tree.ts');
const { SKINS, getBloomRank, CANVAS_HEIGHT, GROUND_HEIGHT } = await vite.ssrLoadModule('/src/game/types.ts');

// No rendering or sound is needed for deterministic collision tests.
globalThis.Image = class {};
globalThis.window = { setTimeout() {} };

function round(mode = 'NORMAL') {
  const game = new SakuraGameEngine({ onHudUpdate() {}, onGameOver() {} });
  game.start(mode, 'CLASSIC');
  return game;
}

function catchPetals(game, count) {
  for (let i = 0; i < count; i++) game.handleCollision({ type: 'PETAL', x: 200, y: 300 });
}

test('idle catches earn base points but do not charge fever or evolve', () => {
  const game = round('ENDLESS');
  catchPetals(game, 20);
  assert.equal(game.score, 20);
  assert.equal(game.waveProgress, 0);
  assert.equal(game.feverMeter, 0);
  assert.equal(game.combo, 0);
  game.setKey('ArrowRight', true);
  game.updateSimulation(16, 1);
  catchPetals(game, 15);
  assert.equal(game.wave, 2);
  assert.equal(game.upgradeCount, 1);
});

test('combo carries half points, stacks with fever and expires after three seconds', () => {
  const game = round();
  game.setKey('ArrowLeft', true);
  game.updateSimulation(16, 1);
  catchPetals(game, 11);
  assert.equal(game.score, 12);
  catchPetals(game, 4);
  assert.ok(game.isFeverActive());
  catchPetals(game, 4);
  const before = game.score;
  catchPetals(game, 1);
  assert.equal(game.score - before, 4);
  game.updateSimulation(3001, 1);
  assert.equal(game.combo, 0);
});

test('chained catches in one jump pay more and hail interrupts the combo', () => {
  const game = round();
  game.triggerJump();
  catchPetals(game, 3); // 1, then 1+1, then 1+2
  assert.equal(game.score, 6);
  catchPetals(game, 2); // the bonus is capped at +3
  assert.equal(game.score, 14);
  game.handleCollision({ type: 'HAIL', x: 200, y: 300 });
  assert.equal(game.score, 11);
  assert.equal(game.combo, 0);
});

test('a near miss rewards movement only once per falling hailstone', () => {
  const game = round();
  game.setKey('ArrowLeft', true);
  game.updateSimulation(16, 1);
  Object.assign(game.items[0], {
    type: 'HAIL', x: game.px + game.pw / 2 + 29,
    y: CANVAS_HEIGHT - GROUND_HEIGHT - 7, vy: 3, vx: 0,
  });
  game.updateItems(1);
  game.updateItems(1);
  assert.equal(game.score, 2);
});

test('time extensions stop at 20 seconds', () => {
  const game = round('STORM');
  for (let i = 0; i < 6; i++) game.handleCollision({ type: 'CLOCK', x: 200, y: 300 });
  assert.equal(game.timeLeftSec, 80);
});

test('rank thresholds and remaining points use the selected mode', () => {
  for (const [mode, target] of [['NORMAL', 2600], ['STORM', 3600], ['ENDLESS', 4000]]) {
    assert.equal(getBloomRank(target - 1, mode).pointsToNext, 1);
    assert.equal(getBloomRank(target, mode).grade, 'S+');
  }
});

/** Jump and run the simulation until the robot is back on the ground. */
function hop(game) {
  game.triggerJump();
  do game.updateSimulation(16, 1); while (!game.isGrounded);
}

test('mashing jump keeps a combo alive but earns no combo, fever or air bonus', () => {
  const game = round();
  game.items = [];
  game.getActiveItemCount = () => 0;
  hop(game);
  game.triggerJump(); // no rest after landing
  catchPetals(game, 5);
  assert.equal(game.score, 5);
  assert.equal(game.combo, 0);
  assert.equal(game.feverMeter, 0);
  do game.updateSimulation(16, 1); while (!game.isGrounded);
  for (let i = 0; i < 12; i++) game.updateSimulation(16, 1); // a short rest
  game.triggerJump();
  catchPetals(game, 2);
  assert.equal(game.combo, 2);
  assert.equal(game.score, 8);
});

test('a clock never rewinds the time of day', () => {
  const game = round();
  game.items = [];
  game.getActiveItemCount = () => 0;
  while (game.timeLeftSec > 30) game.updateSimulation(40, 1);
  const before = game.getDayCycleProgress();
  game.handleCollision({ type: 'CLOCK', x: 200, y: 300 });
  game.updateSimulation(16, 1);
  assert.ok(game.getDayCycleProgress() >= before);
  while (game.timeLeftSec > 1) game.updateSimulation(40, 1);
  assert.ok(game.getDayCycleProgress() > 0.95);
});

test('a direction key pressed in one letter case is released in the other', () => {
  const game = round();
  game.setKey('a', true);
  game.setKey('A', false);
  assert.equal(game.keys.size, 0);
});

test('clearing an endless wave mends one heart up to the limit', () => {
  const game = round('ENDLESS');
  game.buildUpgradeChoices = () => [{ id: 'WIND_BOOTS' }];
  game.lives = 1;
  for (const expected of [2, 3, 3]) {
    game.waveProgress = game.waveGoal;
    game.checkWaveClear();
    assert.equal(game.lives, expected);
  }
});

// A save written by the previous release, without the newer fields.
const oldSave = {
  highScores: { NORMAL: 700, ENDLESS: 40, STORM: 0 },
  rankings: { NORMAL: [{ id: 'x', score: 700, maxCombo: 9, skin: 'MATCHA', date: '4/1' }], ENDLESS: [], STORM: [] },
  totalPetals: 480, unlockedSkins: ['CLASSIC', 'MATCHA'], selectedSkin: 'MATCHA',
  selectedMode: 'STORM', controlMode: 'SLIDE', isMuted: true,
};
const store = new Map();
globalThis.localStorage = {
  removeItem: (key) => store.delete(key),
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, value),
};

test('existing saves load unchanged under the same key', () => {
  store.set('sakura_collector_save_v2', JSON.stringify(oldSave));
  assert.deepEqual(loadSaveData(), { ...oldSave, vibration: true, visitors: { visits: {}, recent: [], repeats: 0, treats: {}, served: [] }, garden: newGarden(480), walk: {} });
});

test('petals of an abandoned round are kept exactly once and add no score', () => {
  store.set('sakura_collector_save_v2', JSON.stringify(oldSave));
  const game = round();
  catchPetals(game, 30);
  const banked = bankPetals(loadSaveData(), game.takeUnbankedPetals());
  assert.equal(game.takeUnbankedPetals(), 0);
  assert.equal(banked.totalPetals, 510);
  assert.deepEqual(banked.highScores, oldSave.highScores);
  assert.deepEqual(banked.unlockedSkins, oldSave.unlockedSkins); // petals buy skins now
  assert.deepEqual(loadSaveData(), banked);
  catchPetals(game, 5);
  const { nextSave } = recordGameResult(banked, {
    mode: 'NORMAL', score: 35, petalsCollected: game.takeUnbankedPetals(), maxCombo: 0, skin: 'CLASSIC', durationSec: 60,
  });
  assert.equal(nextSave.totalPetals, 515);
});

test('the tree grows at the planned totals', () => {
  const names = [0, 99, 100, 500, 1000, 3000, 5000, 10000, 99999].map((n) => getTreeProgress(n).stage.name);
  assert.deepEqual(names, ['苗木', '苗木', 'つぼみ', '三分咲き', '五分咲き', '満開', '幻想の夜桜', '伝説の黄金桜', '伝説の黄金桜']);
  assert.equal(getTreeProgress(480).remaining, 20);
  assert.equal(getTreeProgress(10000).next, null);
  assert.equal(getTreeGrowth(99, 300).newStage.name, 'つぼみ');
  assert.deepEqual(getTreeGrowth(99, 300).newGuests.map((g) => g.name), ['ちょうちょ']);
  assert.equal(getTreeGrowth(100, 120).newStage, null);
});

test('the title theme loops on the in-game scale and never leaves a long silence', async () => {
  const { titleNotesAt, TITLE_STEPS } = await vite.ssrLoadModule('/src/game/titleMusic.ts');
  assert.deepEqual(titleNotesAt(0), titleNotesAt(TITLE_STEPS));
  for (let step = 0; step < TITLE_STEPS; step++) {
    const notes = titleNotesAt(step);
    if (step % 2 === 0) assert.ok(notes.length > 0);
    for (const { frequency } of notes.filter((n) => n.bell)) {
      const pitch = Math.round(69 + 12 * Math.log2(frequency / 440)) % 12;
      assert.ok([0, 2, 4, 7, 9].includes(pitch));
    }
  }
});

test('player titles follow the best scores and reach 名人 and 伝説', async () => {
  const { getPlayerTitle, PLAYER_TITLES } = await vite.ssrLoadModule('/src/game/playerTitle.ts');
  const name = (NORMAL, ENDLESS, STORM) => getPlayerTitle({ NORMAL, ENDLESS, STORM }).title.name;
  assert.equal(name(0, 0, 0), '花びら見習い');
  assert.equal(name(150, 0, 0), 'かけだしキャッチャー');
  assert.equal(name(1300, 1500, 2000), 'さくらキャッチ師範');
  assert.equal(name(2600, 2000, 3600), 'さくらキャッチ名人');
  assert.equal(name(2599, 99999, 99999), 'さくらキャッチ名人');
  assert.equal(name(2600, 4000, 3600), '伝説の名人');
  let last = -1;
  for (let s = 0; s < 4000; s += 7) {
    const { skill } = getPlayerTitle({ NORMAL: s, ENDLESS: s, STORM: s });
    assert.ok(skill >= last);
    last = skill;
  }
  assert.ok(PLAYER_TITLES.every((t, i) => !i || t.at > PLAYER_TITLES[i - 1].at));
});

test('visitors come after real play, and every one can be met without endless luck', async () => {
  const { welcomeVisitor, emptyVisitorLog, readVisitorLog, VISITORS, friendship } = await vite.ssrLoadModule('/src/game/visitors.ts');
  const idle = { mode: 'NORMAL', treeGrowth: 99999, petalsCollected: 60, maxCombo: 0 };
  assert.equal(welcomeVisitor(emptyVisitorLog(), idle).visit, null);

  const beginner = { mode: 'NORMAL', treeGrowth: 50, petalsCollected: 50, maxCombo: 9 };
  const first = welcomeVisitor(emptyVisitorLog(), beginner, () => 0.99);
  assert.ok(first.visit.isNew);
  assert.ok(['SPARROW', 'CAT', 'FROG'].includes(first.visit.id));

  // Unluckiest rolls: a new friend at least every third round.
  let log = emptyVisitorLog();
  const expert = { mode: 'ENDLESS', waveReached: 9, treeGrowth: 20000, petalsCollected: 400, maxCombo: 90 };
  for (let i = 0; i < VISITORS.length * 3; i++) {
    log = welcomeVisitor(log, { ...expert, mode: i % 2 ? 'STORM' : 'ENDLESS' }, () => 0.999).log;
  }
  assert.equal(Object.keys(log.visits).length, VISITORS.length);
  assert.equal(new Set(log.recent).size, 3);
  assert.deepEqual([0, 1, 2, 3, 5, 6].map(friendship), [0, 1, 1, 2, 2, 3]);
  assert.deepEqual(readVisitorLog(JSON.parse(JSON.stringify(log))), log);
  assert.deepEqual(readVisitorLog({ visits: { CAT: 2, DRAGON: 5, FOX: 'x' }, recent: ['DRAGON', 'CAT'] }), { visits: { CAT: 2 }, recent: ['CAT'], repeats: 0, treats: {}, served: [] });
});

test('caring spends petals once, doubles on the wish and never shrinks the tree', () => {
  store.clear();
  const save = { ...loadSaveData(), totalPetals: 100 };
  assert.deepEqual(careOffer(save.garden, 'WATER'), { price: 10, growth: 20, wished: true, soft: false });
  const watered = applyCare(save, 'WATER');
  assert.equal(watered.totalPetals, 90);
  assert.equal(watered.garden.growth, 20);
  assert.equal(watered.garden.wish, null);
  assert.equal(careOffer(watered.garden, 'WATER').growth, 10);
  assert.equal(applyCare(save, 'PRUNE'), save); // a sapling needs no pruning
  const poor = { ...save, totalPetals: 9 };
  assert.equal(applyCare(poor, 'WATER'), poor);

  const big = { ...save, totalPetals: 1e6, garden: { ...newGarden(3500), wish: 'PRUNE' } };
  const soft = applyCare(big, 'SOIL');
  assert.equal(soft.garden.wish, 'PRUNE');
  const plain = careOffer(big.garden, 'PRUNE').growth;
  assert.equal(careOffer(soft.garden, 'PRUNE').growth, Math.round(plain * 1.5));
  let after = soft;
  for (let i = 0; i < 3; i++) after = applyCare(after, 'FERTILIZER');
  assert.equal(after.garden.softSoil, 0);

  const granted = { ...newGarden(0), wish: null };
  for (let i = 0; i < 20; i++) assert.ok(['WATER', 'FERTILIZER'].includes(nextWish(granted).wish));
  assert.equal(nextWish(big.garden).wish, 'PRUNE');
  assert.equal(getTreeRings(9999), null);
  assert.deepEqual(getTreeRings(14500), { rings: 2, remaining: 1500, ratio: 0.25 });
});

test('the shop charges once, needs the petals and the tree, and survives a reload', () => {
  store.clear();
  let save = { ...loadSaveData(), totalPetals: 700 };
  assert.equal(buyDecor(save, 'PAGODA'), save);
  save = buyDecor(save, 'DANGO');
  assert.equal(save.totalPetals, 580);
  assert.equal(buyDecor(save, 'DANGO'), save);
  save = buyAccessory(save, 'RIBBON');
  assert.equal(save.garden.wearing, 'RIBBON');
  save = buySkin(save, 'SAKURA_MOCHI');
  assert.equal(save.totalPetals, 230);
  assert.equal(save.selectedSkin, 'SAKURA_MOCHI');
  assert.equal(buySkin(save, 'SAKURA_MOCHI'), save);
  assert.equal(buySkin(save, 'GOLDEN'), save); // earned by score only
  store.set('sakura_collector_save_v2', JSON.stringify(save));
  assert.deepEqual(loadSaveData(), save);
  save = toggleAccessory(toggleDecor(save, 'DANGO'), 'RIBBON');
  assert.deepEqual([save.garden.placed, save.garden.wearing, save.garden.decor], [[], null, ['DANGO']]);
});

test('a finished round pays petals, visitor thanks and title gifts exactly once', () => {
  store.clear();
  const before = loadSaveData();
  const { nextSave, visit, titleGift } = recordGameResult(before, {
    mode: 'NORMAL', score: 200, petalsCollected: 80, maxCombo: 12, skin: 'CLASSIC', durationSec: 60,
  });
  assert.equal(visit.gift, 30);
  assert.equal(titleGift, 100);
  assert.equal(nextSave.totalPetals, 80 + 30 + 100);
  assert.equal(nextSave.garden.growth, 0);
});

test('research costs petals once, finishes by playing and unlocks for good', () => {
  store.clear();
  let save = { ...loadSaveData(), totalPetals: 5000, garden: { ...newGarden(600), wish: 'WATER' } };
  assert.equal(graft(save, 'KAWAZU'), save);
  assert.equal(startResearch(save, 'YAE'), save); // the tree is too young
  save = startResearch(save, 'KAWAZU');
  assert.equal(save.totalPetals, 4400);
  assert.equal(startResearch(save, 'FERTILIZER'), save); // one at a time
  store.set('sakura_collector_save_v2', JSON.stringify(save));
  assert.deepEqual(loadSaveData(), save);

  const play = (petalsCollected, maxCombo) => recordGameResult(save, {
    mode: 'NORMAL', score: 10, petalsCollected, maxCombo, skin: 'CLASSIC', durationSec: 60,
  });
  assert.equal(play(0, 0).nextSave.garden.research.left, 2); // an idle round does not count
  save = play(50, 9).nextSave;
  assert.equal(save.garden.research.left, 1);
  const last = play(50, 9);
  assert.deepEqual(last.finished, { id: 'KAWAZU', name: '河津桜' });
  save = graft(last.nextSave, 'KAWAZU');
  assert.equal(save.garden.variety, 'KAWAZU');
  assert.equal(save.garden.growth, 600);
  assert.equal(researchPlan(save.garden, 'KAWAZU'), null);

  const before = careOffer(save.garden, 'FERTILIZER').growth;
  const better = advanceResearch(startResearch(save, 'FERTILIZER').garden).garden;
  assert.equal(better.tools.FERTILIZER, 1);
  assert.equal(careOffer(better, 'FERTILIZER').growth, Math.round(before * 1.25));
  assert.equal(researchPlan({ ...better, tools: { FERTILIZER: 2 } }, 'FERTILIZER'), null);

  // A garden saved before the laboratory existed
  const { varieties, variety, tools, research, ...older } = newGarden(600);
  store.set('sakura_collector_save_v2', JSON.stringify({ ...save, garden: older }));
  assert.deepEqual(loadSaveData().garden, newGarden(600));
});

test('players keep separate saves, a guest can register later, and deleting removes one player only', async () => {
  const users = await vite.ssrLoadModule('/src/game/users.ts');
  const { persistSaveData, freshSave, hasProgress } = await vite.ssrLoadModule('/src/game/storage.ts');
  const KEY = 'sakura_collector_save_v2';
  store.clear();
  users.forgetCurrentUser();
  store.set(KEY, JSON.stringify(oldSave));
  const guest = loadSaveData();
  assert.equal(users.currentUserId(), null);
  assert.equal(guest.totalPetals, 480);

  // Starting over leaves the guest alone
  const hana = users.addUser(' はな ', JSON.stringify(freshSave(guest)), false).user;
  assert.equal(hana.name, 'はな');
  assert.equal(hasProgress(loadSaveData()), false);
  assert.equal(loadSaveData().isMuted, true);
  persistSaveData({ ...loadSaveData(), totalPetals: 77 });
  assert.equal(loadSaveData(null).totalPetals, 480);

  // Taking over moves the guest's progress
  const sora = users.addUser('そら', JSON.stringify(guest), true).user;
  assert.deepEqual(loadSaveData(), guest);
  assert.equal(hasProgress(loadSaveData(null)), false);
  assert.equal(loadSaveData(hana.id).totalPetals, 77);

  for (const bad of ['', '   ', 'はな', 'ゲスト', 'あ'.repeat(11)]) assert.ok(users.nameProblem(bad));
  assert.equal(users.renameUser(hana.id, 'はなこ'), null);
  assert.ok(users.renameUser(hana.id, 'そら'));

  // The last player is still active after a reload
  users.forgetCurrentUser();
  assert.equal(users.currentUserId(), sora.id);
  users.deleteUser(sora.id);
  assert.equal(users.currentUserId(), null);
  assert.equal(store.has(`${KEY}:${sora.id}`), false);
  assert.deepEqual(users.listUsers().map((u) => u.name), ['はなこ']);
  assert.equal(loadSaveData(hana.id).totalPetals, 77);

  // A tab still holding a player deleted elsewhere must not write them back
  users.switchUser(hana.id);
  const open = loadSaveData();
  store.set('sakura_collector_users_v1', JSON.stringify({ users: [], active: null }));
  store.delete(`${KEY}:${hana.id}`);
  persistSaveData(open);
  assert.equal(store.has(`${KEY}:${hana.id}`), false);

  // Full storage: nothing is lost and the guest stays
  store.clear();
  users.forgetCurrentUser();
  store.set(KEY, JSON.stringify(oldSave));
  const { setItem } = localStorage;
  localStorage.setItem = () => { throw new Error('full'); };
  assert.ok(users.addUser('みお', '{}', true).error);
  localStorage.setItem = setItem;
  assert.equal(loadSaveData().totalPetals, 480);
  for (let i = 0; i < users.MAX_USERS; i++) assert.ok(users.addUser(`人${i}`, '{}', false).user);
  assert.ok(users.addUser('もう一人', '{}', false).error);
  store.clear();
  users.forgetCurrentUser();
});

test('a visitor is asked to register once, and never when someone is registered', async () => {
  const users = await vite.ssrLoadModule('/src/game/users.ts');
  store.clear();
  users.forgetCurrentUser();
  assert.equal(users.needsWelcome(), true);
  const { user } = users.addUser('はな', '{}', false);
  assert.equal(users.needsWelcome(), false);
  users.deleteUser(user.id);
  assert.equal(users.needsWelcome(), true);
  users.finishWelcome();
  assert.equal(users.needsWelcome(), false);
  assert.equal(store.get('sakura_collector_welcome_v1'), '1');
  store.clear();
  users.forgetCurrentUser();
});

test('rare varieties, inks and juice: each step needs the one before and is paid once', async () => {
  const garden = await vite.ssrLoadModule('/src/game/garden.ts');
  const { dyeSkin, INKS } = await vite.ssrLoadModule('/src/game/products.ts');
  const { welcomeVisitor, friendPoints, friendship } = await vite.ssrLoadModule('/src/game/visitors.ts');
  store.clear();
  let save = { ...loadSaveData(), totalPetals: 50000, garden: { ...newGarden(12000), varieties: ['SOMEI', 'KAWAZU', 'SHIDARE', 'YAE'] } };
  const finish = (id) => {
    save = startResearch(save, id);
    assert.equal(save.garden.research?.id, id);
    while (save.garden.research) save = { ...save, garden: advanceResearch(save.garden).garden };
    assert.equal(save.garden.found, id);
  };

  assert.equal(startResearch(save, 'NIJI'), save); // needs every other variety
  assert.equal(garden.buyInk(save, 'SAKURA'), save); // not invented yet
  finish('GYOIKO');
  finish('JUICE');
  finish('INK');
  assert.equal(garden.buyInk(save, 'NIJI'), save); // its tree has not bloomed
  finish('NIJI');
  assert.equal(save.totalPetals, 50000 - 4000 - 800 - 8000 - 400);

  save = garden.buyInk(save, 'WAKAKUSA');
  assert.equal(garden.buyInk(save, 'WAKAKUSA'), save);
  save = garden.toggleDye(save, 'body', 'WAKAKUSA');
  assert.deepEqual(save.garden.dye, { basket: 'WAKAKUSA', body: 'WAKAKUSA' });
  const robot = garden.robotSkin(save);
  assert.equal(robot, garden.robotSkin(save));
  assert.equal(robot.id, 'CLASSIC');
  assert.notEqual(robot.colors.basketDay, SKINS[0].colors.basketDay);
  assert.equal(dyeSkin(SKINS[0], { basket: null, body: null }), SKINS[0]);
  assert.equal(new Set(INKS.map((ink) => ink.variety)).size, garden.VARIETIES.length);

  // One cup per guest and round, only for those under the tree, until they are best friends
  save = { ...save, visitors: { ...save.visitors, visits: { CAT: 2, FROG: 1 }, recent: ['CAT'] } };
  assert.equal(garden.serveJuice(save, 'FROG'), save);
  const served = garden.serveJuice(save, 'CAT');
  assert.equal(served.totalPetals, save.totalPetals - 50);
  assert.equal(friendship(friendPoints(served.visitors, 'CAT')), 2);
  assert.equal(served.visitors.visits.CAT, 2);
  assert.equal(garden.serveJuice(served, 'CAT'), served);
  store.set('sakura_collector_save_v2', JSON.stringify(served));
  assert.deepEqual(loadSaveData(), served);
  const round = { mode: 'NORMAL', treeGrowth: 0, petalsCollected: 50, maxCombo: 9 };
  const { log } = welcomeVisitor(served.visitors, round, () => 0);
  assert.deepEqual(log.served, []);
  assert.equal(log.treats.CAT, 1);

  // New clothes come in their own colours, the ink stays
  const changed = garden.wearSkin(save, 'CLASSIC');
  assert.deepEqual(changed.garden.dye, { basket: null, body: null });
  assert.deepEqual(changed.garden.inks, ['WAKAKUSA']);
});

test('a damaged save still opens, keeping what is sound', () => {
  const KEY = 'sakura_collector_save_v2';
  const fresh = (store.clear(), loadSaveData());
  for (const raw of ['{abc', 'null', '[]', '7', JSON.stringify({
    selectedSkin: 'XX', selectedMode: 'YY', controlMode: 'Q', totalPetals: '9', unlockedSkins: ['ZZ'],
    rankings: { NORMAL: [null, 5, {}] }, highScores: { NORMAL: 'a', STORM: -4 }, garden: 5, visitors: 3,
  })]) {
    store.set(KEY, raw);
    assert.deepEqual(loadSaveData(), fresh);
  }
  store.set(KEY, JSON.stringify({ ...oldSave, selectedMode: 'YY' }));
  assert.equal(loadSaveData().totalPetals, oldSave.totalPetals);
  assert.deepEqual(loadSaveData().highScores, oldSave.highScores);
  store.clear();
});

test('releases are listed newest first with real dates', async () => {
  const { RELEASES, CURRENT, releaseDay } = await vite.ssrLoadModule('/src/game/version.ts');
  const size = (version) => version.split('.').map(Number).reduce((sum, part, i) => sum + part * 1000 ** (2 - i), 0);
  assert.equal(CURRENT, RELEASES[0]);
  RELEASES.forEach(({ version, date, notes }, i) => {
    assert.match(version, /^\d+\.\d+(\.\d+)?$/);
    assert.equal(new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10), date);
    assert.ok(notes.length);
    const older = RELEASES[i + 1];
    if (older) assert.ok(size(version) > size(older.version) && date >= older.date);
  });
  assert.equal(releaseDay('2027-01-01'), '2027年1月1日');
});
