import React, { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { getTreeProgress, TREE_HEIGHT, TREE_STAGES, TREE_WIDTH, TreePainter } from '../game/tree';
import { VISITORS, VisitorId, VisitorLog } from '../game/visitors';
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

export function TreeCanvas({ petals, visitors }: { petals: number; visitors: VisitorId[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    let frame = 0;
    let gone = false;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = TREE_WIDTH * scale;
    canvas.height = TREE_HEIGHT * scale;
    // The playfield already loaded these, so they normally come from the cache.
    Promise.all([dayUrl, nightUrl, goldUrl].map(loadImage)).then(([day, night, gold]) => {
      if (gone) return;
      const painter = new TreePainter(petals, scale, { day, night, gold }, visitors);
      const ctx = canvas.getContext('2d')!;
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const draw = (time: number) => {
        painter.draw(ctx, time);
        if (!still) frame = requestAnimationFrame(draw);
      };
      draw(performance.now());
    }).catch(() => { /* Offline: the stage name and progress still show. */ });
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
    };
  }, [petals, visitors]);
  return <canvas ref={ref} className="tree-canvas" role="img" aria-label={`桜の木：${getTreeProgress(petals).stage.name}`} />;
}

export function TreeBar({ petals }: { petals: number }) {
  const { ratio, next, remaining } = getTreeProgress(petals);
  return (
    <div className="tree-bar">
      <div role="progressbar" aria-label="桜の木の成長" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(ratio * 100)}>
        <i style={{ width: `${Math.max(3, ratio * 100)}%` }} />
      </div>
      <span>{next ? <>「{next.name}」まで あと<b>{remaining.toLocaleString('ja-JP')}</b>枚</> : '最後まで育ちました！'}</span>
    </div>
  );
}

export function TreePanel({ petals, visitors }: { petals: number; visitors: VisitorLog }) {
  const [tab, setTab] = useState<'tree' | 'book'>('tree');
  return (
    <>
      <div className="control-options tree-tabs">
        <button type="button" aria-pressed={tab === 'tree'} onClick={() => setTab('tree')}>桜の木</button>
        <button type="button" aria-pressed={tab === 'book'} onClick={() => setTab('book')}>
          お客さん図鑑 {Object.keys(visitors.visits).length}/{VISITORS.length}
        </button>
      </div>
      {tab === 'tree' ? <TreeView petals={petals} visitors={visitors.recent} /> : <VisitorBook log={visitors} />}
    </>
  );
}

function TreeView({ petals, visitors }: { petals: number; visitors: VisitorId[] }) {
  const { stage, index, nextGuest } = getTreeProgress(petals);
  return (
    <div className="tree-panel">
      <div className="tree-view">
        <TreeCanvas petals={petals} visitors={visitors} />
        <strong>{stage.name}</strong>
      </div>
      <p className="tree-message">{stage.message}</p>
      <TreeBar petals={petals} />
      {nextGuest && <p className="tree-next">{nextGuest.at.toLocaleString('ja-JP')}枚になると「{nextGuest.name}」が加わるよ</p>}
      <ol>
        {TREE_STAGES.map((s, i) => (
          <li key={s.at} data-state={i < index ? 'done' : i === index ? 'now' : 'later'}>
            <i>{i < index ? <Check size={12} strokeWidth={4} /> : i + 1}</i>
            {s.name}
            <small>{s.at.toLocaleString('ja-JP')}枚</small>
          </li>
        ))}
      </ol>
      <p className="tree-note">どのモードで集めた花びらも、途中でやめたときの花びらも届きます。</p>
    </div>
  );
}
