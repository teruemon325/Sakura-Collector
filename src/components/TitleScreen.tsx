import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen, Check, Crown, Gamepad2, Hand, Infinity as InfinityIcon, Play,
  Medal, Shirt, Smartphone, TreeDeciduous, Trophy, Volume2, VolumeX, Wind, X,
} from 'lucide-react';
import { ControlMode, GameMode, MODE_META, SaveData, SkinId, SKINS } from '../game/types';
import { getPlayerTitle } from '../game/playerTitle';
import { PlayerTitlePanel } from './PlayerTitlePanel';
import { ItemGuideList, RankingBoard, SkinCloset } from './MenuPanels';
import { RobotPreview } from './RobotPreview';
import { TreePanel } from './SakuraTree';
import garden from '../assets/images/garden.webp';
import portrait from '../assets/images/garden-tall.webp';
import logo from '../assets/images/title.webp';
import './title.css';

const modes = [
  { id: 'NORMAL', icon: Blossom, hint: '60秒で、舞い散る花びらを集めよう！' },
  { id: 'ENDLESS', icon: InfinityIcon, hint: 'ライフが続く限り、キャッチして進化！' },
  { id: 'STORM', icon: Wind, hint: '強い風と雹をかわす、上級者向けの60秒！' },
] as const;

const panels = {
  tree: { name: '桜の木', icon: TreeDeciduous },
  guide: { name: '遊び方', icon: BookOpen },
  skins: { name: 'きせかえ', icon: Shirt },
  ranks: { name: 'ランキング', icon: Trophy },
};
type Panel = keyof typeof panels;

interface TitleProps {
  save: SaveData;
  onMode: (mode: GameMode) => void;
  onSkin: (skin: SkinId) => void;
  onControls: (controls: ControlMode) => void;
  onMute: () => void;
  onVibration: () => void;
  onStart: () => void;
}

export function Blossom({ size = 24 }: { size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="-20 -20 40 40">
    {[0, 72, 144, 216, 288].map(angle => (
      <g key={angle} transform={`rotate(${angle})`}>
        <path d="M0 1Q-14-10-4-19L0-16 4-19Q14-10 0 1" fill="#ff91b4" stroke="#df447d" strokeWidth="1.3" strokeLinejoin="round" />
        <path d="M0 1L-2-10 0-7 2-10Z" fill="#ef497f" />
      </g>
    ))}
    <circle r="4.2" fill="#ffda52" stroke="#fff6d2" strokeWidth="1.5" />
  </svg>;
}

function GardenMenu({ panel, save, onClose, onSkin, onControls, onVibration }: Pick<TitleProps, 'save' | 'onSkin' | 'onControls' | 'onVibration'> & {
  panel: Panel;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [rankingMode, setRankingMode] = useState(save.selectedMode);
  const { name, icon: Icon } = panels[panel];
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog className="garden-menu" ref={ref} aria-labelledby="menu-name" onCancel={onClose}
      onClick={event => { if (event.target === ref.current) onClose(); }}>
      <div>
        <header>
          <h2 id="menu-name"><Icon size={22} />{name}</h2>
          <button onClick={onClose} aria-label="閉じる"><X size={21} /></button>
        </header>
        <div className="menu-content">
          {panel === 'guide' && <>
            <h3>{MODE_META[save.selectedMode].label}</h3>
            <p>{MODE_META[save.selectedMode].summary}</p>
            <ItemGuideList mode={save.selectedMode} />
            <h3 className="mt-4">操作スタイル</h3>
            <div className="control-options">
              <button aria-pressed={save.controlMode === 'BUTTONS'} onClick={() => onControls('BUTTONS')}><Gamepad2 size={18} />ボタン</button>
              <button aria-pressed={save.controlMode === 'SLIDE'} onClick={() => onControls('SLIDE')}><Hand size={18} />スライド</button>
            </div>
            <p>{save.controlMode === 'SLIDE' ? '画面かバーを左右になぞって移動。' : '左右の矢印を押して移動。指をすべらせても切り替えられるよ。'}空中でもう一度押すと2段ジャンプ！</p>
            {'vibrate' in navigator && <div className="control-options">
              <button aria-pressed={save.vibration} onClick={onVibration}><Smartphone size={18} />振動 {save.vibration ? 'オン' : 'オフ'}</button>
            </div>}
            <p>PCでは ← → で移動、Space でジャンプ、Shift でダッシュ、P で一時停止。</p>
          </>}
          {panel === 'tree' && <TreePanel petals={save.totalPetals} visitors={save.visitors} />}
          {panel === 'skins' && <SkinCloset saveData={save} onSelectSkin={onSkin} />}
          {panel === 'ranks' && <>
            <PlayerTitlePanel highScores={save.highScores} />
            <RankingBoard saveData={save} mode={rankingMode} onChangeMode={setRankingMode} />
          </>}
        </div>
      </div>
    </dialog>
  );
}

export function TitleScreen({ save, onMode, onSkin, onControls, onMute, onVibration, onStart }: TitleProps) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const mode = save.selectedMode;
  const { title } = getPlayerTitle(save.highScores);
  // Sits on the mode card; short landscape screens show the copy in the top bar instead.
  const titleBadge = (
    <button className="player-title" onClick={() => setPanel('ranks')} aria-label={`称号：${title.name}。くわしく見る`}>
      <Medal size={16} />{title.name}
    </button>
  );
  const equipped = SKINS.find(skin => skin.id === save.selectedSkin) ?? SKINS[0];
  return (
    <main className="garden">
      <picture>
        <source media="(max-aspect-ratio: 1/1)" srcSet={portrait} />
        <img src={garden} alt="" fetchPriority="high" className="garden-art" />
      </picture>
      <div className="breeze" aria-hidden="true">
        {Array.from({ length: 15 }, (_, i) => <i key={i} style={{
          left: `${(i * 37) % 110 - 12}%`, animationDelay: `-${i * 3.7}s`,
          animationDuration: `${9 + i % 7}s`, width: `${9 + i % 5 * 3}px`,
        }} />)}
      </div>
      <header className="garden-bar">
        <div className="counters">
          <span><Blossom /><small>累計</small>{save.totalPetals.toLocaleString('ja-JP')}<small>枚</small></span>
          <span><Crown size={22} fill="#ffcf45" stroke="#c77b21" /><small>ベスト</small>{save.highScores[mode].toLocaleString('ja-JP')}<small>pt</small></span>
          {titleBadge}
        </div>
        <button className="sound" onClick={onMute} aria-label={save.isMuted ? '音をオンにする' : 'ミュートにする'}>
          {save.isMuted ? <VolumeX /> : <Volume2 />}
        </button>
      </header>
      <div className="garden-main">
        <h1>
          <img src={logo} alt="さくらキャッチ！" fetchPriority="high" />
          <span>〜カゴロボと花びらあつめ〜</span>
        </h1>
        <div className="garden-actions">
          <div className="modes">
            {titleBadge}
            <div role="group" aria-label="ゲームモード">
              {modes.map(({ id, icon: Icon }) => (
                <button key={id} className={`mode mode-${id}`} aria-pressed={id === mode} onClick={() => onMode(id)}>
                  <Icon size={26} />
                  {id === 'STORM' ? '桜嵐' : MODE_META[id].label}
                  {id === mode && <span><Check size={13} strokeWidth={4} /></span>}
                </button>
              ))}
            </div>
            <p aria-live="polite">{modes.find(m => m.id === mode)?.hint}</p>
          </div>
          <button className="start-button" onClick={onStart} aria-label={`${MODE_META[mode].label}でスタート`}>
            <Play fill="currentColor" size={25} />スタート
          </button>
          <nav aria-label="メニュー">
            {(Object.keys(panels) as Panel[]).map(id => {
              const { name, icon: Icon } = panels[id];
              return <button key={id} onClick={() => setPanel(id)}>
                {id === 'skins' ? <RobotPreview skin={equipped} size={32} /> : <Icon size={21} />}
                {name}
              </button>;
            })}
          </nav>
        </div>
      </div>
      {panel && <GardenMenu panel={panel} save={save} onSkin={onSkin} onControls={onControls} onVibration={onVibration} onClose={() => setPanel(null)} />}
    </main>
  );
}
