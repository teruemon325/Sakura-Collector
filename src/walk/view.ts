// お花見さんぽ: everything drawn on the canvas.
import morningUrl from '../assets/images/sakura_bg_morning.webp';
import nightUrl from '../assets/images/sakura_bg_night.webp';
import duskUrl from '../assets/images/sakura_bg_sunset.webp';
import { drawVisitor } from '../game/drawVisitor';
import { drawBlossom, drawRobot } from '../game/robot';
import type { AccessoryId } from '../game/garden';
import { type SkinDef, SKINS } from '../game/types';
import type { VisitorId } from '../game/visitors';
import { ACORN_R, type Course, type Stand, type Walk, floorAt, standAt, windAt, windWay } from './world';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const SEATS = [95, 165, 235, 305];
interface Look {
  far: string; sky: string; haze: string;
  hedge: string; grass: string; blade: string; path: string; edge: string;
  blossom: string[]; water: string; deep: string;
}
const LOOKS: Record<Course['id'], Look> = {
  MORNING: {
    far: morningUrl, sky: '#cfe9f6', haze: 'rgba(255, 249, 251, 0.34)',
    hedge: '#8fbf78', grass: '#79b661', blade: '#5f9e4b', path: '#efd9b4', edge: '#dcc093',
    blossom: ['#f29dbb', '#f8b5cd', '#fdd0e0', '#ffe3ed'], water: '#86c9e8', deep: '#4f93bd',
  },
  DUSK: {
    far: duskUrl, sky: '#f9c9a8', haze: 'rgba(255, 240, 228, 0.3)',
    hedge: '#a3a765', grass: '#8d9c55', blade: '#6c7c41', path: '#efc99c', edge: '#d5a675',
    blossom: ['#e98aa2', '#f5a5b2', '#fcc2c0', '#ffdcd0'], water: '#8b93cf', deep: '#5b5f9e',
  },
  NIGHT: {
    far: nightUrl, sky: '#232a5c', haze: 'rgba(28, 28, 78, 0.22)',
    hedge: '#3f6470', grass: '#3c6068', blade: '#2c4a55', path: '#a7a8c6', edge: '#7f80a6',
    blossom: ['#b671ac', '#cf8fc0', '#e6b0d3', '#f6d3e6'], water: '#5874c4', deep: '#2b3c86',
  },
};
/** A steady 0..1 value for each whole number, so the scenery never flickers. */
const rough = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };

interface Bit { x: number; y: number; vx: number; vy: number; life: number; colour: string; size: number }

function sheet(w: number, h: number, paint: (ctx: Ctx) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w * 2;
  canvas.height = h * 2;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(2, 2);
  paint(ctx);
  return canvas;
}

function petalShape(ctx: Ctx, size: number) {
  ctx.beginPath();
  ctx.moveTo(0, size);
  ctx.bezierCurveTo(-size, size * 0.3, -size * 0.8, -size, -size * 0.2, -size);
  ctx.lineTo(0, -size * 0.7);
  ctx.lineTo(size * 0.2, -size);
  ctx.bezierCurveTo(size * 0.8, -size, size, size * 0.3, 0, size);
}

export class WalkView {
  private ctx: Ctx;
  private course!: Course;
  private look!: Look;
  private party: VisitorId[] = [];
  private skin: SkinDef = SKINS[0];
  private accessory: AccessoryId | null = null;
  private far!: HTMLImageElement;
  private strip: HTMLCanvasElement | null = null;
  private clump!: HTMLCanvasElement;
  private dark = document.createElement('canvas');
  private w = 0;
  private h = 0;
  private scale = 1;
  private ratio = 1;
  private groundY = 0;
  private camX = 0;
  private camY = 0;
  private phase = 0;
  private still = 0;
  private bits: Bit[] = [];

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
  }

  dress(skin: SkinDef, accessory: AccessoryId | null) {
    this.skin = skin;
    this.accessory = accessory;
  }

  /** Dress the scenery for a course and go back to its start. */
  open(course: Course, party: VisitorId[]) {
    this.party = party;
    this.camX = 0;
    this.camY = 0;
    this.bits = [];
    if (this.course === course) return;
    this.course = course;
    this.look = LOOKS[course.id];
    this.strip = null;
    this.far = new Image();
    this.far.src = this.look.far;
    this.clump = sheet(150, 90, (ctx) => {
      this.look.blossom.forEach((colour, layer) => {
        ctx.fillStyle = colour;
        for (let i = 0; i < 15; i++) {
          const a = rough(i + layer * 31) * TAU;
          const r = Math.sqrt(rough(i * 3 + layer * 17)) * (1 - layer * 0.08);
          ctx.beginPath();
          ctx.arc(75 + Math.cos(a) * r * 54, 48 - layer * 4 + Math.sin(a) * r * 25, 16 - layer * 3.4, 0, TAU);
          ctx.fill();
        }
      });
    });
  }

  /** `controls` is the height the touch buttons cover, in CSS pixels. */
  resize(width: number, height: number, controls: number) {
    this.ratio = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(width * this.ratio);
    this.canvas.height = Math.round(height * this.ratio);
    this.scale = Math.min(height / 440, width / 430);
    this.w = width / this.scale;
    this.h = height / this.scale;
    this.groundY = this.h - Math.max(62, (controls && controls + (height > width ? 26 : -8)) / this.scale);
  }

  burst(x: number, y: number, colour: string, count: number, power = 2) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      this.bits.push({ x, y, vx: Math.cos(a) * power, vy: Math.sin(a) * power - power * 0.7, life: 1, colour, size: 2 + Math.random() * 3 });
    }
  }

  draw(walk: Walk, time: number, steps: number) {
    const { ctx, course } = this;
    const lead = this.w * (walk.facing > 0 ? 0.34 : 0.56);
    const aim = Math.max(0, Math.min(course.goal + 420 - this.w, walk.x - lead));
    const ease = (rate: number) => 1 - (1 - rate) ** steps;
    this.camX = Math.abs(aim - this.camX) > this.w * 1.5 ? aim : this.camX + (aim - this.camX) * ease(0.08);
    this.camY += (Math.max(-floorAt(course, walk.x), -walk.y + 175 - this.groundY) - this.camY) * ease(0.1);
    const moving = Math.abs(walk.vx) > 0.4 && !walk.hurt;
    if (moving && walk.grounded) this.phase += 0.22 * steps;
    this.still = moving || !walk.grounded ? 0 : this.still + steps * 16.7;

    ctx.setTransform(this.scale * this.ratio, 0, 0, this.scale * this.ratio, 0, 0);
    this.drawFar();
    ctx.translate(-this.camX, this.groundY + this.camY);
    const shown = (x: number, w: number) => x + w > this.camX - 100 && x < this.camX + this.w + 100;

    this.drawGround();
    for (const puddle of course.puddles) if (shown(puddle.x, puddle.w)) this.drawPuddle(puddle.x, puddle.w, !!puddle.river, time);
    for (const stand of course.stands) {
      const at = standAt(stand, walk.steps);
      if (shown(at.x, stand.w)) this.drawFooting(stand, at.x, at.y, time);
    }
    course.hills.forEach((hill) => { if (shown(hill.x, 120)) this.at(hill.x + 25, () => this.drawStump(0)); });
    course.lanterns.forEach((x, i) => { if (shown(x - 30, 60)) this.at(x - 32, () => this.drawLantern(0, i <= walk.lantern, time)); });
    if (shown(course.goal, 420)) this.at(course.goal, () => this.drawParty(time));
    if (course.id === 'NIGHT') this.drawDark(walk);

    course.petals.forEach((petal, i) => {
      if (walk.got[i] || !shown(petal.x, 20)) return;
      const y = petal.y + Math.sin(time * 0.003 + i) * 3;
      if (petal.big) {
        ctx.fillStyle = 'rgba(255, 244, 196, 0.75)';
        ctx.beginPath();
        ctx.arc(petal.x, y, 23 + Math.sin(time * 0.004) * 2, 0, TAU);
        ctx.fill();
        drawBlossom(ctx, petal.x, y, 17);
        return;
      }
      ctx.save();
      ctx.translate(petal.x, y);
      ctx.rotate(Math.sin(time * 0.002 + i * 0.7) * 0.5);
      petalShape(ctx, 9.5);
      ctx.fillStyle = '#ff86b0';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#fff';
      ctx.stroke();
      ctx.restore();
    });
    for (const acorn of walk.acorns) this.at(acorn.x, () => this.drawAcorn(0, acorn.spin));
    this.drawWalker(walk, time);

    for (const bit of this.bits) {
      bit.x += bit.vx * steps;
      bit.y += bit.vy * steps;
      bit.vy += 0.09 * steps;
      bit.life -= 0.026 * steps;
      if (bit.life <= 0) continue;
      ctx.globalAlpha = bit.life;
      ctx.fillStyle = bit.colour;
      ctx.beginPath();
      ctx.arc(bit.x, bit.y, bit.size, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    this.bits = this.bits.filter((bit) => bit.life > 0);

    ctx.setTransform(this.scale * this.ratio, 0, 0, this.scale * this.ratio, 0, 0);
    this.drawWind(walk, time);
    this.drawWarning(walk, time);
  }

  /** The morning picture as an endless strip: each end melts into the next copy. */
  private drawFar() {
    const { ctx, far, look } = this;
    ctx.fillStyle = look.sky;
    ctx.fillRect(0, 0, this.w, this.h);
    if (!this.strip && far.complete && far.naturalWidth) {
      const width = far.naturalWidth;
      const crop = Math.round(far.naturalHeight * 0.72);
      const blend = Math.round(width * 0.24);
      this.strip = document.createElement('canvas');
      this.strip.width = width - blend;
      this.strip.height = crop;
      const layer = document.createElement('canvas');
      layer.width = width;
      layer.height = crop;
      const soft = layer.getContext('2d')!;
      const fade = soft.createLinearGradient(0, 0, blend, 0);
      fade.addColorStop(0, 'rgba(0,0,0,0)');
      fade.addColorStop(1, '#000');
      soft.fillStyle = fade;
      soft.fillRect(0, 0, width, crop);
      soft.globalCompositeOperation = 'source-in';
      soft.drawImage(far, 0, 0);
      const out = this.strip.getContext('2d')!;
      out.drawImage(far, blend - width, 0);
      out.drawImage(layer, 0, 0);
    }
    if (!this.strip) return;
    const height = this.groundY + 60;
    const width = (height * this.strip.width) / this.strip.height;
    const offset = this.camX * 0.12;
    for (let i = Math.floor(offset / width); i * width < offset + this.w; i++) {
      ctx.drawImage(this.strip, i * width - offset, 0, width + 1, height);
    }
    // A little haze keeps the path and everything on it in front.
    ctx.fillStyle = look.haze;
    ctx.fillRect(0, 0, this.w, this.h);
  }

  /** Paint something that stands on the path at `x`. */
  private at(x: number, paint: () => void) {
    this.ctx.save();
    this.ctx.translate(x, floorAt(this.course, x));
    paint();
    this.ctx.restore();
  }

  private drawGround() {
    const { ctx, course, look } = this;
    const left = this.camX - 10;
    const right = this.camX + this.w + 10;
    const bottom = this.h - this.groundY - this.camY + 10;
    const corners = [left, ...course.path.map(([x]) => x).filter((x) => x > left && x < right), right];
    const band = (colour: string, top: number, depth?: number) => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      corners.forEach((x) => ctx.lineTo(x, floorAt(course, x) + top));
      if (depth === undefined) { ctx.lineTo(right, bottom); ctx.lineTo(left, bottom); }
      else [...corners].reverse().forEach((x) => ctx.lineTo(x, floorAt(course, x) + top + depth));
      ctx.fill();
    };
    ctx.fillStyle = look.hedge;
    for (let i = Math.floor(left / 46) - 1; i * 46 < right + 46; i++) {
      ctx.beginPath();
      ctx.arc(i * 46, floorAt(course, i * 46) + 2, 25 + rough(i) * 15, Math.PI, 0);
      ctx.fill();
    }
    band(look.grass, -3);
    band(look.path, 5, 30);
    band(look.edge, 31, 4);
    for (let i = Math.floor(left / 37); i * 37 < right; i++) {
      const x = i * 37 + rough(i) * 20;
      const y = floorAt(course, x);
      ctx.fillStyle = look.blade;
      ctx.fillRect(x, y - 7, 2, 6);
      ctx.fillRect(x + 4, y - 5, 2, 4);
      ctx.fillStyle = i % 3 ? look.blossom[1] : look.blossom[3];
      ctx.beginPath();
      ctx.ellipse(x, y + 10 + rough(i + 5) * 44, 3.6, 2, rough(i) * 3, 0, TAU);
      ctx.fill();
    }
    // Stone steps wherever the path climbs
    ctx.lineWidth = 1.5;
    for (let i = Math.floor(left / 30); i * 30 < right; i++) {
      const y = floorAt(course, i * 30 + 15);
      if (Math.abs(floorAt(course, i * 30) - floorAt(course, i * 30 + 30)) < 1) continue;
      ctx.fillStyle = i % 2 ? '#9ea1bd' : '#aaadc8';
      ctx.strokeStyle = '#62658c';
      ctx.beginPath();
      ctx.roundRect(i * 30, y, 31, 40, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#cbcde0';
      ctx.fillRect(i * 30 + 2, y + 1, 27, 4);
    }
  }

  private drawPuddle(x: number, w: number, river: boolean, time: number) {
    const { ctx, look } = this;
    const top = floorAt(this.course, x);
    const depth = river ? this.h - this.groundY - this.camY - top + 10 : 30;
    const round = river ? 10 : 20;
    ctx.save();
    ctx.translate(x, top);
    ctx.fillStyle = look.deep;
    ctx.beginPath();
    ctx.roundRect(-3, 0, w + 6, depth, [5, 5, round, round]);
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = look.water;
    ctx.beginPath();
    ctx.roundRect(0, 4, w, depth - 2, [4, 4, round, round]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let row = 0; row * 34 < depth; row++) {
      for (let i = 0; i * 56 < w; i++) {
        const rx = 14 + i * 56 + (row % 2) * 25 + Math.sin(time * 0.0015 + i + row) * 7;
        const ry = 11 + row * 34 + (i % 2) * 8;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx + 20, ry);
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  private drawFooting(stand: Stand, x: number, y: number, time: number) {
    const { ctx } = this;
    const { w, kind } = stand;
    if (!kind) return this.drawStand(x, y, w, floorAt(this.course, x));
    ctx.save();
    ctx.translate(x, y);
    ctx.lineWidth = 2;
    if (kind === 'stone') {
      ctx.fillStyle = '#8d8a93';
      ctx.strokeStyle = '#5c5763';
      ctx.beginPath();
      ctx.roundRect(0, 0, w, 32, [10, 10, 16, 16]);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#c3bfc6';
      ctx.beginPath();
      ctx.roundRect(5, 2, w - 10, 8, 5);
      ctx.fill();
    } else if (kind === 'boat') {
      ctx.fillStyle = '#9a6442';
      ctx.strokeStyle = '#573426';
      ctx.beginPath();
      ctx.moveTo(-14, -9);
      ctx.quadraticCurveTo(0, 0, 12, 0);
      ctx.lineTo(w - 12, 0);
      ctx.quadraticCurveTo(w, 0, w + 14, -9);
      ctx.quadraticCurveTo(w + 2, 28, w - 22, 29);
      ctx.lineTo(22, 29);
      ctx.quadraticCurveTo(-2, 28, -14, -9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d3a06d';
      ctx.fillRect(10, 1, w - 20, 5);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.moveTo(6, 25 + Math.sin(time * 0.004) * 1.5);
      ctx.lineTo(w - 6, 25 + Math.sin(time * 0.004 + 1) * 1.5);
      ctx.stroke();
    } else {
      // A paper lamp afloat under a flat wooden lid
      const glow = ctx.createRadialGradient(w / 2, 24, 6, w / 2, 24, 74);
      glow.addColorStop(0, 'rgba(255, 220, 130, 0.7)');
      glow.addColorStop(1, 'rgba(255, 220, 130, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(w / 2 - 80, -56, 160, 160);
      ctx.strokeStyle = '#5b3b36';
      ctx.fillStyle = '#ffe3a0';
      ctx.beginPath();
      ctx.roundRect(12, 6, w - 24, 34, [2, 2, 12, 12]);
      ctx.fill();
      ctx.stroke();
      drawBlossom(ctx, w / 2, 24, 11);
      ctx.fillStyle = '#a8584a';
      ctx.beginPath();
      ctx.roundRect(0, 0, w, 9, 4);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#e0526e';
      ctx.beginPath();
      ctx.moveTo(w / 2, 41);
      ctx.lineTo(w / 2 + Math.sin(time * 0.003) * 3, 56);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** The dark of the night, pushed back by the robot, the lit lanterns and the lamps. */
  private drawDark(walk: Walk) {
    const { ctx, dark, course } = this;
    const coarse = 8;
    const w = Math.ceil(this.w / coarse);
    const h = Math.ceil(this.h / coarse);
    if (dark.width !== w || dark.height !== h) { dark.width = w; dark.height = h; }
    const shade = dark.getContext('2d')!;
    shade.setTransform(1, 0, 0, 1, 0, 0);
    shade.globalCompositeOperation = 'copy';
    shade.fillStyle = 'rgba(14, 14, 52, 0.58)';
    shade.fillRect(0, 0, w, h);
    shade.globalCompositeOperation = 'destination-out';
    const light = (x: number, y: number, reach: number) => {
      const cx = (x - this.camX) / coarse;
      const cy = (y + this.groundY + this.camY) / coarse;
      const r = reach / coarse;
      if (cx < -r || cx > w + r) return;
      const glow = shade.createRadialGradient(cx, cy, 0, cx, cy, r);
      glow.addColorStop(0, '#000');
      glow.addColorStop(0.45, 'rgba(0, 0, 0, 0.85)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      shade.fillStyle = glow;
      shade.fillRect(cx - r, cy - r, r * 2, r * 2);
    };
    light(walk.x, walk.y - 30, 270);
    course.lanterns.forEach((x, i) => { if (i <= walk.lantern) light(x - 32, floorAt(course, x) - 50, 420); });
    course.stands.forEach((stand) => {
      if (stand.kind !== 'lamp') return;
      const at = standAt(stand, walk.steps);
      light(at.x + stand.w / 2, at.y + 20, 150);
    });
    light(course.goal + 200, floorAt(course, course.goal) - 90, 460);
    ctx.drawImage(dark, this.camX, -this.groundY - this.camY, w * coarse, h * coarse);
  }

  /** A wooden flower-viewing stand under a red cloth, with a cherry bough in a bamboo vase. */
  private drawStand(x: number, y: number, w: number, floor: number) {
    const { ctx } = this;
    const posts = [x + 16, x + w - 16];
    ctx.lineCap = 'round';
    for (const [colour, extra] of [['#5b3b36', 3], ['#b98a63', 0]] as const) {
      ctx.strokeStyle = colour;
      ctx.beginPath();
      for (let top = y + 30; top < floor - 24; top += 62) {
        const bottom = Math.min(top + 52, floor - 6);
        ctx.moveTo(posts[0], top); ctx.lineTo(posts[1], bottom);
        ctx.moveTo(posts[1], top); ctx.lineTo(posts[0], bottom);
      }
      ctx.lineWidth = 4 + extra;
      ctx.stroke();
      ctx.beginPath();
      for (const post of posts) { ctx.moveTo(post, y + 10); ctx.lineTo(post, floor + 2); }
      ctx.lineWidth = 9 + extra;
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
    ctx.fillStyle = '#8fae5a';
    ctx.fillRect(x + w - 21, y - 20, 10, 21);
    ctx.drawImage(this.clump, x + w - 46, y - 58, 60, 40);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#5b3b36';
    ctx.fillStyle = '#b98a63';
    ctx.beginPath();
    ctx.roundRect(x - 4, y, w + 8, 11, 3);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#8f2440';
    ctx.fillStyle = '#d8405f';
    ctx.beginPath();
    ctx.roundRect(x + 6, y - 1, w - 12, 22, [3, 3, 5, 5]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f3c65c';
    ctx.fillRect(x + 8, y + 15, w - 16, 3);
    ctx.fillStyle = '#f07c93';
    ctx.fillRect(x + 8, y + 1, w - 16, 3);
  }

  private drawStump(x: number) {
    const { ctx } = this;
    ctx.drawImage(this.clump, x - 75, -165, 190, 110);
    ctx.fillStyle = '#8a5d50';
    ctx.strokeStyle = '#5b3b36';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 12, 2);
    ctx.quadraticCurveTo(x + 4, -40, x, -95);
    ctx.lineTo(x + 32, -95);
    ctx.quadraticCurveTo(x + 32, -40, x + 50, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#4a2f2c';
    ctx.beginPath();
    ctx.ellipse(x + 15, -20, 14, 18, 0, 0, TAU);
    ctx.fill();
  }

  private drawLantern(x: number, lit: boolean, time: number) {
    const { ctx } = this;
    if (lit) {
      const glow = ctx.createRadialGradient(x, -50, 4, x, -50, 46 + Math.sin(time * 0.005) * 3);
      glow.addColorStop(0, 'rgba(255, 224, 130, 0.85)');
      glow.addColorStop(1, 'rgba(255, 224, 130, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 50, -100, 100, 100);
    }
    ctx.strokeStyle = '#5d6069';
    ctx.lineWidth = 1.8;
    const part = (colour: string, points: number[][]) => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      points.forEach(([px, py]) => ctx.lineTo(x + px, py));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };
    part('#a9adb5', [[-16, 2], [-12, -7], [12, -7], [16, 2]]);
    part('#bcc0c7', [[-6, -7], [-5, -35], [5, -35], [6, -7]]);
    part('#a9adb5', [[-13, -35], [-10, -41], [10, -41], [13, -35]]);
    part('#bcc0c7', [[-10, -41], [-10, -60], [10, -60], [10, -41]]);
    part('#9499a3', [[-20, -58], [-7, -72], [7, -72], [20, -58]]);
    part('#bcc0c7', [[-3, -72], [0, -80], [3, -72]]);
    ctx.fillStyle = lit ? '#ffd766' : '#6c707a';
    ctx.fillRect(x - 5, -56, 10, 11);
  }

  private drawAcorn(x: number, spin: number) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, -ACORN_R + 1);
    ctx.rotate(spin);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#5b3520';
    ctx.fillStyle = '#d3914a';
    ctx.beginPath();
    ctx.ellipse(0, 2, ACORN_R - 2, ACORN_R, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8b5a33';
    ctx.beginPath();
    ctx.ellipse(0, -5, ACORN_R, 9, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(2, -18);
    ctx.stroke();
    ctx.restore();
  }

  private drawWalker(walk: Walk, time: number) {
    const { ctx } = this;
    const tops = this.course.stands
      .map((stand) => ({ ...standAt(stand, walk.steps), w: stand.w }))
      .filter((top) => walk.y <= top.y + 1 && walk.x > top.x && walk.x < top.x + top.w)
      .map((top) => top.y);
    const floor = Math.min(floorAt(this.course, walk.x), ...tops);
    const shade = Math.max(0.4, 1 - (floor - walk.y) / 180);
    ctx.fillStyle = 'rgba(65, 38, 52, 0.24)';
    ctx.beginPath();
    ctx.ellipse(walk.x, floor + 3, 21 * shade, 5 * shade, 0, 0, TAU);
    ctx.fill();
    const moving = Math.abs(walk.vx) > 0.4 && !walk.hurt;
    if (walk.dashLeft > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (const y of [-14, -28, -42]) {
        ctx.moveTo(walk.x - walk.facing * 28, walk.y + y);
        ctx.lineTo(walk.x - walk.facing * 62, walk.y + y);
      }
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(walk.x, walk.y + 2 - (walk.grounded && moving ? Math.abs(Math.sin(this.phase)) * 2.5 : 0));
    ctx.rotate(walk.hurt ? Math.sin(time * 0.02) * 0.1 : walk.vx * 0.014);
    ctx.scale(walk.facing, 1);
    drawRobot(ctx, {
      skin: this.skin, accessory: this.accessory, night: this.course.id === 'NIGHT', time, walk: this.phase, moving, airborne: !walk.grounded, vy: walk.vy, idleMs: this.still,
      mood: walk.hurt ? 'HURT' : walk.done ? 'HAPPY' : 'NORMAL', fill: Math.min(1, walk.petals / 60),
    });
    ctx.restore();
  }

  private drawParty(time: number) {
    const { ctx } = this;
    const x = 0;
    // The great tree over the party
    ctx.fillStyle = '#8a5d50';
    ctx.beginPath();
    ctx.moveTo(x + 185, 2);
    ctx.quadraticCurveTo(x + 212, -80, x + 200, -190);
    ctx.lineTo(x + 236, -190);
    ctx.quadraticCurveTo(x + 232, -80, x + 266, 2);
    ctx.fill();
    for (let i = 0; i < 9; i++) ctx.drawImage(this.clump, x - 5 + (i % 5) * 78 - (i > 4 ? -40 : 0), -205 - (i > 4 ? 66 : 0) + rough(i) * 24, 180, 108);
    // Picnic sheet and bunting
    ctx.fillStyle = '#e0526e';
    ctx.beginPath();
    ctx.moveTo(x + 50, 2); ctx.lineTo(x + 355, 2); ctx.lineTo(x + 378, 24); ctx.lineTo(x + 28, 24);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 50, 18); ctx.lineTo(x + 358, 18);
    ctx.stroke();
    this.party.forEach((id, i) => {
      ctx.save();
      ctx.translate(x + SEATS[i], 8 - Math.abs(Math.sin(time * 0.004 + i)) * 4);
      drawVisitor(ctx, id, time + i * 300);
      ctx.restore();
    });
    ctx.fillStyle = '#8a5d50';
    ctx.fillRect(x - 4, -120, 8, 122);
    ctx.fillStyle = '#fff6f9';
    ctx.strokeStyle = '#d6416b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x - 46, -150, 92, 36, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#b62a55';
    ctx.font = '700 17px "Zen Maru Gothic", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('お花見会場', x, -126, 82);
  }

  private drawWind(walk: Walk, time: number) {
    const wind = windAt(walk);
    if (wind !== 'warn' && wind !== 'blow') return;
    const { ctx } = this;
    const strong = wind === 'blow';
    ctx.strokeStyle = `rgba(255, 255, 255, ${strong ? 0.85 : 0.45})`;
    ctx.fillStyle = '#ff9dbf';
    ctx.lineWidth = strong ? 3 : 2;
    for (let i = 0; i < (strong ? 13 : 6); i++) {
      const speed = (strong ? 0.75 : 0.3) * (0.8 + rough(i) * 0.5);
      const gone = (time * speed + rough(i + 40) * 1400) % (this.w + 190);
      const x = windWay(walk) < 0 ? this.w + 90 - gone : gone - 90;
      const y = this.groundY * (0.25 + rough(i + 7) * 0.7);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 35, y - 9, x + (strong ? 80 : 50), y);
      ctx.stroke();
      ctx.save();
      ctx.translate(x - 10, y + 10);
      ctx.rotate(time * 0.01 + i);
      petalShape(ctx, 6);
      ctx.fill();
      ctx.restore();
    }
  }

  /** Points at an acorn that is rolling in from beyond the right edge. */
  private drawWarning(walk: Walk, time: number) {
    const edge = this.camX + this.w;
    const acorn = walk.acorns.find(({ x }) => x > edge && x < edge + 420);
    if (!acorn) return;
    const { ctx } = this;
    ctx.save();
    ctx.translate(this.w - 30 + Math.sin(time * 0.012) * 4, Math.max(120, Math.min(this.groundY, this.groundY + this.camY + floorAt(this.course, acorn.x)) - 24));
    ctx.fillStyle = '#e8503a';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-26, 0); ctx.lineTo(-6, -17); ctx.lineTo(20, -17); ctx.lineTo(20, 17); ctx.lineTo(-6, 17);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '700 22px "Zen Maru Gothic", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('！', 4, 8);
    ctx.restore();
  }
}
