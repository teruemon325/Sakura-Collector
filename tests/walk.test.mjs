// お花見さんぽ（試作）: the course must be fair before anyone is asked to walk it.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false, optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, watch: null },
});
after(() => vite.close());
const { BIG_TOTAL, COURSE, PETAL_TOTAL, newWalk, stepWalk, windAt } = await vite.ssrLoadModule('/src/walk/world.ts');

const copy = (walk) => ({ ...walk, held: { ...walk.held }, got: [...walk.got], acorns: walk.acorns.map((a) => ({ ...a })), hillClock: [...walk.hillClock], events: [] });
const moves = [
  { right: true }, { right: true, jump: true }, {}, { left: true },
];

/** Searches for a way to the goal without a single stumble, keeping the walks that got furthest. */
function findWay(allowed = () => true) {
  let front = [newWalk()];
  for (let round = 0; round < 700 && front.length; round++) {
    const next = new Map();
    for (const walk of front) {
      for (const move of moves) {
        const trial = copy(walk);
        for (let t = 0; t < 10 && !trial.hurt && !trial.done; t++) stepWalk(trial, { ...move, jump: move.jump && t < 5 });
        if (trial.done) return trial;
        if (trial.hurt || !allowed(trial)) continue;
        next.set([trial.x / 9, trial.y / 12, trial.vy / 3].map(Math.round).join() + trial.jumps, trial);
      }
    }
    front = [...next.values()].sort((a, b) => b.x - a.x).slice(0, 60);
  }
  return null;
}

test('the walk can be finished without a stumble, a dash or a hurry', () => {
  const walk = findWay();
  assert.ok(walk);
  assert.equal(walk.stumbles, 0);
  assert.ok(walk.steps / 60 > 45 && walk.steps / 60 < 75, `${walk.steps / 60}s`);
});

test('the walk can be finished with single jumps only', () => {
  assert.ok(findWay((walk) => walk.jumps > 0));
});

test('every petal can be reached', () => {
  const missed = COURSE.petals.filter((petal, i) => {
    const stands = [{ x: petal.x - 400, y: 0, w: 800 }, ...COURSE.stands]
      .flatMap((b) => Array.from({ length: Math.ceil(b.w / 20) + 1 }, (_, n) => ({ x: Math.min(b.x + b.w, b.x + n * 20), y: b.y })))
      .filter((s) => Math.abs(s.x - petal.x) < 320 && s.y > petal.y)
      .filter((s) => s.y < 0 || !COURSE.puddles.some((p) => s.x > p.x && s.x < p.x + p.w));
    return !stands.some((stand) => [0, 1, -1].some((way) => [99, 15, 25, 35].some((second) => {
      const walk = { ...newWalk(), ...stand };
      for (let t = 0; t < 70 && !walk.hurt; t++) {
        stepWalk(walk, { left: way < 0, right: way > 0, jump: t < 3 || (t > second && t < second + 3) });
        if (walk.got[i]) return true;
      }
      return false;
    })));
  });
  assert.deepEqual(missed, []);
});

test('a stumble keeps the petals and returns to the last lantern', () => {
  const walk = newWalk();
  while (!walk.hurt) stepWalk(walk, { right: true });
  const { petals } = walk;
  assert.ok(petals > 0);
  while (walk.hurt) stepWalk(walk, { right: true });
  assert.equal(walk.petals, petals);
  assert.equal(walk.x, COURSE.lanterns[0]);
  assert.equal(walk.stumbles, 1);
});

test('every lantern is a safe place to come back to', () => {
  COURSE.lanterns.forEach((x, lantern) => {
    const walk = { ...newWalk(), x, lantern };
    for (let t = 0; t < 900; t++) stepWalk(walk, {});
    assert.equal(walk.stumbles, 0, `lantern ${lantern}`);
    assert.equal(windAt(walk), 'none');
  });
});

test('the walk ends with both feet on the ground', () => {
  const walk = { ...newWalk(), x: COURSE.goal - 20, lantern: COURSE.lanterns.length - 1 };
  for (let t = 0; t < 120 && !walk.done; t++) stepWalk(walk, { right: true, jump: t < 3 });
  assert.ok(walk.done && walk.grounded);
  assert.equal(walk.y, 0);
});

test('petal totals match the course', () => {
  assert.equal(PETAL_TOTAL + BIG_TOTAL, COURSE.petals.length);
  assert.equal(BIG_TOTAL, 3);
});
