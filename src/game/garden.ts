// What petals are spent on: caring for the tree, decorations and the robot's accessories.
import { getTreeProgress, TREE_STAGES } from './tree';
import { Dye, DyePart, dyeSkin, getInk, InkId, INKS, JUICE_PRICE, ProductId, PRODUCTS } from './products';
import { friendPoints } from './visitors';
import type { VisitorId } from './visitors';
import { count } from './read';
import type { SaveData, SkinId } from './types';
import { getSkinById } from './types';

export type CareId = 'WATER' | 'FERTILIZER' | 'SOIL' | 'MEDICINE' | 'PRUNE';
export type VarietyId = 'SOMEI' | 'KAWAZU' | 'SHIDARE' | 'YAE' | 'GYOIKO' | 'NIJI';
/** A variety to breed, a product to invent, or a care whose tool gets better. */
export type ResearchId = VarietyId | ProductId | CareId;
export type DecorId = 'DANGO' | 'TEA' | 'LANTERNS' | 'KOINOBORI' | 'BRIDGE' | 'PAGODA';
export type AccessoryId = 'RIBBON' | 'GLASSES' | 'SCARF' | 'STRAW_HAT' | 'WINGS';

export interface CareDef {
  id: CareId;
  name: string;
  /** What the tree says when it wants this. */
  wish: string;
  thanks: string;
  /** A true fact about looking after real cherry trees. */
  fact: string;
  base: number;
  /** Growth for each petal spent. */
  rate: number;
  /** First tree stage that asks for it. */
  stage: number;
}

export const CARES: CareDef[] = [
  { id: 'WATER', name: '桜のじょうろ', wish: 'のどが かわいたな…', thanks: 'ごくごく…おいしい！', fact: '植えたばかりの若い桜は根が浅いので、土がかわいたらたっぷり水をあげます。', base: 10, rate: 1, stage: 0 },
  { id: 'FERTILIZER', name: 'お礼の肥料', wish: 'おなかが すいたよ', thanks: '元気がわいてきた！', fact: '花が終わったあと「きれいに咲いてくれてありがとう」とあげる肥料を「お礼肥」といいます。', base: 40, rate: 1.05, stage: 0 },
  { id: 'SOIL', name: 'ふかふかの土', wish: '根元の土が かたいな', thanks: '根っこが のびのび！', fact: '桜の根は浅いところに広がります。根元を何度も踏むと、土が固まって弱ってしまいます。', base: 60, rate: 0.8, stage: 1 },
  { id: 'MEDICINE', name: '木のお薬', wish: '葉っぱに 虫がいるよ', thanks: 'すっきりした！', fact: '桜の葉は虫にも人気です。木のお医者さん「樹木医」が、虫や病気から桜を守っています。', base: 50, rate: 1.05, stage: 2 },
  { id: 'PRUNE', name: '枝のお手入れ', wish: '枝が こみあってきたよ', thanks: '風が気持ちいい！', fact: '「桜切るばか、梅切らぬばか」。桜は切り口から傷みやすいので、枝を切ったら薬をぬって守ります。', base: 100, rate: 1.1, stage: 3 },
];

export const getCare = (id: CareId) => CARES.find((care) => care.id === id)!;

/** A bigger tree drinks more: prices and growth rise together with the stage. */
const TREE_SIZE = [1, 2, 3, 4, 5, 6, 6];
const SOIL_CARES = 3;
export const SOIL_BONUS = 1.5;
export const WISH_BONUS = 2;

export interface GardenState {
  /** Growth of the tree. It never goes down. */
  growth: number;
  /** What the tree would like now. */
  wish: CareId | null;
  /** Cares left that profit from soft soil. */
  softSoil: number;
  decor: DecorId[];
  /** Owned decorations standing in the garden. */
  placed: DecorId[];
  accessories: AccessoryId[];
  wearing: AccessoryId | null;
  /** Varieties that can be grafted onto the tree. */
  varieties: VarietyId[];
  variety: VarietyId;
  /** Improvements made to each care, 0 to MAX_TOOL. */
  tools: Partial<Record<CareId, number>>;
  /** One research at a time; `left` rounds of play finish it. */
  research: { id: ResearchId; left: number } | null;
  /** The last discovery, until the next research starts. */
  found: ResearchId | null;
  products: ProductId[];
  inks: InkId[];
  dye: Dye;
}

export const newGarden = (growth = 0): GardenState => ({
  growth, wish: 'WATER', softSoil: 0, decor: [], placed: [], accessories: [], wearing: null,
  varieties: ['SOMEI'], variety: 'SOMEI', tools: {}, research: null, found: null,
  products: [], inks: [], dye: { basket: null, body: null },
});

export interface ShopItem<Id extends string> {
  id: Id;
  name: string;
  text: string;
  price: number;
  /** Tree stage that brings it into the shop. */
  stage: number;
}

export const DECORS: ShopItem<DecorId>[] = [
  { id: 'DANGO', name: '三色だんご', text: '花より だんご？どっちも大事！', price: 120, stage: 0 },
  { id: 'TEA', name: '赤いお茶席', text: '大きな傘の下で、ひとやすみ。', price: 400, stage: 1 },
  { id: 'LANTERNS', name: '花見ちょうちん', text: '夜桜になると、ほんのり明かりがともるよ。', price: 700, stage: 2 },
  { id: 'KOINOBORI', name: 'こいのぼり', text: '春風を食べて、空をすいすい。', price: 1000, stage: 3 },
  { id: 'BRIDGE', name: '小さな太鼓橋', text: '池にうつる赤い橋。花びらも流れてくるよ。', price: 1500, stage: 4 },
  { id: 'PAGODA', name: '五重塔', text: 'さくら屋じまんの大作。庭の景色が変わるよ。', price: 5000, stage: 4 },
];

export const ACCESSORIES: ShopItem<AccessoryId>[] = [
  { id: 'RIBBON', name: '春色リボン', text: '胸元に、ふんわり結んだリボン。', price: 200, stage: 0 },
  { id: 'GLASSES', name: '丸めがね', text: '花びらが よく見える…気がする！', price: 300, stage: 0 },
  { id: 'SCARF', name: '桜のマフラー', text: '花冷えの日も、これでぽかぽか。', price: 500, stage: 1 },
  { id: 'STRAW_HAT', name: 'ちび麦わら帽子', text: 'カゴのふちに、ちょこんとのせて。', price: 800, stage: 2 },
  { id: 'WINGS', name: '桜の羽', text: '花びらを重ねた羽。気分は春の妖精。', price: 2500, stage: 4 },
];

export interface VarietyDef {
  id: VarietyId;
  name: string;
  /** Rarity in stars. */
  stars: number;
  text: string;
  fact: string;
  price: number;
  rounds: number;
  stage: number;
}

export const VARIETIES: VarietyDef[] = [
  { id: 'SOMEI', name: '染井吉野', stars: 0, text: '淡いピンクの、おなじみの桜。', fact: '江戸時代の終わりごろから広まりました。接ぎ木で増やすので、日本中の染井吉野は同じ木の分身です。', price: 0, rounds: 0, stage: 0 },
  { id: 'KAWAZU', name: '河津桜', stars: 1, text: '濃いピンクの、早起きな桜。', fact: '静岡県の河津町で見つかった桜です。2月ごろから咲きはじめ、1か月ほど楽しめます。', price: 600, rounds: 2, stage: 2 },
  { id: 'SHIDARE', name: 'しだれ桜', stars: 2, text: '花の枝が、滝のように流れる桜。', fact: '枝がやわらかく垂れる桜です。長生きの木が多く、樹齢千年をこえるといわれる名木もあります。', price: 1500, rounds: 3, stage: 3 },
  { id: 'YAE', name: '八重桜', stars: 2, text: '花びらが何枚も重なった、ふわふわの桜。', fact: '八重桜の「関山」は、1つの花に20〜50枚もの花びらがあります。塩漬けは桜湯に使われます。', price: 2500, rounds: 3, stage: 4 },
  { id: 'GYOIKO', name: '御衣黄', stars: 3, text: '緑色の花が咲く、めずらしい桜。', fact: '「ぎょいこう」と読む、本当にある桜です。名前は、昔の貴族の着物の色から。咲き進むと、花の中心が赤くなります。', price: 4000, rounds: 3, stage: 5 },
  { id: 'NIJI', name: '虹色桜', stars: 4, text: 'だれも見たことのない、幻の桜。', fact: 'このゲームの中にだけ咲く桜です。本物の桜の色は、ピンクや白、黄緑など。虹色が咲くのは、カゴロボの研究所だけ！', price: 8000, rounds: 3, stage: 6 },
];

export const getVariety = (id: VarietyId) => VARIETIES.find((variety) => variety.id === id)!;

export const MAX_TOOL = 2;
/** Extra growth for each improvement. */
export const TOOL_BONUS = 0.25;
const TOOL_PREFIX = ['', '特製・', '名人の'];

export const toolLevel = (garden: GardenState, id: CareId) => garden.tools[id] ?? 0;
export const toolName = (id: CareId, level: number) => `${TOOL_PREFIX[level]}${getCare(id).name}`;

/** What a research needs, or null when there is nothing left to find out. */
export function researchPlan(garden: GardenState, id: ResearchId) {
  const variety = VARIETIES.find((v) => v.id === id);
  if (variety) {
    return garden.varieties.includes(variety.id)
      ? null
      : { name: variety.name, price: variety.price, rounds: variety.rounds, stage: variety.stage };
  }
  const product = PRODUCTS.find((p) => p.id === id);
  if (product) return garden.products.includes(product.id) ? null : product;
  const care = getCare(id as CareId);
  const level = toolLevel(garden, care.id);
  if (level >= MAX_TOOL) return null;
  return {
    name: toolName(care.id, level + 1),
    price: [300, 1200][level],
    rounds: level + 1,
    stage: Math.max(care.stage, [1, 3][level]),
  };
}

/** What the garden still lacks for a research, or null when it can begin. */
export function researchNeeds(garden: GardenState, id: ResearchId): string | null {
  const plan = researchPlan(garden, id);
  if (plan && treeStage(garden) < plan.stage) return `桜の木が「${TREE_STAGES[plan.stage].name}」になると研究できる`;
  if (id === 'NIJI' && VARIETIES.some((v) => v.id !== 'NIJI' && !garden.varieties.includes(v.id))) {
    return 'ほかの品種をぜんぶ見つけると研究できる';
  }
  return null;
}

export function startResearch(save: SaveData, id: ResearchId): SaveData {
  const { garden } = save;
  const plan = researchPlan(garden, id);
  if (!plan || garden.research || save.totalPetals < plan.price || researchNeeds(garden, id)) return save;
  return { ...save, totalPetals: save.totalPetals - plan.price, garden: { ...garden, found: null, research: { id, left: plan.rounds } } };
}

/** One round of real play. Research never fails; `finished` names the new discovery. */
export function advanceResearch(garden: GardenState): { garden: GardenState; finished: { id: ResearchId; name: string } | null } {
  const { research } = garden;
  if (!research) return { garden, finished: null };
  if (research.left > 1) return { garden: { ...garden, research: { ...research, left: research.left - 1 } }, finished: null };
  const { id } = research;
  const name = researchPlan(garden, id)?.name ?? '';
  const variety = VARIETIES.find((v) => v.id === id);
  const product = PRODUCTS.find((p) => p.id === id);
  const done = { ...garden, research: null, found: id };
  return {
    garden: variety
      ? { ...done, varieties: [...garden.varieties, variety.id] }
      : product
        ? { ...done, products: [...garden.products, product.id] }
        : { ...done, tools: { ...garden.tools, [id]: toolLevel(garden, id as CareId) + 1 } },
    finished: { id, name },
  };
}

/** Graft a known variety onto the tree. Its growth stays as it is. */
export function graft(save: SaveData, id: VarietyId): SaveData {
  return save.garden.varieties.includes(id) ? { ...save, garden: { ...save.garden, variety: id } } : save;
}

/** An ink can be made once its tree has bloomed. */
export const inkReady = (garden: GardenState, id: InkId) =>
  garden.products.includes('INK') && garden.varieties.includes(getInk(id).variety);

/** A new ink colours the basket at once. */
export function buyInk(save: SaveData, id: InkId): SaveData {
  const { garden } = save;
  const { price } = getInk(id);
  if (garden.inks.includes(id) || !inkReady(garden, id) || save.totalPetals < price) return save;
  return {
    ...save,
    totalPetals: save.totalPetals - price,
    garden: { ...garden, inks: [...garden.inks, id], dye: { ...garden.dye, basket: id } },
  };
}

/** Dye one part, or wash the same ink off again. */
export function toggleDye(save: SaveData, part: DyePart, id: InkId): SaveData {
  const { garden } = save;
  if (!garden.inks.includes(id)) return save;
  return { ...save, garden: { ...garden, dye: { ...garden.dye, [part]: garden.dye[part] === id ? null : id } } };
}

/** The player's robot as it looks now. */
export const robotSkin = (save: SaveData) => dyeSkin(getSkinById(save.selectedSkin), save.garden.dye);

/** Change clothes. They come in their own colours; the inks stay in the cupboard. */
export function wearSkin(save: SaveData, id: SkinId): SaveData {
  if (!save.unlockedSkins.includes(id)) return buySkin(save, id);
  return { ...save, selectedSkin: id, garden: { ...save.garden, dye: { basket: null, body: null } } };
}

/** One cup for a guest who is under the tree now, once until the next round. */
export function serveJuice(save: SaveData, id: VisitorId): SaveData {
  const { visitors, garden } = save;
  if (!garden.products.includes('JUICE') || save.totalPetals < JUICE_PRICE) return save;
  if (!visitors.recent.includes(id) || visitors.served.includes(id) || friendPoints(visitors, id) >= 6) return save;
  return {
    ...save,
    totalPetals: save.totalPetals - JUICE_PRICE,
    visitors: {
      ...visitors,
      treats: { ...visitors.treats, [id]: (visitors.treats[id] ?? 0) + 1 },
      served: [...visitors.served, id],
    },
  };
}

const pick = <T extends string>(raw: unknown, known: { id: T }[]): T[] =>
  known.filter(({ id }) => Array.isArray(raw) && raw.includes(id)).map(({ id }) => id);

/** Older saves have no garden: their tree keeps the size it had from the petal total. */
export function readGarden(raw: unknown, totalPetals: number): GardenState {
  if (!raw || typeof raw !== 'object') return newGarden(totalPetals);
  const data = raw as Partial<GardenState>;
  const decor = pick(data.decor, DECORS);
  const accessories = pick(data.accessories, ACCESSORIES);
  const varieties = pick(data.varieties, VARIETIES);
  if (!varieties.includes('SOMEI')) varieties.unshift('SOMEI');
  const tools: GardenState['tools'] = {};
  for (const { id } of CARES) {
    const level = Math.min(MAX_TOOL, count(data.tools?.[id]));
    if (level) tools[id] = level;
  }
  const products = pick(data.products, PRODUCTS);
  // The tree was at least this big when these were found; that is all a lost growth value leaves.
  const provenStage = Math.max(0, ...[...DECORS, ...ACCESSORIES, ...VARIETIES, ...PRODUCTS]
    .filter(({ id }) => ([...decor, ...accessories, ...varieties, ...products] as string[]).includes(id))
    .map(({ stage }) => stage));
  const garden: GardenState = {
    growth: data.growth === 0 ? 0 : count(data.growth) || TREE_STAGES[provenStage].at,
    wish: CARES.find(({ id }) => id === data.wish)?.id ?? null,
    softSoil: Math.min(SOIL_CARES, count(data.softSoil)),
    decor,
    placed: pick(data.placed, DECORS).filter((id) => decor.includes(id)),
    accessories,
    wearing: accessories.find((id) => id === data.wearing) ?? null,
    varieties,
    variety: varieties.find((id) => id === data.variety) ?? 'SOMEI',
    tools,
    research: null,
    found: null,
    products,
    inks: pick(data.inks, INKS),
    dye: { basket: null, body: null },
  };
  for (const part of ['basket', 'body'] as const) {
    garden.dye[part] = garden.inks.find((id) => id === data.dye?.[part]) ?? null;
  }
  const topics = [...VARIETIES, ...PRODUCTS, ...CARES];
  garden.found = topics.find(({ id }) => id === data.found)?.id ?? null;
  const research = topics.find(({ id }) => id === data.research?.id);
  const plan = research && researchPlan(garden, research.id);
  if (plan) garden.research = { id: research.id, left: Math.max(1, Math.min(plan.rounds, count(data.research?.left))) };
  return garden;
}

export const treeStage = (garden: GardenState) => getTreeProgress(garden.growth).index;

/** Price and growth of one care for the tree as it is now. */
export function careOffer(garden: GardenState, id: CareId) {
  const care = getCare(id);
  const price = care.base * TREE_SIZE[treeStage(garden)];
  const wished = garden.wish === id;
  const soft = garden.softSoil > 0 && id !== 'SOIL';
  const growth = Math.round(price * care.rate * (1 + TOOL_BONUS * toolLevel(garden, id)) * (wished ? WISH_BONUS : 1) * (soft ? SOIL_BONUS : 1));
  return { price, growth, wished, soft };
}

export function applyCare(save: SaveData, id: CareId): SaveData {
  const { garden } = save;
  const { price, growth, wished, soft } = careOffer(garden, id);
  if (save.totalPetals < price || treeStage(garden) < getCare(id).stage) return save;
  return {
    ...save,
    totalPetals: save.totalPetals - price,
    garden: {
      ...garden,
      growth: garden.growth + growth,
      wish: wished ? null : garden.wish,
      softSoil: id === 'SOIL' ? SOIL_CARES : garden.softSoil - (soft ? 1 : 0),
    },
  };
}

/** After a real round the tree asks for something, if its last wish was granted. */
export function nextWish(garden: GardenState, random = Math.random): GardenState {
  if (garden.wish) return garden;
  const stage = treeStage(garden);
  const pool = CARES.filter((care) => care.stage <= stage);
  return { ...garden, wish: pool[Math.floor(random() * pool.length)].id };
}

/** A new decoration goes straight into the garden, a new accessory straight onto the robot. */
export function buyDecor(save: SaveData, id: DecorId): SaveData {
  const item = DECORS.find((decor) => decor.id === id)!;
  const { garden } = save;
  if (garden.decor.includes(id) || save.totalPetals < item.price || treeStage(garden) < item.stage) return save;
  return {
    ...save,
    totalPetals: save.totalPetals - item.price,
    garden: { ...garden, decor: [...garden.decor, id], placed: [...garden.placed, id] },
  };
}

export function buyAccessory(save: SaveData, id: AccessoryId): SaveData {
  const item = ACCESSORIES.find((accessory) => accessory.id === id)!;
  const { garden } = save;
  if (garden.accessories.includes(id) || save.totalPetals < item.price || treeStage(garden) < item.stage) return save;
  return {
    ...save,
    totalPetals: save.totalPetals - item.price,
    garden: { ...garden, accessories: [...garden.accessories, id], wearing: id },
  };
}

export function buySkin(save: SaveData, id: SkinId): SaveData {
  const { price } = getSkinById(id);
  if (!price || save.unlockedSkins.includes(id) || save.totalPetals < price) return save;
  return { ...save, totalPetals: save.totalPetals - price, unlockedSkins: [...save.unlockedSkins, id], selectedSkin: id,
    garden: { ...save.garden, dye: { basket: null, body: null } } };
}

export function toggleDecor(save: SaveData, id: DecorId): SaveData {
  const { garden } = save;
  if (!garden.decor.includes(id)) return save;
  const placed = garden.placed.includes(id) ? garden.placed.filter((other) => other !== id) : [...garden.placed, id];
  return { ...save, garden: { ...garden, placed } };
}

export function toggleAccessory(save: SaveData, id: AccessoryId): SaveData {
  const { garden } = save;
  if (!garden.accessories.includes(id)) return save;
  return { ...save, garden: { ...garden, wearing: garden.wearing === id ? null : id } };
}
