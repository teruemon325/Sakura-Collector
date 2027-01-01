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
const { getBloomRank, CANVAS_HEIGHT, GROUND_HEIGHT } = await vite.ssrLoadModule('/src/game/types.ts');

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

test('air catches add a point and hail interrupts the combo', () => {
  const game = round();
  game.triggerJump();
  catchPetals(game, 3);
  assert.equal(game.score, 6);
  game.handleCollision({ type: 'HAIL', x: 200, y: 300 });
  assert.equal(game.score, 3);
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
  for (const [mode, target] of [['NORMAL', 850], ['STORM', 1700], ['ENDLESS', 300]]) {
    assert.equal(getBloomRank(target - 1, mode).pointsToNext, 1);
    assert.equal(getBloomRank(target, mode).grade, 'S+');
  }
});
