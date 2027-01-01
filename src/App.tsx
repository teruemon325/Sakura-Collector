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
  Sparkles,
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
  getBloomRank,
  comboMultiplier,
  FIRST_WAVE_GOAL,
  getSkinById,
  HudSnapshot,
  MODE_META,
  SaveData,
  SkinId,
  UpgradeChoice,
} from './game/types';
import { loadSaveData, persistSaveData, recordGameResult } from './game/storage';
import { audioManager } from './game/audio';
import { SakuraGameEngine } from './game/engine';
import { RobotPreview } from './components/RobotPreview';
import { ItemGuideList, RankingBoard, SkinCloset } from './components/MenuPanels';

type MenuTab = 'GUIDE' | 'SKINS' | 'RANKING';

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

interface LastResultInfo {
  score: number;
  petalsCollected: number;
  maxCombo: number;
  durationSec: number;
  waveReached?: number;
  isNewRecord: boolean;
  newlyUnlockedSkins: SkinId[];
  rankPosition: number | null;
}

interface WaveBannerInfo {
  id: number;
  wave: number;
  nextWave: number;
  nextEventLabel: string;
  bonus: number;
  granted: UpgradeChoice;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<SakuraGameEngine | null>(null);
  const slidePadRef = useRef<HTMLDivElement>(null);

  const [saveData, setSaveData] = useState<SaveData>(() => loadSaveData());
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

  const [menuTab, setMenuTab] = useState<MenuTab>('GUIDE');
  const [rankingModeView, setRankingModeView] = useState<GameMode>(saveData.selectedMode);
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

  // Sync mute preference into AudioManager on boot
  useEffect(() => {
    audioManager.setMuted(saveData.isMuted);
  }, []);

  const updateSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSaveData((prev) => {
      const next = updater(prev);
      persistSaveData(next);
      return next;
    });
  }, []);

  // Initialize game engine & animation loop
  useEffect(() => {
    const engine = new SakuraGameEngine({
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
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
        const currentSave = saveDataRef.current;
        const { nextSave, isNewRecord, newlyUnlockedSkins, rankPosition } = recordGameResult(
          currentSave,
          {
            mode: currentSave.selectedMode,
            score: res.score,
            petalsCollected: res.petalsCollected,
            maxCombo: res.maxCombo,
            skin: currentSave.selectedSkin,
            durationSec: res.durationSec,
            waveReached: currentSave.selectedMode === 'ENDLESS' ? res.waveReached : undefined,
          }
        );
        clearWaveBanner();
        setSaveData(nextSave);
        setLastResult({
          ...res,
          isNewRecord,
          newlyUnlockedSkins,
          rankPosition,
        });
        window.setTimeout(() => audioManager.playRankStamp(), 240);
        if (newlyUnlockedSkins.length > 0) {
          window.setTimeout(() => audioManager.playUnlock(), 620);
        }
        setGameState('GAMEOVER');
      },
    });
    engine.setSkin(saveDataRef.current.selectedSkin);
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
  }, [clearCountdownTimers, clearWaveBanner, setGameState]);

  // Keep engine skin synced when changed in wardrobe
  useEffect(() => {
    engineRef.current?.setSkin(saveData.selectedSkin);
  }, [saveData.selectedSkin]);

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

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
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
      engineRef.current?.setKey(e.key, false);
    };
    const handleVisibility = () => {
      if (document.hidden) pause();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', pause);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', pause);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [pause, togglePause]);

  const startGame = useCallback(
    (overrideMode?: GameMode) => {
      const modeToPlay = overrideMode ?? saveDataRef.current.selectedMode;
      const skinToUse = saveDataRef.current.selectedSkin;
      clearWaveBanner();
      setLastResult(null);
      setSlideKnobPct(50);

      audioManager.init();
      audioManager.stopBGM();
      audioManager.setFeverMode(false);

      engineRef.current?.prepare(modeToPlay, skinToUse);
      startCountdown(false);
    },
    [clearWaveBanner, startCountdown]
  );

  const returnToTitle = () => {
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
    if (!nextMuted && gameState === 'PLAYING') {
      audioManager.startBGM();
    }
    updateSave((prev) => ({ ...prev, isMuted: nextMuted }));
  };

  const handleSelectMode = (mode: GameMode) => {
    setRankingModeView(mode);
    updateSave((prev) => ({ ...prev, selectedMode: mode }));
  };

  const handleSelectSkin = (skinId: SkinId) => {
    updateSave((prev) => ({ ...prev, selectedSkin: skinId }));
  };

  const handleSelectControlMode = (controlMode: ControlMode) => {
    engineRef.current?.clearInputs();
    updateSave((prev) => ({ ...prev, controlMode }));
  };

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

  const handleSlidePadDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (gameState !== 'PLAYING') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateSlideFromClientX(e.clientX, e.currentTarget.getBoundingClientRect());
  };

  const handleSlidePadMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (gameState !== 'PLAYING' || e.buttons === 0) return;
    updateSlideFromClientX(e.clientX, e.currentTarget.getBoundingClientRect());
  };

  const handleSlidePadUp = () => {
    engineRef.current?.setSlideTarget(null);
  };

  const dashLabel = hud.dashRemainingMs > 0
    ? `あと${(Math.ceil(hud.dashRemainingMs / 100) / 10).toFixed(1)}秒`
    : 'ダッシュ';
  const currentMode = saveData.selectedMode;
  const currentSkin = getSkinById(saveData.selectedSkin);
  const currentModeBest = saveData.highScores[currentMode] ?? 0;

  return (
    <div className="min-h-dvh w-full bg-gradient-to-b from-[#fdf5f7] via-[#fbf7f8] to-[#f3e8ed] text-stone-800 flex flex-col items-center justify-center px-3 py-3 sm:py-5 select-none">
      <div className="w-full max-w-[390px] lg:max-w-[840px] lg:grid lg:grid-cols-[410px_1fr] lg:gap-7 lg:items-start">
        {/* LEFT / PRIMARY COLUMN: Game Stage */}
        <div className="flex flex-col items-center w-full">
          {/* Clean Top Utility Bar (Placed ABOVE canvas so Mute/Pause never overlap Timer!) */}
          <header className="w-full flex items-center justify-between gap-3 mb-2 px-1">
            <div className="flex items-baseline gap-2 min-w-0">
              <h1 className="text-lg sm:text-xl font-serif italic font-bold text-pink-600 tracking-tight whitespace-nowrap">
                Sakura Collector
              </h1>
              <span className="text-[10px] text-stone-400 font-medium whitespace-nowrap hidden sm:inline">
                {MODE_META[currentMode].label}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {(gameState === 'PLAYING' || gameState === 'PAUSED') && (
                <button
                  type="button"
                  onClick={togglePause}
                  aria-label={gameState === 'PAUSED' ? '再開' : '一時停止'}
                  className="h-9 px-3 bg-white rounded-lg border border-pink-200 text-stone-700 hover:text-pink-600 hover:bg-pink-50 transition-colors flex items-center gap-1.5 text-xs font-bold shadow-2xs cursor-pointer"
                >
                  {gameState === 'PAUSED' ? <Play size={14} className="fill-current" /> : <Pause size={14} />}
                  <span className="whitespace-nowrap">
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
          <div className={`relative w-full aspect-[4/5] ${gameState === 'START' ? 'min-h-[min(550px,calc(100dvh-132px))]' : ''} bg-white/90 p-1.5 rounded-[22px] shadow-[0_18px_45px_-18px_rgba(190,24,93,0.28)] ring-1 ring-pink-200/70 overflow-hidden`}>
            <canvas
              ref={canvasRef}
              width={CANVAS_WIDTH}
              height={CANVAS_HEIGHT}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              className="w-full h-full rounded-[16px] block touch-none"
            />

            {hud.isFever && gameState === 'PLAYING' && (
              <div aria-hidden="true" className="absolute inset-1 pointer-events-none rounded-[18px] ring-2 ring-amber-300 shadow-[inset_0_0_22px_#fbbf2466] motion-safe:animate-pulse" />
            )}

            {/* IN-GAME HUD (Crisp, non-overlapping, mobile-safe) */}
            {(gameState === 'COUNTDOWN' || gameState === 'PLAYING' || gameState === 'PAUSED') && (
              <div className="absolute top-3 left-3 right-3 pointer-events-none flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-2">
                  {/* Score & Combo */}
                  <div className="bg-white/92 backdrop-blur-xs px-2.5 py-1.5 rounded-xl border border-white/80 shadow-sm flex items-center gap-2">
                    <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 text-pink-400 fill-current shrink-0">
                      <path d="M12 2C12 2 4 10 4 16C4 20 8 22 12 22C16 22 20 20 20 16C20 10 12 2 12 2Z" />
                    </svg>
                    <div>
                      <div className="text-[9px] text-stone-400 font-semibold leading-none mb-0.5">
                        スコア
                      </div>
                      <div className="flex items-baseline gap-1.5">
                        <span
                          key={hud.score}
                          className="text-sm font-mono font-bold text-stone-800 leading-none tabular-nums"
                        >
                          {hud.score}
                        </span>
                        {hud.combo >= 2 && (
                          <span className="text-[10px] font-bold text-pink-700 leading-none tabular-nums whitespace-nowrap">
                            {hud.combo}コンボ {hud.combo >= 10 && `×${comboMultiplier(hud.combo)}`}
                            <span className="block mt-0.5 h-0.5 rounded-full bg-pink-100">
                              <span className="block h-full bg-pink-500 rounded-full origin-left" style={{ transform: `scaleX(${hud.comboRemaining})` }} />
                            </span>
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
                          {hud.waveEvent === 'NORMAL' ? '移動・空中キャッチ' : hud.waveEventLabel}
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
              {/* START MENU OVERLAY */}
              {gameState === 'START' && (
                <motion.div
                  key="start-overlay"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="absolute inset-0 bg-white/76 backdrop-blur-md z-20 flex flex-col"
                >
                  <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y space-y-2 p-2.5 sm:p-3.5">
                    {/* Equipped Robot & Mode Selector */}
                    <div className="flex items-center justify-between gap-2 bg-white/95 p-2.5 rounded-xl border border-pink-100">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <RobotPreview skin={currentSkin} size={42} />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-stone-800 truncate">
                            {currentSkin.name}
                          </div>
                          <div className="text-[10px] text-stone-500 flex items-center gap-1.5 tabular-nums">
                            <span>ベスト {currentModeBest}pt</span>
                            <span aria-hidden="true">·</span>
                            <span>累計 {saveData.totalPetals}枚</span>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setMenuTab(menuTab === 'SKINS' ? 'GUIDE' : 'SKINS')}
                        className="text-[11px] font-semibold text-pink-600 hover:text-pink-700 px-2.5 py-1.5 rounded-lg bg-pink-50 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {menuTab === 'SKINS' ? '戻る' : 'きせかえ'}
                      </button>
                    </div>

                    {/* Mode Segmented Selector */}
                    <div>
                      <div className="grid grid-cols-3 gap-1 p-1 bg-stone-100 rounded-xl">
                        {(['NORMAL', 'ENDLESS', 'STORM'] as GameMode[]).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => handleSelectMode(m)}
                            className={`py-1.5 px-1 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                              currentMode === m
                                ? 'bg-white text-pink-600 shadow-xs'
                                : 'text-stone-500 hover:text-stone-800'
                            }`}
                          >
                            {MODE_META[m].label}
                          </button>
                        ))}
                      </div>
                      <p className="text-[11px] text-stone-500 mt-1.5 px-1 leading-snug">
                        {MODE_META[currentMode].summary}
                      </p>
                    </div>

                    {/* Tabs: Guide / Skins / Ranking */}
                    <div>
                      <div className="flex items-center justify-between gap-1 border-b border-stone-200/80 mb-2.5 px-1">
                        {(
                          [
                            { id: 'GUIDE', label: '遊び方' },
                            { id: 'SKINS', label: `きせかえ (${saveData.unlockedSkins.length}/6)` },
                            { id: 'RANKING', label: 'ランキング' },
                          ] as { id: MenuTab; label: string }[]
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setMenuTab(tab.id)}
                            className={`pb-1.5 text-[11px] font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                              menuTab === tab.id
                                ? 'border-pink-500 text-pink-600'
                                : 'border-transparent text-stone-400 hover:text-stone-700'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>

                      {menuTab === 'GUIDE' && <ItemGuideList mode={currentMode} />}
                      {menuTab === 'SKINS' && (
                        <SkinCloset saveData={saveData} onSelectSkin={handleSelectSkin} />
                      )}
                      {menuTab === 'RANKING' && (
                        <RankingBoard
                          saveData={saveData}
                          mode={rankingModeView}
                          onChangeMode={setRankingModeView}
                          compact
                        />
                      )}
                    </div>
                  </div>

                  {/* Primary CTA */}
                  <div className="shrink-0 px-3 py-2 bg-white/95 border-t border-pink-100">
                    <button
                      type="button"
                      onClick={() => startGame()}
                      className="w-full min-h-11 bg-stone-900 hover:bg-pink-600 text-white rounded-xl font-bold text-xs tracking-wider transition-colors shadow-md active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Play size={15} className="fill-current" />
                      {MODE_META[currentMode].label}でスタート
                    </button>
                  </div>
                </motion.div>
              )}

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
                    className="bg-white rounded-2xl p-5 w-full max-w-[256px] text-center shadow-xl border border-pink-100"
                  >
                    <h2 className="text-base font-bold text-stone-800 mb-1">一時停止</h2>
                    <p className="text-[11px] text-stone-500 mb-4 tabular-nums">
                      {MODE_META[currentMode].label}
                      {currentMode === 'ENDLESS' ? ` · Wave ${hud.wave}` : ''} · 現在 {hud.score}pt
                    </p>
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
                        onClick={returnToTitle}
                        className="w-full py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Home size={14} />
                        タイトルに戻る
                      </button>
                      <button
                        type="button"
                        onClick={() => startGame()}
                        className="w-full py-2 text-stone-500 hover:text-stone-800 text-xs font-semibold transition-colors flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <RotateCcw size={13} />
                        最初からやり直す
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              )}

              {/* GAME OVER SUMMARY OVERLAY */}
              {gameState === 'GAMEOVER' && lastResult && (() => {
                const rank = getBloomRank(lastResult.score, currentMode);
                return (
                  <motion.div
                    key="gameover-overlay"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="absolute inset-0 bg-white/92 backdrop-blur-md z-30 p-3 flex flex-col items-center overflow-y-auto touch-pan-y overscroll-contain"
                  >
                    <motion.div
                      initial={{ scale: 0.92, y: 12 }}
                      animate={{ scale: 1, y: 0 }}
                      className="w-full max-w-[300px] text-center my-auto shrink-0"
                    >
                      {/* Header + Japanese Hanko Bloom Rank Stamp */}
                      <div className="flex items-center justify-between gap-3 mb-3 px-1">
                        <div className="text-left">
                          <h2 className="text-2xl font-serif italic font-bold text-pink-600 leading-tight">
                            おわり
                          </h2>
                          <div className="text-[11px] text-stone-500 mt-0.5">
                            {MODE_META[currentMode].label}
                            {lastResult.isNewRecord && (
                              <>
                                <span className="mx-1" aria-hidden="true">·</span>
                                <span className="text-pink-600 font-bold">新記録！</span>
                              </>
                            )}
                            {!lastResult.isNewRecord && lastResult.rankPosition && (
                              <>
                                <span className="mx-1" aria-hidden="true">·</span>
                                <span className="text-amber-600 font-bold">自己 {lastResult.rankPosition}位</span>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Animated Hanko Stamp Seal */}
                        <motion.div
                          initial={{ scale: 1.75, rotate: -18, opacity: 0 }}
                          animate={{ scale: 1, rotate: -6, opacity: 1 }}
                          transition={{ delay: 0.2, type: 'spring', stiffness: 320, damping: 18 }}
                          className={`shrink-0 px-3 py-1.5 rounded-2xl border-2 ${rank.stampBorder} ${rank.stampBg} shadow-sm flex flex-col items-center justify-center`}
                        >
                          <span className={`text-[9px] font-bold tracking-wider leading-none ${rank.stampText} opacity-80`}>
                            開花ランク
                          </span>
                          <span className={`text-2xl font-serif font-bold leading-none my-0.5 ${rank.stampText}`}>
                            {rank.grade}
                          </span>
                          <span className={`text-[10px] font-bold leading-none whitespace-nowrap ${rank.stampText}`}>
                            {rank.title}
                          </span>
                        </motion.div>
                      </div>

                      {/* Score & Best Grid */}
                      <div className="grid grid-cols-2 gap-2.5 mb-2.5">
                        <div className="bg-pink-50/80 rounded-xl p-2.5 border border-pink-100">
                          <div className="text-[10px] font-semibold text-pink-500 mb-0.5">今回のスコア</div>
                          <div className="text-2xl font-mono font-bold text-stone-800 leading-none tabular-nums">
                            {lastResult.score}
                          </div>
                        </div>
                        <div className="bg-stone-50 rounded-xl p-2.5 border border-stone-200/80">
                          <div className="text-[10px] font-semibold text-stone-400 mb-0.5">ベストスコア</div>
                          <div className="text-2xl font-mono font-bold text-pink-600 leading-none tabular-nums">
                            {currentModeBest}
                          </div>
                        </div>
                      </div>

                      {/* Sub-stats row */}
                      <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[11px] text-stone-500 mb-2.5 tabular-nums">
                        {currentMode === 'ENDLESS' && lastResult.waveReached && (
                          <>
                            <span className="font-bold text-pink-600">
                              Wave {lastResult.waveReached} 到達
                            </span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span>最大 {lastResult.maxCombo}コンボ</span>
                        <span aria-hidden="true">·</span>
                        <span>花びら +{lastResult.petalsCollected}枚</span>
                        <span aria-hidden="true">·</span>
                        <span>{lastResult.durationSec}秒</span>
                      </div>

                      {/* Newly Unlocked Skin Celebration */}
                      {lastResult.newlyUnlockedSkins.length > 0 && (
                        <div className="mb-2.5 bg-amber-50/90 border border-amber-200 rounded-xl p-2.5 text-left flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <RobotPreview
                              skin={getSkinById(lastResult.newlyUnlockedSkins[0])}
                              size={36}
                            />
                            <div className="min-w-0">
                              <div className="text-[10px] font-bold text-amber-700 flex items-center gap-1">
                                <Sparkles size={11} />
                                新スキン解放！
                              </div>
                              <div className="text-xs font-bold text-stone-800 truncate">
                                {getSkinById(lastResult.newlyUnlockedSkins[0]).name}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSelectSkin(lastResult.newlyUnlockedSkins[0])}
                            className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {saveData.selectedSkin === lastResult.newlyUnlockedSkins[0]
                              ? '装備中'
                              : '着替える'}
                          </button>
                        </div>
                      )}

                      {/* Encouraging Message & Next Rank Progress */}
                      <div className="mb-3.5 space-y-0.5">
                        <p className="text-xs text-pink-600 font-semibold">
                          {rank.message}
                        </p>
                        <p className="text-[10px] text-stone-500 tabular-nums">
                          {rank.nextTitle
                            ? `次の「${rank.nextTitle}」まで あと ${rank.pointsToNext}pt`
                            : '最高ランク「伝説の夜桜」に到達しました！'}
                        </p>
                      </div>

                      <div className="flex flex-col gap-2">
                        <button
                          type="button"
                          onClick={() => startGame()}
                          className="w-full py-2.5 bg-pink-600 hover:bg-pink-700 text-white rounded-xl font-bold text-xs tracking-wider transition-colors shadow-sm active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <RotateCcw size={15} />
                          もう一度遊ぶ
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMenuTab('RANKING');
                            setRankingModeView(currentMode);
                            setGameState('START');
                          }}
                          className="w-full py-2 text-stone-500 hover:text-stone-800 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          タイトル・きせかえへ
                        </button>
                      </div>
                    </motion.div>
                  </motion.div>
                );
              })()}
            </AnimatePresence>
          </div>

          {/* MOBILE & TOUCH CONTROLS (Visible during COUNTDOWN & PLAYING so thumbs are ready!) */}
          <div className="w-full mt-2.5 space-y-2">
            {(gameState === 'COUNTDOWN' || gameState === 'PLAYING') && (
              <>
                {saveData.controlMode === 'BUTTONS' ? (
                  <div className="grid grid-cols-4 gap-2">
                    <button
                      type="button"
                      aria-label="左へ移動"
                      onPointerDown={() => engineRef.current?.setKey('left-btn', true)}
                      onPointerUp={() => engineRef.current?.setKey('left-btn', false)}
                      onPointerLeave={() => engineRef.current?.setKey('left-btn', false)}
                      onPointerCancel={() => engineRef.current?.setKey('left-btn', false)}
                      className="h-14 bg-white rounded-xl shadow-sm border border-pink-100 flex items-center justify-center active:scale-95 active:bg-pink-50 transition-transform touch-none cursor-pointer"
                    >
                      <div className="w-0 h-0 border-y-[9px] border-y-transparent border-r-[14px] border-r-stone-700" />
                    </button>
                    <button
                      type="button"
                      aria-label="右へ移動"
                      onPointerDown={() => engineRef.current?.setKey('right-btn', true)}
                      onPointerUp={() => engineRef.current?.setKey('right-btn', false)}
                      onPointerLeave={() => engineRef.current?.setKey('right-btn', false)}
                      onPointerCancel={() => engineRef.current?.setKey('right-btn', false)}
                      className="h-14 bg-white rounded-xl shadow-sm border border-pink-100 flex items-center justify-center active:scale-95 active:bg-pink-50 transition-transform touch-none cursor-pointer"
                    >
                      <div className="w-0 h-0 border-y-[9px] border-y-transparent border-l-[14px] border-l-stone-700" />
                    </button>
                    <button
                      type="button"
                      aria-label="ダッシュ"
                      onPointerDown={() => engineRef.current?.triggerDash()}
                      className={`h-14 rounded-xl shadow-sm border flex flex-col items-center justify-center active:scale-95 transition-all touch-none cursor-pointer ${
                        hud.dashRemainingMs === 0
                          ? 'bg-amber-50 border-amber-200 text-amber-700'
                          : 'bg-stone-100 border-stone-200 text-stone-400'
                      }`}
                    >
                      <Zap size={16} />
                      <span className="text-[10px] font-bold mt-0.5">{dashLabel}</span>
                    </button>
                    <button
                      type="button"
                      aria-label="ジャンプ"
                      onPointerDown={() => engineRef.current?.triggerJump()}
                      className="h-14 bg-pink-500 active:bg-pink-600 text-white rounded-xl shadow-sm flex flex-col items-center justify-center active:scale-95 transition-transform touch-none cursor-pointer"
                    >
                      <div className="w-0 h-0 border-x-[8px] border-x-transparent border-b-[11px] border-b-white mb-0.5" />
                      <span className="text-[10px] font-bold">ジャンプ</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {/* Thumb Slide Trackpad */}
                    <div
                      ref={slidePadRef}
                      onPointerDown={handleSlidePadDown}
                      onPointerMove={handleSlidePadMove}
                      onPointerUp={handleSlidePadUp}
                      onPointerCancel={handleSlidePadUp}
                      className="relative h-12 w-full bg-white rounded-xl border border-pink-200 shadow-xs flex items-center justify-center touch-none cursor-ew-resize overflow-hidden"
                    >
                      <span className="text-[11px] text-stone-400 font-medium pointer-events-none">
                        ← 左右にスライドして移動（画面なぞりもOK） →
                      </span>
                      <div
                        className="absolute top-1.5 bottom-1.5 w-10 -ml-5 bg-pink-500/20 border border-pink-400 rounded-lg pointer-events-none"
                        style={{ left: `${slideKnobPct}%` }}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        aria-label="ダッシュ"
                        onPointerDown={() => engineRef.current?.triggerDash()}
                        className={`h-11 rounded-xl border font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all touch-none cursor-pointer ${
                          hud.dashRemainingMs === 0
                            ? 'bg-amber-50 border-amber-200 text-amber-700'
                            : 'bg-stone-100 border-stone-200 text-stone-400'
                        }`}
                      >
                        <Zap size={14} />
                        {dashLabel}
                      </button>
                      <button
                        type="button"
                        onPointerDown={() => engineRef.current?.triggerJump()}
                        className="h-11 bg-pink-500 active:bg-pink-600 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-transform touch-none cursor-pointer"
                      >
                        2段ジャンプ
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Control Mode Switcher (Compact, accessible before & during play) */}
            <div className="flex items-center justify-between px-1 text-[11px] text-stone-500">
              <span className="hidden sm:inline">PC: ←→/AD移動 · ↑/Space 2段ジャンプ · Shift ダッシュ</span>
              <span className="sm:hidden">操作スタイル</span>
              <div className="inline-flex items-center gap-0.5 p-0.5 bg-stone-200/70 rounded-lg">
                <button
                  type="button"
                  onClick={() => handleSelectControlMode('BUTTONS')}
                  className={`px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                    saveData.controlMode === 'BUTTONS'
                      ? 'bg-white text-stone-800 shadow-2xs'
                      : 'text-stone-500 hover:text-stone-800'
                  }`}
                >
                  <Gamepad2 size={11} />
                  ボタン
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectControlMode('SLIDE')}
                  className={`px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                    saveData.controlMode === 'SLIDE'
                      ? 'bg-white text-stone-800 shadow-2xs'
                      : 'text-stone-500 hover:text-stone-800'
                  }`}
                >
                  <Hand size={11} />
                  スライド
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (Desktop Companion Panel — gives spacious desktop presence!) */}
        <aside className="hidden lg:flex flex-col gap-5 pt-11">
          {/* Equipped Skin & Lifetime Progress */}
          <section className="bg-white rounded-2xl p-5 border border-stone-200/80 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <RobotPreview skin={currentSkin} size={52} />
                <div>
                  <div className="text-xs text-stone-400 font-medium">現在のロボット</div>
                  <div className="text-base font-bold text-stone-800">{currentSkin.name}</div>
                  <div className="text-xs text-stone-500">{currentSkin.subtitle}</div>
                </div>
              </div>
              <div className="text-right tabular-nums">
                <div className="text-xs text-stone-400 font-medium">累計花びら</div>
                <div className="text-xl font-mono font-bold text-pink-600">
                  {saveData.totalPetals}
                </div>
                <div className="text-[11px] text-stone-400">
                  スキン {saveData.unlockedSkins.length} / 6 解放
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-stone-100 grid grid-cols-3 gap-2 text-center">
              {(['NORMAL', 'ENDLESS', 'STORM'] as GameMode[]).map((m) => (
                <div key={m} className="bg-stone-50/80 rounded-xl py-2 px-2">
                  <div className="text-[10px] text-stone-400 font-semibold">
                    {MODE_META[m].label}
                  </div>
                  <div className="text-sm font-mono font-bold text-stone-800 tabular-nums mt-0.5">
                    {saveData.highScores[m]}
                    <span className="text-[10px] font-normal text-stone-400 ml-0.5">pt</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Desktop Rankings */}
          <section className="bg-white rounded-2xl p-5 border border-stone-200/80">
            <RankingBoard
              saveData={saveData}
              mode={rankingModeView}
              onChangeMode={setRankingModeView}
            />
          </section>

          {/* Quick Controls Reference */}
          <section className="bg-white rounded-2xl p-5 border border-stone-200/80 space-y-2.5">
            <h2 className="text-xs font-bold text-stone-700">キーボード操作</h2>
            <div className="grid grid-cols-2 gap-2 text-xs text-stone-600">
              <div className="flex items-center justify-between bg-stone-50 px-3 py-1.5 rounded-lg">
                <span>移動</span>
                <kbd className="font-mono text-[11px] font-bold text-stone-700">← → / A D</kbd>
              </div>
              <div className="flex items-center justify-between bg-stone-50 px-3 py-1.5 rounded-lg">
                <span>2段ジャンプ</span>
                <kbd className="font-mono text-[11px] font-bold text-stone-700">↑ / Space</kbd>
              </div>
              <div className="flex items-center justify-between bg-stone-50 px-3 py-1.5 rounded-lg">
                <span>ダッシュ</span>
                <kbd className="font-mono text-[11px] font-bold text-stone-700">Shift / ↓</kbd>
              </div>
              <div className="flex items-center justify-between bg-stone-50 px-3 py-1.5 rounded-lg">
                <span>一時停止</span>
                <kbd className="font-mono text-[11px] font-bold text-stone-700">P / Esc</kbd>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
