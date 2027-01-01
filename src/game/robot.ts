import type { AccessoryId } from './garden';
import { SkinDef } from './types';

/** How the robot is posed for one frame. The origin is between its feet, y points down. */
export interface RobotPose {
  skin: SkinDef;
  accessory?: AccessoryId | null;
  night?: boolean;
  fever?: boolean;
  mood?: 'NORMAL' | 'HAPPY' | 'HURT';
  /** Ambient clock in ms, drives blinking and waving. */
  time?: number;
  /** Walk phase in radians; 0 stands still. */
  walk?: number;
  moving?: boolean;
  airborne?: boolean;
  vy?: number;
  /** How long the robot has been standing still. */
  idleMs?: number;
  /** 0 to 1: how full the basket is. */
  fill?: number;
  basketBounce?: number;
  basketWidth?: number;
}

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const OUTLINE = '#4b4270';
const RAINBOW_HUES = [345, 22, 48, 140, 200, 268];

/** Multiply a #rrggbb colour; above 1 mixes it towards white instead. */
export function tone(hex: string, factor: number): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (v: number) =>
    Math.round(factor > 1 ? v + (255 - v) * Math.min(1, factor - 1) : v * factor);
  return `rgb(${mix(n >> 16)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
}

export function drawBlossom(ctx: Ctx, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#ffe9f1';
  ctx.lineWidth = size * 0.1;
  for (let p = 0; p < 5; p++) {
    ctx.rotate(TAU / 5);
    ctx.fillStyle = '#ff8fb2';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-size * 0.62, -size * 0.35, -size * 0.45, -size, -size * 0.14, -size);
    ctx.lineTo(0, -size * 0.84);
    ctx.lineTo(size * 0.14, -size);
    ctx.bezierCurveTo(size * 0.45, -size, size * 0.62, -size * 0.35, 0, 0);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#ffe07a';
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.22, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function limb(ctx: Ctx, x: number, y: number, angle: number, body: string, pad: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = OUTLINE;
  // Sleeve
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.roundRect(-3, -1, 6, 9.5, 2.8);
  ctx.fill();
  ctx.stroke();
  // Mitten with a thumb
  ctx.fillStyle = pad;
  ctx.beginPath();
  ctx.ellipse(0, 10.5, 4.2, 4.4, 0, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-3.3, 8.9, 1.7, 2.2, 0.5, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function boot(ctx: Ctx, x: number, y: number, angle: number, body: string, pad: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.2;
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.roundRect(-3.2, -9, 6.4, 7, 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = pad;
  ctx.beginPath();
  ctx.roundRect(-4.6, -5.4, 11, 5.6, [3.6, 3.6, 2, 2]);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function face(ctx: Ctx, pose: RobotPose) {
  const c = pose.skin.colors;
  const { time = 0, mood = 'NORMAL', fever, airborne, vy = 0, moving } = pose;
  const colour = mood === 'HURT' ? '#ff8d9c' : pose.night ? c.eyesNight : c.eyesDay;
  const eyeY = -31.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Three little blush strokes, as on the title illustration.
  ctx.strokeStyle = c.cheek;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (const side of [-1, 1]) {
    for (let i = -1; i <= 1; i++) {
      const x = side * 12.4 + i * 2;
      ctx.moveTo(x + 0.6, -27.6);
      ctx.lineTo(x - 0.6, -25);
    }
  }
  ctx.stroke();

  ctx.strokeStyle = colour;
  ctx.fillStyle = colour;
  ctx.lineWidth = 2.1;

  if (mood === 'HURT') {
    // Dizzy spirals
    ctx.lineWidth = 1.4;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      for (let a = 0; a < 11; a += 0.5) {
        const r = a * 0.36;
        const t = a + time * 0.012 * side;
        ctx.lineTo(side * 7.6 + Math.cos(t) * r, eyeY + Math.sin(t) * r);
      }
      ctx.stroke();
    }
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-3.6, -24);
    ctx.quadraticCurveTo(-1.8, -26.4, 0, -24.4);
    ctx.quadraticCurveTo(1.8, -22.6, 3.6, -24.8);
    ctx.stroke();
    return;
  }

  const smiling = mood === 'HAPPY' || fever;
  if (smiling || (moving && !airborne)) {
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(side * 7.6 - 3.5, eyeY + 1.3);
      ctx.quadraticCurveTo(side * 7.6, eyeY - 4.6, side * 7.6 + 3.5, eyeY + 1.3);
    }
    ctx.stroke();
  } else if (time % 3400 < 130) {
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(side * 7.6 - 2.6, eyeY + 0.4);
      ctx.lineTo(side * 7.6 + 2.6, eyeY + 0.4);
    }
    ctx.stroke();
  } else {
    // Open eyes look up while rising and down while falling.
    const look = airborne ? (vy < 0 ? -1.1 : 1) : 0;
    for (const side of [-1, 1]) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.ellipse(side * 7.6, eyeY + look, 2.7, 3.6, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffffffd0';
      ctx.beginPath();
      ctx.arc(side * 7.6 + 0.8, eyeY - 1.4 + look, 0.95, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = colour;
  }

  if (smiling || airborne) {
    ctx.beginPath();
    ctx.moveTo(-3.3, -26.8);
    ctx.lineTo(3.3, -26.8);
    ctx.bezierCurveTo(3.3, -21.6, -3.3, -21.6, -3.3, -26.8);
    ctx.fill();
  } else {
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -27.2, 2.9, Math.PI * 0.14, Math.PI * 0.86);
    ctx.stroke();
  }
}

function basket(ctx: Ctx, pose: RobotPose) {
  const c = pose.skin.colors;
  const { night, fever, fill = 0, basketBounce = 0, basketWidth: bw = 0 } = pose;
  const base = night ? c.basketNight : c.basketDay;
  const line = night ? c.basketLineNight : c.basketLineDay;
  const top = 27 + bw;
  const bottom = 18 + bw * 0.5;
  ctx.save();
  ctx.translate(0, basketBounce * 0.45);

  // Inside of the basket
  ctx.fillStyle = tone(line, 0.6);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(0, -68, top, 5.2, 0, 0, TAU);
  ctx.fill();
  ctx.stroke();

  // A mound that grows with every petal the player has really caught
  const petals = Math.ceil(Math.min(1, fill) * 30);
  const colours = fever ? ['#ffd83d', '#fff0a0', '#ffb732'] : ['#ffb3ca', '#ffdce7', '#ff93b6'];
  ctx.lineWidth = 0.5;
  ctx.strokeStyle = fever ? '#d18b15' : '#e0668f';
  for (let i = 0; i < petals; i++) {
    const row = i < 13 ? 0 : i < 23 ? 1 : 2;
    const inRow = [13, 10, 7][row];
    const slot = i - [0, 13, 23][row];
    const t = ((slot * 5) % inRow) / (inRow - 1) * 2 - 1;
    const x = t * (top - 5 - row * 5);
    const y = -67.4 - row * 2.7 + Math.abs(t) * (row ? 1.6 : 0) + Math.sin(i * 2.3) * 0.8
      + Math.min(0, basketBounce) * 0.35;
    ctx.fillStyle = colours[i % 3];
    ctx.beginPath();
    ctx.ellipse(x, y, 4.4, 2.6, Math.sin(i * 1.9) * 0.9, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }

  // Curved woven wall
  const wall = ctx.createLinearGradient(-top, 0, top, 0);
  wall.addColorStop(0, tone(base, 1.28));
  wall.addColorStop(0.5, base);
  wall.addColorStop(1, tone(base, 0.68));
  const shape = new Path2D();
  shape.moveTo(-top, -67);
  shape.quadraticCurveTo(0, -58, top, -67);
  shape.quadraticCurveTo(top - 2, -52, bottom, -45);
  shape.quadraticCurveTo(0, -41.5, -bottom, -45);
  shape.quadraticCurveTo(-top + 2, -52, -top, -67);
  shape.closePath();
  ctx.fillStyle = wall;
  ctx.fill(shape);
  ctx.save();
  ctx.clip(shape);
  const cols = 9 + Math.round(bw / 4);
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col <= cols; col++) {
      if ((row + col) % 2) continue;
      const t = (col / cols) * 2 - 1;
      const width = top - row * 1.9;
      const sag = (1 - t * t) * 3.6;
      ctx.globalAlpha = c.rainbowBasket ? 0.95 : 0.5;
      ctx.fillStyle = c.rainbowBasket
        ? `hsl(${RAINBOW_HUES[Math.min(5, Math.floor((col / (cols + 1)) * 6))]} ${night ? '55% 66%' : '92% 76%'})`
        : tone(base, 1.5);
      ctx.beginPath();
      ctx.roundRect(t * width - 3, -65.4 + row * 4.3 + sag, 6, 3.1, 1.5);
      ctx.fill();
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = line;
      ctx.fillRect(t * width - 3, -62.3 + row * 4.3 + sag, 6, 0.9);
      ctx.fillRect(t * width + 2.6, -65.4 + row * 4.3 + sag, 0.9, 3.8);
    }
  }
  ctx.restore();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.3;
  ctx.stroke(shape);

  // Bound rim: the bright edge marks where petals are caught
  ctx.lineCap = 'round';
  const rim = (width: number, colour: string) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.ellipse(0, -67.6, top, 5.2, 0, 0.03, Math.PI - 0.03);
    ctx.stroke();
  };
  rim(5.4, OUTLINE);
  rim(3.4, tone(base, night ? 1.35 : 1.45));
  ctx.strokeStyle = line;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  for (let a = 0.25; a < Math.PI - 0.1; a += 0.3) {
    const x = Math.cos(a) * top;
    const y = -67.6 + Math.sin(a) * 5.2;
    ctx.moveTo(x - 0.8, y - 1.6);
    ctx.lineTo(x + 0.8, y + 1.6);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Leaf and flower from the title illustration
  ctx.fillStyle = '#79b64a';
  ctx.beginPath();
  ctx.ellipse(top - 11, -55, 4.6, 2.1, -0.5, 0, TAU);
  ctx.fill();
  drawBlossom(ctx, top - 5, -60, 7);
  ctx.restore();
}

/** Accessories never cover the eyes, the basket opening or its bright rim. */
function accessoryBehind(ctx: Ctx, pose: RobotPose) {
  const { accessory, time = 0, airborne } = pose;
  if (accessory === 'WINGS') {
    const flap = Math.sin(time * (airborne ? 0.022 : 0.005)) * (airborne ? 0.3 : 0.1);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.translate(18, -28);
      ctx.rotate(flap);
      ctx.strokeStyle = '#d9588a';
      ctx.lineWidth = 1;
      for (const [angle, length, colour] of [[0.5, 19, '#ff9fc0'], [0.02, 25, '#ffbdd4'], [-0.5, 28, '#ffe1ec']] as const) {
        ctx.save();
        ctx.rotate(angle);
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(length * 0.3, -10, length * 0.9, -10, length, -2);
        ctx.lineTo(length * 0.9, 0);
        ctx.lineTo(length, 3);
        ctx.bezierCurveTo(length * 0.8, 9, length * 0.3, 7, 0, 0);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
  } else if (accessory === 'SCARF') {
    // The loose end flutters behind
    const wave = Math.sin(time * 0.006) * 3;
    ctx.fillStyle = '#ef5f8d';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-17, -19);
    ctx.quadraticCurveTo(-28, -20 + wave, -36, -14 + wave);
    ctx.lineTo(-33, -7 + wave);
    ctx.quadraticCurveTo(-25, -12 + wave, -16, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function accessoryFront(ctx: Ctx, pose: RobotPose) {
  const { accessory, basketBounce = 0, basketWidth = 0 } = pose;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.1;
  if (accessory === 'RIBBON') {
    ctx.save();
    ctx.translate(0, -14.5);
    ctx.fillStyle = '#ff6f9d';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(side * 6, -8, side * 12, -5.5);
      ctx.quadraticCurveTo(side * 10, 0, side * 12, 5);
      ctx.quadraticCurveTo(side * 6, 6, 0, 0);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#ffd1e0';
    ctx.beginPath();
    ctx.arc(0, 0, 2.8, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (accessory === 'GLASSES') {
    ctx.strokeStyle = '#ffd064';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(side * 7.6 + 6.2, -31.5);
      ctx.arc(side * 7.6, -31.5, 6.2, 0, TAU);
    }
    ctx.moveTo(-1.6, -32.2);
    ctx.quadraticCurveTo(0, -33.6, 1.6, -32.2);
    ctx.stroke();
  } else if (accessory === 'SCARF') {
    ctx.fillStyle = '#ff7fa6';
    ctx.beginPath();
    ctx.roundRect(-21.5, -19.6, 43, 8, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffe3ec';
    for (const x of [-15, -5, 5, 15]) {
      ctx.beginPath();
      ctx.arc(x, -15.6, 1.5, 0, TAU);
      ctx.fill();
    }
  } else if (accessory === 'STRAW_HAT') {
    ctx.save();
    ctx.translate(-22 - basketWidth, -68 + basketBounce * 0.45);
    ctx.rotate(-0.42);
    ctx.fillStyle = '#f2cd76';
    ctx.beginPath();
    ctx.ellipse(0, 0, 12.5, 3.8, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-7, -0.8);
    ctx.quadraticCurveTo(-7, -10.5, 0, -10.5);
    ctx.quadraticCurveTo(7, -10.5, 7, -0.8);
    ctx.quadraticCurveTo(0, 1.6, -7, -0.8);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#ee4f7f';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-6.4, -2.9);
    ctx.quadraticCurveTo(0, -0.7, 6.4, -2.9);
    ctx.stroke();
    ctx.restore();
  }
}

export function drawRobot(ctx: Ctx, pose: RobotPose) {
  const { skin, night, mood = 'NORMAL', time = 0, walk = 0, moving, airborne, vy = 0, idleMs = 0, fever } = pose;
  const c = skin.colors;
  const body = night ? c.bodyNight : c.bodyDay;
  const pad = night ? c.armsNight : c.armsDay;
  ctx.save();
  ctx.lineJoin = 'round';

  const stride = airborne || !moving ? 0 : Math.sin(walk);
  const lift = airborne || !moving ? 0 : Math.cos(walk);
  const breathe = airborne || moving ? 0 : Math.sin(time * 0.0032) * 0.5;

  // Arms: raised on the way up, spread while falling, waving after a rest
  let left = 0.5;
  let right = -0.5;
  if (mood === 'HURT') {
    left = 1.35 + Math.sin(time * 0.03) * 0.15;
    right = -left;
  } else if (airborne) {
    left = vy < 0 ? 2.45 : 1.65 + Math.sin(time * 0.03) * 0.22;
    right = -left;
  } else if (mood === 'HAPPY' || fever) {
    left = 2.2 + Math.sin(time * 0.014) * 0.25;
    right = -left;
  } else if (moving) {
    left = 0.55 + stride * 0.75;
    right = -0.55 + stride * 0.75;
  } else if (idleMs > 1400 && idleMs % 4200 < 2600) {
    right = -2.45 + Math.sin(time * 0.012) * 0.38;
  }

  if (airborne) {
    const kick = vy < 0 ? 1 : 0.35;
    boot(ctx, -9.5, -1.5, 0.55 * kick, body, pad);
    boot(ctx, 9, -3.5 * kick, -0.5 * kick, body, pad);
  } else {
    boot(ctx, -9.5 + stride * 4.5, -Math.max(0, lift) * 3.4, stride * -0.22, body, pad);
    boot(ctx, 8.5 - stride * 4.5, -Math.max(0, -lift) * 3.4, stride * 0.22, body, pad);
  }

  ctx.translate(0, breathe);
  accessoryBehind(ctx, pose);
  limb(ctx, -20, -26, left, body, pad);

  // Body: soft ceramic cube with a shaded side
  const shell = ctx.createLinearGradient(-18, -46, 20, -8);
  if (c.rainbowBody) {
    RAINBOW_HUES.forEach((hue, i) => shell.addColorStop(i / 5, `hsl(${hue} ${night ? '55% 76%' : '95% 87%'})`));
  } else {
    shell.addColorStop(0, tone(body, 1.5));
    shell.addColorStop(0.55, body);
    shell.addColorStop(1, tone(body, 0.76));
  }
  ctx.beginPath();
  ctx.roundRect(-21, -46, 42, 38, 11);
  ctx.fillStyle = shell;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Coloured corner pads
  ctx.fillStyle = pad;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.ellipse(-20, -9, 7.5, 6, 0.5, 0, TAU);
  ctx.ellipse(20, -9, 7.5, 6, -0.5, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;
  // Light from below the blossoms
  ctx.fillStyle = '#ffffff70';
  ctx.beginPath();
  ctx.roundRect(-18.6, -40, 2.4, 20, 1.2);
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.roundRect(-21, -46, 42, 38, 11);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Glass visor reflecting the cherry trees
  const glass = ctx.createLinearGradient(0, -41, 0, -20);
  glass.addColorStop(0, tone(c.faceScreen, 0.8));
  glass.addColorStop(1, tone(c.faceScreen, 1.22));
  ctx.beginPath();
  ctx.roundRect(-17.5, -41, 35, 21, 7);
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#ffa9c738';
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.ellipse(3 + i * 2.3, -40 + (i % 3) * 1.6, 2, 1.3, i, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff1c';
  ctx.beginPath();
  ctx.moveTo(-17, -41);
  ctx.lineTo(-4, -41);
  ctx.lineTo(-12, -20);
  ctx.lineTo(-18, -20);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = tone(body, 0.62);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(-17.5, -41, 35, 21, 7);
  ctx.stroke();

  face(ctx, pose);

  // Chest: cherry blossom, or the accent trim of the other skins
  if (c.accent) {
    ctx.fillStyle = c.accent;
    ctx.beginPath();
    ctx.roundRect(-9, -14.6, 18, 3.2, 1.6);
    ctx.fill();
  } else {
    drawBlossom(ctx, 7.5, -13.6, 4);
  }

  basket(ctx, pose);
  accessoryFront(ctx, pose);
  limb(ctx, 20, -26, right, body, pad);

  if (skin.id === 'SPIRIT') {
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -84 + Math.sin(time * 0.003), 15, 3.4, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}
