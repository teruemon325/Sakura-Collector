// The cherry tree grows with every care (see garden.ts) and never shrinks.

import { drawVisitor } from './drawVisitor';
import { CARE_MS, drawCareScene, drawDecor } from './gardenArt';
import type { AccessoryId, CareId, DecorId, VarietyId } from './garden';
import type { SkinDef } from './types';
import type { VisitorId } from './visitors';

export interface TreeStage {
  at: number;
  name: string;
  message: string;
}

export const TREE_STAGES: TreeStage[] = [
  { at: 0, name: '苗木', message: '小さな苗木。お世話をすると大きく育つよ。' },
  { at: 100, name: 'つぼみ', message: '枝先に、ふっくらとつぼみがついたよ！' },
  { at: 500, name: '三分咲き', message: 'ぽつぽつと花が開きはじめたよ！' },
  { at: 1000, name: '五分咲き', message: '枝いっぱいまで、あと半分！' },
  { at: 3000, name: '満開', message: 'みごとな満開！お花見にぴったりだね。' },
  { at: 5000, name: '幻想の夜桜', message: '月明かりに、桜がやさしく光っているよ。' },
  { at: 10000, name: '伝説の黄金桜', message: '伝説の黄金桜が咲いた！ここまで育ててくれてありがとう！' },
];

/** Small visitors between the stages, so every few rounds bring something new. */
export const TREE_GUESTS = [
  { at: 50, name: '草花' },
  { at: 250, name: 'ちょうちょ' },
  { at: 750, name: '小鳥' },
  { at: 2000, name: '石灯籠' },
  { at: 4000, name: '花びらのじゅうたん' },
  { at: 7500, name: 'ほたる' },
] as const;

export function getTreeProgress(petals: number) {
  let index = 0;
  while (index + 1 < TREE_STAGES.length && petals >= TREE_STAGES[index + 1].at) index++;
  const stage = TREE_STAGES[index];
  const next = TREE_STAGES[index + 1] ?? null;
  return {
    index,
    stage,
    next,
    remaining: next ? next.at - petals : 0,
    ratio: next ? (petals - stage.at) / (next.at - stage.at) : 1,
    nextGuest: TREE_GUESTS.find((guest) => petals < guest.at) ?? null,
  };
}

/** What a care brought: the newest stage and the guests reached by it. */
export function getTreeGrowth(before: number, after: number) {
  const from = getTreeProgress(before);
  const to = getTreeProgress(after);
  return {
    newStage: to.index > from.index ? to.stage : null,
    newGuests: TREE_GUESTS.filter((guest) => before < guest.at && after >= guest.at),
  };
}

const RING_GROWTH = 2000;

/** After the last stage the trunk keeps adding rings, so there is always a next goal. */
export function getTreeRings(growth: number) {
  const extra = growth - TREE_STAGES[TREE_STAGES.length - 1].at;
  if (extra < 0) return null;
  return {
    rings: Math.floor(extra / RING_GROWTH),
    remaining: RING_GROWTH - (extra % RING_GROWTH),
    ratio: (extra % RING_GROWTH) / RING_GROWTH,
  };
}

// --- Drawing ---------------------------------------------------------------

export const TREE_WIDTH = 400;
export const TREE_HEIGHT = 380;
const GROUND = 318;
const TAU = Math.PI * 2;

type Ctx = CanvasRenderingContext2D;
interface Twig { x0: number; y0: number; x1: number; y1: number; bend: number; w0: number; w1: number; depth: number }
interface Bloom { x: number; y: number; r: number; order: number; lean: number }

function randomFrom(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

/** One fixed tree shape: everybody grows the same tree, so it never jumps around. */
const SHAPE = (() => {
  const rand = randomFrom(4127);
  const twigs: Twig[] = [];
  const blooms: Bloom[] = [];
  const grow = (x: number, y: number, angle: number, length: number, width: number, depth: number) => {
    const x1 = x + Math.cos(angle) * length;
    const y1 = y + Math.sin(angle) * length;
    twigs.push({ x0: x, y0: y, x1, y1, bend: (rand() - 0.5) * length * 0.3, w0: width, w1: width * 0.7, depth });
    if (depth >= 3) {
      for (let i = 0; i < 3; i++) {
        blooms.push({
          x: x1 + (rand() - 0.5) * 36, y: y1 + (rand() - 0.5) * 28,
          r: 15 + rand() * 9, order: rand(), lean: rand() * TAU,
        });
      }
    }
    if (depth === 6) return;
    const count = depth === 0 ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const spread = depth === 0 ? (i - 1) * 0.72 : (i ? 1 : -1) * (0.34 + rand() * 0.25);
      // Keep the crown wide and never below the horizon.
      const next = Math.max(-Math.PI + 0.1, Math.min(-0.1, angle + spread + (rand() - 0.5) * 0.16));
      grow(x1, y1, next, length * (depth === 0 ? 0.66 : 0.79 + rand() * 0.07), width * (depth === 0 ? 0.62 : 0.68), depth + 1);
    }
  };
  grow(0, 0, -Math.PI / 2 - 0.05, 78, 27, 0);
  return { twigs, blooms };
})();

/** Straight-line value between [petals, value] points. */
function along(petals: number, points: [number, number][]) {
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i];
    const [x0, y0] = points[i - 1];
    if (petals < x1) return y0 + ((petals - x0) / (x1 - x0)) * (y1 - y0);
  }
  return points[points.length - 1][1];
}

/** Shade, middle, light and highlight of the flowers. Only the original tree turns to gold. */
const PALETTES: Record<VarietyId, Record<'day' | 'night' | 'gold', string[]>> = {
  SOMEI: {
    day: ['#d9688f', '#ff9fc0', '#ffc6da', '#fff0f5'],
    night: ['#9a5bb0', '#e88fc8', '#ffc0e4', '#fff0fb'],
    gold: ['#c9781a', '#ffb52e', '#ffd968', '#fffbd6'],
  },
  KAWAZU: {
    day: ['#a92a63', '#e6508a', '#ff86b0', '#ffcadd'],
    night: ['#7a2f86', '#cf4f9d', '#f888c2', '#ffd0ea'],
    gold: ['#a92a63', '#ec568c', '#ff93b4', '#ffe3c4'],
  },
  SHIDARE: {
    day: ['#cf6a9e', '#f7a3c8', '#ffcbe1', '#fff3f8'],
    night: ['#7c5cb8', '#c792e0', '#ecc2f6', '#fdf0ff'],
    gold: ['#cf6a8e', '#fba9b9', '#ffd3cf', '#fff5dd'],
  },
  YAE: {
    day: ['#cf4f82', '#f57fa9', '#ffabc8', '#ffe0ea'],
    night: ['#8c46a0', '#dd74bb', '#f8a8d9', '#ffe2f5'],
    gold: ['#cf4f74', '#fb8b9f', '#ffb9b6', '#fff0d2'],
  },
  GYOIKO: {
    day: ['#8fa84f', '#c0d583', '#dcebae', '#f8fbdd'],
    night: ['#4f7a72', '#94c0a0', '#c8e6c0', '#f0fbe6'],
    gold: ['#9a9a35', '#cfd668', '#e9eb9c', '#fdfbd8'],
  },
  // The middle band; the whole rainbow is in RAINBOW.
  NIJI: {
    day: ['#62b98a', '#93ddb0', '#bff0cf', '#effff4'],
    night: ['#4a86a8', '#82c4dc', '#b6e6f2', '#effcff'],
    gold: ['#8fae45', '#c5dc78', '#e2efab', '#fdffe2'],
  },
};
/** Bands of the rainbow tree, from the outside in. */
const RAINBOW = [345, 22, 48, 140, 200, 268].map((hue) =>
  [[68, 62], [90, 73], [95, 81], [100, 94]].map(([s, l]) => `hsl(${hue} ${s}% ${l}%)`));
const RAINBOW_NIGHT = [335, 15, 46, 150, 205, 265].map((hue) =>
  [[52, 48], [78, 66], [88, 76], [100, 92]].map(([s, l]) => `hsl(${hue} ${s}% ${l}%)`));

const DOUBLE: VarietyId[] = ['YAE', 'GYOIKO'];

/** Colour of a loose petal. */
function petalColour(variety: VarietyId, mood: 'day' | 'night' | 'gold', i: number) {
  return variety === 'NIJI'
    ? (mood === 'night' ? RAINBOW_NIGHT : RAINBOW)[i % 6][1]
    : PALETTES[variety][mood][2 + (i % 2)];
}

/** A soft clump of five-petalled flowers, stamped many times to form the crown. */
function bloomStamp(colours: string[], tone: 0 | 1 | 2, double: boolean, heart = '#e8588b') {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = randomFrom(91 + tone * 17);
  ctx.translate(size / 2, size / 2);
  ctx.fillStyle = colours[tone];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 21, Math.sin(a) * 19, 15, 0, TAU);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 25, 0, TAU);
  ctx.fill();
  for (let i = 0; i < 15; i++) {
    const a = rand() * TAU;
    const d = Math.sqrt(rand()) * 34;
    ctx.save();
    ctx.translate(Math.cos(a) * d, Math.sin(a) * d * 0.92);
    ctx.rotate(rand() * TAU);
    ctx.fillStyle = colours[Math.min(3, tone + (rand() > 0.35 ? 1 : 0))];
    for (let p = 0; p < 5; p++) {
      ctx.rotate(TAU / 5);
      ctx.beginPath();
      ctx.ellipse(0, -4.6, 3.1, 4.6, 0, 0, TAU);
      ctx.fill();
    }
    if (double) {
      // Ruffled layers of a many-petalled flower
      for (const [layer, reach] of [[1, 6.6], [0, 4.4], [1, 2.4]]) {
        for (let p = 0; p < 7; p++) {
          ctx.rotate(TAU / 7 + 0.1);
          ctx.fillStyle = colours[Math.min(3, tone + layer)];
          ctx.beginPath();
          ctx.ellipse(0, -reach, 2.5, 2.9, 0, 0, TAU);
          ctx.fill();
        }
      }
      if (heart !== '#e8588b') {
        ctx.fillStyle = heart;
        ctx.beginPath();
        ctx.arc(0, 0, 1.9, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
      continue;
    }
    ctx.fillStyle = tone ? heart : colours[1];
    ctx.beginPath();
    ctx.arc(0, 0, 1.5, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  return canvas;
}

/** Paint the still part of the tree. Redrawn only when the petal total changes. */
function paintTree(ctx: Ctx, petals: number, variety: VarietyId) {
  const scale = along(petals, [[0, 0.5], [100, 0.62], [500, 0.74], [1000, 0.84], [3000, 0.95]]);
  const crown = along(petals, [[0, 0], [100, 0], [500, 0.06], [1000, 0.17], [3000, 0.8]]);
  const maxDepth = along(petals, [[0, 2], [100, 3.4], [500, 5], [1000, 6], [3000, 6]]);
  const gold = petals >= 10000;
  const night = petals >= 5000 && !gold;
  const colours = PALETTES[variety][gold ? 'gold' : night ? 'night' : 'day'];
  const bark = gold ? ['#6b3f1d', '#a86a2c', '#d79b4a'] : night ? ['#2b1f3f', '#4d3858', '#7a5c7e'] : ['#4a2f2c', '#7a5142', '#a87a5e'];

  ctx.save();
  ctx.translate(TREE_WIDTH / 2, GROUND);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.rect(-400, -500, 800, 504);
  ctx.clip();
  const bands = variety === 'NIJI' ? (night ? RAINBOW_NIGHT : RAINBOW) : [colours];
  const stamps = crown > 0
    ? bands.map((band) => ([0, 1, 2] as const).map((tone) =>
      bloomStamp(band, tone, DOUBLE.includes(variety), variety === 'GYOIKO' ? '#e58aa0' : undefined)))
    : [];
  /** Which band of the rainbow arches over this point. */
  const bandAt = (x: number, y: number) =>
    bands.length === 1 ? 0 : Math.max(0, Math.min(5, Math.floor((238 - Math.hypot(x * 0.9, y + 40)) / 23)));
  const open = SHAPE.blooms.filter((b) => b.order < crown);
  const stamp = (tone: number, dx: number, dy: number, size: number) => {
    for (const b of open) {
      const r = b.r * size;
      ctx.save();
      ctx.translate(b.x + dx, b.y + dy);
      ctx.rotate(b.lean);
      ctx.drawImage(stamps[bandAt(b.x, b.y)][tone], -r, -r, r * 2, r * 2);
      ctx.restore();
    }
  };
  /** Long flowering twigs of the weeping cherry, falling from the crown. */
  const weep = (part: 0 | 1) => {
    if (variety !== 'SHIDARE') return;
    open.forEach((b, i) => {
      if (i % 2 !== part) return;
      const length = Math.min(-b.y - 26 - b.lean * 13, 60 + b.order * 120 + Math.abs(b.x) * 0.35);
      if (length < 24) return;
      const out = Math.sign(b.x) * (8 + b.order * 16);
      ctx.strokeStyle = part ? bark[2] : bark[1];
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.quadraticCurveTo(b.x + out, b.y + length * 0.25, b.x + out, b.y + length);
      ctx.stroke();
      const steps = Math.ceil(length / 9);
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        const x = b.x + out * (1 - (1 - t) ** 2) + Math.sin(k * 2.1 + i) * 2.4;
        const y = b.y + length * (0.5 * t * (1 - t) + t * t);
        const r = (part ? 9.5 : 10.5) * (1 - t * 0.5);
        ctx.drawImage(stamps[0][part ? (k % 3 ? 2 : 1) : 0], x - r, y - r, r * 2, r * 2);
      }
    });
  };
  if (open.length) {
    stamp(0, 3, 7, 1.25);
    weep(0);
  }

  ctx.lineCap = 'round';
  // Young trees are proportionally slimmer.
  const girth = along(petals, [[0, 0.42], [500, 0.75], [3000, 1]]);
  // Root flare
  ctx.fillStyle = bark[0];
  ctx.beginPath();
  ctx.moveTo(-26 * girth, 4);
  ctx.quadraticCurveTo(-11 * girth, -4, -10 * girth, -30);
  ctx.lineTo(6 * girth, -30);
  ctx.quadraticCurveTo(11 * girth, -4, 28 * girth, 4);
  ctx.closePath();
  ctx.fill();

  for (const [layer, colour] of bark.entries()) {
    ctx.strokeStyle = colour;
    for (const t of SHAPE.twigs) {
      if (t.depth > maxDepth) continue;
      const reach = Math.min(1, maxDepth - t.depth + 0.35);
      const x1 = t.x0 + (t.x1 - t.x0) * reach;
      const y1 = t.y0 + (t.y1 - t.y0) * reach;
      const width = ((t.w0 + t.w1) / 2) * girth;
      if (layer && width < 2) continue;
      ctx.lineWidth = Math.max(1.3, width * [1, 0.72, 0.2][layer]);
      const shift = -width * [0, 0.1, 0.24][layer];
      ctx.beginPath();
      ctx.moveTo(t.x0 + shift, t.y0);
      ctx.quadraticCurveTo((t.x0 + x1) / 2 + t.bend + shift, (t.y0 + y1) / 2, x1 + shift, y1);
      ctx.stroke();
    }
  }
  if (open.length) {
    stamp(1, 0, 0, 1.02);
    stamp(2, -4, -6, 0.68);
    weep(1);
    // Sunlit crown above, soft shade beneath
    ctx.globalCompositeOperation = 'source-atop';
    const hem = variety === 'SHIDARE' ? 0 : -80;
    const light = ctx.createLinearGradient(0, -300, 0, hem - 15);
    light.addColorStop(0, gold ? '#fffbe0a0' : '#ffffff8c');
    light.addColorStop(0.45, '#ffffff00');
    light.addColorStop(1, gold ? '#a8560f70' : night ? '#3b2a8078' : variety === 'GYOIKO' ? '#5f7d2a58' : variety === 'NIJI' ? '#7a55c040' : '#b8306a58');
    ctx.fillStyle = light;
    ctx.fillRect(-300, -400, 600, 400 + hem);
    ctx.globalCompositeOperation = 'source-over';
  }

  // Kawazu flowers open together with fresh leaves
  if (variety === 'KAWAZU') {
    for (const b of open) {
      if (b.order > crown * 0.3) continue;
      ctx.fillStyle = b.lean > 3 ? '#8dbb4f' : '#b0cf62';
      ctx.beginPath();
      ctx.ellipse(b.x + 6, b.y + 4, 6.5, 2.7, b.lean, 0, TAU);
      ctx.fill();
    }
  }

  // Leaves on the sapling, buds from つぼみ until the flowers take over
  const tips = SHAPE.twigs.filter((t) => t.depth >= 1 && t.depth <= maxDepth);
  const leafy = along(petals, [[0, 1], [100, 0.5], [500, 0.3], [1000, 0]]);
  const budding = petals < 100 ? 0 : along(petals, [[100, 0.5], [500, 0.5], [1000, 0.2], [1500, 0]]);
  tips.forEach((t, i) => {
    const reach = Math.min(1, maxDepth - t.depth + 0.35);
    const x = t.x0 + (t.x1 - t.x0) * reach;
    const y = t.y0 + (t.y1 - t.y0) * reach;
    if ((i * 7) % 10 < leafy * 10) {
      for (const side of [-1, 1]) {
        ctx.fillStyle = side < 0 ? '#6fae4f' : '#98cf6a';
        ctx.beginPath();
        ctx.ellipse(x + side * 9, y - 5, 11, 4.8, side * -0.55, 0, TAU);
        ctx.fill();
      }
    }
    if ((i * 3) % 10 < budding * 10) {
      ctx.fillStyle = '#8a5a4d';
      ctx.beginPath();
      ctx.ellipse(x, y - 1, 3.4, 4, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#f4699a';
      ctx.beginPath();
      ctx.ellipse(x, y - 8, 5, 7.4, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffc2d8';
      ctx.beginPath();
      ctx.ellipse(x - 1.5, y - 10, 1.5, 3, 0.2, 0, TAU);
      ctx.fill();
    }
  });
  ctx.restore();
}

/** A small portrait of one variety in full bloom, for a square of `size` units. */
export function paintVariety(ctx: Ctx, variety: VarietyId, size: number) {
  ctx.save();
  ctx.scale(size / TREE_WIDTH, size / TREE_WIDTH);
  ctx.translate(0, 34);
  paintTree(ctx, 3000, variety);
  ctx.restore();
}

export interface TreeBackdrops {
  day: CanvasImageSource & { width: number; height: number };
  night: CanvasImageSource & { width: number; height: number };
  gold: CanvasImageSource & { width: number; height: number };
}

export class TreePainter {
  private still = document.createElement('canvas');
  private petals = -1;
  private variety: VarietyId = 'SOMEI';
  private visitors: VisitorId[] = [];
  private decor: DecorId[] = [];
  private care: { id: CareId; start: number; skin: SkinDef; accessory: AccessoryId | null } | null = null;

  constructor(private scale: number, private scenes: TreeBackdrops) {}

  show(growth: number, variety: VarietyId, visitors: VisitorId[], decor: DecorId[]) {
    this.visitors = visitors;
    this.decor = decor;
    if (growth === this.petals && variety === this.variety) return;
    this.petals = growth;
    this.variety = variety;
    this.still.width = TREE_WIDTH * this.scale;
    this.still.height = TREE_HEIGHT * this.scale;
    const ctx = this.still.getContext('2d')!;
    ctx.scale(this.scale, this.scale);
    paintTree(ctx, growth, variety);
  }

  playCare(id: CareId, skin: SkinDef, accessory: AccessoryId | null) {
    this.care = { id, start: performance.now(), skin, accessory };
  }

  private place(ctx: Ctx, id: DecorId, x: number, y: number, time: number, lit: boolean, size = 1) {
    if (!this.decor.includes(id)) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    drawDecor(ctx, id, time, lit);
    ctx.restore();
  }

  draw(ctx: Ctx, time: number) {
    const { petals, scale } = this;
    const gold = petals >= 10000;
    const night = petals >= 5000 && !gold;
    const mood = gold ? 'gold' : night ? 'night' : 'day';
    const has = (name: (typeof TREE_GUESTS)[number]['name']) =>
      petals >= TREE_GUESTS.find((guest) => guest.name === name)!.at;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    // Scenery from the playfield, cropped to its lower part
    const scene = gold ? this.scenes.gold : night ? this.scenes.night : this.scenes.day;
    const sh = scene.width * (TREE_HEIGHT / TREE_WIDTH);
    ctx.drawImage(scene, 0, (scene.height - sh) * 0.8, scene.width, sh, 0, 0, TREE_WIDTH, TREE_HEIGHT);
    ctx.fillStyle = gold ? '#fff0c42e' : night ? '#1b174a40' : '#ffffff4d';
    ctx.fillRect(0, 0, TREE_WIDTH, TREE_HEIGHT);

    if (petals >= 3000) {
      const glow = ctx.createRadialGradient(200, 150, 20, 200, 150, 210);
      glow.addColorStop(0, gold ? '#fff3a8c0' : night ? '#ffb9ec70' : '#ffffff90');
      glow.addColorStop(1, '#ffffff00');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, TREE_WIDTH, TREE_HEIGHT);
    }

    const lit = night || gold;
    // In the gap between the trunk and the tea seat, below the crown
    this.place(ctx, 'PAGODA', 122, GROUND + 10, time, lit, 0.68);

    // A grassy mound
    const grass = ctx.createLinearGradient(0, GROUND - 14, 0, TREE_HEIGHT);
    for (const [stop, colour] of gold
      ? [[0, '#d6c04f'], [1, '#927126']] as const
      : night ? [[0, '#3f5a6b'], [1, '#232a52']] as const : [[0, '#a9d86f'], [1, '#5f9f4a']] as const) {
      grass.addColorStop(stop, colour);
    }
    ctx.fillStyle = grass;
    ctx.beginPath();
    ctx.moveTo(0, TREE_HEIGHT);
    ctx.lineTo(0, GROUND + 26);
    ctx.quadraticCurveTo(200, GROUND - 34, TREE_WIDTH, GROUND + 26);
    ctx.lineTo(TREE_WIDTH, TREE_HEIGHT);
    ctx.fill();

    if (has('石灯籠')) this.lantern(ctx, 318, GROUND + 14, lit);
    if (has('花びらのじゅうたん')) {
      for (let i = 0; i < 90; i++) {
        const x = 200 + Math.sin(i * 12.9) * 165;
        const y = GROUND + 6 + ((i * 37) % 48) + Math.abs(x - 200) * 0.06;
        ctx.fillStyle = this.variety === 'GYOIKO' || this.variety === 'NIJI'
          ? petalColour(this.variety, mood, i)
          : gold ? '#ffe58a' : i % 2 ? '#ffc4d9' : '#ffe6ef';
        ctx.beginPath();
        ctx.ellipse(x, y, 4, 1.9, i, 0, TAU);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#1f163026';
    ctx.beginPath();
    ctx.ellipse(200, GROUND + 3, 24 + Math.min(70, petals / 30), 6, 0, 0, TAU);
    ctx.fill();

    // Gentle sway around the roots
    ctx.save();
    ctx.translate(0, GROUND);
    ctx.transform(1, 0, Math.sin(time * 0.0009) * 0.012, 1, 0, 0);
    ctx.drawImage(this.still, 0, -GROUND, TREE_WIDTH, TREE_HEIGHT);
    ctx.restore();

    if (has('草花')) {
      for (let i = 0; i < 11; i++) {
        const x = 24 + ((i * 71) % 352);
        const y = GROUND + 30 + ((i * 29) % 24);
        ctx.strokeStyle = night ? '#577f78' : '#4f8f3d';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x, y + 10);
        ctx.lineTo(x + Math.sin(time * 0.0015 + i) * 1.5, y);
        ctx.stroke();
        ctx.fillStyle = ['#ffe066', '#ffffff', '#b9a2ff'][i % 3];
        for (let p = 0; p < 5; p++) {
          ctx.beginPath();
          ctx.arc(x + Math.cos(p * TAU / 5) * 3, y + Math.sin(p * TAU / 5) * 3, 2.3, 0, TAU);
          ctx.fill();
        }
        ctx.fillStyle = '#f5a524';
        ctx.beginPath();
        ctx.arc(x, y, 1.7, 0, TAU);
        ctx.fill();
      }
    }
    if (has('小鳥')) this.bird(ctx, 126, GROUND + 14 - Math.max(0, Math.sin(time * 0.004)) * 4);
    if (has('ちょうちょ') && !night) {
      for (const i of [0, 1]) {
        const x = (i ? 285 : 112) + Math.sin(time * 0.0007 + i * 2) * 34;
        const y = 262 + Math.sin(time * 0.0016 + i) * 22;
        const flap = 0.25 + 0.75 * Math.abs(Math.sin(time * 0.011 + i));
        ctx.fillStyle = i ? '#8fb8ff' : '#fff3a0';
        ctx.strokeStyle = '#5a4c86';
        ctx.lineWidth = 0.8;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.ellipse(x + side * 4.4 * flap, y - 2, 4.6 * flap, 5.6, side * 0.5, 0, TAU);
          ctx.ellipse(x + side * 3.4 * flap, y + 4, 3.2 * flap, 3.8, side * -0.4, 0, TAU);
          ctx.fill();
          ctx.stroke();
        }
      }
    }
    if (has('ほたる')) {
      for (let i = 0; i < 16; i++) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 0.002 + i * 1.7);
        const x = 20 + ((i * 53) % 360) + Math.sin(time * 0.0005 + i) * 12;
        const y = 190 + ((i * 41) % 150) + Math.cos(time * 0.0007 + i) * 9;
        ctx.fillStyle = `rgba(255, 244, 140, ${0.25 * pulse})`;
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, TAU);
        ctx.fill();
        ctx.fillStyle = `rgba(255, 252, 205, ${pulse})`;
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, TAU);
        ctx.fill();
      }
    }

    this.place(ctx, 'LANTERNS', 0, 0, time, lit);
    this.place(ctx, 'KOINOBORI', 388, GROUND + 30, time, lit, 0.9);
    this.place(ctx, 'TEA', 54, GROUND + 42, time, lit, 0.92);
    this.place(ctx, 'BRIDGE', 333, GROUND + 53, time, lit, 1.05);
    this.place(ctx, 'DANGO', 103, GROUND + 57, time, lit, 0.95);
    if (this.care) {
      const t = (performance.now() - this.care.start) / CARE_MS;
      if (t >= 1) this.care = null;
      else drawCareScene(ctx, this.care.id, t, time, this.care.skin, this.care.accessory, GROUND);
    }

    // The latest visitors enjoy the view
    this.visitors.forEach((id, i) => {
      const [x, y] = [[250, GROUND + 46], [146, GROUND + 50], [196, GROUND + 58]][i];
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = '#1f163030';
      ctx.beginPath();
      ctx.ellipse(0, 0, 20, 4.5, 0, 0, TAU);
      ctx.fill();
      drawVisitor(ctx, id, time + i * 900);
      ctx.restore();
    });

    // Falling petals once the tree blossoms
    const falling = petals < 500 ? 0 : petals < 3000 ? 7 : 18;
    for (let i = 0; i < falling; i++) {
      const t = (time * (0.018 + (i % 4) * 0.005) + i * 67) % (TREE_HEIGHT + 20);
      const x = 60 + ((i * 89) % 290) + Math.sin(time * 0.001 + i) * 20 + t * 0.12;
      ctx.fillStyle = petalColour(this.variety, mood, i);
      ctx.beginPath();
      ctx.ellipse(x, t - 10, 4.4, 2.2 * (0.45 + 0.55 * Math.abs(Math.cos(time * 0.002 + i))), i + time * 0.0012, 0, TAU);
      ctx.fill();
    }
  }

  private bird(ctx: Ctx, x: number, y: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#4c5c2c';
    ctx.fillStyle = '#9bb944';
    ctx.beginPath();
    ctx.ellipse(-12, 2, 7, 2.6, -0.35, 0, TAU);
    ctx.ellipse(0, 0, 9.5, 8, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f5f3d2';
    ctx.beginPath();
    ctx.ellipse(3, 3.5, 6, 4.2, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#7b9a31';
    ctx.beginPath();
    ctx.ellipse(-3, 0.5, 5, 3.4, 0.35, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(4.6, -2.4, 2.7, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#2b2440';
    ctx.beginPath();
    ctx.arc(5, -2.3, 1.4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f29a38';
    ctx.beginPath();
    ctx.moveTo(8.8, -1.8);
    ctx.lineTo(13, 0);
    ctx.lineTo(8.8, 1);
    ctx.fill();
    ctx.restore();
  }

  private lantern(ctx: Ctx, x: number, y: number, lit: boolean) {
    ctx.save();
    ctx.translate(x, y);
    if (lit) {
      const glow = ctx.createRadialGradient(0, -37, 3, 0, -37, 48);
      glow.addColorStop(0, '#ffd980b0');
      glow.addColorStop(1, '#ffd98000');
      ctx.fillStyle = glow;
      ctx.fillRect(-50, -87, 100, 100);
    }
    ctx.fillStyle = lit ? '#8d86a4' : '#b9b4bf';
    ctx.strokeStyle = '#5d566f';
    ctx.lineWidth = 1.2;
    for (const [bx, by, w, h] of [[-12, -5, 24, 6], [-5, -26, 10, 21], [-11, -30, 22, 5], [-8, -44, 16, 14]]) {
      ctx.beginPath();
      ctx.roundRect(bx, by, w, h, 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-16, -43);
    ctx.quadraticCurveTo(-5, -47, 0, -57);
    ctx.quadraticCurveTo(5, -47, 16, -43);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = lit ? '#ffe9a0' : '#6a6279';
    ctx.fillRect(-4, -41, 8, 8);
    ctx.restore();
  }
}
