// お花見さんぽ（試作）: the rules of the walk, free of drawing and sound so tests can play it.
// Distances are pixels, one step is 1/60 s. The path starts at y = 0 and up is negative.

/** Something to stand on: jump up through it, land on top. With `dx` or `dy` it sways around its place. */
export interface Stand {
  x: number; y: number; w: number;
  kind?: 'stone' | 'boat' | 'lamp';
  dx?: number; dy?: number; period?: number;
}
export interface Petal { x: number; y: number; big?: boolean }
/** `push` is how hard a gust blows, to the left when negative. */
export interface Wind { from: number; to: number; push: number }
export interface Course {
  id: 'MORNING' | 'DUSK' | 'NIGHT';
  name: string;
  level: string;
  goal: number;
  /** Corners of the path as [x, y]; straight between them. */
  path: [number, number][];
  /** Water on the path: stepping in sends the robot back to its lantern. */
  puddles: { x: number; w: number; river?: boolean }[];
  stands: Stand[];
  lanterns: number[];
  /** Acorns roll left from `x` and stop at `to`. */
  hills: { x: number; to: number; every: number }[];
  winds: Wind[];
  petals: Petal[];
}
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

/** One round of the wind: calm, a rustle as a warning, then a gust pushing back. */
export const WIND = { calm: 130, warn: 50, blow: 85 };

/** Height of the path at `x`. */
export function floorAt({ path }: Pick<Course, 'path'>, x: number): number {
  const next = path.findIndex((corner) => corner[0] > x);
  if (next === 0) return path[0][1];
  if (next < 0) return path[path.length - 1][1];
  const [x0, y0] = path[next - 1];
  const [x1, y1] = path[next];
  return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
}

/** Where a stand is at a given step. */
export function standAt(stand: Stand, steps: number) {
  if (!stand.period) return { x: stand.x, y: stand.y };
  const sway = Math.sin((steps / stand.period) * Math.PI * 2);
  return { x: stand.x + sway * (stand.dx ?? 0), y: stand.y + sway * (stand.dy ?? 0) };
}

export interface WalkInput { left?: boolean; right?: boolean; jump?: boolean; dash?: boolean }
export type WalkEvent = 'jump' | 'double' | 'dash' | 'land' | 'petal' | 'big' | 'lantern' | 'splash' | 'bump' | 'return' | 'warn' | 'goal';

export interface Walk {
  course: Course;
  steps: number;
  x: number; y: number; vx: number; vy: number;
  facing: 1 | -1;
  grounded: boolean;
  /** Index of the stand underfoot, or -1. */
  on: number;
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

export const newWalk = (course: Course): Walk => ({
  course, steps: 0, x: course.lanterns[0], y: floorAt(course, course.lanterns[0]), vx: 0, vy: 0, facing: 1,
  grounded: true, on: -1, jumps: 2, sinceGround: 0, jumpAsked: 99, held: { jump: false, dash: false },
  dashLeft: 0, dashRest: 0, hurt: 0, stumbles: 0, lantern: 0,
  got: course.petals.map(() => false), petals: 0, bigs: 0,
  acorns: [], hillClock: course.hills.map(() => 0), windClock: 0, done: false, events: [],
});

const windHere = (walk: Walk) => walk.course.winds.find((wind) => walk.x > wind.from && walk.x < wind.to);
/** Which way the wind blows here: 1 helps along, -1 holds back. */
export const windWay = (walk: Walk) => Math.sign(windHere(walk)?.push ?? 0);
export const windAt = (walk: Walk): 'none' | 'calm' | 'warn' | 'blow' => {
  if (!windHere(walk)) return 'none';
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
  const { course } = walk;
  const x = course.lanterns[walk.lantern];
  Object.assign(walk, {
    x, y: floorAt(course, x), on: -1, vx: 0, vy: 0, facing: 1, grounded: true, jumps: 2, sinceGround: 0,
    jumpAsked: 99, dashRest: 0, acorns: [], hillClock: course.hills.map(() => 0), windClock: 0,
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

  // Whatever the robot stands on carries it along.
  const { course } = walk;
  const wasGrounded = walk.grounded;
  const ride = wasGrounded && walk.on >= 0 ? course.stands[walk.on] : null;
  const from = ride && standAt(ride, walk.steps - 1);
  const to = ride && standAt(ride, walk.steps);
  // A robot that stands still digs its heels in, so a helping wind never blows it into the water.
  const gust = wind === 'blow' ? windHere(walk)!.push : 0;
  const braced = gust > 0 && wasGrounded && walk.vx === 0;
  walk.x = Math.max(40, walk.x + walk.vx + (braced ? 0 : gust) + (from && to ? to.x - from.x : 0));

  const was = walk.y;
  const floor = floorAt(course, walk.x);
  const over = (stand: Stand, x: number) => walk.x > x - ROBOT_HALF && walk.x < x + stand.w + ROBOT_HALF;
  walk.grounded = false;
  if (wasGrounded && ride && to && over(ride, to.x)) {
    Object.assign(walk, { y: to.y, vy: 0, grounded: true });
  } else if (wasGrounded && !ride) {
    Object.assign(walk, { y: floor, vy: 0, grounded: true });
  } else {
    walk.vy += GRAVITY;
    walk.y += walk.vy;
    const landed = walk.vy < 0 ? -1 : course.stands.findIndex((stand) => {
      const now = standAt(stand, walk.steps);
      return was <= standAt(stand, walk.steps - 1).y + 0.01 && walk.y >= now.y && over(stand, now.x);
    });
    if (landed >= 0 || walk.y >= floor) {
      if (walk.vy > 3) walk.events.push('land');
      const y = landed >= 0 ? standAt(course.stands[landed], walk.steps).y : floor;
      Object.assign(walk, { y, vy: 0, grounded: true, on: landed, jumps: 2 });
    }
  }
  walk.sinceGround = walk.grounded ? 0 : walk.sinceGround + 1;

  course.hills.forEach((hill, i) => {
    if (walk.x < hill.to - 350 || walk.x > hill.x - 60) return;
    if (walk.hillClock[i]++ % hill.every === 0) walk.acorns.push({ x: hill.x, spin: 0 });
  });
  for (const acorn of walk.acorns) {
    acorn.x -= 2.6;
    acorn.spin -= 2.6 / ACORN_R;
  }
  walk.acorns = walk.acorns.filter((acorn) => course.hills.some((hill) => acorn.x <= hill.x && acorn.x > hill.to));

  course.petals.forEach((petal, i) => {
    if (walk.got[i] || Math.abs(petal.x - walk.x) > 30 || Math.abs(petal.y - (walk.y - 30)) > 38) return;
    walk.got[i] = true;
    if (petal.big) walk.bigs++;
    else walk.petals++;
    walk.events.push(petal.big ? 'big' : 'petal');
  });
  course.lanterns.forEach((x, i) => {
    if (i <= walk.lantern || walk.x < x) return;
    walk.lantern = i;
    walk.events.push('lantern');
  });

  if (walk.x >= course.goal && walk.grounded) {
    walk.done = true;
    walk.events.push('goal');
  } else if (walk.grounded && walk.on < 0 && course.puddles.some((p) => walk.x > p.x && walk.x < p.x + p.w)) {
    stumble(walk, 'splash');
  } else if (walk.acorns.some((a) => Math.abs(a.x - walk.x) < ACORN_R + ROBOT_HALF - 5 && Math.abs(walk.y - floorAt(course, a.x)) < ACORN_R * 1.5)) {
    stumble(walk, 'bump');
  }
}
