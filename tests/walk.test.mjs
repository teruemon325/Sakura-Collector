// お花見さんぽ（試作）: the course must be fair before anyone is asked to walk it.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false, optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, watch: null },
});
after(() => vite.close());
const { floorAt, newWalk, standAt, stepWalk, windAt } = await vite.ssrLoadModule('/src/walk/world.ts');
const { COURSES, bigTotal, petalTotal } = await vite.ssrLoadModule('/src/walk/courses.ts');

const copy = (walk) => ({ ...walk, held: { ...walk.held }, got: [...walk.got], acorns: walk.acorns.map((a) => ({ ...a })), hillClock: [...walk.hillClock], events: [] });
const moves = [
  { right: true }, { right: true, jump: true }, {}, { left: true },
];

/** Searches for a way to the goal without a single stumble, keeping the walks that got furthest. */
function findWay(course, allowed = () => true) {
  let front = [newWalk(course)];
  let best = 0;
  for (let round = 0; round < 900 && front.length; round++) {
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
    front = [...next.values()].sort((a, b) => b.x - a.x).slice(0, 90);
    best = Math.max(best, front[0]?.x ?? 0);
  }
  assert.fail(`${course.id}: no way past ${Math.round(best)}`);
}

for (const course of COURSES) {
  test(`${course.id}: can be finished without a stumble or a dash`, () => {
    const walk = findWay(course);
    assert.equal(walk.stumbles, 0);
    assert.ok(walk.steps / 60 > 45 && walk.steps / 60 < 90, `${walk.steps / 60}s`);
  });

  test(`${course.id}: every petal can be reached`, () => {
    const dry = (x) => !course.puddles.some((p) => x > p.x && x < p.x + p.w);
    const missed = course.petals.filter((petal, i) => {
      const near = [];
      for (let x = petal.x - 300; x <= petal.x + 300; x += 20) {
        if (dry(x) && x > 40) near.push({ x, y: floorAt(course, x), on: -1, steps: 0 });
      }
      course.stands.forEach((stand, on) => {
        for (const part of stand.period ? [0, 0.25, 0.5, 0.75] : [0]) {
          const steps = Math.round((stand.period ?? 0) * part);
          const at = standAt(stand, steps);
          for (let dx = 0; dx <= stand.w; dx += 20) near.push({ x: at.x + dx, y: at.y, on, steps });
        }
      });
      const stands = near.filter((s) => Math.abs(s.x - petal.x) <= 300 && s.y > petal.y)
        .sort((a, b) => Math.abs(a.x - petal.x) - Math.abs(b.x - petal.x));
      return !stands.some((stand) => [0, 1, -1].some((way) => [99, 15, 25, 35].some((second) => {
        const walk = { ...newWalk(course), ...stand };
        for (let t = 0; t < 70 && !walk.hurt; t++) {
          stepWalk(walk, { left: way < 0, right: way > 0, jump: t < 3 || (t > second && t < second + 3) });
          if (walk.got[i]) return true;
        }
        return false;
      })));
    });
    assert.deepEqual(missed, []);
  });

  test(`${course.id}: every lantern is a safe place to come back to`, () => {
    course.lanterns.forEach((x, lantern) => {
      const walk = { ...newWalk(course), x, y: floorAt(course, x), lantern };
      for (let t = 0; t < 900; t++) stepWalk(walk, {});
      assert.equal(walk.stumbles, 0, `lantern ${lantern}`);
      assert.equal(windAt(walk), 'none');
    });
  });

  test(`${course.id}: ends on the ground, with three big blossoms to find`, () => {
    const walk = { ...newWalk(course), x: course.goal - 20, y: floorAt(course, course.goal), lantern: course.lanterns.length - 1 };
    for (let t = 0; t < 120 && !walk.done; t++) stepWalk(walk, { right: true, jump: t < 3 });
    assert.ok(walk.done && walk.grounded);
    assert.equal(bigTotal(course), 3);
    assert.ok(petalTotal(course) >= 150 && petalTotal(course) <= 175, `${petalTotal(course)}`);
  });
}

test('the morning walk can be finished with single jumps only', () => {
  findWay(COURSES[0], (walk) => walk.jumps > 0);
});

test('a stumble keeps the petals and returns to the last lantern', () => {
  const walk = newWalk(COURSES[0]);
  while (!walk.hurt) stepWalk(walk, { right: true });
  const { petals } = walk;
  assert.ok(petals > 0);
  while (walk.hurt) stepWalk(walk, { right: true });
  assert.equal(walk.petals, petals);
  assert.equal(walk.x, COURSES[0].lanterns[0]);
  assert.equal(walk.stumbles, 1);
});

test('a boat carries a robot that stands still', () => {
  const course = COURSES[1];
  const on = course.stands.findIndex((stand) => stand.kind === 'boat');
  const walk = { ...newWalk(course), x: course.stands[on].x + 60, y: course.stands[on].y, on };
  for (let t = 0; t < course.stands[on].period * 2; t++) stepWalk(walk, {});
  assert.equal(walk.stumbles, 0);
  assert.equal(walk.on, on);
});

test('a helping wind never pushes a robot that stands still', () => {
  const course = COURSES[1];
  const wind = course.winds.find(({ push }) => push > 0);
  const walk = { ...newWalk(course), x: wind.from + 50 };
  for (let t = 0; t < 600; t++) stepWalk(walk, {});
  assert.equal(walk.x, wind.from + 50);
});
