import { drawBlossom, drawRobot } from './robot';
import { getSkinById } from './types';
import type { VisitorId } from './visitors';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const LINE = '#4b4270';

interface Fur {
  coat: string;
  belly: string;
  ears: 'cat' | 'dog' | 'rabbit' | 'round' | 'fox' | 'deer' | 'tuft';
  earInside: string;
  tail?: 'thin' | 'curl' | 'bushy' | 'puff' | 'striped' | 'scut';
}

const FURS: Partial<Record<VisitorId, Fur>> = {
  CAT: { coat: '#fffaf2', belly: '#ffffff', ears: 'cat', earInside: '#ffb9c8', tail: 'thin' },
  RABBIT: { coat: '#fff4f6', belly: '#ffffff', ears: 'rabbit', earInside: '#ffb3c7', tail: 'scut' },
  SHIBA: { coat: '#eaa45c', belly: '#fff6e8', ears: 'dog', earInside: '#fff0dd', tail: 'curl' },
  SQUIRREL: { coat: '#c9793f', belly: '#ffeed8', ears: 'tuft', earInside: '#f6c398', tail: 'bushy' },
  TANUKI: { coat: '#a07a5d', belly: '#f5e3c8', ears: 'round', earInside: '#5d4336', tail: 'striped' },
  FOX: { coat: '#f08f45', belly: '#fff7ee', ears: 'fox', earInside: '#5b3c38', tail: 'puff' },
  DEER: { coat: '#cf9561', belly: '#fff2de', ears: 'deer', earInside: '#ffd5bd', tail: 'scut' },
  LUCKY_CAT: { coat: '#ffd75e', belly: '#fff3bd', ears: 'cat', earInside: '#ff9f8e', tail: 'thin' },
};

function shape(ctx: Ctx, fill: string, draw: () => void, outline = true) {
  ctx.beginPath();
  draw();
  ctx.fillStyle = fill;
  ctx.fill();
  if (outline) ctx.stroke();
}

function eyes(ctx: Ctx, x: number, y: number, time: number, sleepy = false) {
  ctx.save();
  ctx.fillStyle = '#332a52';
  ctx.strokeStyle = '#332a52';
  ctx.lineWidth = 1.6;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    if (sleepy || time % 3700 < 130) {
      ctx.arc(x * side, y - 1, 2.6, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else {
      ctx.ellipse(x * side, y, 2.1, 2.8, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x * side + 0.7, y - 1, 0.8, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#332a52';
    }
  }
  ctx.fillStyle = '#ff8fa8a0';
  ctx.beginPath();
  ctx.ellipse(-x - 3.6, y + 4.6, 2.8, 1.8, 0, 0, TAU);
  ctx.ellipse(x + 3.6, y + 4.6, 2.8, 1.8, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function ears(ctx: Ctx, fur: Fur) {
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    if (fur.ears === 'rabbit') {
      ctx.translate(6, -41);
      ctx.rotate(0.14);
      shape(ctx, fur.coat, () => ctx.ellipse(0, -9, 4.4, 12.5, 0, 0, TAU));
      shape(ctx, fur.earInside, () => ctx.ellipse(0, -8, 2, 8.5, 0, 0, TAU), false);
    } else if (fur.ears === 'round') {
      shape(ctx, fur.coat, () => ctx.arc(11, -42, 5.4, 0, TAU));
      shape(ctx, fur.earInside, () => ctx.arc(11, -41.6, 2.9, 0, TAU), false);
    } else if (fur.ears === 'deer') {
      shape(ctx, fur.coat, () => ctx.ellipse(18, -36, 7.5, 3.8, -0.35, 0, TAU));
      shape(ctx, fur.earInside, () => ctx.ellipse(18, -36, 4.4, 1.8, -0.35, 0, TAU), false);
      ctx.save();
      ctx.strokeStyle = '#8b6242';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(5, -43);
      ctx.lineTo(6.4, -49);
      ctx.stroke();
      ctx.restore();
    } else {
      const tall = fur.ears === 'fox' ? 56 : fur.ears === 'dog' ? 50 : 52;
      const tip = fur.ears === 'tuft' ? 12 : 14;
      shape(ctx, fur.coat, () => {
        ctx.moveTo(4, -42);
        ctx.quadraticCurveTo(9, -tall + 2, tip, -tall);
        ctx.quadraticCurveTo(18, -44, 16, -35);
      });
      shape(ctx, fur.earInside, () => {
        ctx.moveTo(8.4, -42);
        ctx.lineTo(13, -tall + 4.5);
        ctx.lineTo(14.4, -38.5);
      }, false);
    }
    ctx.restore();
  }
}

function tail(ctx: Ctx, fur: Fur, time: number) {
  const wag = Math.sin(time * 0.004) * 0.12;
  ctx.save();
  ctx.translate(12, -6);
  ctx.rotate(wag);
  if (fur.tail === 'thin') {
    for (const [width, colour] of [[6.4, LINE], [4, fur.coat]] as const) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(0, 2);
      ctx.bezierCurveTo(16, 2, 8, -16, 17, -18);
      ctx.stroke();
    }
  } else if (fur.tail === 'bushy') {
    shape(ctx, fur.coat, () => {
      ctx.moveTo(-2, 5);
      ctx.bezierCurveTo(26, 8, 22, -18, 21, -24);
      ctx.bezierCurveTo(19, -40, 1, -36, 4, -26);
      ctx.bezierCurveTo(14, -24, 6, -10, -2, -6);
    });
  } else if (fur.tail === 'puff' || fur.tail === 'striped') {
    shape(ctx, fur.coat, () => ctx.ellipse(12, -6, 7.5, 14, 0.6, 0, TAU));
    if (fur.tail === 'puff') shape(ctx, fur.belly, () => ctx.ellipse(18, -15, 4, 5, 0.6, 0, TAU), false);
    else {
      shape(ctx, fur.earInside, () => ctx.ellipse(13.5, -8.5, 6.8, 2.4, 0.6, 0, TAU), false);
      shape(ctx, fur.earInside, () => ctx.ellipse(18, -15, 4, 4, 0.6, 0, TAU), false);
    }
  } else if (fur.tail === 'curl') {
    shape(ctx, fur.coat, () => ctx.arc(7, -10, 8, 0, TAU));
    shape(ctx, fur.belly, () => ctx.arc(6, -9, 3.6, 0, TAU), false);
  } else if (fur.tail === 'scut') {
    shape(ctx, fur.belly, () => ctx.arc(3, -2, 5, 0, TAU));
  }
  ctx.restore();
}

/** Four-legged friends share one sitting pose; fur, ears, tail and markings set them apart. */
function animal(ctx: Ctx, id: VisitorId, fur: Fur, time: number) {
  tail(ctx, fur, time);
  shape(ctx, fur.coat, () => ctx.ellipse(0, -11, 14.5, 12.5, 0, 0, TAU));
  shape(ctx, fur.belly, () => ctx.ellipse(0, -9, 8.5, 9, 0, 0, TAU), false);
  ears(ctx, fur);
  shape(ctx, fur.coat, () => ctx.ellipse(0, -31, 19, 15.5, 0, 0, TAU));

  // Markings stay inside the head
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, -31, 18.3, 14.8, 0, 0, TAU);
  ctx.clip();
  if (id === 'CAT') {
    shape(ctx, '#f0a04b', () => ctx.ellipse(-13, -42, 10, 9, 0.4, 0, TAU), false);
    shape(ctx, '#5b4a50', () => ctx.ellipse(13, -42, 10, 8, -0.4, 0, TAU), false);
  } else if (id === 'SHIBA' || id === 'FOX') {
    shape(ctx, fur.belly, () => {
      ctx.ellipse(-10, -22, 12, 9, 0.35, 0, TAU);
      ctx.ellipse(10, -22, 12, 9, -0.35, 0, TAU);
    }, false);
    if (id === 'SHIBA') shape(ctx, fur.belly, () => {
      ctx.ellipse(-7, -39, 2.4, 1.6, 0, 0, TAU);
      ctx.ellipse(7, -39, 2.4, 1.6, 0, 0, TAU);
    }, false);
  } else if (id === 'TANUKI') {
    shape(ctx, fur.belly, () => ctx.ellipse(0, -23, 15, 8, 0, 0, TAU), false);
    shape(ctx, '#584036', () => {
      ctx.ellipse(-8.5, -31, 6.6, 5.2, -0.5, 0, TAU);
      ctx.ellipse(8.5, -31, 6.6, 5.2, 0.5, 0, TAU);
    }, false);
    shape(ctx, '#f5e3c8', () => {
      ctx.arc(-7.5, -31, 3.9, 0, TAU);
      ctx.arc(7.5, -31, 3.9, 0, TAU);
    }, false);
  } else {
    shape(ctx, fur.belly, () => ctx.ellipse(0, -23.5, 9.5, 6.5, 0, 0, TAU), false);
  }
  ctx.restore();

  eyes(ctx, 7.5, -31, time, id === 'CAT' || id === 'LUCKY_CAT');
  // Nose and mouth
  shape(ctx, id === 'RABBIT' || id === 'CAT' ? '#f5849f' : '#3d3048', () => ctx.ellipse(0, -27.2, 2, 1.4, 0, 0, TAU), false);
  ctx.save();
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(-1.9, -25.6, 1.9, 0.05 * Math.PI, 0.9 * Math.PI);
  ctx.moveTo(3.8, -25.3);
  ctx.arc(1.9, -25.6, 1.9, 0.1 * Math.PI, 0.95 * Math.PI);
  ctx.stroke();
  ctx.restore();

  // Paws
  const paw = id === 'TANUKI' || id === 'FOX' ? fur.earInside : fur.belly;
  shape(ctx, paw, () => ctx.ellipse(-6.5, -1.6, 5, 3.2, 0, 0, TAU));
  shape(ctx, paw, () => ctx.ellipse(6.5, -1.6, 5, 3.2, 0, 0, TAU));

  if (id === 'DEER') {
    for (const [x, y] of [[-11, -15], [-11.5, -9], [11, -15], [11.5, -9]]) {
      shape(ctx, '#fff2de', () => ctx.arc(x, y, 1.5, 0, TAU), false);
    }
    drawBlossom(ctx, -11, -42, 5.4);
  } else if (id === 'TANUKI') {
    ctx.save();
    ctx.translate(0, -46);
    shape(ctx, '#7cbb4d', () => {
      ctx.moveTo(-8, 1);
      ctx.quadraticCurveTo(0, -9, 9, -2);
      ctx.quadraticCurveTo(2, 5, -8, 1);
    });
    ctx.restore();
  } else if (id === 'SQUIRREL') {
    drawBlossom(ctx, 0, -12, 6);
  } else if (id === 'RABBIT') {
    shape(ctx, '#ffc1d5', () => ctx.ellipse(0, -11, 6, 4.6, 0, 0, TAU));
    shape(ctx, '#76b052', () => ctx.ellipse(0, -8.6, 6.3, 2.4, 0, 0, TAU), false);
  } else if (id === 'LUCKY_CAT') {
    ctx.save();
    ctx.strokeStyle = '#e0453f';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(0, -27, 15, 0.22 * Math.PI, 0.78 * Math.PI);
    ctx.stroke();
    ctx.restore();
    shape(ctx, '#fff3a6', () => ctx.arc(0, -12.4, 3, 0, TAU));
    // The beckoning paw
    ctx.save();
    ctx.translate(17, -20);
    ctx.rotate(0.15 + Math.sin(time * 0.004) * 0.22);
    shape(ctx, fur.coat, () => ctx.roundRect(-4, -21, 8.4, 21, 4.2));
    ctx.restore();
  }
}

function bird(ctx: Ctx, time: number) {
  const peck = Math.max(0, Math.sin(time * 0.003)) * 1.6;
  ctx.translate(0, peck);
  ctx.save();
  ctx.strokeStyle = '#a2603a';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (const x of [-4, 5]) {
    ctx.moveTo(x, -5);
    ctx.lineTo(x, -peck);
    ctx.lineTo(x + 3, -peck);
  }
  ctx.stroke();
  ctx.restore();
  shape(ctx, '#7c5039', () => { ctx.moveTo(-12, -14); ctx.lineTo(-27, -20); ctx.lineTo(-24, -10); ctx.closePath(); });
  shape(ctx, '#fff3e2', () => ctx.ellipse(0, -18, 16, 14.5, 0, 0, TAU));
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, -18, 15.3, 13.8, 0, 0, TAU);
  ctx.clip();
  shape(ctx, '#a5663f', () => ctx.ellipse(0, -32, 19, 9.5, 0, 0, TAU), false);
  shape(ctx, '#4b3836', () => {
    ctx.arc(-9.5, -15.5, 2.6, 0, TAU);
    ctx.arc(9.5, -15.5, 2.6, 0, TAU);
    ctx.ellipse(0, -12.4, 3.4, 2.2, 0, 0, TAU);
  }, false);
  ctx.restore();
  shape(ctx, '#8b5737', () => ctx.ellipse(-12, -14, 5, 7.8, 0.35, 0, TAU));
  eyes(ctx, 6, -20, time);
  shape(ctx, '#4b3836', () => { ctx.moveTo(-2.4, -18.6); ctx.lineTo(2.4, -18.6); ctx.lineTo(0, -15); ctx.closePath(); }, false);
}

function frog(ctx: Ctx, time: number) {
  const hop = Math.max(0, Math.sin(time * 0.0035)) * 3;
  ctx.translate(0, -hop);
  for (const side of [-1, 1]) {
    shape(ctx, '#63ad4b', () => ctx.ellipse(side * 15, -6, 7, 6, side * 0.4, 0, TAU));
    shape(ctx, '#8ed06b', () => ctx.ellipse(side * 9, -1.6, 5.4, 2.6, 0, 0, TAU));
  }
  shape(ctx, '#8ed06b', () => ctx.ellipse(0, -14, 18, 14, 0, 0, TAU));
  shape(ctx, '#f4ffd9', () => ctx.ellipse(0, -7.5, 11, 6.5, 0, 0, TAU), false);
  for (const side of [-1, 1]) {
    shape(ctx, '#8ed06b', () => ctx.arc(side * 9.5, -27, 6.6, 0, TAU));
    shape(ctx, '#ffffff', () => ctx.arc(side * 9.5, -27, 4.3, 0, TAU), false);
    if (time % 3700 < 130) shape(ctx, '#8ed06b', () => ctx.arc(side * 9.5, -27, 4.6, 0, TAU), false);
    else shape(ctx, '#332a52', () => ctx.arc(side * 9.5, -26.6, 2.4, 0, TAU), false);
  }
  ctx.beginPath();
  ctx.arc(0, -19, 7, 0.14 * Math.PI, 0.86 * Math.PI);
  ctx.stroke();
  shape(ctx, '#ff9db090', () => {
    ctx.ellipse(-12, -15, 3, 1.9, 0, 0, TAU);
    ctx.ellipse(12, -15, 3, 1.9, 0, 0, TAU);
  }, false);
  drawBlossom(ctx, 0, -29.5, 5.2);
}

function owl(ctx: Ctx, time: number) {
  const tilt = Math.sin(time * 0.0012) * 0.09;
  for (const side of [-1, 1]) shape(ctx, '#e5a23c', () => ctx.ellipse(side * 6, -1.4, 4.6, 2.4, 0, 0, TAU));
  shape(ctx, '#85694f', () => ctx.ellipse(0, -18, 17, 18, 0, 0, TAU));
  shape(ctx, '#f4e6cd', () => ctx.ellipse(0, -12, 10.5, 11.5, 0, 0, TAU), false);
  ctx.save();
  ctx.strokeStyle = '#b08d68';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (const [x, y] of [[-5, -13], [0, -13], [5, -13], [-2.5, -8], [2.5, -8]]) {
    ctx.moveTo(x - 1.8, y);
    ctx.quadraticCurveTo(x, y + 2.6, x + 1.8, y);
  }
  ctx.stroke();
  ctx.restore();
  for (const side of [-1, 1]) shape(ctx, '#6d543f', () => ctx.ellipse(side * 15, -16, 4.6, 11, side * 0.16, 0, TAU));
  ctx.save();
  ctx.translate(0, -31);
  ctx.rotate(tilt);
  for (const side of [-1, 1]) {
    shape(ctx, '#85694f', () => { ctx.moveTo(side * 5, -10); ctx.lineTo(side * 15, -17); ctx.lineTo(side * 15, -4); });
  }
  shape(ctx, '#85694f', () => ctx.ellipse(0, 0, 17, 12.5, 0, 0, TAU));
  for (const side of [-1, 1]) {
    shape(ctx, '#f9edd6', () => ctx.arc(side * 7, 0, 7.2, 0, TAU), false);
    if (time % 4300 < 160) {
      ctx.beginPath();
      ctx.arc(side * 7, -1, 3.4, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
    } else {
      shape(ctx, '#ffc53d', () => ctx.arc(side * 7, 0, 4.8, 0, TAU), false);
      shape(ctx, '#332a52', () => ctx.arc(side * 7, 0, 2.9, 0, TAU), false);
      shape(ctx, '#ffffff', () => ctx.arc(side * 7 + 1, -1.2, 1, 0, TAU), false);
    }
  }
  shape(ctx, '#e5a23c', () => { ctx.moveTo(-2.4, 2.6); ctx.lineTo(2.4, 2.6); ctx.lineTo(0, 7); ctx.closePath(); });
  ctx.restore();
}

/** The origin is between the feet; visitors are about 44 wide and 58 tall. */
export function drawVisitor(ctx: Ctx, id: VisitorId, time: number) {
  ctx.save();
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = LINE;
  const fur = FURS[id];
  if (fur) {
    ctx.scale(1, 1 + Math.sin(time * 0.003) * 0.012);
    animal(ctx, id, fur, time);
  } else if (id === 'SPARROW') bird(ctx, time);
  else if (id === 'FROG') frog(ctx, time);
  else if (id === 'OWL') owl(ctx, time);
  else {
    ctx.scale(0.68, 0.68);
    drawRobot(ctx, { skin: getSkinById('CLASSIC'), time, idleMs: time, fill: 0.02 });
  }
  ctx.restore();
}
