import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { RotateCcw, Sparkles } from 'lucide-react';
import { GameMode, getBloomRank, getSkinById, MODE_META, SkinId } from '../game/types';
import { getTreeGrowth, getTreeProgress } from '../game/tree';
import { Blossom } from './TitleScreen';
import { RobotPreview } from './RobotPreview';
import { TreeBar, TreeCanvas } from './SakuraTree';

export interface LastResultInfo {
  score: number;
  petalsCollected: number;
  /** Lifetime petals before this round. */
  petalsBefore: number;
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
  selectedSkin: SkinId;
  onSkin: (skin: SkinId) => void;
  onRetry: () => void;
  onTitle: () => void;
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

export const ResultScreen: React.FC<ResultScreenProps> = ({ result, mode, best, selectedSkin, onSkin, onRetry, onTitle }) => {
  const rank = getBloomRank(result.score, mode);
  const petalsAfter = result.petalsBefore + result.petalsCollected;
  const { newStage, newGuests } = getTreeGrowth(result.petalsBefore, petalsAfter);
  const score = useCountUp(0, result.score, 150);
  const petals = useCountUp(result.petalsBefore, petalsAfter, 700, 1100);
  const grown = newStage
    ? `桜の木が「${newStage.name}」に育った！`
    : newGuests.length ? `桜の木に「${newGuests.map((guest) => guest.name).join('・')}」が加わった！` : null;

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
              <RobotPreview skin={getSkinById(selectedSkin)} size={84} animated happy={rank.grade !== 'C' || result.isNewRecord} />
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
          </section>

          <section className="result-tree">
            <div className="tree-thumb"><TreeCanvas petals={petalsAfter} /></div>
            <div>
              <h3>桜の木<b>+{result.petalsCollected.toLocaleString('ja-JP')}枚</b></h3>
              <p>{getTreeProgress(petals).stage.name}・累計 {petals.toLocaleString('ja-JP')}枚</p>
              <TreeBar petals={petals} />
            </div>
            {grown && (
              <motion.p className="grown" initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 1.5, type: 'spring' }}>
                <Sparkles size={15} />{grown}
              </motion.p>
            )}
          </section>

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
        </div>
        <footer>
          <button type="button" className="primary" onClick={onRetry}><RotateCcw size={18} />もう一度遊ぶ</button>
          <button type="button" onClick={onTitle}>タイトルへ</button>
        </footer>
      </motion.div>
    </motion.div>
  );
};
