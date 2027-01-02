// お花見さんぽ（試作）: everything drawn on the canvas.
import farUrl from '../assets/images/sakura_bg_morning.webp';
import { drawVisitor } from '../game/drawVisitor';
import { drawBlossom, drawRobot } from '../game/robot';
import { SKINS } from '../game/types';
import type { VisitorId } from '../game/visitors';
import { ACORN_R, COURSE, type Walk, windAt } from './world';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const PARTY: [VisitorId, number][] = [['CAT', 95], ['RABBIT', 165], ['FROG', 235], ['SHIBA', 305]];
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
  private far = new Image();
  private strip: HTMLCanvasElement | null = null;
  private clump: HTMLCanvasElement;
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
    this.far.src = farUrl;
    this.clump = sheet(150, 90, (ctx) => {
      const colours = ['#f29dbb', '#f8b5cd', '#fdd0e0', '#ffe3ed'];
      colours.forEach((colour, layer) => {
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

  reset() {
    this.camX = 0;
    this.camY = 0;
    this.bits = [];
  }

  burst(x: number, y: number, colour: string, count: number, power = 2) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      this.bits.push({ x, y, vx: Math.cos(a) * power, vy: Math.sin(a) * power - power * 0.7, life: 1, colour, size: 2 + Math.random() * 3 });
    }
  }

  draw(walk: Walk, time: number, steps: number) {
    const { ctx } = this;
    const lead = this.w * (walk.facing > 0 ? 0.34 : 0.56);
    const aim = Math.max(0, Math.min(COURSE.goal + 420 - this.w, walk.x - lead));
    const ease = (rate: number) => 1 - (1 - rate) ** steps;
    this.camX = Math.abs(aim - this.camX) > this.w * 1.5 ? aim : this.camX + (aim - this.camX) * ease(0.08);
    this.camY += (Math.max(0, -walk.y + 175 - this.groundY) - this.camY) * ease(0.1);
    const moving = Math.abs(walk.vx) > 0.4 && !walk.hurt;
    if (moving && walk.grounded) this.phase += 0.22 * steps;
    this.still = moving || !walk.grounded ? 0 : this.still + steps * 16.7;

    ctx.setTransform(this.scale * this.ratio, 0, 0, this.scale * this.ratio, 0, 0);
    this.drawFar();
    ctx.translate(-this.camX, this.groundY + this.camY);
    const shown = (x: number, w: number) => x + w > this.camX - 100 && x < this.camX + this.w + 100;

    this.drawGround();
    for (const puddle of COURSE.puddles) if (shown(puddle.x, puddle.w)) this.drawPuddle(puddle.x, puddle.w, time);
    for (const stand of COURSE.stands) if (shown(stand.x, stand.w)) this.drawStand(stand.x, stand.y, stand.w);
    COURSE.hills.forEach((hill) => { if (shown(hill.x, 120)) this.drawStump(hill.x + 10); });
    COURSE.lanterns.forEach((x, i) => { if (shown(x - 30, 60)) this.drawLantern(x - 32, i <= walk.lantern, time); });
    if (shown(COURSE.goal, 420)) this.drawParty(time);

    COURSE.petals.forEach((petal, i) => {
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
    for (const acorn of walk.acorns) this.drawAcorn(acorn.x, acorn.spin);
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
    const { ctx, far } = this;
    ctx.fillStyle = '#cfe9f6';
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
    ctx.fillStyle = 'rgba(255, 249, 251, 0.34)';
    ctx.fillRect(0, 0, this.w, this.h);
  }

  private drawGround() {
    const { ctx } = this;
    const left = this.camX - 10;
    const width = this.w + 20;
    const deep = this.h;
    // Hedge
    ctx.fillStyle = '#8fbf78';
    for (let i = Math.floor(left / 46) - 1; i * 46 < left + width + 46; i++) {
      ctx.beginPath();
      ctx.arc(i * 46, 2, 25 + rough(i) * 15, Math.PI, 0);
      ctx.fill();
    }
    ctx.fillStyle = '#79b661';
    ctx.fillRect(left, -3, width, deep);
    ctx.fillStyle = '#efd9b4';
    ctx.fillRect(left, 5, width, 30);
    ctx.fillStyle = '#dcc093';
    ctx.fillRect(left, 31, width, 4);
    for (let i = Math.floor(left / 37); i * 37 < left + width; i++) {
      ctx.fillStyle = '#5f9e4b';
      ctx.fillRect(i * 37 + rough(i) * 20, -7, 2, 6);
      ctx.fillRect(i * 37 + rough(i) * 20 + 4, -5, 2, 4);
      ctx.fillStyle = i % 3 ? '#f9b9cf' : '#fff0f5';
      ctx.beginPath();
      ctx.ellipse(i * 37 + rough(i + 9) * 37, 10 + rough(i + 5) * 44, 3.6, 2, rough(i) * 3, 0, TAU);
      ctx.fill();
    }
  }

  private drawPuddle(x: number, w: number, time: number) {
    const { ctx } = this;
    ctx.save();
    ctx.fillStyle = '#4f93bd';
    ctx.beginPath();
    ctx.roundRect(x - 3, 0, w + 6, 30, [5, 5, 22, 22]);
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = '#86c9e8';
    ctx.beginPath();
    ctx.roundRect(x, 4, w, 28, [4, 4, 20, 20]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i * 56 < w; i++) {
      const rx = x + 24 + i * 56 + Math.sin(time * 0.0015 + i) * 7;
      ctx.moveTo(rx, 11 + (i % 2) * 8);
      ctx.lineTo(rx + 20, 11 + (i % 2) * 8);
    }
    ctx.stroke();
    ctx.restore();
  }

  /** A wooden flower-viewing stand under a red cloth, with a cherry bough in a bamboo vase. */
  private drawStand(x: number, y: number, w: number) {
    const { ctx } = this;
    const posts = [x + 16, x + w - 16];
    ctx.lineCap = 'round';
    for (const [colour, extra] of [['#5b3b36', 3], ['#b98a63', 0]] as const) {
      ctx.strokeStyle = colour;
      ctx.beginPath();
      for (let top = y + 30; top < -24; top += 62) {
        const bottom = Math.min(top + 52, -6);
        ctx.moveTo(posts[0], top); ctx.lineTo(posts[1], bottom);
        ctx.moveTo(posts[1], top); ctx.lineTo(posts[0], bottom);
      }
      ctx.lineWidth = 4 + extra;
      ctx.stroke();
      ctx.beginPath();
      for (const post of posts) { ctx.moveTo(post, y + 10); ctx.lineTo(post, 2); }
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
    const under = COURSE.stands.find((b) => walk.y <= b.y && walk.x > b.x && walk.x < b.x + b.w);
    const floor = under ? under.y : 0;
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
      skin: SKINS[0], time, walk: this.phase, moving, airborne: !walk.grounded, vy: walk.vy, idleMs: this.still,
      mood: walk.hurt ? 'HURT' : walk.done ? 'HAPPY' : 'NORMAL', fill: Math.min(1, walk.petals / 60),
    });
    ctx.restore();
  }

  private drawParty(time: number) {
    const { ctx } = this;
    const x = COURSE.goal;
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
    PARTY.forEach(([id, at], i) => {
      ctx.save();
      ctx.translate(x + at, 8 - Math.abs(Math.sin(time * 0.004 + i)) * 4);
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
      const x = this.w + 90 - ((time * speed + rough(i + 40) * 1400) % (this.w + 190));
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
    if (!walk.acorns.some((acorn) => acorn.x > edge && acorn.x < edge + 420)) return;
    const { ctx } = this;
    ctx.save();
    ctx.translate(this.w - 30 + Math.sin(time * 0.012) * 4, this.groundY + this.camY - 24);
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
