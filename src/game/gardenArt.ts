import { drawBlossom, drawRobot } from './robot';
import type { CareId, DecorId, AccessoryId } from './garden';
import type { ProductId } from './products';
import type { SkinDef } from './types';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const LINE = '#4b4270';

function fill(ctx: Ctx, colour: string, draw: () => void, outline = true) {
  ctx.beginPath();
  draw();
  ctx.fillStyle = colour;
  ctx.fill();
  if (outline) ctx.stroke();
}

function glow(ctx: Ctx, x: number, y: number, r: number, colour: string) {
  const light = ctx.createRadialGradient(x, y, 1, x, y, r);
  light.addColorStop(0, colour);
  light.addColorStop(1, '#ffd98000');
  ctx.fillStyle = light;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** Each decoration is drawn from its base point, as it stands in the garden. */
export function drawDecor(ctx: Ctx, id: DecorId, time: number, lit: boolean) {
  ctx.save();
  ctx.lineWidth = 1.3;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = LINE;
  if (id === 'DANGO') {
    fill(ctx, '#f7f2ea', () => ctx.ellipse(0, -2, 17, 5, 0, 0, TAU));
    for (const [x, tilt] of [[-6, -0.12], [5, 0.12]]) {
      ctx.save();
      ctx.translate(x, -4);
      ctx.rotate(tilt);
      ctx.strokeStyle = '#b98449';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 1);
      ctx.lineTo(0, -32);
      ctx.stroke();
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 1.2;
      ['#a5d078', '#fffdf6', '#ff9fbe'].forEach((colour, i) => {
        fill(ctx, colour, () => ctx.arc(0, -6 - i * 8.6, 5, 0, TAU));
        fill(ctx, '#ffffff90', () => ctx.arc(-1.6, -7.6 - i * 8.6, 1.3, 0, TAU), false);
      });
      ctx.restore();
    }
  } else if (id === 'TEA') {
    // Umbrella
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = '#6d4630';
    ctx.beginPath();
    ctx.moveTo(-16, -4);
    ctx.lineTo(-16, -84);
    ctx.stroke();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = LINE;
    fill(ctx, '#e2434f', () => {
      ctx.moveTo(-56, -62);
      ctx.quadraticCurveTo(-44, -88, -16, -94);
      ctx.quadraticCurveTo(12, -88, 24, -62);
      for (let i = 0; i < 5; i++) ctx.quadraticCurveTo(16 - i * 16, -67, 8 - i * 16, -62);
    });
    ctx.strokeStyle = '#fff3e6b0';
    ctx.beginPath();
    for (const x of [-40, -24, -8, 8]) {
      ctx.moveTo(-16, -94);
      ctx.quadraticCurveTo((x - 16) / 2, -84, x, -63);
    }
    ctx.stroke();
    ctx.strokeStyle = LINE;
    // Bench with red felt
    for (const x of [-27, 23]) fill(ctx, '#a06a42', () => ctx.rect(x, -11, 5, 11));
    fill(ctx, '#d9303f', () => ctx.roundRect(-33, -20, 66, 11, 2));
    fill(ctx, '#f0616b', () => ctx.roundRect(-33, -20, 66, 4, 2), false);
    // Tea bowl
    fill(ctx, '#5d7f8f', () => { ctx.moveTo(4, -27); ctx.quadraticCurveTo(5, -19, 10, -19.5); ctx.quadraticCurveTo(15, -19, 16, -27); ctx.closePath(); });
    fill(ctx, '#8fc15c', () => ctx.ellipse(10, -27, 6, 1.7, 0, 0, TAU));
    ctx.strokeStyle = '#ffffffb0';
    ctx.beginPath();
    for (const x of [8, 12]) {
      const sway = Math.sin(time * 0.003 + x) * 2;
      ctx.moveTo(x, -31);
      ctx.quadraticCurveTo(x + sway, -36, x - sway, -41);
    }
    ctx.stroke();
  } else if (id === 'LANTERNS') {
    const sag = (x: number) => 26 + Math.sin((x / 400) * Math.PI) * 26;
    ctx.strokeStyle = '#6b5566';
    ctx.beginPath();
    for (let x = -4; x <= 404; x += 12) ctx.lineTo(x, sag(x));
    ctx.stroke();
    ctx.strokeStyle = LINE;
    for (let i = 0; i < 7; i++) {
      const x = 28 + i * 57.3;
      ctx.save();
      ctx.translate(x, sag(x));
      ctx.rotate(Math.sin(time * 0.0014 + i) * 0.07);
      if (lit) glow(ctx, 0, 17, 34, '#ffd070c0');
      fill(ctx, i % 2 ? '#fff6e6' : '#ff7f9f', () => ctx.ellipse(0, 17, 10.5, 12.5, 0, 0, TAU));
      if (lit) fill(ctx, '#ffe89a90', () => ctx.ellipse(0, 18, 7, 9, 0, 0, TAU), false);
      ctx.strokeStyle = '#4b427040';
      ctx.beginPath();
      for (const y of [11, 17, 23]) { ctx.moveTo(-9, y); ctx.quadraticCurveTo(0, y + 2, 9, y); }
      ctx.stroke();
      ctx.strokeStyle = LINE;
      for (const y of [2.5, 28]) fill(ctx, '#3f3550', () => ctx.roundRect(-5, y, 10, 3.6, 1), false);
      drawBlossom(ctx, 0, 17, 4.6);
      ctx.restore();
    }
  } else if (id === 'KOINOBORI') {
    fill(ctx, '#c6a07c', () => ctx.rect(-2, -226, 4, 226));
    ctx.save();
    ctx.translate(0, -230);
    ctx.rotate(time * 0.0016);
    for (let i = 0; i < 6; i++) { ctx.rotate(TAU / 6); fill(ctx, i % 2 ? '#ffd257' : '#ff7f8e', () => ctx.ellipse(0, -6, 2.6, 5.6, 0, 0, TAU)); }
    ctx.restore();
    [['#4d5a86', '#8796c4', 78], ['#e9536b', '#ffa3ae', 66], ['#4b9fd0', '#a2d9f2', 54]].forEach(([dark, light, size], i) => {
      const length = size as number;
      const wave = (t: number) => Math.sin(time * 0.0036 - t * 4 + i) * 5 * t;
      const y = -210 + i * 33;
      const half = 9.5 - i;
      const edge = (side: number) => {
        for (let n = 0; n <= 8; n++) {
          const t = side > 0 ? 1 - n / 8 : n / 8;
          const width = half * (1 - t * 0.45) * (t > 0.86 ? 1.35 : 1);
          ctx.lineTo(-2 - t * length, y + wave(t) + t * 7 + side * width);
        }
      };
      fill(ctx, dark as string, () => {
        edge(-1);
        ctx.lineTo(-2 - length * 0.88, y + wave(0.88) + 6);
        edge(1);
        ctx.closePath();
      });
      for (const t of [0.34, 0.5, 0.66]) {
        fill(ctx, light as string, () => ctx.ellipse(-2 - t * length, y + wave(t) + t * 7, 4.4, half * 0.55, 0, 0, TAU), false);
      }
      fill(ctx, '#ffffff', () => ctx.arc(-11, y + 1, 4, 0, TAU));
      fill(ctx, '#2b2440', () => ctx.arc(-11.5, y + 1, 2, 0, TAU), false);
    });
  } else if (id === 'BRIDGE') {
    fill(ctx, lit ? '#3b568f' : '#8fd3ec', () => ctx.ellipse(0, -4, 52, 11, 0, 0, TAU));
    ctx.strokeStyle = '#ffffff90';
    ctx.beginPath();
    for (const [x, y] of [[-30, -3], [24, 1]]) {
      const drift = Math.sin(time * 0.001 + x) * 4;
      ctx.moveTo(x + drift - 7, y);
      ctx.lineTo(x + drift + 7, y);
    }
    ctx.stroke();
    ctx.strokeStyle = LINE;
    const arch = (lift: number) => { ctx.moveTo(-45, -6 - lift); ctx.quadraticCurveTo(0, -42 - lift, 45, -6 - lift); };
    fill(ctx, '#c93443', () => {
      arch(0);
      ctx.lineTo(39, -4);
      ctx.quadraticCurveTo(0, -31, -39, -4);
      ctx.closePath();
    });
    for (const x of [-40, -20, 0, 20, 40]) {
      const y = -6 - 18 * (1 - (x / 45) ** 2);
      fill(ctx, '#e5505c', () => ctx.rect(x - 2, y - 15, 4, 15));
      fill(ctx, '#f6c34c', () => ctx.arc(x, y - 16, 2.6, 0, TAU));
    }
    for (const [width, colour] of [[4.6, LINE], [2.6, '#ec5f69']] as const) {
      ctx.lineWidth = width;
      ctx.strokeStyle = colour;
      ctx.beginPath();
      arch(10);
      ctx.stroke();
    }
    for (let i = 0; i < 4; i++) {
      const x = ((time * 0.006 + i * 27) % 96) - 48;
      fill(ctx, '#ffc2d8', () => ctx.ellipse(x, 1 + (i % 2) * 3, 3, 1.5, i, 0, TAU), false);
    }
  } else {
    for (let i = 0; i < 5; i++) {
      const y = -i * 27;
      const w = 27 - i * 3.2;
      fill(ctx, '#fff1dc', () => ctx.rect(-w * 0.68, y - 17, w * 1.36, 17));
      fill(ctx, lit ? '#ffdf7e' : '#8c5a4c', () => ctx.rect(-4, y - 13, 8, 13));
      fill(ctx, '#cf4650', () => {
        for (const x of [-w * 0.68, w * 0.68 - 3]) ctx.rect(x, y - 17, 3, 17);
      }, false);
      fill(ctx, '#56617f', () => {
        ctx.moveTo(-w - 9, y - 13);
        ctx.quadraticCurveTo(-w * 0.8, y - 17, -w * 0.5, y - 27);
        ctx.lineTo(w * 0.5, y - 27);
        ctx.quadraticCurveTo(w * 0.8, y - 17, w + 9, y - 13);
        ctx.closePath();
      });
    }
    fill(ctx, '#e7b84c', () => ctx.rect(-1.4, -161, 2.8, 26));
    for (let i = 0; i < 4; i++) fill(ctx, '#f6d173', () => ctx.ellipse(0, -141 - i * 5, 4.4 - i * 0.7, 1.6, 0, 0, TAU));
  }
  ctx.restore();
}

/** The tool of one care, about 44 units wide around the origin. */
export function drawCareTool(ctx: Ctx, id: CareId) {
  ctx.save();
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = LINE;
  if (id === 'WATER') {
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(-9, -1, 10, 0.55 * Math.PI, 1.5 * Math.PI);
    ctx.stroke();
    ctx.lineWidth = 1.6;
    fill(ctx, '#ff9dbb', () => { ctx.moveTo(6, 5); ctx.lineTo(19, -10); ctx.lineTo(22, -7); ctx.lineTo(9, 11); ctx.closePath(); });
    fill(ctx, '#ffcf63', () => ctx.ellipse(21, -9.5, 6.4, 3, -0.85, 0, TAU));
    fill(ctx, '#ff85aa', () => ctx.roundRect(-12, -9, 22, 23, 4));
    fill(ctx, '#ffb9ce', () => ctx.ellipse(-1, -9, 11, 3, 0, 0, TAU));
    drawBlossom(ctx, -1, 4, 6);
  } else if (id === 'FERTILIZER') {
    fill(ctx, '#f3ddb3', () => { ctx.moveTo(-14, -11); ctx.quadraticCurveTo(-18, 6, -14, 17); ctx.lineTo(14, 17); ctx.quadraticCurveTo(18, 6, 14, -11); ctx.closePath(); });
    fill(ctx, '#f9ecce', () => { ctx.moveTo(-14, -11); ctx.lineTo(-10, -19); ctx.lineTo(-3, -14); ctx.lineTo(3, -19); ctx.lineTo(10, -14); ctx.lineTo(14, -11); ctx.closePath(); });
    fill(ctx, '#7db956', () => ctx.roundRect(-10, -4, 20, 14, 3));
    drawBlossom(ctx, 0, 3, 5.4);
  } else if (id === 'SOIL') {
    fill(ctx, '#8a5a3c', () => { ctx.moveTo(-21, 16); ctx.quadraticCurveTo(-14, -5, 0, -5); ctx.quadraticCurveTo(14, -5, 21, 16); ctx.closePath(); });
    for (const [x, y] of [[-8, 8], [3, 4], [10, 11], [-2, 12]]) fill(ctx, '#b98560', () => ctx.arc(x, y, 2, 0, TAU), false);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#a8703f';
    ctx.beginPath();
    ctx.moveTo(4, -1);
    ctx.lineTo(13, -19);
    ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = LINE;
    fill(ctx, '#7cc062', () => { ctx.ellipse(-6, -10, 5.4, 2.6, 0.6, 0, TAU); });
    fill(ctx, '#98d37a', () => { ctx.ellipse(1, -12, 5.4, 2.6, -0.7, 0, TAU); });
  } else if (id === 'MEDICINE') {
    fill(ctx, '#d9f3ff', () => ctx.roundRect(-10, -5, 20, 23, 6));
    fill(ctx, '#79d0c3', () => ctx.roundRect(-9, 4, 18, 13, 5), false);
    fill(ctx, '#ff8dab', () => { ctx.moveTo(-5, -5); ctx.lineTo(-5, -15); ctx.lineTo(13, -17); ctx.lineTo(13, -12); ctx.lineTo(5, -11); ctx.lineTo(5, -5); ctx.closePath(); });
    fill(ctx, '#ffffff', () => { ctx.rect(-2, 4, 4, 11); ctx.rect(-5.5, 7.5, 11, 4); }, false);
  } else {
    ctx.lineWidth = 3.2;
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#f2718f';
      ctx.beginPath();
      ctx.ellipse(side * 8, 11, 5.4, 6.6, side * -0.4, 0, TAU);
      ctx.stroke();
    }
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = LINE;
    for (const side of [-1, 1]) fill(ctx, '#dfe5ee', () => { ctx.moveTo(side * -6, 6); ctx.lineTo(side * 9, -20); ctx.lineTo(side * -1, 4); ctx.closePath(); });
    fill(ctx, '#ffcf63', () => ctx.arc(0, 0, 2.6, 0, TAU));
  }
  ctx.restore();
}

export const CARE_MS = 2400;

/** The robot walks in and looks after the roots; `t` runs from 0 to 1. */
export function drawCareScene(ctx: Ctx, id: CareId, t: number, time: number, skin: SkinDef, accessory: AccessoryId | null, ground: number) {
  const arrive = Math.min(1, t / 0.18);
  const x = 30 + 80 * arrive;
  const work = Math.max(0, Math.min(1, (t - 0.18) / 0.6));
  const working = work > 0 && work < 1;
  ctx.save();
  ctx.globalAlpha = Math.min(1, arrive * 2, (1 - t) * 8);
  ctx.save();
  ctx.translate(x, ground + 32);
  drawRobot(ctx, { skin, accessory, time, mood: 'HAPPY', fill: 0.3, moving: arrive < 1, walk: time * 0.016 });
  ctx.restore();

  const high = id === 'MEDICINE' || id === 'PRUNE';
  const toolX = x + 38;
  const toolY = ground + (high ? -32 : -6);
  ctx.save();
  ctx.translate(toolX, toolY);
  ctx.rotate(working ? (id === 'WATER' || id === 'FERTILIZER' ? 0.5 : 0) + Math.sin(time * 0.012) * 0.14 : 0);
  drawCareTool(ctx, id);
  ctx.restore();

  if (working) {
    const style = {
      WATER: ['#6fc8f2', '#b5e6ff'], FERTILIZER: ['#c8964f', '#f0d08a'], SOIL: ['#8a5a3c', '#bb8a63'],
      MEDICINE: ['#bdf1e6', '#ffffff'], PRUNE: ['#8fc76a', '#ffb7cf'],
    }[id];
    for (let i = 0; i < 16; i++) {
      const p = (time * 0.0014 + i / 16) % 1;
      const px = toolX + 20 + p * (high ? 58 : 34) + (i % 5) * 3;
      const py = id === 'MEDICINE' ? toolY - 16 - p * 60 + (i % 4) * 9
        : id === 'PRUNE' ? toolY - 60 + p * 92 + (i % 3) * 8
          : toolY - 4 + p * p * 44 - (id === 'SOIL' ? Math.sin(p * Math.PI) * 24 : 0);
      ctx.globalAlpha = (1 - p) * 0.95;
      ctx.fillStyle = style[i % 2];
      ctx.beginPath();
      ctx.ellipse(px, py, id === 'MEDICINE' ? 4.5 : 2.5, id === 'WATER' ? 4 : 2.4, p * 3, 0, TAU);
      ctx.fill();
    }
  }
  // Thankful sparkles in the crown
  if (t > 0.5) {
    for (let i = 0; i < 14; i++) {
      const p = (t - 0.5) * 2;
      const a = i * 2.4;
      const r = 30 + (i % 5) * 20;
      const size = Math.sin(Math.min(1, p) * Math.PI) * (3 + (i % 3) * 1.6);
      const sx = 200 + Math.cos(a) * r;
      const sy = ground - 125 + Math.sin(a) * r * 0.75 - p * 16;
      ctx.globalAlpha = 1;
      ctx.fillStyle = i % 2 ? '#fff6b8' : '#ffffff';
      ctx.beginPath();
      for (let k = 0; k < 8; k++) ctx.lineTo(sx + Math.cos(k * TAU / 8) * (k % 2 ? size * 0.35 : size * 1.6), sy + Math.sin(k * TAU / 8) * (k % 2 ? size * 0.35 : size * 1.6));
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

/** A bottle of ink or a glass of juice, about 44 units high around the origin. */
export function drawProduct(ctx: Ctx, id: ProductId, colour = '#f58bb0') {
  ctx.save();
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = LINE;
  if (id === 'JUICE') {
    fill(ctx, '#ffffffb0', () => { ctx.moveTo(-13, -12); ctx.lineTo(13, -12); ctx.lineTo(10, 20); ctx.lineTo(-10, 20); ctx.closePath(); });
    fill(ctx, '#ffa3c0', () => { ctx.moveTo(-12, -5); ctx.lineTo(12, -5); ctx.lineTo(9.4, 18.6); ctx.lineTo(-9.4, 18.6); ctx.closePath(); }, false);
    fill(ctx, '#ffd0df', () => ctx.ellipse(0, -5, 12, 2.6, 0, 0, TAU), false);
    for (const [x, y] of [[-5, 8], [4, 3], [5, 13], [-2, 14]]) fill(ctx, '#fff0f5', () => ctx.arc(x, y, 1.4, 0, TAU), false);
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = '#7dc36a';
    ctx.beginPath();
    ctx.moveTo(1, 6);
    ctx.lineTo(7, -21);
    ctx.lineTo(13, -22);
    ctx.stroke();
    drawBlossom(ctx, -8, -12, 7);
  } else {
    const rainbow = ctx.createLinearGradient(-15, 0, 15, 0);
    ['#ff9db8', '#ffc08a', '#ffe585', '#a5e8b8', '#9fd8f7', '#cdb0f5'].forEach((c, i) => rainbow.addColorStop(i / 5, c));
    fill(ctx, '#f4f8ff', () => { ctx.roundRect(-17, -6, 34, 26, 7); });
    ctx.fillStyle = colour === 'rainbow' ? rainbow : colour;
    ctx.beginPath();
    ctx.roundRect(-15, 0, 30, 18, 5);
    ctx.fill();
    fill(ctx, '#f4f8ff', () => ctx.rect(-8, -11, 16, 6));
    fill(ctx, '#b9814f', () => ctx.roundRect(-10, -20, 20, 10, 3));
    fill(ctx, '#fffaf2', () => ctx.roundRect(-9, 3, 18, 11, 2));
    drawBlossom(ctx, 0, 9, 4.6);
  }
  ctx.restore();
}
