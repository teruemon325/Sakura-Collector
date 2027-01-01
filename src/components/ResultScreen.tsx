import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Heart, Medal, RotateCcw, Sparkles } from 'lucide-react';
import { GameMode, getBloomRank, getSkinById, MODE_META, SaveData, SkinId } from '../game/types';
import { getCare, ResearchId, researchPlan, robotSkin } from '../game/garden';
import { getPlayerTitle } from '../game/playerTitle';
import { getVisitor, VisitResult } from '../game/visitors';
import { VisitorPortrait } from './VisitorBook';
import { Blossom } from './TitleScreen';
import { RobotPreview } from './RobotPreview';
import { CareIcon } from './Shop';
import { ResearchIcon } from './Lab';
import { TreeCanvas, TreeTab } from './SakuraTree';

export interface LastResultInfo {
  score: number;
  petalsCollected: number;
  /** Petals in hand before this round. */
  petalsBefore: number;
  visit: VisitResult | null;
  titleGift: number;
  /** Research completed by this round. */
  finished: { id: ResearchId; name: string } | null;
  /** Index of the player title before this round. */
  titleBefore: number;
  maxCombo: number;
  durationSec: number;
  waveReached?: number;
  isNewRecord: boolean;
  newlyUnlockedSkins: SkinId[];
  rankPosition: number | null;
}

interface ResultScreenProps {
  result: LastResultInfo;
  mode: GameMode;
  best: number;
  save: SaveData;
  isGuest: boolean;
  onRegister: () => void;
  onSkin: (skin: SkinId) => void;
  onRetry: () => void;
  onTitle: () => void;
  /** Go straight to the tree. */
  onTree: (tab: TreeTab) => void;
}

/** Count from one value up to another, ending exactly on it. */
function useCountUp(from: number, to: number, delay: number, duration = 900) {
  const [value, setValue] = useState(from);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setValue(to);
      return;
    }
    let frame = 0;
    const start = performance.now() + delay;
    const step = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - start) / duration));
      setValue(Math.round(from + (to - from) * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [from, to, delay, duration]);
  return value;
}

export const ResultScreen: React.FC<ResultScreenProps> = ({ result, mode, best, save, isGuest, onRegister, onSkin, onRetry, onTitle, onTree }) => {
  const rank = getBloomRank(result.score, mode);
  const { selectedSkin, garden: { wish, research } } = save;
  const player = getPlayerTitle(save.highScores);
  const promoted = player.index > result.titleBefore;
  const score = useCountUp(0, result.score, 150);
  const petals = useCountUp(result.petalsBefore, save.totalPetals, 700, 1100);

  return (
    <motion.div
      className="results"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
      role="dialog" aria-modal="true" aria-label="リザルト"
    >
      <motion.div className="result-card" initial={{ scale: 0.94, y: 12 }} animate={{ scale: 1, y: 0 }}>
        <div className="result-body">
          <section className="result-score">
            <header>
              <RobotPreview skin={robotSkin(save)} accessory={save.garden.wearing} size={84} animated happy={rank.grade !== 'C' || result.isNewRecord} />
              <div>
                <h2><Blossom />リザルト</h2>
                <p>
                  {MODE_META[mode].label}
                  {result.isNewRecord
                    ? <b>新記録！</b>
                    : result.rankPosition && <b className="place">自己 {result.rankPosition}位</b>}
                </p>
              </div>
              <motion.div
                initial={{ scale: 1.9, rotate: -20, opacity: 0 }}
                animate={{ scale: 1, rotate: -6, opacity: 1 }}
                transition={{ delay: 0.95, type: 'spring', stiffness: 320, damping: 17 }}
                className={`rank-stamp ${rank.stampBorder} ${rank.stampBg} ${rank.stampText}`}
              >
                <small>開花ランク</small>
                <strong>{rank.grade}</strong>
                <span>{rank.title}</span>
              </motion.div>
            </header>
            <div className="score-line">
              <strong>{score.toLocaleString('ja-JP')}<small>点</small></strong>
              <span>ベスト<b>{best.toLocaleString('ja-JP')}</b></span>
            </div>
            <p className="result-stats">
              {mode === 'ENDLESS' && result.waveReached && <span>ウェーブ{result.waveReached} 到達</span>}
              <span>最大 {result.maxCombo}コンボ</span>
              <span>{result.durationSec}秒</span>
            </p>
            <p className="result-next">
              {rank.nextTitle
                ? <>次の「{rank.nextTitle}」まで あと<b>{rank.pointsToNext.toLocaleString('ja-JP')}</b>点</>
                : '最高ランク「伝説の夜桜」に到達！'}
            </p>
            {promoted ? (
              <motion.p className="promoted" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 1.3, type: 'spring' }}>
                <Medal size={22} /><span><small>称号アップ！</small>{player.title.name}</span>
              </motion.p>
            ) : (
              <p className="title-now"><Medal size={15} />称号 <b>{player.title.name}</b></p>
            )}
          </section>

          <section className="result-tree">
            <div className="tree-thumb"><TreeCanvas garden={save.garden} visitors={save.visitors.recent} /></div>
            <div>
              <h3>集めた花びら<b>+{result.petalsCollected.toLocaleString('ja-JP')}枚</b></h3>
              {result.visit && <p className="gift">お客さんのお礼<b>+{result.visit.gift}枚</b></p>}
              {result.titleGift > 0 && <p className="gift">称号アップのお祝い<b>+{result.titleGift}枚</b></p>}
              <p className="total">持っている花びら<b>{petals.toLocaleString('ja-JP')}枚</b></p>
            </div>
            <button type="button" onClick={() => onTree('tree')}>
              {wish ? <><CareIcon id={wish} size={30} /><span>「{getCare(wish).wish}」</span></> : <span>桜の木のようすを見よう</span>}
              <b>お世話へ</b>
            </button>
            {research && <p className="researching">「{researchPlan(save.garden, research.id)?.name}」研究中… あと{research.left}回で完成</p>}
          </section>

          {result.finished && (
            <motion.section className="result-research" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.7, type: 'spring' }}>
              <ResearchIcon id={result.finished.id} size={58} />
              <h3><small>研究が完成！</small>{result.finished.name}</h3>
              <button type="button" onClick={() => onTree('lab')}>研究所へ</button>
            </motion.section>
          )}

          {result.visit && (
            <section className="result-visitor" data-new={result.visit.isNew}>
              <VisitorPortrait id={result.visit.id} size={62} />
              <div>
                <h3>{getVisitor(result.visit.id).name}が遊びに来た！{result.visit.isNew && <em>はじめまして</em>}</h3>
                <p>
                  {result.visit.hearts && result.visit.hearts > 1
                    ? <><Heart size={13} fill="currentColor" />もっとなかよくなった！</>
                    : getVisitor(result.visit.id).story}
                </p>
              </div>
            </section>
          )}

          {result.newlyUnlockedSkins.length > 0 && (
            <section className="result-skins">
              <h3><Sparkles size={14} />新しいきせかえ！</h3>
              <div>
                {result.newlyUnlockedSkins.map((id) => (
                  <button key={id} type="button" aria-pressed={selectedSkin === id} onClick={() => onSkin(id)}>
                    <RobotPreview skin={getSkinById(id)} size={46} />
                    {getSkinById(id).name}
                    <small>{selectedSkin === id ? '装備中' : '着替える'}</small>
                  </button>
                ))}
              </div>
            </section>
          )}
          {isGuest && (result.isNewRecord || promoted) && (
            <section className="result-register">
              <p>いまはゲストです。<br />名前を登録して、記録を自分専用にしよう！</p>
              <button type="button" onClick={onRegister}>登録する</button>
            </section>
          )}
        </div>
        <footer>
          <button type="button" className="primary" onClick={onRetry}><RotateCcw size={18} />もう一度遊ぶ</button>
          <button type="button" onClick={onTitle}>タイトルへ</button>
        </footer>
      </motion.div>
    </motion.div>
  );
};
