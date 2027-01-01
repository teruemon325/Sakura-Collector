import React, { useEffect, useRef, useState } from 'react';
import { Heart } from 'lucide-react';
import { PayButton, ProductIcon } from './Shop';
import { drawVisitor } from '../game/drawVisitor';
import { JUICE_PRICE } from '../game/products';
import { SaveData } from '../game/types';
import { friendPoints, friendship, VisitorId, VISITORS } from '../game/visitors';

/** One visitor; those not met yet are shown as a silhouette. */
export function VisitorPortrait({ id, size, met = true }: { id: VisitorId; size: number; met?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = canvas.height = Math.round(size * dpr);
    const scale = (size * dpr) / 68;
    ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, 64 * scale);
    drawVisitor(ctx, id, 1000);
    if (!met) {
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = '#c9b8d2';
      ctx.fillRect(-60, -90, 120, 120);
    }
  }, [id, size, met]);
  return <canvas ref={ref} style={{ width: size, height: size }} aria-hidden="true" />;
}

export function VisitorBook({ save, onJuice }: { save: SaveData; onJuice: (id: VisitorId) => void }) {
  const log = save.visitors;
  const [openId, setOpenId] = useState<VisitorId>(log.recent[0] ?? VISITORS[0].id);
  const open = VISITORS.find((v) => v.id === openId)!;
  const visits = log.visits[openId] ?? 0;
  const points = friendPoints(log, openId);
  const hearts = friendship(points);
  const here = log.recent.includes(openId);
  const canServe = save.garden.products.includes('JUICE') && visits > 0 && hearts < 3;
  return (
    <div className="visitor-book">
      <section aria-live="polite">
        <VisitorPortrait id={openId} size={92} met={visits > 0} />
        <div>
          <h3>{visits ? open.name : '？？？'}</h3>
          {visits > 0 && (
            <p className="hearts" aria-label={`なかよし度 ${hearts}`}>
              {[1, 2, 3].map((n) => <Heart key={n} size={16} fill={n <= hearts ? '#f0457f' : '#eadfeb'} stroke="none" />)}
              <small>{visits}回来たよ</small>
            </p>
          )}
          <p>{visits ? open.story : open.hint}</p>
          {visits > 0 && (hearts === 3
            ? <p className="secret">ひみつ：{open.secret}</p>
            : <p className="later">あと{6 - points}回会うと、ひみつを教えてくれるよ</p>)}
        </div>
      </section>
      {canServe && (
        <div className="juice" aria-live="polite">
          <ProductIcon id="JUICE" size={44} />
          {!here
            ? <p>{open.name}が桜の下に来ているときに、桜ジュースをふるまえるよ。</p>
            : log.served.includes(openId)
              ? <p><b>「ごくごく…おいしい！」</b>ぐっと仲良くなったよ。次の1杯は、また遊んだあとに。</p>
              : <PayButton price={JUICE_PRICE} have={save.totalPetals} verb="ふるまう" onPay={() => onJuice(openId)} />}
        </div>
      )}
      <div className="visitor-grid">
        {VISITORS.map(({ id, name }) => {
          const met = Boolean(log.visits[id]);
          return (
            <button key={id} type="button" aria-pressed={id === openId} onClick={() => setOpenId(id)} aria-label={met ? name : 'まだ会っていないお客さん'}>
              <VisitorPortrait id={id} size={54} met={met} />
              {met ? name : '？？？'}
              {log.recent.includes(id) && <small>来ているよ</small>}
            </button>
          );
        })}
      </div>
      <p className="tree-note">花びらを集めて最後まで遊ぶと、お客さんが1組やって来ます。</p>
    </div>
  );
}
