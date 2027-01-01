// Web Audio API synthesized audio manager with adaptive Sakura Fever BGM and combo chimes

const PENTATONIC_SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

export class AudioManager {
  private ctx: AudioContext | null = null;
  private isMuted: boolean = false;
  private bgmTimer: number | null = null;
  private isFeverMode: boolean = false;
  private isPaused: boolean = false;
  private bgmStep: number = 0;

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted: boolean) {
    this.isMuted = muted;
    if (muted) {
      this.stopBGM();
    }
  }

  setFeverMode(fever: boolean) {
    if (this.isFeverMode === fever) return;
    this.isFeverMode = fever;
    if (this.bgmTimer !== null && !this.isMuted && !this.isPaused) {
      this.stopBGM();
      this.startBGM();
    }
  }

  pauseBGM() {
    this.isPaused = true;
    this.stopBGM();
  }

  resumeBGM() {
    this.isPaused = false;
    if (!this.isMuted) {
      this.startBGM();
    }
  }

  private playTone(
    freq: number,
    type: OscillatorType = 'sine',
    duration: number = 0.14,
    volume: number = 0.08,
    endFreq?: number
  ) {
    if (!this.ctx || this.isMuted) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration);
  }

  playCollect(combo: number = 1) {
    const idx = Math.min(PENTATONIC_SCALE.length - 1, Math.floor((combo - 1) / 2));
    const baseFreq = PENTATONIC_SCALE[idx];
    this.playTone(baseFreq, 'triangle', 0.16, 0.09, baseFreq * 1.03);
  }

  playHeart() {
    [659.25, 880, 1174.66].forEach((f, i) => {
      window.setTimeout(() => this.playTone(f, 'triangle', 0.22, 0.09), i * 45);
    });
  }

  playPowerup() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      window.setTimeout(() => this.playTone(f, 'sine', 0.24, 0.09), i * 50);
    });
  }

  playFeverStart() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    notes.forEach((f, i) => {
      window.setTimeout(() => this.playTone(f, 'triangle', 0.35, 0.1), i * 65);
    });
  }

  playHit() {
    this.playTone(170, 'sawtooth', 0.26, 0.13, 80);
  }

  playJump(isDouble: boolean = false) {
    if (isDouble) {
      this.playTone(440, 'sine', 0.13, 0.07, 880);
    } else {
      this.playTone(290, 'sine', 0.11, 0.06, 560);
    }
  }

  playDash() {
    this.playTone(520, 'triangle', 0.14, 0.07, 220);
  }

  playShieldBlock() {
    this.playTone(660, 'sine', 0.15, 0.09, 990);
    window.setTimeout(() => this.playTone(880, 'triangle', 0.18, 0.06, 440), 50);
  }

  playHailSmash() {
    this.playTone(740, 'triangle', 0.12, 0.1, 1180);
    window.setTimeout(() => this.playTone(1046.5, 'sine', 0.16, 0.08), 45);
  }

  playUnlock() {
    [587.33, 739.99, 880, 1174.66].forEach((f, i) => {
      window.setTimeout(() => this.playTone(f, 'triangle', 0.3, 0.09), i * 80);
    });
  }

  playCountdownTick(step: 3 | 2 | 1) {
    const freqs: Record<3 | 2 | 1, number> = { 3: 440, 2: 523.25, 1: 659.25 };
    this.playTone(freqs[step], 'sine', 0.16, 0.085);
  }

  playRankStamp() {
    this.playTone(392.0, 'triangle', 0.14, 0.09, 523.25);
    window.setTimeout(() => this.playTone(783.99, 'triangle', 0.24, 0.08), 65);
  }

  playStart() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      window.setTimeout(() => this.playTone(f, 'triangle', 0.28, 0.085), i * 55);
    });
  }

  playGameOver() {
    [523.25, 392.0, 329.63, 261.63].forEach((f, i) => {
      window.setTimeout(() => this.playTone(f, 'sine', 0.5, 0.09), i * 140);
    });
  }

  startBGM() {
    if (this.isMuted || this.bgmTimer !== null) return;
    this.init();
    this.isPaused = false;

    const calmPattern = [0, 2, 3, 2, 4, 3, 2, 1, 0, 3, 4, 5, 4, 3, 2, 1];
    const feverPattern = [2, 4, 5, 7, 5, 4, 3, 5, 4, 6, 7, 5, 6, 5, 4, 2];

    const intervalMs = this.isFeverMode ? 210 : 380;

    this.bgmTimer = window.setInterval(() => {
      if (this.isMuted || this.isPaused) return;
      const pattern = this.isFeverMode ? feverPattern : calmPattern;
      const noteIdx = pattern[this.bgmStep % pattern.length];
      const freq = PENTATONIC_SCALE[noteIdx];

      if (this.isFeverMode) {
        this.playTone(freq, 'triangle', 0.24, 0.032);
        if (this.bgmStep % 4 === 0) {
          this.playTone(freq / 2, 'sine', 0.3, 0.025);
        }
      } else {
        if (this.bgmStep % 2 === 0 || Math.random() > 0.25) {
          this.playTone(freq, 'sine', 0.7, 0.022);
        }
      }
      this.bgmStep++;
    }, intervalMs);
  }

  stopBGM() {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}

export const audioManager = new AudioManager();
