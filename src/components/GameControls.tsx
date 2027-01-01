import React, { useRef, useState } from 'react';
import { Zap } from 'lucide-react';
import { ControlMode } from '../game/types';
import { SakuraGameEngine } from '../game/engine';

interface GameControlsProps {
  mode: ControlMode;
  /** Paused: keep the space so the playfield does not jump. */
  disabled: boolean;
  engine: React.RefObject<SakuraGameEngine | null>;
  dashRemainingMs: number;
  slidePct: number;
  onSlide: (clientX: number, rect: DOMRect) => void;
  onSlideEnd: () => void;
}

export function GameControls({ mode, disabled, engine, dashRemainingMs, slidePct, onSlide, onSlideEnd }: GameControlsProps) {
  const [held, setHeld] = useState<'left' | 'right' | null>(null);
  const finger = useRef<number | null>(null);

  // Both arrows share one pad, so a thumb can roll from one to the other without lifting.
  const steer = (side: 'left' | 'right' | null) => {
    engine.current?.setKey('left-btn', side === 'left');
    engine.current?.setKey('right-btn', side === 'right');
    setHeld(side);
  };
  const steerTo = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    steer(event.clientX < rect.left + rect.width / 2 ? 'left' : 'right');
  };
  const letGo = (event: React.PointerEvent) => {
    if (finger.current !== event.pointerId) return;
    finger.current = null;
    steer(null);
  };

  return (
    <div className={`game-controls controls-${mode}`} data-disabled={disabled}>
      {mode === 'BUTTONS' ? (
        <div
          className="dpad"
          onPointerDown={(event) => {
            finger.current = event.pointerId;
            event.currentTarget.setPointerCapture(event.pointerId);
            steerTo(event);
          }}
          onPointerMove={(event) => {
            if (finger.current === event.pointerId) steerTo(event);
          }}
          onPointerUp={letGo}
          onPointerCancel={letGo}
          onLostPointerCapture={letGo}
        >
          <button type="button" aria-label="左へ移動" data-held={held === 'left'}><i className="arrow-left" /></button>
          <button type="button" aria-label="右へ移動" data-held={held === 'right'}><i className="arrow-right" /></button>
        </div>
      ) : (
        <div
          className="slide-pad"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            onSlide(event.clientX, event.currentTarget.getBoundingClientRect());
          }}
          onPointerMove={(event) => {
            if (event.buttons) onSlide(event.clientX, event.currentTarget.getBoundingClientRect());
          }}
          onPointerUp={onSlideEnd}
          onPointerCancel={onSlideEnd}
        >
          <span>← なぞって移動 →</span>
          <i style={{ left: `${slidePct}%` }} />
        </div>
      )}
      <div className="actions">
        <button type="button" aria-label="ダッシュ" className="dash" data-ready={dashRemainingMs === 0}
          onPointerDown={() => engine.current?.triggerDash()}>
          <Zap size={20} />
          <span>{dashRemainingMs > 0 ? `あと${(Math.ceil(dashRemainingMs / 100) / 10).toFixed(1)}秒` : 'ダッシュ'}</span>
        </button>
        <button type="button" aria-label="ジャンプ" className="jump"
          onPointerDown={() => engine.current?.triggerJump()}>
          <i className="arrow-up" />
          <span>ジャンプ</span>
        </button>
      </div>
      <p className="key-hint">← → 移動　Space ジャンプ　Shift ダッシュ　P 一時停止</p>
    </div>
  );
}
