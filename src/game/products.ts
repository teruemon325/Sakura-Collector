// What the laboratory makes from the blossoms: cherry juice for the guests and inks for the robot.
import type { VarietyId } from './garden';
import type { SkinDef } from './types';

export type ProductId = 'JUICE' | 'INK';
export type InkId = 'SAKURA' | 'BENI' | 'FUJI' | 'BOTAN' | 'WAKAKUSA' | 'NIJI';
export type DyePart = 'basket' | 'body';
export type Dye = Record<DyePart, InkId | null>;

export interface ProductDef {
  id: ProductId;
  name: string;
  text: string;
  /** How to use it once it is made. */
  use: string;
  fact: string;
  price: number;
  rounds: number;
  stage: number;
}

export const PRODUCTS: ProductDef[] = [
  { id: 'JUICE', name: '桜ジュース', text: 'お客さんにふるまうと、早く仲良くなれるよ。', use: '桜の下に来ているお客さんに、ふるまおう。', fact: '食べものには、塩漬けにした八重桜や大島桜の葉がよく使われます。あの甘い香りは、塩漬けにすると生まれます。', price: 400, rounds: 1, stage: 1 },
  { id: 'INK', name: '桜のインク', text: 'ロボやカゴを、桜の色にそめられるよ。', use: '品種ごとの色が、さくら屋に並んだよ。', fact: '草木染めの桜色は、花びらではなく、花が咲く前の枝や皮を煮出して染めます。', price: 800, rounds: 2, stage: 2 },
];

/** One cup does as much for a friendship as one visit. */
export const JUICE_PRICE = 50;

interface InkDef {
  id: InkId;
  name: string;
  /** The blossoms it is made from. */
  variety: VarietyId;
  price: number;
  /** Day and night colours. */
  body: [string, string];
  strong: [string, string];
  line: [string, string];
}

export const INKS: InkDef[] = [
  { id: 'SAKURA', name: '桜色', variety: 'SOMEI', price: 300, body: ['#ffdbe7', '#d9a9cf'], strong: ['#f29bb9', '#a85f8d'], line: ['#9c3c63', '#4d1f3d'] },
  { id: 'BENI', name: '紅色', variety: 'KAWAZU', price: 500, body: ['#ffb3c9', '#cf7aa2'], strong: ['#e0487c', '#92305f'], line: ['#7a1740', '#3f0f28'] },
  { id: 'FUJI', name: '藤色', variety: 'SHIDARE', price: 800, body: ['#e4d5ff', '#a999d6'], strong: ['#a98be0', '#6a55a0'], line: ['#4b3484', '#2b1d52'] },
  { id: 'BOTAN', name: '牡丹色', variety: 'YAE', price: 1200, body: ['#ffc4ee', '#c886c0'], strong: ['#d95fb4', '#8a3d7c'], line: ['#74205c', '#3f1236'] },
  { id: 'WAKAKUSA', name: '若草色', variety: 'GYOIKO', price: 2000, body: ['#e3f2b8', '#a5b98c'], strong: ['#9cc255', '#5f7f3e'], line: ['#46661c', '#25380f'] },
  { id: 'NIJI', name: '虹色', variety: 'NIJI', price: 4000, body: ['#fffdf5', '#d8d3f2'], strong: ['#c9a6e8', '#85699f'], line: ['#7a5aa0', '#42305c'] },
];

export const getInk = (id: InkId) => INKS.find((ink) => ink.id === id)!;

const dyed = new Map<string, SkinDef>();

/** The skin with its dyed parts. The same dye always gives the same object. */
export function dyeSkin(skin: SkinDef, { basket, body }: Dye): SkinDef {
  if (!basket && !body) return skin;
  const key = `${skin.id}/${basket}/${body}`;
  let result = dyed.get(key);
  if (!result) {
    const colors = { ...skin.colors };
    if (body) {
      const ink = getInk(body);
      [colors.bodyDay, colors.bodyNight] = ink.body;
      [colors.armsDay, colors.armsNight] = ink.strong;
      colors.rainbowBody = body === 'NIJI';
    }
    if (basket) {
      const ink = getInk(basket);
      [colors.basketDay, colors.basketNight] = ink.strong;
      [colors.basketLineDay, colors.basketLineNight] = ink.line;
      colors.rainbowBasket = basket === 'NIJI';
    }
    result = { ...skin, colors };
    dyed.set(key, result);
  }
  return result;
}
