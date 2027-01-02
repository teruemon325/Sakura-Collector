import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen, Check, Crown, Footprints, Gamepad2, Hand, Infinity as InfinityIcon, Play,
  Medal, Smartphone, Store, TreeDeciduous, Trophy, UserRound, Volume2, VolumeX, Wind, X,
} from 'lucide-react';
import { ControlMode, GameMode, MODE_META, SaveData, SkinId } from '../game/types';
import { getPlayerTitle } from '../game/playerTitle';
import { ErrorBoundary } from './ErrorBoundary';
import { PlayerTitlePanel } from './PlayerTitlePanel';
import { ItemGuideList, RankingBoard } from './MenuPanels';
import { Shelf, Shop } from './Shop';
import { UserPanel, Welcome } from './UserPanel';
import { finishWelcome, listUsers, needsWelcome } from '../game/users';
import type { DyePart, InkId } from '../game/products';
import type { VisitorId } from '../game/visitors';
import { AccessoryId, CareId, careOffer, DecorId, ResearchId, VarietyId } from '../game/garden';
import { TreePanel, TreeTab } from './SakuraTree';
import { CURRENT, releaseDay, RELEASES } from '../game/version';
import garden from '../assets/images/garden.webp';
import portrait from '../assets/images/garden-tall.webp';
import logo from '../assets/images/title.webp';
import { COURSES } from '../walk/courses';
import { finished } from '../walk/log';
import './title.css';

const modes = [
  { id: 'NORMAL', icon: Blossom, hint: '60秒で、舞い散る花びらを集めよう！' },
  { id: 'ENDLESS', icon: InfinityIcon, hint: 'ライフが続く限り、キャッチして進化！' },
  { id: 'STORM', icon: Wind, hint: '強い風と雹をかわす、上級者向けの60秒！' },
] as const;

export type Panel = 'tree' | 'guide' | 'shop' | 'ranks' | 'users' | 'welcome';
const panels: Record<Panel, { name: string; icon: typeof Trophy }> = {
  tree: { name: '桜の木', icon: TreeDeciduous },
  guide: { name: '遊び方', icon: BookOpen },
  shop: { name: 'さくら屋', icon: Store },
  ranks: { name: 'ランキング', icon: Trophy },
  users: { name: 'ユーザー登録・切り替え', icon: UserRound },
  welcome: { name: 'だれが遊ぶ？', icon: UserRound },
};
/** The players' menu opens from the name tag instead. */
const NAV: Panel[] = ['tree', 'guide', 'shop', 'ranks'];

interface TitleProps {
  userId: string | null;
  onUser: (id: string | null) => void;
  save: SaveData;
  onMode: (mode: GameMode) => void;
  /** Menu to open at once, when coming from the results. */
  startPanel: Panel | null;
  startTab: TreeTab;
  onSkin: (skin: SkinId) => void;
  onCare: (id: CareId) => void;
  onResearch: (id: ResearchId) => void;
  onGraft: (id: VarietyId) => void;
  onDecor: (id: DecorId) => void;
  onAccessory: (id: AccessoryId) => void;
  onInk: (id: InkId) => void;
  onDye: (part: DyePart, id: InkId) => void;
  onJuice: (id: VisitorId) => void;
  onControls: (controls: ControlMode) => void;
  onMute: () => void;
  onVibration: () => void;
  onStart: () => void;
  /** お花見さんぽ is chosen instead of a mode. */
  walkChosen: boolean;
  onWalk: () => void;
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

type MenuActions = Pick<TitleProps, 'userId' | 'onUser' | 'save' | 'startTab' | 'onSkin' | 'onCare' | 'onResearch' | 'onGraft' | 'onDecor' | 'onAccessory' | 'onInk' | 'onDye' | 'onJuice' | 'onControls' | 'onVibration' | 'walkChosen'>;

function GardenMenu({ panel, userId, onUser, save, startTab, onClose, onSkin, onCare, onResearch, onGraft, onDecor, onAccessory, onInk, onDye, onJuice, onControls, onVibration, walkChosen, onPanel }: MenuActions & {
  panel: Panel;
  onPanel: (panel: Panel) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [rankingMode, setRankingMode] = useState(save.selectedMode);
  const [shelf, setShelf] = useState<Shelf>('decor');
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
          <ErrorBoundary key={panel} fallback={<p role="alert">ごめんね、ここはうまく表示できませんでした。閉じれば、ゲームはそのまま遊べるよ。</p>}>
          {panel === 'guide' && <>
            {walkChosen ? <>
              <h3>お花見さんぽ</h3>
              <p>桜並木を右へ歩いて、お花見会場をめざすモード。水たまりと どんぐりは、ジャンプでよけよう。</p>
              <p>失敗しても 花びらは へらず、最後に通った石灯籠から やり直せるよ。高い所の「大きな桜」は、コースに3こずつ。</p>
              <p>さんぽの操作は いつもボタン。拾った花びらは、そのまま手持ちに ふえるよ。</p>
            </> : <>
              <h3>{MODE_META[save.selectedMode].label}</h3>
              <p>{MODE_META[save.selectedMode].summary}</p>
              <ItemGuideList mode={save.selectedMode} />
            </>}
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
            <section className="releases">
              <h3>更新履歴</h3>
              {RELEASES.map(({ version, date, notes }) => (
                <div key={version}>
                  <b>Ver. {version}</b><time dateTime={date}>{releaseDay(date)}</time>
                  <ul>{notes.map((note) => <li key={note}>{note}</li>)}</ul>
                </div>
              ))}
            </section>
            <p className="tree-note">このゲームの絵の一部には、生成AIを使っています。</p>
          </>}
          {panel === 'tree' && <TreePanel save={save} startTab={startTab} onCare={onCare} onResearch={onResearch} onGraft={onGraft}
            onJuice={onJuice} onInkShelf={() => { setShelf('ink'); onPanel('shop'); }} />}
          {panel === 'shop' && <Shop save={save} onSkin={onSkin} onDecor={onDecor} onAccessory={onAccessory} onInk={onInk} onDye={onDye} startShelf={shelf} />}
          {panel === 'users' && <UserPanel userId={userId} save={save} onUser={onUser} onClose={onClose} />}
          {panel === 'welcome' && <Welcome save={save} onRegister={() => onPanel('users')} onGuest={onClose} />}
          {panel === 'ranks' && <>
            <PlayerTitlePanel highScores={save.highScores} />
            <RankingBoard saveData={save} mode={rankingMode} onChangeMode={setRankingMode} />
          </>}
          </ErrorBoundary>
        </div>
      </div>
    </dialog>
  );
}

export function TitleScreen({ save, startPanel, onMode, onMute, onStart, onWalk, ...actions }: TitleProps) {
  const [panel, setPanel] = useState<Panel | null>(() => startPanel ?? (needsWelcome() ? 'welcome' : null));
  const openPanel = (next: Panel | null) => {
    if (panel === 'welcome') finishWelcome();
    setPanel(next);
  };
  const mode = save.selectedMode;
  const { walkChosen } = actions;
  const { title } = getPlayerTitle(save.highScores);
  // Sits on the mode card; short landscape screens show the copy in the top bar instead.
  const userName = listUsers().find(({ id }) => id === actions.userId)?.name ?? 'ゲスト';
  const titleBadge = (
    <div className="name-tags">
    <button className="player-title user-tag" data-guest={actions.userId === null} onClick={() => setPanel('users')} aria-label={actions.userId === null ? 'いまはゲスト。ユーザー登録をする' : `遊んでいる人：${userName}。切り替えと登録`}>
      <UserRound size={15} /><span>{userName}</span><b>{actions.userId === null ? '登録' : '切替'}</b>
    </button>
    <button className="player-title" onClick={() => setPanel('ranks')} aria-label={`称号：${title.name}。くわしく見る`}>
      <Medal size={16} />{title.name}
    </button>
    </div>
  );
  const { wish } = save.garden;
  const wishReady = wish !== null && careOffer(save.garden, wish).price <= save.totalPetals;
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
          <span><Blossom /><small>花びら</small>{save.totalPetals.toLocaleString('ja-JP')}<small>枚</small></span>
          <span><Crown size={22} fill="#ffcf45" stroke="#c77b21" />{walkChosen
            ? <><small>ゴール</small>{COURSES.filter((course) => finished(save.walk, course)).length}<small>/ {COURSES.length}コース</small></>
            : <><small>ベスト</small>{save.highScores[mode].toLocaleString('ja-JP')}<small>pt</small></>}</span>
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
                <button key={id} className={`mode mode-${id}`} aria-pressed={!walkChosen && id === mode} onClick={() => onMode(id)}>
                  <Icon size={26} />
                  {id === 'STORM' ? '桜嵐' : MODE_META[id].label}
                  {!walkChosen && id === mode && <span><Check size={13} strokeWidth={4} /></span>}
                </button>
              ))}
              <button className="mode mode-WALK" aria-pressed={walkChosen} onClick={onWalk} aria-label="お花見さんぽ">
                <Footprints size={26} />さんぽ
                {walkChosen && <span><Check size={13} strokeWidth={4} /></span>}
              </button>
            </div>
            <p aria-live="polite">{walkChosen ? '桜並木を歩いて、お花見会場をめざそう！' : modes.find(m => m.id === mode)?.hint}</p>
          </div>
          <button className="start-button" onClick={onStart} aria-label={`${walkChosen ? 'お花見さんぽ' : MODE_META[mode].label}でスタート`}>
            <Play fill="currentColor" size={25} />スタート
          </button>
          <nav aria-label="メニュー">
            {NAV.map(id => {
              const { name, icon: Icon } = panels[id];
              return <button key={id} onClick={() => setPanel(id)}>
                <Icon size={21} />
                {name}
                {id === 'tree' && wishReady && <em>お願い</em>}
              </button>;
            })}
          </nav>
        </div>
      </div>
      <small className="version">Ver. {CURRENT.version}（{releaseDay(CURRENT.date)}）</small>
      {panel && <GardenMenu panel={panel} save={save} {...actions} onPanel={openPanel} onClose={() => openPanel(null)} />}
    </main>
  );
}
