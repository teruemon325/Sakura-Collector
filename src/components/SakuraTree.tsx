import React, { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { getTreeGrowth, getTreeProgress, getTreeRings, TREE_HEIGHT, TREE_STAGES, TREE_WIDTH, TreePainter } from '../game/tree';
import { robotSkin, CareId, careOffer, CARES, GardenState, getCare, getVariety, ResearchId, toolLevel, toolName, treeStage, VarietyId } from '../game/garden';
import { SaveData } from '../game/types';
import { VISITORS, VisitorId } from '../game/visitors';
import { CareIcon, PayButton, Petals } from './Shop';
import { Lab } from './Lab';
import { VisitorBook } from './VisitorBook';
import dayUrl from '../assets/images/sakura_bg_morning.webp';
import goldUrl from '../assets/images/sakura_bg_sunset.webp';
import nightUrl from '../assets/images/sakura_bg_night.webp';

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

interface TreeCanvasProps {
  garden: GardenState;
  visitors: VisitorId[];
  /** Set to a new object to show one care being given. */
  care?: { id: CareId; save: SaveData } | null;
}

export function TreeCanvas({ garden, visitors, care = null }: TreeCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [painter, setPainter] = useState<TreePainter | null>(null);
  const { growth, placed, variety } = garden;
  useEffect(() => {
    let gone = false;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    ref.current!.width = TREE_WIDTH * scale;
    ref.current!.height = TREE_HEIGHT * scale;
    // The playfield already loaded these, so they normally come from the cache.
    Promise.all([dayUrl, nightUrl, goldUrl].map(loadImage)).then(([day, night, gold]) => {
      if (!gone) setPainter(new TreePainter(scale, { day, night, gold }));
    }).catch(() => { /* Offline: the stage name and progress still show. */ });
    return () => { gone = true; };
  }, []);

  useEffect(() => {
    if (!painter) return;
    painter.show(growth, variety, visitors, placed);
    const ctx = ref.current!.getContext('2d')!;
    let frame = 0;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const draw = (time: number) => {
      painter.draw(ctx, time);
      if (!still) frame = requestAnimationFrame(draw);
    };
    draw(performance.now());
    return () => cancelAnimationFrame(frame);
  }, [painter, growth, variety, visitors, placed]);

  useEffect(() => {
    if (care) painter?.playCare(care.id, robotSkin(care.save), care.save.garden.wearing);
  }, [painter, care]);
  return <canvas ref={ref} className="tree-canvas" role="img" aria-label={`桜の木：${getTreeProgress(growth).stage.name}`} />;
}

/** The stage, with the variety once the player has grafted a new one. */
export function treeTitle({ growth, variety }: GardenState) {
  const { stage, index } = getTreeProgress(growth);
  if (variety === 'SOMEI') return stage.name;
  const { name } = getVariety(variety);
  return index === TREE_STAGES.length - 1 ? `伝説の${name}` : `${name}・${stage.name}`;
}

export function TreeBar({ growth }: { growth: number }) {
  const progress = getTreeProgress(growth);
  const rings = getTreeRings(growth);
  const { ratio, remaining } = rings ?? progress;
  return (
    <div className="tree-bar">
      <div role="progressbar" aria-label="桜の木の成長" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(ratio * 100)}>
        <i style={{ width: `${Math.max(3, ratio * 100)}%` }} />
      </div>
      <span>
        {rings ? <>年輪 {rings.rings}本・次の年輪まで</> : <>「{progress.next!.name}」まで</>} 育ち あと<b>{remaining.toLocaleString('ja-JP')}</b>
      </span>
    </div>
  );
}

interface TreePanelProps {
  save: SaveData;
  onCare: (id: CareId) => void;
  onResearch: (id: ResearchId) => void;
  onGraft: (id: VarietyId) => void;
  onJuice: (id: VisitorId) => void;
  onInkShelf: () => void;
  startTab: TreeTab;
}

export type TreeTab = 'tree' | 'lab' | 'book';

export function TreePanel({ save, onCare, onResearch, onGraft, onJuice, onInkShelf, startTab }: TreePanelProps) {
  const [tab, setTab] = useState<TreeTab>(startTab);
  const { visitors } = save;
  return (
    <>
      <div className="control-options tree-tabs">
        <button type="button" aria-pressed={tab === 'tree'} onClick={() => setTab('tree')}>桜の木</button>
        <button type="button" aria-pressed={tab === 'lab'} onClick={() => setTab('lab')}>研究所</button>
        <button type="button" aria-pressed={tab === 'book'} onClick={() => setTab('book')}>
          お客さん {Object.keys(visitors.visits).length}/{VISITORS.length}
        </button>
      </div>
      {tab === 'tree' && <TreeView save={save} onCare={onCare} />}
      {tab === 'lab' && <Lab save={save} onResearch={onResearch} onGraft={(id) => { onGraft(id); setTab('tree'); }} onProduct={(id) => (id === 'JUICE' ? setTab('book') : onInkShelf())} />}
      {tab === 'book' && <VisitorBook save={save} onJuice={onJuice} />}
    </>
  );
}

function TreeView({ save, onCare }: Pick<TreePanelProps, 'save' | 'onCare'>) {
  const { garden, totalPetals, visitors } = save;
  const { stage, index, nextGuest } = getTreeProgress(garden.growth);
  const [chosen, setChosen] = useState<CareId>(garden.wish ?? 'WATER');
  const [care, setCare] = useState<{ id: CareId; save: SaveData } | null>(null);
  const [news, setNews] = useState<string | null>(null);
  const open = getCare(chosen);
  const offer = careOffer(garden, chosen);
  const ready = treeStage(garden) >= open.stage;

  const give = () => {
    const { newStage, newGuests } = getTreeGrowth(garden.growth, garden.growth + offer.growth);
    setNews(newStage
      ? `「${newStage.name}」に育った！`
      : newGuests.length ? `庭に「${newGuests.map(({ name }) => name).join('・')}」が加わった！` : `${open.thanks} 育ち＋${offer.growth.toLocaleString('ja-JP')}`);
    setCare({ id: chosen, save });
    onCare(chosen);
  };

  return (
    <div className="tree-panel">
      <div className="tree-view">
        <TreeCanvas garden={garden} visitors={visitors.recent} care={care} />
        <strong>{treeTitle(garden)}</strong>
        <p className="tree-says" aria-live="polite" data-news={Boolean(news)}>{news ?? (garden.wish ? getCare(garden.wish).wish : stage.message)}</p>
      </div>
      <TreeBar growth={garden.growth} />
      <div className="care-side">
      <div className="care-row">
        {CARES.map(({ id, name, stage: at }) => (
          <button key={id} type="button" aria-pressed={chosen === id} data-locked={index < at} onClick={() => { setChosen(id); setNews(null); }}
            aria-label={garden.wish === id ? `${name}（お願い）` : name}>
            <CareIcon id={id} size={44} />
            {garden.wish === id && <em>お願い</em>}
          </button>
        ))}
      </div>
      <section className="care-detail">
        <header><h3>{toolName(chosen, toolLevel(garden, chosen))}</h3><Petals count={totalPetals} /></header>
        {ready ? (
          <>
            <p className="effect">
              育ち＋{offer.growth.toLocaleString('ja-JP')}
              {offer.wished && <em>お願い2倍</em>}
              {offer.soft && <em>土1.5倍・あと{garden.softSoil}回</em>}
              {chosen === 'SOIL' && <em>次の3回のお世話が1.5倍</em>}
            </p>
            <PayButton price={offer.price} have={totalPetals} verb="お世話する" onPay={give} />
          </>
        ) : <p className="effect">桜の木が「{TREE_STAGES[open.stage].name}」になると使えるよ</p>}
        <p className="fact"><b>桜の豆知識</b>{open.fact}</p>
      </section>
      </div>
      <ol>
        {TREE_STAGES.map((s, i) => (
          <li key={s.at} data-state={i < index ? 'done' : i === index ? 'now' : 'later'}>
            <i>{i < index ? <Check size={12} strokeWidth={4} /> : i + 1}</i>
            {s.name}
          </li>
        ))}
      </ol>
      <p className="tree-note">
        {nextGuest && <>もう少し育つと、庭に「{nextGuest.name}」が加わるよ。</>}
        ゲームを遊ぶと、木が新しいお願いをします。お休みしても木は弱らないので、安心してね。
      </p>
    </div>
  );
}
