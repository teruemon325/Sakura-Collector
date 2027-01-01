import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  COMBO_WINDOW_MS,
  comboMultiplier,
  FIRST_WAVE_GOAL,
  DASH_COOLDOWN_MS,
  DASH_DURATION_MS,
  ENDLESS_MAX_LIVES,
  ENDLESS_MAX_LIVES_CAP,
  ENDLESS_UPGRADES,
  EndlessUpgradeId,
  EndlessWaveEvent,
  FEVER_DURATION_MS,
  FEVER_THRESHOLD,
  GAME_DURATION_SECONDS,
  GameMode,
  getSkinById,
  GROUND_HEIGHT,
  HudSnapshot,
  ItemType,
  MAGNET_DURATION_MS,
  AIMED_JUMP_REST_MS,
  MAX_AIR_BONUS,
  MAX_EXTRA_SECONDS,
  SkinDef,
  SkinId,
  SPEED_DURATION_MS,
  UpgradeChoice,
  WAVE_EVENT_LABELS,
} from './types';
import { audioManager } from './audio';
import type { AccessoryId } from './garden';
import { Dye, dyeSkin } from './products';
import { drawBlossom, drawRobot } from './robot';
import bgMorningUrl from '../assets/images/sakura_bg_morning.webp';
import bgSunsetUrl from '../assets/images/sakura_bg_sunset.webp';
import bgNightUrl from '../assets/images/sakura_bg_night.webp';

// --- Color helpers ---
interface RGB {
  r: number;
  g: number;
  b: number;
}

function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '');
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function lerpHex(hexA: string, hexB: string, t: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const r = Math.round(lerp(a.r, b.r, t));
  const g = Math.round(lerp(a.g, b.g, t));
  const bl = Math.round(lerp(a.b, b.b, t));
  return `rgb(${r}, ${g}, ${bl})`;
}

// --- Particle & Visual Effect types ---
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vRot: number;
  alpha: number;
  decay: number;
  color: string;
  shape: 'petal' | 'sparkle' | 'shard' | 'puff' | 'ring';
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  alpha: number;
  life: number;
  maxLife: number;
}

interface Afterimage {
  x: number;
  y: number;
  direction: number;
  alpha: number;
  color: string;
}

interface BokehPetal {
  x: number;
  y: number;
  size: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  alpha: number;
}

interface Firefly {
  x: number;
  y: number;
  phase: number;
  speedX: number;
  speedY: number;
}

interface WindRibbon {
  x: number;
  y: number;
  length: number;
  speed: number;
  alpha: number;
}

interface FallingItem {
  x: number;
  y: number;
  size: number;
  vx: number;
  vy: number;
  rotation: number;
  vRot: number;
  type: ItemType;
  swayPhase: number;
  flutterPhase: number;
  isFeverBonus: boolean;
}

type RobotMood = 'NORMAL' | 'HAPPY' | 'HURT';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  /** Moments worth a short vibration. */
  onFeedback?: (kind: 'item' | 'hit' | 'fever') => void;
  onWaveClear?: (info: {
    wave: number;
    nextWave: number;
    nextEventLabel: string;
    bonus: number;
    granted: UpgradeChoice;
  }) => void;
  onGameOver: (result: {
    score: number;
    petalsCollected: number;
    maxCombo: number;
    durationSec: number;
    waveReached: number;
  }) => void;
}

interface LoadedBackdrop {
  img: HTMLImageElement;
  loaded: boolean;
}

export class SakuraGameEngine {
  // Mode & skin
  private mode: GameMode = 'NORMAL';
  private skin: SkinDef = getSkinById('CLASSIC');
  private accessory: AccessoryId | null = null;
  private dye: Dye = { basket: null, body: null };
  private callbacks: EngineCallbacks;

  // Illustrated backdrops
  private bgMorning: LoadedBackdrop;
  private bgSunset: LoadedBackdrop;
  private bgNight: LoadedBackdrop;

  // Player state
  private px = CANVAS_WIDTH / 2 - 18;
  private py = CANVAS_HEIGHT - GROUND_HEIGHT - 54;
  private prevPy = CANVAS_HEIGHT - GROUND_HEIGHT - 54;
  private readonly pw = 36;
  private readonly ph = 54;
  private vy = 0;
  private vx = 0;
  private isGrounded = true;
  private jumpsRemaining = 2;
  private landedAtMs = -Infinity;
  private aimedJump = false;
  private airCatches = 0;
  private mashedCatches = 0;
  private direction = 1;
  private walkCycle = 0;
  private lastActiveAmbient = 0;
  private squashX = 1;
  private squashY = 1;
  private basketBounce = 0;

  // Dash & mood & invulnerability
  private dashEndTime = 0;
  private dashCooldownEnd = 0;
  private dashDir = 1;
  private mood: RobotMood = 'NORMAL';
  private moodUntil = 0;
  private invulnUntil = 0;
  private afterimages: Afterimage[] = [];

  // Input state
  private keys = new Set<string>();
  private jumpWasPressed = false;
  private dashWasPressed = false;
  private slideTargetX: number | null = null;

  // Game progress
  private running = false;
  private standby = false;
  private paused = false;
  private gameTimeMs = 0;
  private dayProgress = 0;
  private timeLeftSec = GAME_DURATION_SECONDS;
  private extraSeconds = 0;
  private score = 0;
  private petalsCollected = 0;
  private petalsBanked = 0;
  private lives = ENDLESS_MAX_LIVES;
  private maxLives = ENDLESS_MAX_LIVES;
  private combo = 0;
  private comboUntilMs = 0;
  private lastMoveMs = -Infinity;
  private scoreFraction = 0;
  private maxCombo = 0;
  private feverMeter = 0;
  private feverBonusAccum = 0;

  // Endless wave & roguelite upgrade state
  private wave = 1;
  private waveProgress = 0;
  private waveGoal = FIRST_WAVE_GOAL;
  private waveEvent: EndlessWaveEvent = 'NORMAL';
  private hasShield = false;
  private upgradeLevels: Partial<Record<EndlessUpgradeId, number>> = {};
  private upgradeCount = 0;

  // Buff timers
  private feverUntilMs = 0;
  private magnetUntilMs = 0;
  private speedUntilMs = 0;
  private wasFever = false;

  // Wind state
  private windTarget = 0;
  private windCurrent = 0;
  private nextWindChangeMs = 12000;

  // Camera shake
  private shakeTime = 0;
  private shakePower = 0;

  // Entities
  private items: FallingItem[] = [];
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private windRibbons: WindRibbon[] = [];

  // Ambient depth particles
  private bokehPetals: BokehPetal[] = [];
  private fireflies: Firefly[] = [];
  private groundPetals: { x: number; y: number; r: number; rot: number; color: string }[] = [];

  // HUD throttle
  private lastHudPush = 0;
  private ambientTime = 0;

  constructor(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
    this.bgMorning = this.loadBackdrop(bgMorningUrl);
    this.bgSunset = this.loadBackdrop(bgSunsetUrl);
    this.bgNight = this.loadBackdrop(bgNightUrl);
    this.initScenery();
    this.initItems();
  }

  private loadBackdrop(src: string): LoadedBackdrop {
    const entry: LoadedBackdrop = { img: new Image(), loaded: false };
    entry.img.onload = () => {
      entry.loaded = true;
    };
    entry.img.src = src;
    return entry;
  }

  private initScenery() {
    this.bokehPetals = Array.from({ length: 16 }, () => ({
      x: Math.random() * CANVAS_WIDTH,
      y: Math.random() * CANVAS_HEIGHT,
      size: 2.5 + Math.random() * 4.5,
      vx: 0.15 + Math.random() * 0.3,
      vy: 0.25 + Math.random() * 0.4,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.03,
      alpha: 0.22 + Math.random() * 0.28,
    }));

    this.fireflies = Array.from({ length: 16 }, () => ({
      x: Math.random() * CANVAS_WIDTH,
      y: CANVAS_HEIGHT - GROUND_HEIGHT - 16 - Math.random() * 210,
      phase: Math.random() * Math.PI * 2,
      speedX: (Math.random() - 0.5) * 0.35,
      speedY: (Math.random() - 0.5) * 0.25,
    }));

    const petalPalette = ['#fbcfe8', '#fda4af', '#ffe4e6', '#f9a8d4'];
    this.groundPetals = Array.from({ length: 28 }, (_, i) => ({
      x: Math.random() * CANVAS_WIDTH,
      y: CANVAS_HEIGHT - GROUND_HEIGHT + 5 + Math.random() * (GROUND_HEIGHT - 10),
      r: 2.5 + Math.random() * 2.5,
      rot: Math.random() * Math.PI * 2,
      color: petalPalette[i % petalPalette.length],
    }));
  }

  private initItems() {
    this.items = Array.from({ length: 64 }, () => this.createItem(true));
  }

  private createItem(initialScatter = false): FallingItem {
    const item: FallingItem = {
      x: 0,
      y: 0,
      size: 8,
      vx: 0,
      vy: 1.5,
      rotation: 0,
      vRot: 0,
      type: 'PETAL',
      swayPhase: Math.random() * Math.PI * 2,
      flutterPhase: Math.random() * Math.PI * 2,
      isFeverBonus: false,
    };
    this.resetItem(item, initialScatter);
    return item;
  }

  private getUpgradeLevel(id: EndlessUpgradeId): number {
    return this.mode === 'ENDLESS' ? (this.upgradeLevels[id] ?? 0) : 0;
  }

  private getBasketWidthBonus(): number {
    return this.getUpgradeLevel('WIDE_BASKET') * 5.5;
  }

  private getFeverDurationMs(): number {
    return FEVER_DURATION_MS + this.getUpgradeLevel('FEVER_MASTER') * 900;
  }

  private configureWave(waveNum: number) {
    this.wave = waveNum;
    this.waveProgress = 0;

    let event: EndlessWaveEvent = 'NORMAL';
    let goal: number;

    if (waveNum === 1) {
      event = 'NORMAL';
      goal = FIRST_WAVE_GOAL;
    } else if (waveNum === 2) {
      event = 'NORMAL';
      goal = 24;
    } else if (waveNum === 3) {
      event = 'BREEZE';
      goal = 30;
    } else if (waveNum === 4) {
      event = 'HAIL_TRIAL';
      goal = 32;
    } else if (waveNum % 5 === 0) {
      event = 'GOLDEN_SHOWER';
      goal = 35;
    } else {
      const cycle: EndlessWaveEvent[] = ['HAIL_TRIAL', 'BREEZE', 'HAIL_TRIAL', 'NORMAL'];
      event = cycle[(waveNum - 6) % cycle.length];
      goal =
        event === 'HAIL_TRIAL'
          ? Math.min(90, 22 + waveNum * 3)
          : Math.min(100, 24 + waveNum * 3);
    }

    this.waveEvent = event;
    this.waveGoal = goal;

    if (this.mode === 'ENDLESS') {
      if (event === 'BREEZE') {
        const dir = Math.random() < 0.5 ? -1 : 1;
        this.windTarget = dir * (0.68 + Math.random() * 0.25);
        this.nextWindChangeMs = this.gameTimeMs + 7500;
      } else if (event === 'GOLDEN_SHOWER') {
        this.windTarget = 0;
        this.nextWindChangeMs = this.gameTimeMs + 15000;
      } else {
        this.windTarget = 0;
        this.nextWindChangeMs = this.gameTimeMs + 11000;
      }
    }
  }

  private buildUpgradeChoices(): UpgradeChoice[] {
    const isFullLives = this.lives >= this.maxLives;
    const eligible = ENDLESS_UPGRADES.filter((def) => {
      const cur = this.upgradeLevels[def.id] ?? 0;
      if (def.id === 'SHIELD_PETAL') return !this.hasShield && cur < def.maxLevel;
      if (def.id === 'HEART_BLOOM') return this.maxLives < ENDLESS_MAX_LIVES_CAP && cur < def.maxLevel;
      return cur < def.maxLevel;
    });

    // Fisher-Yates shuffle
    const pool = [...eligible];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    const picked = pool.slice(0, 3).map((def) => {
      const cur = this.upgradeLevels[def.id] ?? 0;
      const nextLevel = cur + 1;
      return {
        id: def.id,
        name: def.name,
        nextLevel,
        maxLevel: def.maxLevel,
        description: def.getDescription(nextLevel, isFullLives),
        accentBg: def.accentBg,
        accentText: def.accentText,
        accentBorder: def.accentBorder,
      };
    });

    if (picked.length === 0) {
      const fallback = ENDLESS_UPGRADES.find((u) => u.id === 'GOLDEN_LUCK')!;
      picked.push({
        id: fallback.id,
        name: '満開の祝福',
        nextLevel: fallback.maxLevel,
        maxLevel: fallback.maxLevel,
        description: 'すべての加護が最大！スコア +35点ボーナスを獲得',
        accentBg: fallback.accentBg,
        accentText: fallback.accentText,
        accentBorder: fallback.accentBorder,
      });
    }

    return picked;
  }

  private grantEndlessUpgrade(id: EndlessUpgradeId) {
    if (this.mode !== 'ENDLESS') return;

    const cur = this.upgradeLevels[id] ?? 0;
    if (id === 'SHIELD_PETAL') {
      this.hasShield = true;
      this.upgradeLevels[id] = cur + 1;
    } else if (id === 'HEART_BLOOM') {
      this.maxLives = Math.min(ENDLESS_MAX_LIVES_CAP, this.maxLives + 1);
      this.lives = Math.min(this.maxLives, this.lives + 1);
      this.upgradeLevels[id] = cur + 1;
    } else {
      const def = ENDLESS_UPGRADES.find((u) => u.id === id);
      if (def && cur < def.maxLevel) {
        this.upgradeLevels[id] = cur + 1;
      } else {
        this.score += 35;
      }
    }

    this.upgradeCount += 1;
  }

  private resetItem(item: FallingItem, initialScatter = false) {
    const isFever = this.isFeverActive();
    const isStorm = this.mode === 'STORM';
    const isEndless = this.mode === 'ENDLESS';
    const isGoldenShower = isEndless && this.waveEvent === 'GOLDEN_SHOWER';
    const isHailTrial = isEndless && this.waveEvent === 'HAIL_TRIAL';
    const isBreezeWave = isEndless && this.waveEvent === 'BREEZE';
    const luckLv = this.getUpgradeLevel('GOLDEN_LUCK');
    const endlessLevel = isEndless ? (this.wave - 1) + this.gameTimeMs / 35000 : 0;

    item.x = 18 + Math.random() * (CANVAS_WIDTH - 36);
    item.y = initialScatter
      ? -30 - Math.random() * 420
      : -18 - Math.random() * (isFever || isGoldenShower ? 120 : isEndless ? 190 : 240);
    item.size = 7 + Math.random() * 4.5;
    item.rotation = Math.random() * Math.PI * 2;
    item.vRot = (Math.random() - 0.5) * 0.08;
    item.swayPhase = Math.random() * Math.PI * 2;
    item.flutterPhase = Math.random() * Math.PI * 2;
    item.isFeverBonus = isFever || isGoldenShower;

    const r = Math.random();
    if (isGoldenShower || (isFever && (!isEndless || this.wave === 1))) {
      if (r < (isGoldenShower ? 0.22 : 0.16)) {
        item.type = 'HEART';
        item.vx = (Math.random() - 0.5) * 1.2;
        item.vy = 1.6 + Math.random() * 1.2;
      } else {
        item.type = 'PETAL';
        item.vx = (Math.random() - 0.5) * 1.6;
        item.vy = 1.5 + Math.random() * 1.6;
      }
      return;
    }

    // In Endless Wave 2+, Fever keeps a reduced stream of hail so danger never vanishes!
    if (isFever && isEndless) {
      const feverHailRate = Math.min(0.32, 0.12 + endlessLevel * 0.035);
      if (r < feverHailRate) {
        this.configureHailItem(item, endlessLevel, isStorm, isHailTrial, initialScatter);
      } else if (r < feverHailRate + 0.16) {
        item.type = 'HEART';
        item.vx = (Math.random() - 0.5) * 1.2;
        item.vy = 1.7 + Math.random() * 1.2;
      } else {
        item.type = 'PETAL';
        item.vx = (Math.random() - 0.5) * 1.6;
        item.vy = 1.6 + Math.random() * 1.6;
      }
      return;
    }

    const specialBoost = (isStorm ? 0.025 : 0) + (isHailTrial ? 0.02 : 0) + luckLv * 0.016;
    const heartBoost = (isStorm ? 0.04 : 0) + (isBreezeWave ? 0.04 : 0) + luckLv * 0.032;
    // Ease into hazards before the first upgrade, then ramp towards full difficulty.
    const hailExtra =
      (isStorm ? 0.09 : 0) +
      (isEndless ? this.endlessHailAdjustment(endlessLevel) : 0) +
      (isHailTrial ? 0.06 : 0);

    if (r < 0.025 + specialBoost * 0.35) {
      item.type = 'MAGNET';
      item.vx = (Math.random() - 0.5) * 0.8;
      item.vy = 1.5 + Math.random() * 0.8;
      item.size = 11;
    } else if (!isEndless && this.extraSeconds < MAX_EXTRA_SECONDS && r < 0.048 + specialBoost * 0.7) {
      item.type = 'CLOCK';
      item.vx = (Math.random() - 0.5) * 0.7;
      item.vy = 1.5 + Math.random() * 0.8;
      item.size = 11;
    } else if (r < (isEndless ? 0.05 : 0.068) + specialBoost * (isEndless ? 0.7 : 1)) {
      item.type = 'SPEED';
      item.vx = (Math.random() - 0.5) * 0.9;
      item.vy = 1.6 + Math.random() * 0.9;
      item.size = 11;
    } else if (r < 0.17 + specialBoost + heartBoost) {
      item.type = 'HEART';
      item.vx = (Math.random() - 0.5) * 1.4;
      item.vy = 1.2 + Math.random() * 1.3 + (isStorm ? 0.4 : 0);
    } else if (r < 0.33 + specialBoost + heartBoost * 0.5 + hailExtra) {
      this.configureHailItem(item, endlessLevel, isStorm, isHailTrial, initialScatter);
    } else {
      item.type = 'PETAL';
      item.vx = (Math.random() - 0.5) * 1.5;
      item.vy = 0.95 + Math.random() * 1.45 + (isStorm ? 0.45 : 0) + Math.min(1.2, endlessLevel * 0.15);
    }
  }

  private expertWaves() {
    return Math.max(0, this.wave - 6);
  }

  private endlessHailAdjustment(level: number) {
    // Base hail probability is 16%. Begin at 2%, reaching 7% over 20 seconds.
    if (this.wave === 1) return -0.14 + 0.05 * Math.min(1, this.gameTimeMs / 20000);
    if (this.wave === 2) return -0.11;
    // Waves 3-6 stay welcoming; the climb steepens for experts from wave 7.
    return Math.min(0.5, -0.125 + level * 0.02 + this.expertWaves() * 0.035);
  }

  private configureHailItem(
    item: FallingItem,
    endlessLevel: number,
    isStorm: boolean,
    isHailTrial: boolean,
    initialScatter: boolean
  ) {
    item.type = 'HAIL';
    item.isFeverBonus = false;
    const isEndless = this.mode === 'ENDLESS';

    if (isEndless) {
      // Aimed hail starts gently in wave 2.
      const aimChance = this.wave < 3
        ? (this.wave === 1 ? 0 : 0.1)
        : Math.min(0.55, 0.06 + endlessLevel * 0.045);
      if (!initialScatter && Math.random() < aimChance) {
        const playerCx = this.px + this.pw / 2;
        const spread = Math.max(70, 145 - endlessLevel * 10);
        item.x = Math.max(18, Math.min(CANVAS_WIDTH - 18, playerCx + (Math.random() - 0.5) * spread));
      }

      // Diagonal hailstones appear from Wave 3+ to punish camping in one spot
      const slantChance = this.wave >= 3 ? Math.min(0.6, 0.12 + endlessLevel * 0.05) : 0;
      item.vx =
        Math.random() < slantChance
          ? (Math.random() - 0.5) * Math.min(2.6, 1.0 + endlessLevel * 0.25)
          : 0;

      // Occasional heavy large hail crystal from Wave 3+
      if (this.wave >= 3 && Math.random() < 0.26) {
        item.size = 11.5 + Math.random() * 3.5;
      }

      const rawVy =
        3.1 +
        Math.random() * 2.2 +
        endlessLevel * 0.24 +
        this.expertWaves() * 0.2 +
        (isHailTrial ? 0.5 : 0);
      item.vy = Math.min(9.2, rawVy) * (this.wave === 1 ? 0.75 : 1);
    } else {
      item.vx = 0;
      item.vy = 2.7 + Math.random() * 2.0 + (isStorm ? 1.1 : 0);
    }
  }

  // --- Public API ---
  setAccessory(accessory: AccessoryId | null) {
    this.accessory = accessory;
  }

  setSkin(skinId: SkinId, dye: Dye) {
    this.dye = dye;
    this.skin = dyeSkin(getSkinById(skinId), dye);
  }

  setKey(rawKey: string, pressed: boolean) {
    // Shift (dash) changes "a" to "A", so a release must match either case.
    const key = rawKey.length === 1 ? rawKey.toLowerCase() : rawKey;
    if (pressed) {
      this.keys.add(key);
    } else {
      this.keys.delete(key);
    }
  }

  clearInputs() {
    this.keys.clear();
    this.slideTargetX = null;
    this.jumpWasPressed = false;
    this.dashWasPressed = false;
  }

  setSlideTarget(canvasNormalizedX: number | null) {
    if (canvasNormalizedX === null) {
      this.slideTargetX = null;
    } else {
      const clamped = Math.max(0, Math.min(1, canvasNormalizedX));
      this.slideTargetX = clamped * CANVAS_WIDTH - this.pw / 2;
    }
  }

  triggerJump() {
    if (!this.running || this.paused) return;
    this.executeJump();
  }

  triggerDash() {
    if (!this.running || this.paused) return;
    this.executeDash();
  }

  prepare(mode: GameMode, skinId: SkinId) {
    this.mode = mode;
    this.skin = dyeSkin(getSkinById(skinId), this.dye);
    this.running = false;
    this.standby = true;
    this.paused = false;

    this.px = CANVAS_WIDTH / 2 - this.pw / 2;
    this.py = CANVAS_HEIGHT - GROUND_HEIGHT - this.ph;
    this.prevPy = this.py;
    this.vx = 0;
    this.vy = 0;
    this.isGrounded = true;
    this.jumpsRemaining = 2;
    this.landedAtMs = -Infinity;
    this.aimedJump = false;
    this.airCatches = 0;
    this.mashedCatches = 0;
    this.direction = 1;
    this.walkCycle = 0;
    this.squashX = 1;
    this.squashY = 1;
    this.basketBounce = 0;

    this.dashEndTime = 0;
    this.dashCooldownEnd = 0;
    this.mood = 'NORMAL';
    this.moodUntil = 0;
    this.invulnUntil = 0;
    this.afterimages = [];
    this.clearInputs();

    this.gameTimeMs = 0;
    this.dayProgress = 0;
    this.timeLeftSec = GAME_DURATION_SECONDS;
    this.extraSeconds = 0;
    this.score = 0;
    this.petalsCollected = 0;
    this.petalsBanked = 0;
    this.lives = ENDLESS_MAX_LIVES;
    this.maxLives = ENDLESS_MAX_LIVES;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboUntilMs = 0;
    this.lastMoveMs = -Infinity;
    this.scoreFraction = 0;
    this.feverMeter = 0;
    this.feverBonusAccum = 0;

    this.hasShield = false;
    this.upgradeLevels = {};
    this.upgradeCount = 0;
    this.configureWave(1);

    this.feverUntilMs = 0;
    this.magnetUntilMs = 0;
    this.speedUntilMs = 0;
    this.wasFever = false;

    this.windTarget = mode === 'STORM' ? 0.65 : 0;
    this.windCurrent = 0;
    this.nextWindChangeMs = mode === 'STORM' ? 6000 : 14000;

    this.shakeTime = 0;
    this.shakePower = 0;
    this.particles = [];
    this.floatingTexts = [];
    this.windRibbons = [];

    this.items.forEach((it) => this.resetItem(it, true));
    audioManager.setFeverMode(false);
    this.pushHud(true);
  }

  beginPlay() {
    this.standby = false;
    this.running = true;
    this.paused = false;
    this.pushHud(true);
  }

  start(mode: GameMode, skinId: SkinId) {
    this.prepare(mode, skinId);
    this.beginPlay();
  }

  setPaused(paused: boolean) {
    this.paused = paused;
    if (paused) {
      this.clearInputs();
      this.pushHud(true);
    }
  }

  /** Petals not yet added to the save. Each petal is handed out once. */
  takeUnbankedPetals(): number {
    const petals = this.petalsCollected - this.petalsBanked;
    this.petalsBanked = this.petalsCollected;
    return petals;
  }

  stop() {
    this.running = false;
    this.standby = false;
    this.paused = false;
    this.clearInputs();
    audioManager.setFeverMode(false);
  }

  private isFeverActive() {
    return this.gameTimeMs < this.feverUntilMs;
  }

  private isMagnetActive() {
    return this.gameTimeMs < this.magnetUntilMs;
  }

  private isSpeedActive() {
    return this.gameTimeMs < this.speedUntilMs;
  }

  private executeJump() {
    if (this.jumpsRemaining <= 0) return;
    const isDouble = !this.isGrounded;
    if (!isDouble) {
      // Hopping again the moment the robot lands is mashing, not aiming.
      this.aimedJump = this.gameTimeMs - this.landedAtMs >= AIMED_JUMP_REST_MS;
      this.airCatches = 0;
    }
    const speedBonus = this.isSpeedActive() ? -1.1 : 0;
    this.vy = (isDouble ? -9.4 : -10.5) + speedBonus;
    this.isGrounded = false;
    this.jumpsRemaining -= 1;
    this.squashX = 0.82;
    this.squashY = 1.2;
    this.basketBounce = -6;
    audioManager.playJump(isDouble);

    const count = isDouble ? 10 : 5;
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: this.px + this.pw / 2 + (Math.random() - 0.5) * 20,
        y: this.py + this.ph - 2,
        vx: (Math.random() - 0.5) * 2.8,
        vy: 0.4 + Math.random() * 1.6,
        size: isDouble ? 4.8 : 3.5,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.2,
        alpha: 0.9,
        decay: 0.042,
        color: isDouble ? '#fbcfe8' : '#ffffff',
        shape: isDouble ? 'petal' : 'puff',
      });
    }
  }

  private executeDash() {
    if (this.gameTimeMs < this.dashCooldownEnd) return;
    if (this.keys.has('ArrowLeft') || this.keys.has('a') || this.keys.has('left-btn')) {
      this.dashDir = -1;
    } else if (this.keys.has('ArrowRight') || this.keys.has('d') || this.keys.has('right-btn')) {
      this.dashDir = 1;
    } else {
      this.dashDir = this.direction;
    }
    const windLv = this.getUpgradeLevel('WIND_BOOTS');
    const dashCooldown = Math.max(360, DASH_COOLDOWN_MS - windLv * 150);
    this.direction = this.dashDir;
    this.dashEndTime = this.gameTimeMs + DASH_DURATION_MS;
    this.dashCooldownEnd = this.gameTimeMs + dashCooldown;
    this.squashX = 1.24;
    this.squashY = 0.82;
    audioManager.playDash();

    for (let i = 0; i < 7; i++) {
      this.particles.push({
        x: this.px + this.pw / 2,
        y: this.py + this.ph * 0.6 + (Math.random() - 0.5) * 22,
        vx: -this.dashDir * (1.8 + Math.random() * 2.5),
        vy: (Math.random() - 0.5) * 1.2,
        size: 4.5 + Math.random() * 2,
        rotation: Math.random() * Math.PI * 2,
        vRot: 0.15,
        alpha: 0.92,
        decay: 0.048,
        color: '#fda4af',
        shape: 'petal',
      });
    }
  }

  private addFloatingText(x: number, y: number, text: string, color: string, scale = 1) {
    this.floatingTexts.push({
      x: Math.max(40, Math.min(CANVAS_WIDTH - 40, x)),
      y,
      vy: -1.3,
      text,
      color,
      scale,
      alpha: 1,
      life: 0,
      maxLife: 48,
    });
  }

  private emitBurst(
    x: number,
    y: number,
    color: string,
    count: number,
    shape: Particle['shape'] = 'sparkle'
  ) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 1.4 + Math.random() * 3.1;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 0.9,
        size: shape === 'petal' ? 5 + Math.random() * 3 : 3.6 + Math.random() * 2.6,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.25,
        alpha: 1,
        decay: 0.026 + Math.random() * 0.015,
        color,
        shape,
      });
    }
  }

  // --- Main frame tick (supports Retina DPR scaling) ---
  tick(ctx: CanvasRenderingContext2D, dtMs: number, dpr: number = 1) {
    const clampedDt = Math.min(48, Math.max(4, dtMs));
    const step = clampedDt / 16.6667;
    this.ambientTime += clampedDt;

    if (this.running && !this.paused) {
      this.updateSimulation(clampedDt, step);
    } else if (!this.running) {
      this.updateAmbientScenery(step);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.render(ctx);
  }

  private updateAmbientScenery(step: number) {
    for (const bp of this.bokehPetals) {
      bp.x += (bp.vx + this.windCurrent * 0.85) * step;
      bp.y += bp.vy * step;
      bp.rot += bp.vRot * step;
      if (bp.y > CANVAS_HEIGHT + 12) {
        bp.y = -12;
        bp.x = Math.random() * CANVAS_WIDTH;
      }
      if (bp.x > CANVAS_WIDTH + 12) bp.x = -12;
      if (bp.x < -12) bp.x = CANVAS_WIDTH + 12;
    }
  }

  private updateSimulation(dtMs: number, step: number) {
    this.gameTimeMs += dtMs;

    if (this.mode !== 'ENDLESS') {
      this.timeLeftSec = Math.max(0, this.timeLeftSec - dtMs / 1000);
      // Extra seconds hold the time of day (and difficulty) instead of rewinding it.
      this.dayProgress = Math.max(this.dayProgress, 1 - this.timeLeftSec / GAME_DURATION_SECONDS);
      if (this.timeLeftSec <= 0) {
        this.finishGame();
        return;
      }
    }

    const isFever = this.isFeverActive();
    if (isFever !== this.wasFever) {
      this.wasFever = isFever;
      audioManager.setFeverMode(isFever);
      if (!isFever) {
        this.feverMeter = 0;
      }
    }

    // Spring wind event logic
    if (this.gameTimeMs >= this.nextWindChangeMs) {
      if (this.mode === 'STORM') {
        const dir = Math.random() < 0.5 ? -1 : 1;
        this.windTarget = dir * (0.6 + Math.random() * 0.55);
        this.nextWindChangeMs = this.gameTimeMs + 7000 + Math.random() * 5000;
      } else if (this.mode === 'ENDLESS' && this.waveEvent === 'BREEZE') {
        const dir = this.windTarget >= 0 ? -1 : 1;
        this.windTarget = dir * (0.65 + Math.random() * 0.3);
        this.nextWindChangeMs = this.gameTimeMs + 6500 + Math.random() * 2500;
        this.addFloatingText(CANVAS_WIDTH / 2, 118, dir > 0 ? '春一番 →' : '← 春一番', '#db2777', 0.95);
      } else if (this.mode === 'ENDLESS' && this.waveEvent === 'GOLDEN_SHOWER') {
        this.windTarget = 0;
        this.nextWindChangeMs = this.gameTimeMs + 10000;
      } else {
        if (Math.abs(this.windTarget) > 0.1) {
          this.windTarget = 0;
          this.nextWindChangeMs = this.gameTimeMs + 10000 + Math.random() * 6000;
        } else {
          const dir = Math.random() < 0.5 ? -1 : 1;
          this.windTarget = dir * (0.45 + Math.random() * 0.35);
          this.nextWindChangeMs = this.gameTimeMs + 6500 + Math.random() * 3500;
          this.addFloatingText(CANVAS_WIDTH / 2, 118, dir > 0 ? '春風 →' : '← 春風', '#db2777', 0.95);
        }
      }
    }
    this.windCurrent = lerp(this.windCurrent, this.windTarget, 0.025 * step);

    if (Math.abs(this.windCurrent) > 0.25 && Math.random() < Math.abs(this.windCurrent) * 0.14 * step) {
      const fromLeft = this.windCurrent > 0;
      this.windRibbons.push({
        x: fromLeft ? -60 : CANVAS_WIDTH + 60,
        y: 50 + Math.random() * (CANVAS_HEIGHT - 120),
        length: 48 + Math.random() * 55,
        speed: this.windCurrent * (7 + Math.random() * 4),
        alpha: 0.42,
      });
    }
    for (let i = this.windRibbons.length - 1; i >= 0; i--) {
      const w = this.windRibbons[i];
      w.x += w.speed * step;
      w.alpha -= 0.004 * step;
      if (w.alpha <= 0 || w.x < -120 || w.x > CANVAS_WIDTH + 120) {
        this.windRibbons.splice(i, 1);
      }
    }

    this.updateAmbientScenery(step);
    for (const f of this.fireflies) {
      f.phase += 0.04 * step;
      f.x += (f.speedX + Math.sin(f.phase) * 0.25) * step;
      f.y += (f.speedY + Math.cos(f.phase * 0.8) * 0.2) * step;
      if (f.x < 10) f.x = CANVAS_WIDTH - 10;
      if (f.x > CANVAS_WIDTH - 10) f.x = 10;
      if (f.y < 140) f.y = 140;
      if (f.y > CANVAS_HEIGHT - GROUND_HEIGHT - 16) f.y = CANVAS_HEIGHT - GROUND_HEIGHT - 16;
    }

    if (this.gameTimeMs >= this.comboUntilMs) this.combo = 0;
    const previousX = this.px;
    this.updatePlayer(step);
    if (Math.abs(this.px - previousX) > 0.1) this.lastMoveMs = this.gameTimeMs;
    this.updateItems(step);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * step;
      p.y += p.vy * step;
      if (p.shape === 'petal') {
        p.vy += 0.04 * step;
      } else if (p.shape === 'shard') {
        p.vy += 0.12 * step;
      }
      p.rotation += p.vRot * step;
      p.alpha -= p.decay * step;
      if (p.alpha <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life += step;
      ft.y += ft.vy * step;
      ft.vy *= 0.96;
      ft.alpha = Math.max(0, 1 - ft.life / ft.maxLife);
      if (ft.life >= ft.maxLife) this.floatingTexts.splice(i, 1);
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].alpha -= 0.065 * step;
      if (this.afterimages[i].alpha <= 0) this.afterimages.splice(i, 1);
    }

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dtMs);
    }

    if (this.mood !== 'NORMAL' && this.gameTimeMs > this.moodUntil && !isFever) {
      this.mood = 'NORMAL';
    }

    this.pushHud(false);
  }

  private updatePlayer(step: number) {
    this.prevPy = this.py;
    const isSpeed = this.isSpeedActive();
    const isDashing = this.gameTimeMs < this.dashEndTime;
    const windLv = this.getUpgradeLevel('WIND_BOOTS');
    const baseSpeed = (isSpeed ? 6.0 : 4.35) + windLv * 0.55;

    const jumpPressed =
      this.keys.has('ArrowUp') ||
      this.keys.has(' ') ||
      this.keys.has('w') ||
      this.keys.has('jump-btn');
    if (jumpPressed && !this.jumpWasPressed) {
      this.executeJump();
    }
    this.jumpWasPressed = jumpPressed;

    const dashPressed =
      this.keys.has('Shift') ||
      this.keys.has('ArrowDown') ||
      this.keys.has('s') ||
      this.keys.has('dash-btn');
    if (dashPressed && !this.dashWasPressed) {
      this.executeDash();
    }
    this.dashWasPressed = dashPressed;

    let moveX = 0;
    if (isDashing) {
      moveX = this.dashDir * (isSpeed ? 12.2 : 10.5);
      if (Math.random() < 0.65) {
        this.afterimages.push({
          x: this.px,
          y: this.py,
          direction: this.direction,
          alpha: 0.42,
          color: this.skin.colors.bodyDay,
        });
      }
    } else if (this.slideTargetX !== null) {
      const diff = this.slideTargetX - this.px;
      if (Math.abs(diff) > 1.5) {
        const maxStep = baseSpeed * 1.45;
        moveX = Math.max(-maxStep, Math.min(maxStep, diff * 0.34));
        this.direction = moveX < 0 ? -1 : 1;
      }
    } else {
      const left =
        this.keys.has('ArrowLeft') ||
        this.keys.has('a') ||
        this.keys.has('left-btn');
      const right =
        this.keys.has('ArrowRight') ||
        this.keys.has('d') ||
        this.keys.has('right-btn');
      if (left) {
        moveX -= baseSpeed;
        this.direction = -1;
      }
      if (right) {
        moveX += baseSpeed;
        this.direction = 1;
      }
    }

    this.vx = moveX;
    this.px += moveX * step;

    if (isSpeed && Math.abs(moveX) > 1 && Math.random() < 0.3) {
      this.afterimages.push({
        x: this.px,
        y: this.py,
        direction: this.direction,
        alpha: 0.24,
        color: '#fda4af',
      });
    }

    if (!this.isGrounded || Math.abs(moveX) > 0.4) this.lastActiveAmbient = this.ambientTime;
    if (this.isGrounded && Math.abs(moveX) > 0.4) {
      this.walkCycle += 0.24 * step * (isSpeed ? 1.3 : 1);
    } else {
      this.walkCycle = lerp(this.walkCycle, 0, 0.12 * step);
    }

    this.vy += 0.42 * step;
    this.py += this.vy * step;

    const floorY = CANVAS_HEIGHT - GROUND_HEIGHT - this.ph;
    if (this.py >= floorY) {
      if (!this.isGrounded && this.vy > 3) {
        this.squashX = 1.2;
        this.squashY = 0.8;
        this.basketBounce = 3.5;
        for (const side of [-1, -0.5, 0.5, 1]) {
          this.particles.push({
            x: this.px + this.pw / 2 + side * 14, y: floorY + this.ph,
            vx: side * 1.5, vy: -0.25, size: 3.4, rotation: 0, vRot: 0,
            alpha: 0.65, decay: 0.045, color: '#fff3f7', shape: 'puff',
          });
        }
      }
      if (!this.isGrounded) this.landedAtMs = this.gameTimeMs;
      this.py = floorY;
      this.vy = 0;
      this.isGrounded = true;
      this.jumpsRemaining = 2;
    }

    if (this.px < 6) this.px = 6;
    if (this.px > CANVAS_WIDTH - this.pw - 6) this.px = CANVAS_WIDTH - this.pw - 6;

    this.squashX = lerp(this.squashX, 1, 0.18 * step);
    this.squashY = lerp(this.squashY, 1, 0.18 * step);
    this.basketBounce = lerp(this.basketBounce, 0, 0.16 * step);
  }

  private getActiveItemCount(): number {
    const isFever = this.isFeverActive();
    const isGoldenShower = this.mode === 'ENDLESS' && this.waveEvent === 'GOLDEN_SHOWER';

    if (this.mode === 'ENDLESS') {
      if (isGoldenShower) return Math.min(this.items.length, 52);
      const timeRamp = Math.floor(this.gameTimeMs / 15000);
      const trialBonus = this.waveEvent === 'HAIL_TRIAL' ? 4 : 0;
      const feverBonus = isFever ? 8 : 0;
      const total = 20 + (this.wave - 1) * 2 + timeRamp + trialBonus + feverBonus;
      return Math.min(this.items.length, total);
    }

    if (isFever) return 46;

    const progress = this.dayProgress;
    if (this.mode === 'STORM') {
      return Math.floor(16 + 24 * progress);
    }
    return Math.floor(10 + 26 * progress);
  }

  private updateItems(step: number) {
    const activeCount = this.getActiveItemCount();
    const isFever = this.isFeverActive();
    const isEndless = this.mode === 'ENDLESS';
    const isGoldenShower = isEndless && this.waveEvent === 'GOLDEN_SHOWER';
    const isMagnet = this.isMagnetActive();
    const softMagnetLv = this.getUpgradeLevel('SOFT_MAGNET');
    const playerCx = this.px + this.pw / 2;
    const basketRimY = this.py - 14;
    const prevBasketRimY = this.prevPy - 14;
    const basketHalfWidth = this.pw / 2 + 8 + this.getBasketWidthBonus();

    for (let i = 0; i < activeCount; i++) {
      const item = this.items[i];
      const prevItemY = item.y;
      if (item.type === 'CLOCK' && this.extraSeconds >= MAX_EXTRA_SECONDS) item.type = 'HEART';

      if ((isGoldenShower || (isFever && (!isEndless || this.wave === 1))) && item.type === 'HAIL') {
        item.type = 'PETAL';
        item.isFeverBonus = true;
        item.vy = 1.6 + Math.random() * 1.2;
      }

      if (item.type !== 'HAIL') {
        if (isMagnet) {
          const targetY = item.y > basketRimY - 6 ? basketRimY - 18 : basketRimY - 2;
          const dx = playerCx - item.x;
          const dy = targetY - item.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 155 && dist > 1) {
            const pull = (1 - dist / 155) * 6.4;
            item.x += (dx / dist) * pull * step;
            item.y += (dy / dist) * pull * step;
          }
        } else if (softMagnetLv > 0) {
          const radius = 68 + softMagnetLv * 28;
          const strength = 1.7 + softMagnetLv * 0.95;
          const targetY = item.y > basketRimY - 4 ? basketRimY - 14 : basketRimY - 2;
          const dx = playerCx - item.x;
          const dy = targetY - item.y;
          const dist = Math.hypot(dx, dy);
          if (dist < radius && dist > 1) {
            const pull = (1 - dist / radius) * strength;
            item.x += (dx / dist) * pull * step;
            item.y += (dy / dist) * pull * step;
          }
        }
      }

      item.y += item.vy * step;
      if (item.type !== 'HAIL') {
        const sway = Math.sin(item.y / 38 + item.swayPhase) * 0.45;
        const windEffect = this.windCurrent * (item.type === 'PETAL' ? 2.1 : 1.15);
        item.x += (item.vx + sway + windEffect) * step;
        item.rotation += item.vRot * step;
        item.flutterPhase += 0.08 * step;
      } else {
        item.x += (item.vx + this.windCurrent * 0.72) * step;
      }

      if (item.x < -16) item.x = CANVAS_WIDTH + 14;
      if (item.x > CANVAS_WIDTH + 16) item.x = -14;

      if (item.y > CANVAS_HEIGHT + 12) {
        this.resetItem(item, false);
        continue;
      }

      if (item.type === 'HAIL') {
        const hailHalfW = item.size > 11 ? 24 : 21;
        const hitBodyX = Math.abs(item.x - playerCx) <= hailHalfW;
        const hitBodyY = item.y >= this.py - 14 && item.y <= this.py + this.ph - 6;
        // A single crossing of the ground line prevents repeat dodge rewards.
        const feet = CANVAS_HEIGHT - GROUND_HEIGHT - 6;
        if (hitBodyX && hitBodyY) {
          this.handleCollision(item);
          this.resetItem(item, false);
          if (!this.running) return;
        } else if (
          prevItemY <= feet && item.y > feet && this.isGrounded &&
          this.gameTimeMs >= this.invulnUntil && this.gameTimeMs - this.lastMoveMs < 300 &&
          !hitBodyX && Math.abs(item.x - playerCx) <= hailHalfW + 12
        ) {
          this.score += 2;
          this.addFloatingText(playerCx, this.py - 32, '回避 +2', '#0369a1');
        }
      } else {
        const relPrevY = prevItemY - prevBasketRimY;
        const relCurrY = item.y - basketRimY;
        const inBasketMouthX = Math.abs(item.x - playerCx) <= basketHalfWidth;
        const enteredFromTop =
          relPrevY <= 10 &&
          ((relCurrY >= -7 && relCurrY <= 14) || (relPrevY < -7 && relCurrY > 14));

        if (inBasketMouthX && enteredFromTop) {
          this.handleCollision(item);
          this.resetItem(item, false);
          if (!this.running) return;
        } else {
          const brushBodyX = Math.abs(item.x - playerCx) < this.pw / 2 + 4;
          const brushBodyY = item.y > this.py + 12 && item.y < this.py + this.ph - 4;
          if (brushBodyX && brushBodyY) {
            const pushDir = item.x < playerCx ? -1 : 1;
            item.x = playerCx + pushDir * (this.pw / 2 + 4);
            item.vx = pushDir * (1.2 + Math.random() * 0.6);
          }
        }
      }
    }
  }

  private advanceCombo() {
    this.combo += 1;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.comboUntilMs = this.gameTimeMs + COMBO_WINDOW_MS;
    if (this.combo === 10 || this.combo === 20) {
      this.addFloatingText(this.px + this.pw / 2, this.py - 52, `コンボ ×${comboMultiplier(this.combo)}`, '#be185d', 1.2);
      audioManager.playPowerup();
    }
  }

  private handleCollision(item: FallingItem) {
    const isFever = this.isFeverActive();
    const fxX = this.px + this.pw / 2;
    const fxY = this.py - 30;

    if (item.type === 'HAIL') {
      // Endless skill: Dash Breaker smashes hail into bonus points!
      if (
        this.mode === 'ENDLESS' &&
        this.gameTimeMs < this.dashEndTime &&
        this.getUpgradeLevel('DASH_BREAKER') > 0
      ) {
        this.score += 3;
        this.advanceCombo();
        this.waveProgress += 1;
        audioManager.playHailSmash();
        this.emitBurst(item.x, item.y, '#7dd3fc', 10, 'shard');
        this.emitBurst(item.x, item.y, '#fde047', 6, 'sparkle');
        this.addFloatingText(fxX, fxY, '雹はじき +3!', '#0284c7', 1.15);
        this.checkWaveClear();
        return;
      }

      if (this.gameTimeMs < this.invulnUntil) return;

      // Endless skill: Petal Shield absorbs 1 hail hit cleanly without losing combo or life
      if (this.mode === 'ENDLESS' && this.hasShield) {
        this.hasShield = false;
        this.invulnUntil = this.gameTimeMs + 700;
        this.shakeTime = 140;
        this.shakePower = 3;
        audioManager.playShieldBlock();
        this.emitBurst(fxX, this.py + 12, '#f472b6', 14, 'petal');
        this.addFloatingText(fxX, fxY, 'バリアでガード！', '#db2777', 1.15);
        this.pushHud(true);
        return;
      }

      this.invulnUntil = this.gameTimeMs + (this.mode === 'ENDLESS' ? 1500 : 1150);
      this.mood = 'HURT';
      this.moodUntil = this.gameTimeMs + 950;
      this.combo = 0;
      this.feverMeter = Math.max(0, this.feverMeter - 4);
      this.shakeTime = 260;
      this.shakePower = 6;
      this.score = Math.max(0, this.score - 3);

      audioManager.playHit();
      this.callbacks.onFeedback?.('hit');
      this.emitBurst(item.x, item.y, '#94a3b8', 11, 'shard');

      if (this.mode === 'ENDLESS') {
        this.lives = Math.max(0, this.lives - 1);
        this.addFloatingText(fxX, fxY, '-3 / ♥ -1', '#ef4444', 1.1);
        if (this.lives <= 0) {
          this.finishGame();
          return;
        }
      } else {
        this.addFloatingText(fxX, fxY, '-3', '#475569', 1.1);
      }
      return;
    }

    // Allow a short stop to line up a catch. Holding against a wall does not count.
    const airborne = !this.isGrounded;
    const aimedAir = airborne && this.aimedJump;
    // Catches while mashing jump keep a combo alive but do not build it.
    const active = airborne ? aimedAir : this.gameTimeMs - this.lastMoveMs <= 650;
    // The first catch of a jump scores normally; chaining more in the same jump pays.
    const airBonus = aimedAir ? Math.min(MAX_AIR_BONUS, this.airCatches++) : 0;
    if (active) this.advanceCombo();
    else if (airborne) {
      if (this.combo) this.comboUntilMs = this.gameTimeMs + COMBO_WINDOW_MS;
      if (++this.mashedCatches === 4) {
        this.addFloatingText(CANVAS_WIDTH / 2, 190, '着地してひと呼吸でコンボ！', '#6d3fc0', 1.05);
        this.floatingTexts[this.floatingTexts.length - 1].maxLife = 110;
      }
    }
    this.basketBounce = 3.8;

    if (!isFever && active) {
      let meterGain = item.type === 'HEART' ? 2 : 1;
      const feverLv = this.getUpgradeLevel('FEVER_MASTER');
      if (feverLv > 0) {
        this.feverBonusAccum += feverLv * 0.35;
        if (this.feverBonusAccum >= 1) {
          const extra = Math.floor(this.feverBonusAccum);
          meterGain += extra;
          this.feverBonusAccum -= extra;
        }
      }
      this.feverMeter = Math.min(FEVER_THRESHOLD, this.feverMeter + meterGain);
      if (this.feverMeter >= FEVER_THRESHOLD) {
        this.triggerFever();
      }
    }

    this.particles.push({
      x: fxX, y: this.py - 13, vx: 0, vy: 0, size: item.type === 'PETAL' ? 16 : 28, rotation: 0, vRot: 0,
      alpha: 0.9, decay: 0.05, color: isFever ? '#ffe27a' : item.type === 'PETAL' ? '#ffd3e2' : '#ffffff', shape: 'ring',
    });

    const base = item.type === 'HEART' ? 5 : item.type === 'PETAL' ? 1 : 2;
    const mult = comboMultiplier(this.combo) * (isFever ? 2 : 1);
    // Carry half-points between catches so the displayed score stays integral.
    const total = (base + airBonus) * mult + this.scoreFraction;
    const pts = Math.floor(total);
    this.scoreFraction = total - pts;
    this.score += pts;
    const label = airBonus ? `空中${this.airCatches}連 +${pts}` : `+${pts}`;
    if (item.type !== 'PETAL') this.callbacks.onFeedback?.('item');
    if (item.type === 'PETAL') {
      this.petalsCollected += 1;
      audioManager.playCollect(Math.max(1, this.combo));
      this.emitBurst(item.x, item.y, isFever || item.isFeverBonus ? '#fde047' : '#ffb7c5', isFever ? 9 : 6, 'petal');
      this.addFloatingText(
        fxX,
        fxY,
        label,
        isFever ? '#d97706' : '#db2777',
        isFever ? 1.08 : 0.92
      );
    } else if (item.type === 'HEART') {
      this.petalsCollected += 3;
      this.mood = 'HAPPY';
      this.moodUntil = this.gameTimeMs + 700;
      audioManager.playHeart();
      this.emitBurst(item.x, item.y, '#f43f5e', 14, 'sparkle');
      this.addFloatingText(fxX, fxY, `${label}!`, '#e11d48', 1.25);
    } else if (item.type === 'MAGNET') {
      this.magnetUntilMs = this.gameTimeMs + MAGNET_DURATION_MS;
      this.mood = 'HAPPY';
      this.moodUntil = this.gameTimeMs + 800;
      audioManager.playPowerup();
      this.emitBurst(item.x, item.y, '#a855f7', 14, 'sparkle');
      this.addFloatingText(fxX, fxY, `吸引 ${label}`, '#9333ea', 1.15);
    } else if (item.type === 'CLOCK') {
      this.mood = 'HAPPY';
      this.moodUntil = this.gameTimeMs + 800;
      audioManager.playPowerup();
      this.emitBurst(item.x, item.y, '#0ea5e9', 14, 'sparkle');
      // Clocks only spawn in timed modes.
      const seconds = Math.min(5, MAX_EXTRA_SECONDS - this.extraSeconds);
      this.extraSeconds += seconds;
      this.timeLeftSec += seconds;
      this.addFloatingText(fxX, fxY, seconds ? `+${seconds}秒! ${label}` : label, '#0284c7', 1.2);
    } else if (item.type === 'SPEED') {
      this.speedUntilMs = this.gameTimeMs + SPEED_DURATION_MS;
      this.mood = 'HAPPY';
      this.moodUntil = this.gameTimeMs + 800;
      audioManager.playPowerup();
      this.emitBurst(item.x, item.y, '#10b981', 14, 'sparkle');
      this.addFloatingText(fxX, fxY, `加速 ${label}`, '#059669', 1.15);
    }

    if (this.mode === 'ENDLESS' && active) {
      this.waveProgress += 1;
      this.checkWaveClear();
    }
  }

  private checkWaveClear() {
    if (this.mode !== 'ENDLESS' || !this.running || this.paused) return;
    if (this.waveProgress < this.waveGoal) return;

    const clearedWave = this.wave;
    const bonus = (this.waveEvent === 'HAIL_TRIAL' ? 40 : 25) + clearedWave * 10;
    this.score += bonus;
    // Clearing a wave mends one heart, so a good run can recover from early hits.
    this.lives = Math.min(this.maxLives, this.lives + 1);

    // Automatically grant a random Sakura Blessing without pausing gameplay
    const [granted] = this.buildUpgradeChoices();
    this.grantEndlessUpgrade(granted.id);
    this.configureWave(clearedWave + 1);

    // Convert on-screen hail during Golden Shower so the reward wave starts instantaneously
    if (this.waveEvent === 'GOLDEN_SHOWER') {
      for (const item of this.items) {
        if (item.type === 'HAIL') {
          item.type = 'PETAL';
          item.isFeverBonus = true;
          item.vy = 1.6 + Math.random() * 1.1;
        }
      }
    }

    this.mood = 'HAPPY';
    this.moodUntil = this.gameTimeMs + 1200;
    audioManager.playUnlock();
    this.emitBurst(this.px + this.pw / 2, this.py - 10, '#fde047', 20, 'petal');
    this.pushHud(true);

    this.callbacks.onWaveClear?.({
      wave: clearedWave,
      nextWave: this.wave,
      nextEventLabel: WAVE_EVENT_LABELS[this.waveEvent],
      bonus,
      granted,
    });
  }

  private triggerFever() {
    this.feverUntilMs = this.gameTimeMs + this.getFeverDurationMs();
    this.mood = 'HAPPY';
    this.moodUntil = this.feverUntilMs;
    audioManager.playFeverStart();
    this.callbacks.onFeedback?.('fever');
    audioManager.setFeverMode(true);
    this.wasFever = true;
    this.emitBurst(this.px + this.pw / 2, this.py - 12, '#fde047', 20, 'petal');
    for (const x of [60, CANVAS_WIDTH - 60]) {
      this.emitBurst(x, 140, '#f9a8d4', 18, 'petal');
    }
    this.addFloatingText(CANVAS_WIDTH / 2, 145, '桜吹雪フィーバー！ x2', '#d97706', 1.35);
  }

  private finishGame() {
    this.running = false;
    audioManager.stopBGM();
    audioManager.setFeverMode(false);
    audioManager.playGameOver();
    this.pushHud(true);
    this.callbacks.onGameOver({
      score: this.score,
      petalsCollected: this.petalsCollected,
      maxCombo: this.maxCombo,
      durationSec: Math.round(this.gameTimeMs / 1000),
      waveReached: this.wave,
    });
  }

  private getDayCycleProgress(): number {
    if (!this.running && this.gameTimeMs === 0) {
      return 0.05;
    }
    if (this.mode === 'ENDLESS') {
      const cycle = (this.gameTimeMs / 75000) % 1;
      if (cycle < 0.78) {
        return cycle / 0.78;
      }
      return 1 - (cycle - 0.78) / 0.22;
    }
    return this.dayProgress;
  }

  private pushHud(force: boolean) {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 75) return;
    this.lastHudPush = now;

    const progress = this.getDayCycleProgress();
    const phaseName: HudSnapshot['phaseName'] =
      progress < 0.36 ? '朝' : progress < 0.68 ? '夕暮れ' : '夜桜';

    const isFever = this.isFeverActive();
    const feverDuration = this.getFeverDurationMs();
    this.callbacks.onHudUpdate({
      score: this.score,
      timeLeft: Math.ceil(this.timeLeftSec),
      elapsed: Math.floor(this.gameTimeMs / 1000),
      lives: this.lives,
      maxLives: this.maxLives,
      combo: this.combo,
      comboRemaining: this.combo ? (this.comboUntilMs - this.gameTimeMs) / COMBO_WINDOW_MS : 0,
      maxCombo: this.maxCombo,
      feverCharge: isFever
        ? Math.max(0, (this.feverUntilMs - this.gameTimeMs) / feverDuration)
        : this.feverMeter / FEVER_THRESHOLD,
      isFever,
      feverRemaining: isFever ? Math.ceil((this.feverUntilMs - this.gameTimeMs) / 1000) : 0,
      magnetRemaining: this.isMagnetActive() ? Math.ceil((this.magnetUntilMs - this.gameTimeMs) / 1000) : 0,
      speedRemaining: this.isSpeedActive() ? Math.ceil((this.speedUntilMs - this.gameTimeMs) / 1000) : 0,
      dashRemainingMs: Math.max(0, this.dashCooldownEnd - this.gameTimeMs),
      windStrength: this.windCurrent,
      phaseName,
      wave: this.wave,
      waveProgress: Math.min(this.waveProgress, this.waveGoal),
      waveGoal: this.waveGoal,
      waveEvent: this.waveEvent,
      waveEventLabel: WAVE_EVENT_LABELS[this.waveEvent],
      hasShield: this.hasShield,
      upgradeCount: this.upgradeCount,
    });
  }

  // --- Rendering helpers ---
  private drawCoverImage(ctx: CanvasRenderingContext2D, img: HTMLImageElement, alpha: number, shift: number) {
    if (alpha <= 0.005) return;
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    if (!iw || !ih) return;

    const targetW = CANVAS_WIDTH + 28;
    const targetH = CANVAS_HEIGHT + 16;
    const scale = Math.max(targetW / iw, targetH / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = (CANVAS_WIDTH - dw) / 2 + shift;
    const dy = (CANVAS_HEIGHT - dh) / 2;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.restore();
  }

  private renderBackdrop(ctx: CanvasRenderingContext2D, progress: number) {
    // Compute smooth blend weights across Morning -> Sunset -> Night
    let sunsetWeight = 0;
    let nightWeight = 0;

    if (progress < 0.28) {
      sunsetWeight = 0;
      nightWeight = 0;
    } else if (progress < 0.5) {
      sunsetWeight = (progress - 0.28) / 0.22;
    } else if (progress < 0.62) {
      sunsetWeight = 1;
    } else if (progress < 0.82) {
      sunsetWeight = 1;
      nightWeight = (progress - 0.62) / 0.2;
    } else {
      sunsetWeight = 1;
      nightWeight = 1;
    }

    // Fallback painted sky gradient (visible instantaneously before images finish decoding)
    const fallbackTop = nightWeight > 0.5
      ? lerpHex('#fb923c', '#17153b', nightWeight)
      : lerpHex('#bae6fd', '#fb923c', sunsetWeight);
    const fallbackBottom = nightWeight > 0.5
      ? lerpHex('#fef3c7', '#312e81', nightWeight)
      : lerpHex('#fdf2f8', '#fef3c7', sunsetWeight);
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    grad.addColorStop(0, fallbackTop);
    grad.addColorStop(1, fallbackBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(-10, -10, CANVAS_WIDTH + 20, CANVAS_HEIGHT + 20);

    // The far scenery drifts a few pixels against the robot for depth.
    const shift = (0.5 - (this.px + this.pw / 2) / CANVAS_WIDTH) * 10;

    // Draw crossfaded painterly illustrations!
    if (this.bgMorning.loaded && sunsetWeight < 0.995 && nightWeight < 0.995) {
      this.drawCoverImage(ctx, this.bgMorning.img, 1, shift);
    }
    if (this.bgSunset.loaded && sunsetWeight > 0.005 && nightWeight < 0.995) {
      this.drawCoverImage(ctx, this.bgSunset.img, sunsetWeight, shift);
    }
    if (this.bgNight.loaded && nightWeight > 0.005) {
      this.drawCoverImage(ctx, this.bgNight.img, nightWeight, shift);
    }

    // Subtle atmospheric readability veil so falling petals pop crisply over detailed scenery
    ctx.save();
    if (nightWeight > 0.45) {
      ctx.fillStyle = `rgba(15, 18, 46, ${0.12 * nightWeight})`;
    } else if (sunsetWeight > 0.35) {
      ctx.fillStyle = `rgba(255, 244, 230, ${0.09 * sunsetWeight})`;
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    }
    ctx.fillRect(-10, -10, CANVAS_WIDTH + 20, CANVAS_HEIGHT + 20);
    ctx.restore();

    // Soft foreground stone/blossom path ledge grounding the robot cleanly
    const floorTop = CANVAS_HEIGHT - GROUND_HEIGHT;
    const ledgeGrad = ctx.createLinearGradient(0, floorTop - 8, 0, CANVAS_HEIGHT);
    if (nightWeight > 0.5) {
      ledgeGrad.addColorStop(0, 'rgba(30, 27, 75, 0)');
      ledgeGrad.addColorStop(0.28, 'rgba(30, 27, 75, 0.58)');
      ledgeGrad.addColorStop(1, 'rgba(15, 13, 42, 0.85)');
    } else if (sunsetWeight > 0.45) {
      ledgeGrad.addColorStop(0, 'rgba(120, 68, 42, 0)');
      ledgeGrad.addColorStop(0.28, 'rgba(254, 235, 200, 0.45)');
      ledgeGrad.addColorStop(1, 'rgba(180, 115, 76, 0.58)');
    } else {
      ledgeGrad.addColorStop(0, 'rgba(252, 231, 243, 0)');
      ledgeGrad.addColorStop(0.28, 'rgba(253, 242, 248, 0.48)');
      ledgeGrad.addColorStop(1, 'rgba(232, 206, 214, 0.65)');
    }
    ctx.fillStyle = ledgeGrad;
    ctx.fillRect(-10, floorTop - 8, CANVAS_WIDTH + 20, GROUND_HEIGHT + 18);

    // Subtle sunlit ground horizon rim
    ctx.fillStyle =
      nightWeight > 0.5
        ? 'rgba(249, 168, 212, 0.12)'
        : 'rgba(255, 255, 255, 0.18)';
    ctx.fillRect(0, floorTop, CANVAS_WIDTH, 1.5);

    // Scattered delicate fallen petals along the bottom path
    ctx.save();
    ctx.globalAlpha = nightWeight > 0.5 ? 0.55 : 0.7;
    for (const gp of this.groundPetals) {
      ctx.save();
      ctx.translate(gp.x, gp.y);
      ctx.rotate(gp.rot);
      ctx.fillStyle = gp.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, gp.r, gp.r * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    return { nightWeight, sunsetWeight };
  }

  private render(ctx: CanvasRenderingContext2D) {
    ctx.save();

    if (this.shakeTime > 0) {
      const mag = (this.shakeTime / 260) * this.shakePower;
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    const progress = this.getDayCycleProgress();
    const { nightWeight } = this.renderBackdrop(ctx, progress);
    const isNight = nightWeight > 0.45;
    const isFever = this.isFeverActive();

    // Soft out-of-focus background ambient petals for depth
    ctx.save();
    for (const bp of this.bokehPetals) {
      ctx.save();
      ctx.globalAlpha = bp.alpha * (isNight ? 0.7 : 0.9);
      ctx.translate(bp.x, bp.y);
      ctx.rotate(bp.rot);
      ctx.fillStyle = isFever ? '#fef08a' : '#ffe4e6';
      ctx.beginPath();
      ctx.ellipse(0, 0, bp.size, bp.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Night Fireflies floating over the park
    if (nightWeight > 0.25) {
      ctx.save();
      for (const f of this.fireflies) {
        const pulse = 0.35 + 0.65 * Math.sin(f.phase * 1.4);
        ctx.globalAlpha = nightWeight * pulse;
        ctx.fillStyle = '#fef08a';
        ctx.shadowBlur = 12;
        ctx.shadowColor = '#facc15';
        ctx.beginPath();
        ctx.arc(f.x, f.y, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Wind Ribbons
    if (this.windRibbons.length > 0) {
      ctx.save();
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      for (const w of this.windRibbons) {
        ctx.strokeStyle = isNight
          ? `rgba(251, 207, 232, ${w.alpha})`
          : `rgba(255, 255, 255, ${Math.min(0.85, w.alpha + 0.3)})`;
        ctx.beginPath();
        ctx.moveTo(w.x, w.y);
        ctx.quadraticCurveTo(w.x + w.length * 0.5, w.y - 7, w.x + w.length, w.y + 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Fever or Golden Shower radiant frame vignette
    const isGoldenShower = this.mode === 'ENDLESS' && this.waveEvent === 'GOLDEN_SHOWER';
    if (isFever || isGoldenShower) {
      ctx.save();
      // Slow sun rays stay behind the play; low alpha keeps hail readable.
      ctx.save();
      ctx.translate(CANVAS_WIDTH / 2, CANVAS_HEIGHT * 0.42);
      ctx.rotate(this.ambientTime * 0.00012);
      ctx.fillStyle = isNight ? 'rgba(255, 214, 120, 0.09)' : 'rgba(255, 246, 190, 0.24)';
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a - 0.11) * 460, Math.sin(a - 0.11) * 460);
        ctx.lineTo(Math.cos(a + 0.11) * 460, Math.sin(a + 0.11) * 460);
      }
      ctx.fill();
      ctx.restore();
      // A blizzard of pale petals, clearly smaller than the ones to catch
      ctx.fillStyle = isNight ? 'rgba(255, 205, 225, 0.4)' : 'rgba(255, 240, 246, 0.7)';
      for (let i = 0; i < 26; i++) {
        const speed = 0.07 + (i % 5) * 0.018;
        const x = (i * 97 + this.ambientTime * speed) % (CANVAS_WIDTH + 30) - 15;
        const y = (i * 61 + this.ambientTime * speed * 0.8) % (CANVAS_HEIGHT - 40);
        ctx.beginPath();
        ctx.ellipse(x, y, 3.2, 1.6, i + this.ambientTime * 0.003, 0, Math.PI * 2);
        ctx.fill();
      }
      const pulse = 0.2 + 0.1 * Math.sin(this.ambientTime * 0.012);
      const borderGrad = ctx.createRadialGradient(
        CANVAS_WIDTH / 2,
        CANVAS_HEIGHT / 2,
        CANVAS_WIDTH * 0.3,
        CANVAS_WIDTH / 2,
        CANVAS_HEIGHT / 2,
        CANVAS_HEIGHT * 0.62
      );
      borderGrad.addColorStop(0, 'rgba(253, 224, 71, 0)');
      borderGrad.addColorStop(
        1,
        isGoldenShower && !isFever
          ? `rgba(250, 204, 21, ${pulse})`
          : `rgba(244, 114, 182, ${pulse + 0.04})`
      );
      ctx.fillStyle = borderGrad;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      ctx.restore();
    }

    // Dash / Speed Afterimages
    for (const img of this.afterimages) {
      ctx.save();
      ctx.globalAlpha = img.alpha;
      ctx.fillStyle = img.color;
      ctx.beginPath();
      ctx.roundRect(img.x - 3, img.y + 8, this.pw + 6, this.ph - 16, 11);
      ctx.fill();
      ctx.restore();
    }

    // Player & Falling Items
    if (this.running || this.paused || this.standby) {
      this.drawPlayer(ctx, isNight, isFever);

      if (this.running || this.paused) {
        const activeCount = this.getActiveItemCount();
        for (let i = 0; i < activeCount; i++) {
          this.drawItem(ctx, this.items[i], isNight);
        }
      }
    }

    this.drawForeground(ctx, isNight);

    // Burst Particles
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      if (p.shape === 'petal') {
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'shard') {
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size * 0.6, 0);
        ctx.lineTo(0, p.size);
        ctx.lineTo(-p.size * 0.6, 0);
        ctx.closePath();
        ctx.fill();
      } else if (p.shape === 'ring') {
        // Ripple over the basket: widens as it fades
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.4 * p.alpha;
        ctx.beginPath();
        ctx.ellipse(0, 0, 24 + p.size * (1 - p.alpha), 5 + p.size * 0.4 * (1 - p.alpha), 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.shape === 'puff') {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const s = p.size;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.3, -s * 0.3);
        ctx.lineTo(s, 0);
        ctx.lineTo(s * 0.3, s * 0.3);
        ctx.lineTo(0, s);
        ctx.lineTo(-s * 0.3, s * 0.3);
        ctx.lineTo(-s, 0);
        ctx.lineTo(-s * 0.3, -s * 0.3);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Floating Score / Event Texts
    for (const ft of this.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = ft.alpha;
      ctx.font = `700 ${Math.round(14 * ft.scale)}px "JetBrains Mono", "Zen Maru Gothic", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = isNight ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.96)';
      const edge = ctx.measureText(ft.text).width / 2 + 5;
      const x = Math.max(edge, Math.min(CANVAS_WIDTH - edge, ft.x));
      ctx.strokeText(ft.text, x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, x, ft.y);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, isNight: boolean, isFever: boolean) {
    const isInvuln = this.gameTimeMs < this.invulnUntil;
    ctx.save();
    if (isInvuln && Math.floor(this.gameTimeMs / 75) % 2 === 0) {
      ctx.globalAlpha = 0.52;
    }

    const c = this.skin.colors;
    const cx = this.px + this.pw / 2;
    const bottomY = this.py + this.ph;
    const bob = this.isGrounded ? Math.abs(Math.sin(this.walkCycle)) * 2.5 : 0;
    const tilt = this.vx * 0.018;

    // Soft grounded shadow
    const distFromGround = Math.max(0, CANVAS_HEIGHT - GROUND_HEIGHT - bottomY);
    const shadowScale = Math.max(0.38, 1 - distFromGround / 180);
    ctx.fillStyle = isNight ? 'rgba(0, 0, 0, 0.48)' : 'rgba(65, 38, 52, 0.24)';
    ctx.beginPath();
    ctx.ellipse(cx, CANVAS_HEIGHT - GROUND_HEIGHT + 3, 21 * shadowScale, 5.2 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Magnet Aura Ring (full Magnet item or subtle passive Soft Magnet skill)
    const softMagnetLv = this.getUpgradeLevel('SOFT_MAGNET');
    if (this.isMagnetActive() || softMagnetLv > 0) {
      ctx.save();
      ctx.translate(cx, this.py + this.ph * 0.35);
      ctx.rotate(this.ambientTime * (this.isMagnetActive() ? 0.004 : 0.002));
      ctx.strokeStyle = this.isMagnetActive()
        ? 'rgba(168, 85, 247, 0.65)'
        : 'rgba(192, 132, 252, 0.35)';
      ctx.lineWidth = this.isMagnetActive() ? 2.2 : 1.5;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, this.isMagnetActive() ? 46 : 36 + softMagnetLv * 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Endless Petal Shield Dome
    if (this.hasShield) {
      ctx.save();
      const pulse = 0.55 + 0.25 * Math.sin(this.ambientTime * 0.008);
      ctx.strokeStyle = `rgba(244, 114, 182, ${pulse})`;
      ctx.fillStyle = 'rgba(251, 207, 232, 0.14)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, this.py + this.ph * 0.32, 40, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Skin or Fever Aura
    if (isFever || c.aura) {
      ctx.save();
      const auraGrad = ctx.createRadialGradient(cx, this.py + this.ph * 0.42, 10, cx, this.py + this.ph * 0.42, 46);
      auraGrad.addColorStop(0, isFever ? 'rgba(253, 224, 71, 0.48)' : c.aura!);
      auraGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(cx, this.py + this.ph * 0.42, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Transform anchor at feet
    ctx.translate(cx, bottomY - bob);
    ctx.rotate(tilt);
    ctx.scale(this.direction * this.squashX, this.squashY);
    drawRobot(ctx, {
      skin: this.skin,
      accessory: this.accessory,
      night: isNight,
      fever: isFever,
      mood: this.mood,
      time: this.ambientTime,
      walk: this.walkCycle,
      moving: Math.abs(this.vx) > 0.4,
      airborne: !this.isGrounded,
      vy: this.vy,
      idleMs: this.ambientTime - this.lastActiveAmbient,
      fill: Math.sqrt(this.petalsCollected / 250),
      basketBounce: this.basketBounce,
      basketWidth: this.getBasketWidthBonus(),
    });
    ctx.restore();
  }

  /** Blossom sprigs in the lower corners, kept below the catch area. */
  private drawForeground(ctx: CanvasRenderingContext2D, isNight: boolean) {
    const sway = Math.sin(this.ambientTime * 0.0011) * 1.6 + this.windCurrent * 3;
    const shift = ((this.px + this.pw / 2) / CANVAS_WIDTH - 0.5) * 8;
    ctx.save();
    if (isNight) ctx.globalAlpha = 0.72;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side < 0 ? -2 - shift : CANVAS_WIDTH + 2 - shift, CANVAS_HEIGHT + 2);
      ctx.scale(-side, 1);
      ctx.fillStyle = '#75a957';
      for (const [x, y, a] of [[16, -12, -0.5], [44, -6, -0.2], [30, -19, -0.9]]) {
        ctx.beginPath();
        ctx.ellipse(x + sway * 0.5, y, 9, 3.6, a, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const [x, y, s] of [[6, -22, 12], [25, -9, 11], [46, -5, 8]]) {
        drawBlossom(ctx, x + sway, y, s);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  private drawItem(ctx: CanvasRenderingContext2D, item: FallingItem, isNight: boolean) {
    ctx.save();
    ctx.translate(item.x, item.y);

    if (item.type === 'PETAL') {
      // Petals rock and roll over as they fall; the floor on the scale keeps them legible edge-on.
      ctx.rotate(item.rotation + Math.sin(item.flutterPhase * 0.7) * 0.5);
      const turn = Math.cos(item.flutterPhase);
      const back = turn < 0;
      ctx.scale(1, 0.5 + 0.5 * Math.abs(turn));
      const s = item.size + 1;
      const petal = ctx.createLinearGradient(0, -s, 0, s);
      petal.addColorStop(0, item.isFeverBonus ? '#fffdc1' : back ? '#fff6fa' : '#ffe7f1');
      petal.addColorStop(0.55, item.isFeverBonus ? '#ffd13c' : back ? '#ffaccb' : '#ff7eb2');
      petal.addColorStop(1, item.isFeverBonus ? '#ff8f19' : back ? '#f0568f' : '#ea2e73');
      ctx.fillStyle = petal;
      ctx.beginPath();
      ctx.moveTo(-s * 0.12, -s * 0.48);
      ctx.lineTo(-s * 0.38, -s * 0.82);
      ctx.bezierCurveTo(-s, -s * 0.25, -s * 0.46, s * 0.65, s * 0.3, s);
      ctx.bezierCurveTo(s * 0.65, s * 0.3, s * 0.78, -s * 0.82, s * 0.18, -s * 0.94);
      ctx.closePath();
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#fffafa';
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.fill();
      ctx.strokeStyle = item.isFeverBonus ? '#c86a08' : '#c43270';
      ctx.lineWidth = 1.15;
      ctx.stroke();
      ctx.fillStyle = '#fff9f4';
      ctx.beginPath();
      ctx.ellipse(-s * 0.34, -s * 0.23, 1.1, s * 0.24, 0.18, 0, Math.PI * 2);
      ctx.fill();
      if (item.isFeverBonus) {
        const gleam = 3 + Math.sin(this.ambientTime * 0.009 + item.swayPhase);
        ctx.translate(s * 0.75, -s * 0.58);
        ctx.fillStyle = '#fffad1';
        ctx.beginPath();
        ctx.moveTo(0, -gleam);
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI / 2);
          ctx.quadraticCurveTo(0, 0, 0, -gleam);
        }
        ctx.fill();
      }
    } else if (item.type === 'HEART') {
      ctx.rotate(Math.sin(item.swayPhase + item.y * 0.04) * 0.18);
      const pulse = 1 + 0.06 * Math.sin(this.ambientTime * 0.01 + item.swayPhase);
      ctx.scale(pulse, pulse);

      // A gold-edged charm keeps the rare heart distinct from a drifting petal.
      const r = item.size + 2.5;
      ctx.shadowBlur = isNight ? 13 : 6;
      ctx.shadowColor = '#e85176';
      ctx.fillStyle = '#fff5dc';
      ctx.strokeStyle = '#e99023';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.scale(r, r);
      const heart = ctx.createLinearGradient(0, -0.6, 0, 0.68);
      heart.addColorStop(0, '#ff7589');
      heart.addColorStop(0.45, '#ff214e');
      heart.addColorStop(1, '#c41142');
      ctx.fillStyle = heart;
      ctx.beginPath();
      ctx.moveTo(0, -0.32);
      ctx.bezierCurveTo(-0.55, -1.04, -1.32, -0.12, 0, 0.72);
      ctx.bezierCurveTo(1.32, -0.12, 0.55, -1.04, 0, -0.32);
      ctx.fill();
      ctx.fillStyle = '#fffc';
      ctx.beginPath();
      ctx.ellipse(-0.39, -0.31, 0.14, 0.09, -0.56, 0, 2 * Math.PI);
      ctx.fill();
    } else if (item.type === 'HAIL') {
      const s = item.size * 1.15;

      // Crisp falling ice-wind trail above hail for instant hazard recognition
      const trailGrad = ctx.createLinearGradient(0, -s * 2.4, 0, -s * 0.5);
      trailGrad.addColorStop(0, 'rgba(226, 232, 240, 0)');
      trailGrad.addColorStop(1, 'rgba(84, 80, 190, 0.85)');
      ctx.strokeStyle = trailGrad;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -s * 2.4);
      ctx.lineTo(0, -s * 0.6);
      ctx.stroke();

      // Faceted ice crystal diamond
      const iceGrad = ctx.createLinearGradient(-s, -s, s, s);
      iceGrad.addColorStop(0, '#f0f9ff');
      iceGrad.addColorStop(0.48, '#56baf8');
      iceGrad.addColorStop(0.52, '#6259c8');
      iceGrad.addColorStop(1, '#334155');

      ctx.shadowBlur = 8;
      ctx.shadowColor = 'rgba(14, 165, 233, 0.45)';
      ctx.fillStyle = iceGrad;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.lineTo(s * 0.78, 0);
      ctx.lineTo(0, s);
      ctx.lineTo(-s * 0.78, 0);
      ctx.closePath();
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#ffffff';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = '#29255d';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Inner crystal specular facet
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.7);
      ctx.lineTo(-s * 0.35, -s * 0.05);
      ctx.lineTo(0, -s * 0.15);
      ctx.closePath();
      ctx.fill();
    } else if (item.type === 'MAGNET' || item.type === 'CLOCK' || item.type === 'SPEED') {
      const palette =
        item.type === 'MAGNET'
          ? { glow: '#a855f7', bg: '#faf5ff', ring: '#9333ea', accent: '#7e22ce' }
          : item.type === 'CLOCK'
            ? { glow: '#0ea5e9', bg: '#f0f9ff', ring: '#0284c7', accent: '#0369a1' }
            : { glow: '#10b981', bg: '#ecfdf5', ring: '#059669', accent: '#047857' };

      const pulse = 1 + 0.07 * Math.sin(this.ambientTime * 0.009 + item.swayPhase);
      ctx.scale(pulse, pulse);

      // Radiant charm halo
      const halo = ctx.createRadialGradient(0, 0, 5, 0, 0, 17);
      halo.addColorStop(0, `${palette.glow}66`);
      halo.addColorStop(1, `${palette.glow}00`);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();

      // Glass orb shell
      ctx.fillStyle = palette.bg;
      ctx.strokeStyle = palette.ring;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Top glass shine arc
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.ellipse(-3.5, -5.5, 3.8, 1.8, -0.5, 0, Math.PI * 2);
      ctx.fill();

      // Crisp inner icon
      if (item.type === 'MAGNET') {
        ctx.strokeStyle = palette.accent;
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, 4.8, Math.PI, 0, false);
        ctx.moveTo(-4.8, 0);
        ctx.lineTo(-4.8, 4.8);
        ctx.moveTo(4.8, 0);
        ctx.lineTo(4.8, 4.8);
        ctx.stroke();
      } else if (item.type === 'CLOCK') {
        ctx.strokeStyle = palette.accent;
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -5.2);
        ctx.moveTo(0, 0);
        ctx.lineTo(4.5, 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = palette.accent;
        ctx.beginPath();
        ctx.moveTo(2, -6.5);
        ctx.lineTo(-4.5, 1);
        ctx.lineTo(0.5, 1);
        ctx.lineTo(-1.5, 6.5);
        ctx.lineTo(4.5, -1);
        ctx.lineTo(-0.5, -1);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.restore();
  }
}
