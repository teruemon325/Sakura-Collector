// お花見さんぽ（試作）: the rules of the walk, free of drawing and sound so tests can play it.
// Distances are pixels, one step is 1/60 s. The path is y = 0 and up is negative.

/** A flower-viewing stand: jump up through it, land on its cloth. */
export interface Stand { x: number; y: number; w: number }
export interface Petal { x: number; y: number; big?: boolean }
export interface Acorn { x: number; spin: number }

export const WALK_SPEED = 3.5;
export const DASH_SPEED = 9;
export const ROBOT_HALF = 13;
export const ACORN_R = 15;
const GRAVITY = 0.42;
const DASH_STEPS = 10;
const DASH_REST = 51;
/** A jump still counts just after leaving a stand, or when pressed just before landing. */
const GRACE = 7;
const HURT_STEPS = 50;

const line = (x: number, y: number, n: number, gap = 42): Petal[] =>
  Array.from({ length: n }, (_, i) => ({ x: x + i * gap, y }));
const arc = (x: number, w: number, top: number, n = 7, base = 35): Petal[] =>
  Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    return { x: x + t * w, y: -base - top * 4 * t * (1 - t) };
  });

export const COURSE = {
  goal: 10900,
  /** Puddles on the path: stepping in one sends the robot back to its lantern. */
  puddles: [
    { x: 950, w: 80 }, { x: 2620, w: 120 },
    { x: 5640, w: 90 }, { x: 6230, w: 110 },
    { x: 7300, w: 640 },
    { x: 9280, w: 110 }, { x: 9620, w: 150 },
  ],
  stands: [
    { x: 1180, y: -95, w: 170 },
    { x: 1700, y: -90, w: 170 }, { x: 1950, y: -180, w: 180 }, { x: 2210, y: -110, w: 170 },
    { x: 4250, y: -100, w: 190 },
    { x: 7270, y: -70, w: 130 }, { x: 7480, y: -120, w: 140 }, { x: 7710, y: -80, w: 130 },
    { x: 8500, y: -100, w: 160 }, { x: 8730, y: -195, w: 190 },
  ] as Stand[],
  lanterns: [120, 1480, 3150, 5000, 6900, 8250, 9950],
  /** Acorns roll left from `x` and stop at `to`. */
  hills: [{ x: 4850, to: 3330, every: 190 }, { x: 10780, to: 10130, every: 170 }],
  winds: [{ from: 5200, to: 6750 }],
  petals: [
    ...line(300, -35, 6), ...arc(630, 180, 80), ...arc(890, 200, 90), ...line(1200, -130, 4),
    ...line(1720, -125, 4), ...line(1975, -215, 4), ...line(2230, -145, 4), ...arc(2570, 220, 95), ...line(2880, -35, 5),
    ...line(3330, -35, 6), ...arc(3680, 180, 85), ...line(4265, -135, 5), ...line(4560, -35, 5),
    ...line(5110, -35, 5), ...arc(5585, 200, 90), ...line(5880, -35, 6), ...arc(6180, 210, 95), ...line(6520, -35, 6),
    ...line(7020, -35, 4), ...line(7300, -105, 3), ...line(7505, -155, 3), ...line(7732, -115, 3), ...line(7990, -35, 5),
    ...line(8520, -135, 4), ...line(8760, -230, 4), ...line(9020, -35, 4), ...arc(9230, 210, 95), ...arc(9580, 230, 105),
    ...line(10130, -35, 5), ...arc(10380, 180, 85), ...line(10620, -35, 5),
    { x: 2040, y: -345, big: true }, { x: 7550, y: -300, big: true }, { x: 8825, y: -370, big: true },
  ] as Petal[],
};
export const PETAL_TOTAL = COURSE.petals.filter((petal) => !petal.big).length;
export const BIG_TOTAL = COURSE.petals.length - PETAL_TOTAL;

/** One round of the wind: calm, a rustle as a warning, then a gust pushing back. */
export const WIND = { calm: 130, warn: 50, blow: 85, push: 1.9 };

export interface WalkInput { left?: boolean; right?: boolean; jump?: boolean; dash?: boolean }
export type WalkEvent = 'jump' | 'double' | 'dash' | 'land' | 'petal' | 'big' | 'lantern' | 'splash' | 'bump' | 'return' | 'warn' | 'goal';

export interface Walk {
  steps: number;
  x: number; y: number; vx: number; vy: number;
  facing: 1 | -1;
  grounded: boolean;
  jumps: number;
  sinceGround: number;
  jumpAsked: number;
  held: { jump: boolean; dash: boolean };
  dashLeft: number; dashRest: number;
  hurt: number;
  stumbles: number;
  lantern: number;
  got: boolean[];
  petals: number; bigs: number;
  acorns: Acorn[];
  hillClock: number[];
  windClock: number;
  done: boolean;
  events: WalkEvent[];
}

export const newWalk = (): Walk => ({
  steps: 0, x: COURSE.lanterns[0], y: 0, vx: 0, vy: 0, facing: 1,
  grounded: true, jumps: 2, sinceGround: 0, jumpAsked: 99, held: { jump: false, dash: false },
  dashLeft: 0, dashRest: 0, hurt: 0, stumbles: 0, lantern: 0,
  got: COURSE.petals.map(() => false), petals: 0, bigs: 0,
  acorns: [], hillClock: COURSE.hills.map(() => 0), windClock: 0, done: false, events: [],
});

export const windAt = (walk: Walk): 'none' | 'calm' | 'warn' | 'blow' => {
  if (!COURSE.winds.some((wind) => walk.x > wind.from && walk.x < wind.to)) return 'none';
  const t = walk.windClock % (WIND.calm + WIND.warn + WIND.blow);
  return t < WIND.calm ? 'calm' : t < WIND.calm + WIND.warn ? 'warn' : 'blow';
};

function stumble(walk: Walk, event: 'splash' | 'bump') {
  walk.hurt = HURT_STEPS;
  walk.stumbles++;
  walk.vx = 0;
  walk.dashLeft = 0;
  walk.events.push(event);
}

/** Back to the last lantern, keeping every petal. */
function comeBack(walk: Walk) {
  Object.assign(walk, {
    x: COURSE.lanterns[walk.lantern], y: 0, vx: 0, vy: 0, facing: 1, grounded: true, jumps: 2, sinceGround: 0,
    jumpAsked: 99, dashRest: 0, acorns: [], hillClock: COURSE.hills.map(() => 0), windClock: 0,
  });
  walk.events.push('return');
}

function jump(walk: Walk) {
  const first = walk.grounded || (walk.sinceGround <= GRACE && walk.jumps === 2);
  if (!first && walk.jumps === 2) walk.jumps = 1;
  if (walk.jumps === 0) return;
  walk.vy = first ? -10.5 : -9.4;
  walk.jumps--;
  walk.grounded = false;
  walk.jumpAsked = 99;
  walk.events.push(first ? 'jump' : 'double');
}

/** Advance by one step. What happened is left in `walk.events`. */
export function stepWalk(walk: Walk, input: WalkInput) {
  walk.events = [];
  if (walk.done) return;
  walk.steps++;
  if (walk.hurt > 0) {
    if (--walk.hurt === 0) comeBack(walk);
    return;
  }

  walk.jumpAsked = input.jump && !walk.held.jump ? 0 : walk.jumpAsked + 1;
  if (walk.dashRest > 0) walk.dashRest--;
  if (input.dash && !walk.held.dash && walk.dashRest === 0) {
    walk.dashLeft = DASH_STEPS;
    walk.dashRest = DASH_REST;
    walk.events.push('dash');
  }
  walk.held = { jump: !!input.jump, dash: !!input.dash };
  if (walk.jumpAsked <= GRACE) jump(walk);

  const turn = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (turn) walk.facing = turn as 1 | -1;
  walk.vx = walk.dashLeft > 0 ? walk.facing * DASH_SPEED : turn * WALK_SPEED;
  if (walk.dashLeft > 0) walk.dashLeft--;
  const before = windAt(walk);
  walk.windClock = before === 'none' ? 0 : walk.windClock + 1;
  const wind = windAt(walk);
  if (wind === 'warn' && before !== 'warn') walk.events.push('warn');
  walk.x = Math.max(40, walk.x + walk.vx - (wind === 'blow' ? WIND.push : 0));

  const was = walk.y;
  const wasGrounded = walk.grounded;
  walk.vy += GRAVITY;
  walk.y += walk.vy;
  walk.grounded = false;
  if (walk.vy >= 0) {
    const stand = COURSE.stands.find(
      (b) => was <= b.y + 0.01 && walk.y >= b.y && walk.x > b.x - ROBOT_HALF && walk.x < b.x + b.w + ROBOT_HALF);
    const floor = stand ? stand.y : walk.y >= 0 ? 0 : null;
    if (floor !== null) {
      if (!wasGrounded && walk.vy > 3) walk.events.push('land');
      Object.assign(walk, { y: floor, vy: 0, grounded: true, jumps: 2 });
    }
  }
  walk.sinceGround = walk.grounded ? 0 : walk.sinceGround + 1;
  if (wasGrounded && !walk.grounded && walk.vy > 0) walk.vy = GRAVITY;

  COURSE.hills.forEach((hill, i) => {
    if (walk.x < hill.to - 350 || walk.x > hill.x - 60) return;
    if (walk.hillClock[i]++ % hill.every === 0) walk.acorns.push({ x: hill.x, spin: 0 });
  });
  for (const acorn of walk.acorns) {
    acorn.x -= 2.6;
    acorn.spin -= 2.6 / ACORN_R;
  }
  walk.acorns = walk.acorns.filter((acorn) => COURSE.hills.some((hill) => acorn.x <= hill.x && acorn.x > hill.to));

  COURSE.petals.forEach((petal, i) => {
    if (walk.got[i] || Math.abs(petal.x - walk.x) > 30 || Math.abs(petal.y - (walk.y - 30)) > 38) return;
    walk.got[i] = true;
    if (petal.big) walk.bigs++;
    else walk.petals++;
    walk.events.push(petal.big ? 'big' : 'petal');
  });
  COURSE.lanterns.forEach((x, i) => {
    if (i <= walk.lantern || walk.x < x) return;
    walk.lantern = i;
    walk.events.push('lantern');
  });

  if (walk.x >= COURSE.goal && walk.grounded) {
    walk.done = true;
    walk.events.push('goal');
  } else if (walk.grounded && walk.y === 0 && COURSE.puddles.some((p) => walk.x > p.x && walk.x < p.x + p.w)) {
    stumble(walk, 'splash');
  } else if (walk.y > -ACORN_R * 1.5 && walk.acorns.some((a) => Math.abs(a.x - walk.x) < ACORN_R + ROBOT_HALF - 5)) {
    stumble(walk, 'bump');
  }
}
