import React from 'react';
import { Check, Lock, Trophy } from 'lucide-react';
import { COMBO_WINDOW_MS, MAX_EXTRA_SECONDS, GameMode, getBloomRank, getSkinById, MODE_META, SaveData, SkinId, SKINS } from '../game/types';
import { RobotPreview } from './RobotPreview';

export const ItemGuideList: React.FC<{ mode: GameMode }> = ({ mode }) => {
  const items = [
    {
      name: '桜の花びら',
      effect: '+1点',
      color: 'text-pink-600',
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 text-[#f66b9b] fill-current">
          <path d="M10 7L7 3C0 10 7 19 16 22C20 15 20 3 13 2Z" />
        </svg>
      ),
    },
    {
      name: 'レアハート',
      effect: '+5点',
      color: 'text-rose-600',
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 p-0.5 rounded-full bg-amber-50 ring-1 ring-amber-500 text-rose-500 fill-current">
          <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
        </svg>
      ),
    },
    {
      name: 'マグネット',
      effect: '花びら吸引',
      color: 'text-purple-600',
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="#9333ea" strokeWidth="2.4">
          <path d="M6 12a6 6 0 0 1 12 0v6h-3v-6a3 3 0 0 0-6 0v6H6v-6z" />
        </svg>
      ),
    },
    {
      name: '時の砂時計',
      effect: '+5秒',
      color: 'text-sky-600',
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="#0284c7" strokeWidth="2.2">
          <circle cx="12" cy="12" r="8" />
          <path d="M12 8v4l3 2" strokeLinecap="round" />
        </svg>
      ),
    },
    {
      name: '春風の羽',
      effect: 'スピードUP',
      color: 'text-emerald-600',
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 text-emerald-600 fill-current">
          <path d="M13 2L4 14h7l-2 8 9-12h-7l2-8z" />
        </svg>
      ),
    },
    {
      name: '雹 (ひょう)',
      effect: mode === 'ENDLESS' ? '-3点・♥-1' : '-3点・コンボ断',
      color: 'text-slate-600',
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 text-slate-400 fill-current">
          <path d="M12 2L20 12L12 22L4 12L12 2Z" />
        </svg>
      ),
    },
  ];

  const visibleItems = mode === 'ENDLESS' ? items.filter((it) => it.name !== '時の砂時計') : items;

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-1.5">
        {visibleItems.map((item) => (
          <div
            key={item.name}
            className="flex flex-wrap items-center justify-between bg-stone-50/90 px-2 py-1.5 rounded-lg border border-stone-200/70"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="shrink-0">{item.icon}</span>
              <span className="text-[11px] font-semibold text-stone-700">{item.name}</span>
            </div>
            <span className={`text-[10px] font-mono font-bold shrink-0 ml-1 ${item.color}`}>
              {item.effect}
            </span>
          </div>
        ))}
      </div>
      <div className="text-[11px] text-stone-600 leading-relaxed pt-1 border-t border-stone-100">
        <strong className="text-pink-700">動きながらキャッチ</strong>するとゲージがたまり、満タンで桜吹雪フィーバー（得点2倍）！
        <p className="mt-1">{COMBO_WINDOW_MS / 1000}秒以内に続けると10コンボで1.5倍、20コンボで2倍。フィーバーと合わせて最大4倍！</p>
        <p className="mt-1">1回のジャンプで続けて取ると、2枚目から1枚ごとに＋1点（最大＋3）！ 連打はコンボがたまらないので、着地してひと呼吸おいてからジャンプしよう。</p>
        <p className="mt-1">雹をギリギリでかわすと＋2点。{mode === 'ENDLESS' && 'ウェーブを突破するとハートが1つ回復。'}</p>
        {mode !== 'ENDLESS' && <p className="mt-1">砂時計で延長できるのは合計{MAX_EXTRA_SECONDS}秒まで。</p>}
      </div>
    </div>
  );
};

interface SkinClosetProps {
  saveData: SaveData;
  onSelectSkin: (skinId: SkinId) => void;
}

export const SkinCloset: React.FC<SkinClosetProps> = ({ saveData, onSelectSkin }) => {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between text-[11px] text-stone-500">
        <span>ロボットのきせかえ</span>
        <span className="font-mono tabular-nums text-stone-600">
          累計花びら <strong className="text-pink-600">{saveData.totalPetals}</strong> 枚
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2 pr-0.5">
        {SKINS.map((skin) => {
          const unlocked = saveData.unlockedSkins.includes(skin.id);
          const selected = saveData.selectedSkin === skin.id;
          return (
            <button
              key={skin.id}
              type="button"
              disabled={!unlocked}
              onClick={() => unlocked && onSelectSkin(skin.id)}
              className={`relative flex flex-col items-center gap-1 p-2 rounded-xl border text-center transition-all ${
                selected
                  ? 'bg-pink-50/90 border-pink-400 shadow-xs'
                  : unlocked
                    ? 'bg-white border-stone-200 hover:border-pink-200'
                    : 'bg-stone-50 border-stone-200/70 cursor-not-allowed'
              }`}
            >
              <div className="shrink-0">
                <RobotPreview skin={skin} size={54} locked={!unlocked} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-center gap-1">
                  <span className={`text-[11px] font-bold ${unlocked ? 'text-stone-800' : 'text-stone-400'}`}>
                    {skin.name}
                  </span>
                  {selected && <Check className="absolute top-2 right-2 w-3.5 h-3.5 text-pink-600" />}
                  {!unlocked && <Lock className="absolute top-2 right-2 w-3.5 h-3.5 text-stone-400" />}
                </div>
                <p className="text-[10px] text-stone-500 leading-tight mt-0.5">
                  {unlocked ? skin.subtitle : skin.unlockHint}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface RankingBoardProps {
  saveData: SaveData;
  mode: GameMode;
  onChangeMode?: (mode: GameMode) => void;
  compact?: boolean;
}

export const RankingBoard: React.FC<RankingBoardProps> = ({
  saveData,
  mode,
  onChangeMode,
  compact = false,
}) => {
  const list = saveData.rankings[mode] ?? [];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-stone-600">
          {MODE_META[mode].label} · ベスト5
        </span>
        {onChangeMode && (
          <div className="flex items-center gap-1 text-[10px]">
            {(['NORMAL', 'ENDLESS', 'STORM'] as GameMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onChangeMode(m)}
                className={`px-2 py-0.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                  mode === m
                    ? 'bg-stone-800 text-white'
                    : 'text-stone-500 hover:text-stone-800 hover:bg-stone-100'
                }`}
              >
                {MODE_META[m].label}
              </button>
            ))}
          </div>
        )}
      </div>

      {list.length === 0 ? (
        <div className="py-6 text-center text-xs text-stone-400 bg-stone-50/70 rounded-xl border border-stone-100">
          まだ記録がありません。最初のハイスコアを作ろう！
        </div>
      ) : (
        <div className="divide-y divide-stone-100 border border-stone-200/80 rounded-xl bg-white overflow-hidden">
          {list.map((entry, idx) => {
            const skin = getSkinById(entry.skin);
            const rank = getBloomRank(entry.score, mode);
            return (
              <div
                key={entry.id}
                className={`flex items-center justify-between px-3 ${compact ? 'py-1.5' : 'py-2'} text-xs`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-5 text-center font-mono font-bold tabular-nums ${
                      idx === 0
                        ? 'text-amber-500'
                        : idx === 1
                          ? 'text-stone-500'
                          : idx === 2
                            ? 'text-amber-700'
                            : 'text-stone-400'
                    }`}
                  >
                    {idx === 0 ? <Trophy className="w-3.5 h-3.5 inline text-amber-500" /> : `${idx + 1}`}
                  </span>
                  <span className="font-mono font-bold text-stone-800 tabular-nums">
                    {entry.score}
                    <span className="text-[10px] font-normal text-stone-400 ml-0.5">pt</span>
                  </span>
                  <span className={`font-serif font-bold text-[11px] ${rank.gradeColor}`}>
                    {rank.grade}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[10px] text-stone-400 shrink-0">
                  {entry.waveReached && (
                    <>
                      <span className="font-mono font-bold text-pink-600 tabular-nums">
                        Wave {entry.waveReached}
                      </span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span className="tabular-nums">{entry.maxCombo}コンボ</span>
                  <span aria-hidden="true">·</span>
                  <span className="hidden sm:inline">{skin.name}</span>
                  <span className="hidden sm:inline" aria-hidden="true">·</span>
                  <span className="tabular-nums">{entry.date}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
