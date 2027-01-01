import React, { useEffect, useRef, useState } from 'react';
import { Check, Lock } from 'lucide-react';
import { ACCESSORIES, AccessoryId, DecorId, DECORS, treeStage } from '../game/garden';
import { drawCareTool, drawDecor } from '../game/gardenArt';
import type { CareId } from '../game/garden';
import { drawVisitor } from '../game/drawVisitor';
import { TREE_STAGES } from '../game/tree';
import { getSkinById, SaveData, SkinId, SKINS } from '../game/types';
import { Blossom } from './TitleScreen';
import { RobotPreview } from './RobotPreview';

/** How each decoration fits a 100-unit square: scale, then the offset of its base point. */
const DECOR_FIT: Record<DecorId, [number, number, number]> = {
  DANGO: [2, 50, 88], TEA: [0.95, 62, 95], LANTERNS: [0.95, -130, 22],
  KOINOBORI: [0.41, 72, 98], BRIDGE: [0.92, 50, 76], PAGODA: [0.58, 50, 97],
};

export function Art({ size, draw, deps }: { size: number; draw: (ctx: CanvasRenderingContext2D) => void; deps: unknown[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = canvas.height = Math.round(size * dpr);
    ctx.scale((size * dpr) / 100, (size * dpr) / 100);
    draw(ctx);
  }, [size, ...deps]);
  return <canvas ref={ref} style={{ width: size, height: size }} aria-hidden="true" />;
}

export function CareIcon({ id, size }: { id: CareId; size: number }) {
  return <Art size={size} deps={[id]} draw={(ctx) => { ctx.translate(48, 50); ctx.scale(1.9, 1.9); drawCareTool(ctx, id); }} />;
}

function DecorIcon({ id, size }: { id: DecorId; size: number }) {
  const [scale, x, y] = DECOR_FIT[id];
  return <Art size={size} deps={[id]} draw={(ctx) => { ctx.translate(x, y); ctx.scale(scale, scale); drawDecor(ctx, id, 1000, false); }} />;
}

export function Petals({ count }: { count: number }) {
  return <span className="petal-count"><Blossom />{count.toLocaleString('ja-JP')}<small>枚</small></span>;
}

/** One button that says what it costs and what will be left. */
export function PayButton({ price, have, verb, onPay }: { price: number; have: number; verb: string; onPay: () => void }) {
  const short = price - have;
  return (
    <button type="button" className="pay" disabled={short > 0} onClick={onPay}>
      {short > 0
        ? <>あと{short.toLocaleString('ja-JP')}枚 集めよう</>
        : <>{price.toLocaleString('ja-JP')}枚で {verb}<small>のこり {(have - price).toLocaleString('ja-JP')}枚</small></>}
    </button>
  );
}

const SHELVES = { decor: 'お花見の飾り', accessory: 'ロボの小物', skin: 'きせかえ' } as const;
type Shelf = keyof typeof SHELVES;

interface ShopProps {
  save: SaveData;
  onDecor: (id: DecorId) => void;
  onAccessory: (id: AccessoryId) => void;
  onSkin: (id: SkinId) => void;
}

interface Goods {
  id: string;
  name: string;
  text: string;
  price: number;
  owned: boolean;
  using: boolean;
  /** Why it cannot be bought yet. */
  locked: string | null;
  art: (size: number) => React.ReactNode;
  act: () => void;
  on: string;
  off: string;
}

export function Shop({ save, onDecor, onAccessory, onSkin }: ShopProps) {
  const [shelf, setShelf] = useState<Shelf>('decor');
  const [chosen, setChosen] = useState<Record<Shelf, string>>({ decor: 'DANGO', accessory: 'RIBBON', skin: save.selectedSkin });
  const { garden } = save;
  const stage = treeStage(garden);
  const robot = getSkinById(save.selectedSkin);
  const waits = (at: number) => (stage < at ? `桜の木が「${TREE_STAGES[at].name}」になると入荷` : null);

  const goods: Goods[] = shelf === 'decor'
    ? DECORS.map((item) => ({
      ...item, owned: garden.decor.includes(item.id), using: garden.placed.includes(item.id), locked: waits(item.stage),
      art: (size) => <DecorIcon id={item.id} size={size} />, act: () => onDecor(item.id), on: '庭にかざる', off: 'しまう',
    }))
    : shelf === 'accessory'
      ? ACCESSORIES.map((item) => ({
        ...item, owned: garden.accessories.includes(item.id), using: garden.wearing === item.id, locked: waits(item.stage),
        art: (size) => <RobotPreview skin={robot} accessory={item.id} size={size} fill={0.3} />, act: () => onAccessory(item.id), on: '身につける', off: 'はずす',
      }))
      : SKINS.map((item) => {
        const owned = save.unlockedSkins.includes(item.id);
        return {
          id: item.id, name: item.name, text: owned || item.price ? item.subtitle : item.unlockHint, price: item.price ?? 0, owned,
          using: save.selectedSkin === item.id, locked: owned || item.price ? null : item.unlockHint,
          art: (size) => <RobotPreview skin={item} size={size} />, act: () => onSkin(item.id), on: '着替える', off: '',
        };
      });
  const open = goods.find(({ id }) => id === chosen[shelf]) ?? goods[0];

  return (
    <div className="shop">
      <div className="shop-keeper">
        <Art size={58} deps={[]} draw={(ctx) => { ctx.translate(48, 95); ctx.scale(1.55, 1.55); drawVisitor(ctx, 'TANUKI', 1000); }} />
        <p>いらっしゃい！<br />花びらと交換だよ。</p>
        <Petals count={save.totalPetals} />
      </div>
      <div className="control-options shelves">
        {(Object.keys(SHELVES) as Shelf[]).map((id) => (
          <button key={id} type="button" aria-pressed={shelf === id} onClick={() => setShelf(id)}>{SHELVES[id]}</button>
        ))}
      </div>
      <section className="goods" aria-live="polite">
        {open.art(96)}
        <div>
          <h3>{open.name}</h3>
          <p>{open.text}</p>
          {open.owned
            ? open.using && !open.off
              ? <p className="using"><Check size={15} />着ているよ</p>
              : <button type="button" className="use" onClick={open.act}>{open.using ? open.off : open.on}</button>
            : open.locked
              ? <p className="later"><Lock size={13} />{open.locked}</p>
              : <PayButton price={open.price} have={save.totalPetals} verb="買う" onPay={open.act} />}
        </div>
      </section>
      <div className="goods-grid">
        {goods.map((item) => (
          <button key={item.id} type="button" aria-pressed={item.id === open.id} data-locked={Boolean(!item.owned && item.locked)}
            onClick={() => setChosen({ ...chosen, [shelf]: item.id })}>
            {item.art(58)}
            {item.name}
            <small>{item.owned ? (item.using ? '使用中' : '持っている') : item.price ? `${item.price.toLocaleString('ja-JP')}枚` : '得点で解放'}</small>
          </button>
        ))}
      </div>
      <p className="tree-note">桜の木が育つと、新しい品物が入荷します。得点が有利になる品物はありません。</p>
    </div>
  );
}
