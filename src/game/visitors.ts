import type { GameMode } from './types';

export type VisitorId =
  | 'SPARROW' | 'CAT' | 'FROG' | 'RABBIT' | 'SHIBA' | 'SQUIRREL'
  | 'TANUKI' | 'FOX' | 'DEER' | 'MINI_ROBO' | 'OWL' | 'LUCKY_CAT';

export interface VisitorRound {
  mode: GameMode;
  /** How far the cherry tree has grown. */
  treeGrowth: number;
  petalsCollected: number;
  maxCombo: number;
  waveReached?: number;
}

export interface VisitorDef {
  id: VisitorId;
  name: string;
  /** Shown before the first visit, so there is always something to aim for. */
  hint: string;
  story: string;
  /** Extra line for a close friend. */
  secret: string;
  comes: (round: VisitorRound) => boolean;
}

export const VISITORS: VisitorDef[] = [
  { id: 'SPARROW', name: 'スズメ', hint: '花びらを集めて遊ぶと…', story: 'おしゃべり好き。春のうわさは、だいたいこの子から。', secret: 'カゴのふちが、いちばんお気に入りの席。', comes: () => true },
  { id: 'CAT', name: '三毛ネコ', hint: '花びらを集めて遊ぶと…', story: 'お花見と言いながら、ほとんど寝ている。', secret: 'カゴロボのカゴで寝るのが、ひそかな夢。', comes: () => true },
  { id: 'FROG', name: 'カエル', hint: '花びらを集めて遊ぶと…', story: '2段ジャンプの先生を名のっている。', secret: '本当は、3段ジャンプをこっそり練習中。', comes: () => true },
  { id: 'RABBIT', name: 'ウサギ', hint: '桜の木に つぼみがつくと…', story: '花びらのおもちを作る係。', secret: '形がくずれたおもちは、自分で食べている。', comes: (r) => r.treeGrowth >= 100 },
  { id: 'SHIBA', name: '柴犬', hint: '30コンボつなげると…', story: '舞う花びらを見ると、じっとしていられない。', secret: '集めた花びらを、木の根元に大事にうめている。', comes: (r) => r.maxCombo >= 30 },
  { id: 'SQUIRREL', name: 'リス', hint: '桜の木が 三分咲きになると…', story: 'ほっぺの中には、花びらが12枚。', secret: '最高記録は31枚。しゃべれなくなった。', comes: (r) => r.treeGrowth >= 500 },
  { id: 'TANUKI', name: 'タヌキ', hint: 'エンドレスで ウェーブ4まで進むと…', story: '頭の葉っぱで、桜に化けるのが得意。', secret: 'いちど化けたら、本物のミツバチが来てあわてた。', comes: (r) => r.mode === 'ENDLESS' && (r.waveReached ?? 0) >= 4 },
  { id: 'FOX', name: 'キツネ', hint: '桜嵐を 最後までかけぬけると…', story: '強い風の日にだけ、しっぽをなびかせて現れる。', secret: 'あの春一番は、この子のくしゃみかもしれない。', comes: (r) => r.mode === 'STORM' },
  { id: 'DEER', name: '子ジカ', hint: '桜の木が 五分咲きになると…', story: 'おじぎをすると、おじぎを返してくれる。', secret: '背中のもようは、花びらのあとだと信じている。', comes: (r) => r.treeGrowth >= 1000 },
  { id: 'MINI_ROBO', name: 'ミニカゴロボ', hint: '1回で花びらを 250枚集めると…', story: 'カゴロボにあこがれてやって来た、小さな弟子。', secret: 'カゴには、師匠からもらった1枚が入っている。', comes: (r) => r.petalsCollected >= 250 },
  { id: 'OWL', name: 'フクロウ', hint: '桜の木が 幻想の夜桜になると…', story: '夜桜の番人。花びらの数をぜんぶ覚えている。', secret: '昼間に会うと、寝ぼけてあいさつが逆さまになる。', comes: (r) => r.treeGrowth >= 5000 },
  { id: 'LUCKY_CAT', name: '金の招きネコ', hint: '伝説の黄金桜が咲くと…', story: '黄金桜の下にだけ現れる、しあわせのネコ。', secret: '右手で招いているのは、きみとの次の春。', comes: (r) => r.treeGrowth >= 10000 },
];

export const getVisitor = (id: VisitorId) => VISITORS.find((v) => v.id === id)!;

export interface VisitorLog {
  /** How often each one has come. */
  visits: Partial<Record<VisitorId, number>>;
  /** Newest first: these are under the tree now. */
  recent: VisitorId[];
  /** Visits in a row that brought nobody new. */
  repeats: number;
  /** Cups of juice each one has had. */
  treats: Partial<Record<VisitorId, number>>;
  /** Guests already treated since the last round. */
  served: VisitorId[];
}

export const emptyVisitorLog = (): VisitorLog => ({ visits: {}, recent: [], repeats: 0, treats: {}, served: [] });

/** Accept only known animals and sane counts from a stored save. */
export function readVisitorLog(raw: unknown): VisitorLog {
  const log = emptyVisitorLog();
  if (!raw || typeof raw !== 'object') return log;
  const { visits, recent, repeats, treats, served } = raw as Partial<VisitorLog>;
  for (const { id } of VISITORS) {
    const count = visits?.[id];
    if (typeof count !== 'number' || count < 1) continue;
    log.visits[id] = Math.floor(count);
    const cups = treats?.[id];
    if (typeof cups === 'number' && cups >= 1) log.treats[id] = Math.floor(cups);
  }
  if (Array.isArray(recent)) log.recent = recent.filter((id) => log.visits[id]).slice(0, 3);
  if (Array.isArray(served)) log.served = log.recent.filter((id) => served.includes(id));
  if (typeof repeats === 'number' && repeats > 0) log.repeats = repeats;
  return log;
}

/** Visits and cups of juice count alike. */
export const friendPoints = (log: VisitorLog, id: VisitorId) => (log.visits[id] ?? 0) + (log.treats[id] ?? 0);

/** 0 before meeting, then one to three hearts at 1, 3 and 6 points. */
export function friendship(visits = 0): number {
  return visits >= 6 ? 3 : visits >= 3 ? 2 : visits >= 1 ? 1 : 0;
}

export interface VisitResult {
  id: VisitorId;
  isNew: boolean;
  /** Set when this visit added a heart. */
  hearts: number | null;
  /** Petals left as a thank-you. */
  gift: number;
}

/** Who drops by after a finished round. A round without real play attracts nobody. */
export function welcomeVisitor(log: VisitorLog, round: VisitorRound, random = Math.random): { log: VisitorLog; visit: VisitResult | null } {
  if (round.petalsCollected < 20 || round.maxCombo < 5) return { log, visit: null };
  const guests = VISITORS.filter((v) => v.comes(round));
  const unseen = guests.filter((v) => !log.visits[v.id]);
  // New friends are likely, and certain after two repeats: no endless bad luck.
  const meetNew = unseen.length > 0 && (log.repeats >= 2 || Object.keys(log.visits).length === 0 || random() < 0.6);
  const known = guests.filter((v) => log.visits[v.id]);
  const pool = meetNew || known.length === 0 ? unseen : known;
  const { id } = pool[Math.floor(random() * pool.length)];
  const count = (log.visits[id] ?? 0) + 1;
  const isNew = count === 1;
  const points = friendPoints(log, id) + 1;
  const closer = friendship(points) > friendship(points - 1);
  return {
    log: {
      ...log,
      served: [],
      visits: { ...log.visits, [id]: count },
      recent: [id, ...log.recent.filter((other) => other !== id)].slice(0, 3),
      repeats: isNew ? 0 : log.repeats + 1,
    },
    visit: { id, isNew, hearts: closer ? friendship(points) : null, gift: isNew ? 30 : closer ? 20 : 5 },
  };
}
