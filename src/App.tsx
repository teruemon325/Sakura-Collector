/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Flame,
  Gamepad2,
  Hand,
  Heart,
  Home,
  Magnet,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Star,
  Swords,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  ControlMode,
  ENDLESS_MAX_LIVES,
  EndlessUpgradeId,
  GAME_DURATION_SECONDS,
  GameMode,
  GameState,
  comboMultiplier,
  FIRST_WAVE_GOAL,
  HudSnapshot,
  MODE_META,
  SaveData,
  SkinId,
  UpgradeChoice,
} from './game/types';
import { bankPetals, changeSave, isUnsaved, latestSave, loadSaveData, persistSaveData, recordGameResult } from './game/storage';
import { AccessoryId, applyCare, buyAccessory, buyDecor, buyInk, CareId, DecorId, graft, ResearchId, serveJuice, startResearch, toggleAccessory, toggleDecor, toggleDye, VarietyId, wearSkin } from './game/garden';
import type { DyePart, InkId } from './game/products';
import type { VisitorId } from './game/visitors';
import { currentUserId, switchUser, userExists } from './game/users';
import { getPlayerTitle } from './game/playerTitle';
import { audioManager } from './game/audio';
import { SakuraGameEngine } from './game/engine';
import { GameControls } from './components/GameControls';
import type { TreeTab } from './components/SakuraTree';
import { LastResultInfo, ResultScreen } from './components/ResultScreen';
import { Blossom, Panel, TitleScreen } from './components/TitleScreen';
import { WalkScreen } from './walk/WalkScreen';
import { finishWalk, keepWalk } from './walk/log';

const INITIAL_HUD: HudSnapshot = {
  score: 0,
  timeLeft: GAME_DURATION_SECONDS,
  elapsed: 0,
  lives: ENDLESS_MAX_LIVES,
  maxLives: ENDLESS_MAX_LIVES,
  combo: 0,
  comboRemaining: 0,
  maxCombo: 0,
  feverCharge: 0,
  isFever: false,
  feverRemaining: 0,
  magnetRemaining: 0,
  speedRemaining: 0,
  dashRemainingMs: 0,
  windStrength: 0,
  phaseName: '朝',
  wave: 1,
  waveProgress: 0,
  waveGoal: FIRST_WAVE_GOAL,
  waveEvent: 'NORMAL',
  waveEventLabel: '穏やかな春',
  hasShield: false,
  upgradeCount: 0,
};

function renderUpgradeIcon(id: EndlessUpgradeId) {
  switch (id) {
    case 'WIDE_BASKET':
      return <Maximize2 size={18} />;
    case 'SOFT_MAGNET':
      return <Magnet size={18} />;
    case 'SHIELD_PETAL':
      return <Shield size={18} />;
    case 'DASH_BREAKER':
      return <Swords size={18} />;
    case 'WIND_BOOTS':
      return <Wind size={18} />;
    case 'FEVER_MASTER':
      return <Flame size={18} />;
    case 'HEART_BLOOM':
      return <Heart size={18} />;
    case 'GOLDEN_LUCK':
      return <Star size={18} />;
  }
}

interface WaveBannerInfo {
  id: number;
  wave: number;
  nextWave: number;
  nextEventLabel: string;
  bonus: number;
  granted: UpgradeChoice;
}

/** Drawn above open menus too. It needs no answer and leaves by itself. */
function SaveNotice() {
  const [shown, setShown] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setShown(false), 9000);
    return () => window.clearTimeout(timer);
  }, []);
  return shown && (
    <p className="save-notice" role="alert" popover="manual" ref={(element: HTMLElement | null) => { element?.togglePopover?.(true); }}>
      <b>この端末に保存できませんでした</b>
      このまま遊べるけれど、ページを閉じると新しい記録が消えることがあるよ。空き容量やブラウザの設定を確かめてね。
    </p>
  );
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<SakuraGameEngine | null>(null);
  const heldMoves = useRef(new Set<string>());

  const [saveData, setSaveData] = useState<SaveData>(() => loadSaveData());
  const [userId, setUserId] = useState<string | null>(() => currentUserId());
  const saveDataRef = useRef(saveData);
  useEffect(() => {
    saveDataRef.current = saveData;
  }, [saveData]);

  const [gameState, renderGameState] = useState<GameState>('START');
  const gameStateRef = useRef<GameState>('START');
  // Blur and visibilitychange can arrive before the next React render.
  const setGameState = useCallback((next: GameState) => {
    gameStateRef.current = next;
    renderGameState(next);
  }, []);

  /** お花見さんぽ is chosen on the title. It has its own screen, so the saved mode stays as it is. */
  const [walkChosen, setWalkChosen] = useState(false);
  const [startPanel, setStartPanel] = useState<Panel | null>(null);
  const [startTab, setStartTab] = useState<TreeTab>('tree');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [lastResult, setLastResult] = useState<LastResultInfo | null>(null);
  const [waveBanner, setWaveBanner] = useState<WaveBannerInfo | null>(null);
  const waveBannerTimerRef = useRef<number | null>(null);
  const [slideKnobPct, setSlideKnobPct] = useState<number>(50);
  const [countdownDisplay, setCountdownDisplay] = useState<3 | 2 | 1 | 'START' | null>(null);
  const countdownTimersRef = useRef<number[]>([]);

  const clearWaveBanner = useCallback(() => {
    if (waveBannerTimerRef.current !== null) {
      window.clearTimeout(waveBannerTimerRef.current);
      waveBannerTimerRef.current = null;
    }
    setWaveBanner(null);
  }, []);

  const clearCountdownTimers = useCallback(() => {
    countdownTimersRef.current.forEach((id) => window.clearTimeout(id));
    countdownTimersRef.current = [];
  }, []);

  // Counts refused saves; the notice shows again for each one.
  const [saveProblem, setSaveProblem] = useState(0);
  /** Mode of the round on screen. Another tab may choose a different one meanwhile. */
  const [roundMode, setRoundMode] = useState<GameMode>('NORMAL');
  const roundModeRef = useRef<GameMode>('NORMAL');

  // Settings also change with the user or from another tab
  useEffect(() => {
    audioManager.setMuted(saveData.isMuted);
  }, [saveData.isMuted]);
  useEffect(() => {
    engineRef.current?.clearInputs();
  }, [saveData.controlMode]);

  const showSave = useCallback((next: SaveData) => {
    saveDataRef.current = next;
    setSaveData(next);
    if (isUnsaved()) setSaveProblem((times) => times + 1);
    else setSaveProblem(0);
  }, []);

  // Runs once per action, outside React's state updater: that one may run twice.
  const updateSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    showSave(changeSave(updater));
  }, [showSave]);

  /** Keep the petals of an unfinished round. Safe to call at any time. */
  const bankRound = useCallback(() => {
    const petals = engineRef.current?.takeUnbankedPetals() ?? 0;
    if (!petals) return;
    showSave(bankPetals(latestSave(), petals));
  }, [showSave]);

  /** Play as another user (null: guest), with that user's own save. */
  const handleUser = useCallback((id: string | null) => {
    switchUser(id);
    setUserId(currentUserId());
    const next = latestSave();
    saveDataRef.current = next;
    setSaveData(next);
    setSaveProblem(0);
  }, []);

  useEffect(() => {
    window.addEventListener('pagehide', bankRound);
    return () => window.removeEventListener('pagehide', bankRound);
  }, [bankRound]);

  // Title theme: starts with the first touch, rests while the tab is hidden
  useEffect(() => {
    if (gameState !== 'START' || saveData.isMuted) return;
    const play = () => {
      // The tap on スタート also lands here; by then the round has begun.
      if (gameStateRef.current === 'START' && !document.hidden) audioManager.startTitleBGM();
    };
    const onVisibility = () => {
      if (document.hidden) audioManager.stopTitleBGM();
      else if (audioManager.unlocked) play();
    };
    const gestures = ['touchend', 'click', 'keydown'] as const;
    gestures.forEach((name) => window.addEventListener(name, play));
    document.addEventListener('visibilitychange', onVisibility);
    if (audioManager.unlocked) play();
    return () => {
      gestures.forEach((name) => window.removeEventListener(name, play));
      document.removeEventListener('visibilitychange', onVisibility);
      audioManager.stopTitleBGM();
    };
  }, [gameState, saveData.isMuted]);

  // Initialize game engine & animation loop
  useEffect(() => {
    const engine = new SakuraGameEngine({
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onFeedback: (kind) => {
        if (!saveDataRef.current.vibration) return;
        navigator.vibrate?.(kind === 'hit' ? 60 : kind === 'fever' ? [20, 40, 20] : 12);
      },
      onWaveClear: (info) => {
        if (waveBannerTimerRef.current !== null) {
          window.clearTimeout(waveBannerTimerRef.current);
        }
        setWaveBanner({ ...info, id: Date.now() });
        waveBannerTimerRef.current = window.setTimeout(() => {
          setWaveBanner(null);
          waveBannerTimerRef.current = null;
        }, 2800);
      },
      onGameOver: (res) => {
        const currentSave = latestSave();
        const mode = roundModeRef.current;
        const { nextSave, visit, titleGift, finished, isNewRecord, newlyUnlockedSkins, rankPosition } = recordGameResult(
          currentSave,
          {
            mode,
            score: res.score,
            petalsCollected: engine.takeUnbankedPetals(),
            maxCombo: res.maxCombo,
            skin: currentSave.selectedSkin,
            durationSec: res.durationSec,
            waveReached: mode === 'ENDLESS' ? res.waveReached : undefined,
          }
        );
        clearWaveBanner();
        showSave(nextSave);
        setLastResult({
          ...res,
          petalsBefore: currentSave.totalPetals,
          visit,
          titleGift,
          finished,
          titleBefore: getPlayerTitle(currentSave.highScores).index,
          isNewRecord,
          newlyUnlockedSkins,
          rankPosition,
        });
        window.setTimeout(() => audioManager.playRankStamp(), 240);
        if (newlyUnlockedSkins.length > 0 || finished) {
          window.setTimeout(() => audioManager.playUnlock(), 620);
        }
        setGameState('GAMEOVER');
      },
    });
    engine.setSkin(saveDataRef.current.selectedSkin, saveDataRef.current.garden.dye);
    engine.setAccessory(saveDataRef.current.garden.wearing);
    engineRef.current = engine;

    let rafId = 0;
    let lastTs = performance.now();

    const loop = (ts: number) => {
      const dt = ts - lastTs;
      lastTs = ts;
      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const targetW = Math.round(CANVAS_WIDTH * dpr);
        const targetH = Math.round(CANVAS_HEIGHT * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          engine.tick(ctx, dt, dpr);
        }
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      clearCountdownTimers();
      clearWaveBanner();
      engine.stop();
      audioManager.stopBGM();
    };
  }, [clearCountdownTimers, clearWaveBanner, setGameState, showSave]);

  // Keep engine skin synced when changed in wardrobe
  useEffect(() => {
    engineRef.current?.setSkin(saveData.selectedSkin, saveData.garden.dye);
    engineRef.current?.setAccessory(saveData.garden.wearing);
  }, [saveData.selectedSkin, saveData.garden.wearing, saveData.garden.dye]);

  const startCountdown = useCallback((resume: boolean) => {
    clearCountdownTimers();
    setGameState('COUNTDOWN');
    const interval = resume ? 1000 : 550;
    const tick = (value: 3 | 2 | 1) => {
      setCountdownDisplay(value);
      audioManager.playCountdownTick(value);
    };
    tick(3);
    countdownTimersRef.current = [
      window.setTimeout(() => tick(2), interval),
      window.setTimeout(() => tick(1), interval * 2),
      window.setTimeout(() => {
        setCountdownDisplay('START');
        audioManager.playStart();
        audioManager.resumeBGM();
        // beginPlay releases pause without resetting the prepared round.
        engineRef.current?.beginPlay();
        // A direction held through the pause keeps working without a second press.
        heldMoves.current.forEach((key) => engineRef.current?.setKey(key, true));
        setGameState('PLAYING');
      }, interval * 3),
      window.setTimeout(() => setCountdownDisplay(null), interval * 3 + 550),
    ];
  }, [clearCountdownTimers, setGameState]);

  const pause = useCallback(() => {
    if (gameStateRef.current !== 'PLAYING' && gameStateRef.current !== 'COUNTDOWN') return;
    clearCountdownTimers();
    setCountdownDisplay(null);
    clearWaveBanner();
    engineRef.current?.setPaused(true);
    audioManager.pauseBGM();
    setGameState('PAUSED');
  }, [clearCountdownTimers, clearWaveBanner, setGameState]);

  const togglePause = useCallback(() => {
    if (gameStateRef.current === 'PAUSED') {
      if (!document.hidden) startCountdown(true);
    } else {
      pause();
    }
  }, [pause, startCountdown]);

  // Show what other tabs have saved, at once or when this tab is used again after a rest.
  useEffect(() => {
    const sync = () => {
      // The current user was deleted there: leave their round and continue as the guest.
      if (!userExists(currentUserId())) return window.location.reload();
      const next = latestSave();
      saveDataRef.current = next;
      setSaveData(next);
    };
    const events = ['storage', 'focus', 'pageshow'] as const;
    events.forEach((name) => window.addEventListener(name, sync));
    return () => events.forEach((name) => window.removeEventListener(name, sync));
  }, []);

  // Keyboard controls
  useEffect(() => {
    const isMove = (key: string) => ['arrowleft', 'arrowright', 'a', 'd'].includes(key.toLowerCase());
    const moveKey = (key: string) => (key.length === 1 ? key.toLowerCase() : key);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isMove(e.key)) heldMoves.current.add(moveKey(e.key));
      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        if (!e.repeat) togglePause();
        return;
      }
      if (gameStateRef.current !== 'PLAYING' && gameStateRef.current !== 'COUNTDOWN') return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
      if (!e.repeat) engineRef.current?.setKey(e.key, true);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      heldMoves.current.delete(moveKey(e.key));
      engineRef.current?.setKey(e.key, false);
    };
    const handleVisibility = () => {
      if (document.hidden) pause();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    // Releases outside the window are never reported, so forget held keys.
    const handleBlur = () => {
      heldMoves.current.clear();
      pause();
    };
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [pause, togglePause]);

  const startGame = useCallback(
    (overrideMode?: GameMode) => {
      const modeToPlay = overrideMode ?? saveDataRef.current.selectedMode;
      const skinToUse = saveDataRef.current.selectedSkin;
      bankRound();
      clearWaveBanner();
      setLastResult(null);
      setSlideKnobPct(50);

      audioManager.init();
      audioManager.stopBGM();
      audioManager.setFeverMode(false);

      roundModeRef.current = modeToPlay;
      setRoundMode(modeToPlay);
      engineRef.current?.prepare(modeToPlay, skinToUse);
      startCountdown(false);
    },
    [bankRound, clearWaveBanner, startCountdown]
  );

  const startWalk = () => {
    bankRound();
    setStartPanel(null);
    audioManager.init();
    audioManager.setFeverMode(false);
    setGameState('WALK');
  };

  const returnToTitle = (panel: Panel | null = null, tab: TreeTab = 'tree') => {
    setStartPanel(panel);
    setStartTab(tab);
    bankRound();
    clearCountdownTimers();
    clearWaveBanner();
    setCountdownDisplay(null);
    engineRef.current?.stop();
    audioManager.stopBGM();
    setGameState('START');
  };

  const toggleMute = () => {
    const nextMuted = !saveData.isMuted;
    audioManager.setMuted(nextMuted);
    if (!nextMuted) audioManager.init();
    if (!nextMuted && gameState === 'PLAYING') {
      audioManager.startBGM();
    }
    updateSave((prev) => ({ ...prev, isMuted: nextMuted }));
  };

  const handleSelectMode = (mode: GameMode) => {
    setWalkChosen(false);
    updateSave((prev) => ({ ...prev, selectedMode: mode }));
  };

  /** Put on a skin, buying it first if it is for sale. */
  const handleSelectSkin = (skinId: SkinId) => {
    if (!saveData.unlockedSkins.includes(skinId)) audioManager.playUnlock();
    updateSave((prev) => wearSkin(prev, skinId));
  };

  const handleCare = (id: CareId) => {
    audioManager.playPowerup();
    updateSave((prev) => applyCare(prev, id));
  };

  const handleResearch = (id: ResearchId) => {
    audioManager.playPowerup();
    updateSave((prev) => startResearch(prev, id));
  };

  const handleGraft = (id: VarietyId) => {
    audioManager.playUnlock();
    updateSave((prev) => graft(prev, id));
  };

  const handleDecor = (id: DecorId) => {
    const owned = saveData.garden.decor.includes(id);
    if (!owned) audioManager.playUnlock();
    updateSave((prev) => (owned ? toggleDecor(prev, id) : buyDecor(prev, id)));
  };

  const handleAccessory = (id: AccessoryId) => {
    const owned = saveData.garden.accessories.includes(id);
    if (!owned) audioManager.playUnlock();
    updateSave((prev) => (owned ? toggleAccessory(prev, id) : buyAccessory(prev, id)));
  };

  const handleInk = (id: InkId) => {
    audioManager.playUnlock();
    updateSave((prev) => buyInk(prev, id));
  };

  const handleDye = (part: DyePart, id: InkId) => updateSave((prev) => toggleDye(prev, part, id));

  const handleJuice = (id: VisitorId) => {
    audioManager.playPowerup();
    updateSave((prev) => serveJuice(prev, id));
  };

  const handleSelectControlMode = (controlMode: ControlMode) => {
    updateSave((prev) => ({ ...prev, controlMode }));
  };

  const toggleVibration = () => updateSave((prev) => ({ ...prev, vibration: !saveData.vibration }));

  // Pointer slide helper (works on both canvas direct drag and dedicated slide bar)
  const updateSlideFromClientX = (clientX: number, rect: DOMRect) => {
    const norm = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    setSlideKnobPct(Math.round(norm * 100));
    engineRef.current?.setSlideTarget(norm);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (gameState !== 'PLAYING') return;
    if (saveData.controlMode !== 'SLIDE') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateSlideFromClientX(e.clientX, e.currentTarget.getBoundingClientRect());
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (gameState !== 'PLAYING') return;
    if (saveData.controlMode !== 'SLIDE' || e.buttons === 0) return;
    updateSlideFromClientX(e.clientX, e.currentTarget.getBoundingClientRect());
  };

  const handleCanvasPointerUp = () => {
    if (saveData.controlMode !== 'SLIDE') return;
    engineRef.current?.setSlideTarget(null);
  };

  const notice = saveProblem > 0 && <SaveNotice key={saveProblem} />;
  const currentMode = roundMode;
  const currentModeBest = saveData.highScores[currentMode] ?? 0;

  if (gameState === 'START') {
    return <><TitleScreen
      save={saveData}
      onMode={handleSelectMode}
      onControls={handleSelectControlMode}
      userId={userId}
      onUser={handleUser}
      startPanel={startPanel}
      startTab={startTab}
      onSkin={handleSelectSkin}
      onCare={handleCare}
      onResearch={handleResearch}
      onGraft={handleGraft}
      onDecor={handleDecor}
      onAccessory={handleAccessory}
      onInk={handleInk}
      onDye={handleDye}
      onJuice={handleJuice}
      onMute={toggleMute}
      onVibration={toggleVibration}
      walkChosen={walkChosen}
      onWalk={() => setWalkChosen(true)}
      onStart={() => (walkChosen ? startWalk() : startGame())}
    />{notice}</>;
  }

  if (gameState === 'WALK') {
    return <><WalkScreen
      save={saveData}
      onKeep={(walk, petals) => updateSave((prev) => keepWalk(prev, walk, petals))}
      onGoal={(walk, petals) => {
        const { save, result } = finishWalk(latestSave(), walk, petals);
        persistSaveData(save);
        showSave(save);
        return result;
      }}
      onMute={toggleMute}
      onTitle={() => returnToTitle()}
    />{notice}</>;
  }

  return (
    <main className="play-field" data-phase={hud.phaseName}>
      {notice}
      <div className="game-unit">
        <div className="game-layout">
          <header className="w-full flex items-center justify-between gap-2 mb-2 px-1">
            <h1 className="flex items-center gap-1.5 font-bold text-sm whitespace-nowrap">
              <Blossom size={22} />{MODE_META[currentMode].label}
            </h1>
            <div className="flex items-center gap-1.5 shrink-0">
              {(gameState === 'PLAYING' || gameState === 'PAUSED') && (
                <button
                  type="button"
                  onClick={togglePause}
                  aria-label={gameState === 'PAUSED' ? '再開' : '一時停止'}
                  className="h-9 px-3 bg-white rounded-lg border border-pink-200 text-stone-700 hover:text-pink-600 hover:bg-pink-50 transition-colors flex items-center gap-1.5 text-xs font-bold shadow-2xs cursor-pointer"
                >
                  {gameState === 'PAUSED' ? <Play size={14} className="fill-current" /> : <Pause size={14} />}
                  <span className="pause-label whitespace-nowrap">
                    {gameState === 'PAUSED' ? '再開' : '一時停止'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={toggleMute}
                aria-label={saveData.isMuted ? '音をオンにする' : 'ミュートにする'}
                className="h-9 w-9 bg-white rounded-lg border border-stone-200 text-pink-600 hover:bg-pink-50 transition-colors flex items-center justify-center cursor-pointer"
              >
                {saveData.isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
              </button>
            </div>
          </header>

          {/* Canvas Frame */}
          <div className="game-frame relative w-full aspect-[4/5] overflow-hidden">
            <canvas
              ref={canvasRef}
              width={CANVAS_WIDTH}
              height={CANVAS_HEIGHT}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              className="w-full h-full rounded-[17px] block touch-none"
            />

            {hud.isFever && gameState === 'PLAYING' && (
              <div aria-hidden="true" className="absolute inset-1 pointer-events-none rounded-[18px] ring-2 ring-amber-300 shadow-[inset_0_0_22px_#fbbf2466] motion-safe:animate-pulse" />
            )}

            {/* IN-GAME HUD (Crisp, non-overlapping, mobile-safe) */}
            {(gameState === 'COUNTDOWN' || gameState === 'PLAYING' || gameState === 'PAUSED') && (
              <div className="game-hud absolute top-3 left-3 right-3 pointer-events-none flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-2">
                  {/* Score & Combo */}
                  <div className="bg-white/92 backdrop-blur-xs px-2.5 py-1.5 rounded-xl border border-white/80 shadow-sm flex items-center gap-2">
                    <Blossom size={19} />
                    <div>
                      <div className="text-[9px] text-stone-400 font-semibold leading-none mb-0.5">
                        スコア
                      </div>
                      <div className="flex items-baseline gap-1.5">
                        <span
                          key={hud.score}
                          className="score-number text-sm font-mono font-bold text-stone-800 leading-none tabular-nums"
                        >
                          {hud.score}
                        </span>
                        {hud.combo >= 2 && (
                          <span className="combo" data-level={hud.combo >= 20 ? 2 : hud.combo >= 10 ? 1 : 0}>
                            <b key={hud.combo}>{hud.combo}</b>コンボ
                            {hud.combo >= 10 && <em>×{comboMultiplier(hud.combo)}</em>}
                            <i style={{ transform: `scaleX(${hud.comboRemaining})` }} />
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Compact Remaining Time OR Endless Wave & Lives */}
                  {currentMode === 'ENDLESS' ? (
                    <div className="bg-white/95 px-2.5 py-1.5 rounded-xl border border-pink-100 shadow-xs flex flex-col items-end">
                      <div className="flex items-center gap-1.5 text-[9px] font-bold leading-none mb-1">
                        {hud.hasShield && (
                          <span className="text-pink-600 flex items-center gap-0.5">
                            <Shield size={10} className="fill-pink-200" />
                            バリア
                          </span>
                        )}
                        <span className="text-stone-500 font-mono tabular-nums">
                          Wave {hud.wave}
                        </span>
                      </div>
                      <div className="flex items-center gap-0.5">
                        {Array.from({ length: hud.maxLives }).map((_, i) => (
                          <Heart
                            key={i}
                            size={12}
                            className={
                              i < hud.lives
                                ? 'text-rose-500 fill-rose-500'
                                : 'text-stone-200 fill-stone-200'
                            }
                          />
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="bg-white/95 px-2.5 py-1 rounded-xl border border-pink-100 shadow-xs text-right">
                      <div className="text-[9px] text-stone-400 font-semibold leading-none mb-0.5">
                        残り時間
                      </div>
                      <div className="flex items-baseline justify-end gap-0.5">
                        <div
                          key={hud.timeLeft}
                          className={`text-sm font-mono font-bold leading-none tabular-nums ${
                            hud.timeLeft < 10 ? 'text-rose-600' : 'text-stone-800'
                          }`}
                        >
                          {hud.timeLeft}
                        </div>
                        <span className="text-[10px] text-stone-400 font-bold">s</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Fever Gauge & Endless Wave Progress Row */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex-1 max-w-[155px] bg-white/90 px-2 py-1 rounded-lg border border-pink-100/90">
                    <div className="flex items-center justify-between text-[9px] font-bold mb-0.5">
                      <span className={hud.isFever ? 'text-amber-600' : 'text-stone-500'}>
                        {hud.isFever ? `桜吹雪 ×2 (${hud.feverRemaining}s)` : '桜吹雪ゲージ'}
                      </span>
                      <Flame
                        size={10}
                        className={hud.isFever ? 'text-amber-500 fill-amber-400' : 'text-pink-300'}
                      />
                    </div>
                    <div className="h-1.5 w-full bg-stone-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-150 ${
                          hud.isFever
                            ? 'bg-gradient-to-r from-amber-400 to-pink-500'
                            : 'bg-pink-400'
                        }`}
                        style={{ width: `${Math.round(hud.feverCharge * 100)}%` }}
                      />
                    </div>
                  </div>

                  {currentMode === 'ENDLESS' ? (
                    <div className="flex-1 max-w-[155px] bg-white/90 px-2 py-1 rounded-lg border border-pink-100/90">
                      <div className="flex items-center justify-between text-[9px] font-bold mb-0.5 gap-1">
                        <span
                          className={`truncate ${
                            hud.waveEvent === 'GOLDEN_SHOWER'
                              ? 'text-amber-600'
                              : hud.waveEvent === 'HAIL_TRIAL'
                                ? 'text-sky-600'
                                : hud.waveEvent === 'BREEZE'
                                  ? 'text-pink-600'
                                  : 'text-stone-500'
                          }`}
                        >
                          {hud.waveEvent === 'NORMAL' ? '動いてキャッチ' : hud.waveEventLabel}
                        </span>
                        <span className="font-mono text-stone-600 tabular-nums shrink-0">
                          {hud.waveProgress}/{hud.waveGoal}
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-stone-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-150 ${
                            hud.waveEvent === 'GOLDEN_SHOWER'
                              ? 'bg-amber-400'
                              : hud.waveEvent === 'HAIL_TRIAL'
                                ? 'bg-sky-500'
                                : 'bg-rose-400'
                          }`}
                          style={{
                            width: `${Math.min(100, Math.round((hud.waveProgress / Math.max(1, hud.waveGoal)) * 100))}%`,
                          }}
                        />
                      </div>
                    </div>
                  ) : (
                    /* Active Buff & Wind Text Indicators (Normal & Storm) */
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold">
                      {hud.magnetRemaining > 0 && (
                        <span className="bg-white/95 text-purple-700 px-2 py-0.5 rounded-md border border-purple-200 flex items-center gap-1 tabular-nums">
                          <Magnet size={11} />
                          {hud.magnetRemaining}s
                        </span>
                      )}
                      {hud.speedRemaining > 0 && (
                        <span className="bg-white/95 text-emerald-700 px-2 py-0.5 rounded-md border border-emerald-200 flex items-center gap-1 tabular-nums">
                          <Zap size={11} />
                          {hud.speedRemaining}s
                        </span>
                      )}
                      {Math.abs(hud.windStrength) > 0.28 && (
                        <span className="bg-white/90 text-pink-600 px-1.5 py-0.5 rounded-md border border-pink-100 flex items-center gap-0.5">
                          <Wind size={11} />
                          {hud.windStrength > 0 ? '→' : '←'}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Endless active buff strip (only renders when a buff or strong wind is active) */}
                {currentMode === 'ENDLESS' &&
                  (hud.magnetRemaining > 0 ||
                    hud.speedRemaining > 0 ||
                    Math.abs(hud.windStrength) > 0.28) && (
                    <div className="flex items-center justify-end gap-1.5 text-[10px] font-semibold">
                      {hud.magnetRemaining > 0 && (
                        <span className="bg-white/95 text-purple-700 px-2 py-0.5 rounded-md border border-purple-200 flex items-center gap-1 tabular-nums">
                          <Magnet size={11} />
                          {hud.magnetRemaining}s
                        </span>
                      )}
                      {hud.speedRemaining > 0 && (
                        <span className="bg-white/95 text-emerald-700 px-2 py-0.5 rounded-md border border-emerald-200 flex items-center gap-1 tabular-nums">
                          <Zap size={11} />
                          {hud.speedRemaining}s
                        </span>
                      )}
                      {Math.abs(hud.windStrength) > 0.28 && (
                        <span className="bg-white/90 text-pink-600 px-1.5 py-0.5 rounded-md border border-pink-100 flex items-center gap-0.5">
                          <Wind size={11} />
                          {hud.windStrength > 0 ? '→' : '←'}
                        </span>
                      )}
                    </div>
                  )}
              </div>
            )}

            {/* COUNTDOWN & START BANNER */}
            <AnimatePresence mode="wait">
              {countdownDisplay !== null && (
                <motion.div
                  key={String(countdownDisplay)}
                  initial={{ scale: 1.45, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.85, opacity: 0 }}
                  transition={{ duration: 0.22, ease: 'easeOut' }}
                  className="absolute inset-0 pointer-events-none z-25 flex flex-col items-center justify-center"
                >
                  {countdownDisplay === 'START' ? (
                    <div className="px-6 py-2 rounded-2xl bg-white/92 backdrop-blur-xs border border-pink-200 shadow-lg">
                      <span className="text-2xl font-serif font-bold tracking-widest text-pink-600">
                        スタート！
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center">
                      <div className="w-20 h-20 rounded-full bg-white/90 backdrop-blur-xs border-2 border-pink-200 shadow-lg flex items-center justify-center">
                        <span className="text-4xl font-mono font-bold text-pink-600 tabular-nums leading-none">
                          {countdownDisplay}
                        </span>
                      </div>
                      <span className="mt-2 px-3 py-0.5 rounded-full bg-white/85 text-[11px] font-bold text-stone-600 shadow-xs">
                        左右に動いてかごでキャッチ！
                      </span>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* OVERLAYS */}
            <AnimatePresence>
              {/* NON-STOP WAVE CLEAR TOAST (Never pauses gameplay!) */}
              {gameState === 'PLAYING' && waveBanner && (
                <motion.div
                  key={`wave-banner-${waveBanner.id}`}
                  initial={{ y: -14, opacity: 0, scale: 0.94 }}
                  animate={{ y: 0, opacity: 1, scale: 1 }}
                  exit={{ y: -10, opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.22 }}
                  className="absolute top-[106px] left-3 right-3 pointer-events-none z-20 flex justify-center"
                >
                  <div className="bg-white/94 backdrop-blur-xs border border-pink-200 shadow-md rounded-xl px-3 py-2 flex items-center gap-2.5 max-w-[300px]">
                    <div
                      className={`w-8 h-8 rounded-lg ${waveBanner.granted.accentBg} ${waveBanner.granted.accentText} border ${waveBanner.granted.accentBorder} flex items-center justify-center shrink-0`}
                    >
                      {renderUpgradeIcon(waveBanner.granted.id)}
                    </div>
                    <div className="min-w-0 text-left">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-pink-600 leading-none">
                        <span>Wave {waveBanner.wave} クリア！</span>
                        <span className="font-mono text-amber-600">+{waveBanner.bonus}pt</span>
                      </div>
                      <div className="text-xs font-bold text-stone-800 truncate mt-0.5">
                        {waveBanner.granted.name}
                        {waveBanner.granted.maxLevel <= 3 &&
                        waveBanner.granted.id !== 'DASH_BREAKER'
                          ? ` Lv.${waveBanner.granted.nextLevel}`
                          : ''}{' '}
                        発動！
                      </div>
                      <div className="text-[10px] text-stone-500 leading-tight truncate">
                        Wave {waveBanner.nextWave} · {waveBanner.nextEventLabel}
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* PAUSE OVERLAY */}
              {gameState === 'PAUSED' && (
                <motion.div
                  key="pause-overlay"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  className="absolute inset-0 bg-stone-900/45 backdrop-blur-xs z-30 flex items-center justify-center p-5"
                >
                  <motion.div
                    initial={{ scale: 0.94, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.94, opacity: 0 }}
                    className="pause-panel bg-white rounded-2xl p-5 w-full max-w-[256px] text-center shadow-xl border border-pink-100"
                  >
                    <h2 className="text-base font-bold text-stone-800 mb-1">一時停止</h2>
                    <p className="text-[11px] text-stone-500 mb-1 tabular-nums">
                      {MODE_META[currentMode].label}
                      {currentMode === 'ENDLESS' ? ` · Wave ${hud.wave}` : ''} · 現在 {hud.score}pt
                    </p>
                    <div className="control-options" role="group" aria-label="操作スタイル">
                      <button type="button" aria-pressed={saveData.controlMode === 'BUTTONS'} onClick={() => handleSelectControlMode('BUTTONS')}><Gamepad2 size={15} />ボタン</button>
                      <button type="button" aria-pressed={saveData.controlMode === 'SLIDE'} onClick={() => handleSelectControlMode('SLIDE')}><Hand size={15} />スライド</button>
                    </div>
                    <div className="flex flex-col gap-2">
                      <button
                        type="button"
                        onClick={togglePause}
                        className="w-full py-2.5 bg-pink-600 hover:bg-pink-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Play size={14} className="fill-current" />
                        再開
                      </button>
                      <button
                        type="button"
                        onClick={() => returnToTitle()}
                        className="w-full py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Home size={14} />
                        タイトルに戻る
                      </button>
                      <button
                        type="button"
                        onClick={() => startGame(roundMode)}
                        className="w-full py-2 text-stone-500 hover:text-stone-800 text-xs font-semibold transition-colors flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <RotateCcw size={13} />
                        最初からやり直す
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              )}

              {gameState === 'GAMEOVER' && lastResult && (
                <ResultScreen
                  key="gameover-overlay"
                  result={lastResult}
                  mode={currentMode}
                  best={currentModeBest}
                  save={saveData}
                  isGuest={userId === null}
                  onRegister={() => returnToTitle('users')}
                  onSkin={handleSelectSkin}
                  onRetry={() => startGame(roundMode)}
                  onTitle={() => returnToTitle()}
                  onTree={(tab) => returnToTitle('tree', tab)}
                />
              )}
            </AnimatePresence>
          </div>

          {gameState !== 'GAMEOVER' && (
            <GameControls
              disabled={gameState === 'PAUSED'}
              mode={saveData.controlMode}
              engine={engineRef}
              dashRemainingMs={hud.dashRemainingMs}
              slidePct={slideKnobPct}
              onSlide={updateSlideFromClientX}
              onSlideEnd={() => engineRef.current?.setSlideTarget(null)}
            />
          )}
        </div>
      </div>
    </main>
  );
}
