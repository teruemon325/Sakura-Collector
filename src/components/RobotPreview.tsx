import React, { useEffect, useRef } from 'react';
import { drawRobot } from '../game/robot';
import type { AccessoryId } from '../game/garden';
import { SkinDef } from '../game/types';

interface RobotPreviewProps {
  skin: SkinDef;
  accessory?: AccessoryId | null;
  size?: number;
  locked?: boolean;
  /** Wave and blink instead of holding one pose. */
  animated?: boolean;
  happy?: boolean;
  fill?: number;
}

/** The same robot the game draws, so menus always match the playfield. */
export const RobotPreview: React.FC<RobotPreviewProps> = ({
  skin, accessory = null, size = 56, locked = false, animated = false, happy = true, fill = 0.7,
}) => {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = canvas.height = Math.round(size * dpr);
    const scale = (size * dpr) / 92;
    let frame = 0;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const moving = animated && !still;
    const draw = (time: number) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const hop = moving && happy ? Math.abs(Math.sin(time * 0.005)) * 3 : 0;
      ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, (90 - hop) * scale);
      drawRobot(ctx, { skin, accessory, time, fill, mood: happy ? 'HAPPY' : 'NORMAL', idleMs: time });
      if (moving) frame = requestAnimationFrame(draw);
    };
    if (moving) frame = requestAnimationFrame(draw);
    else draw(1000);
    return () => cancelAnimationFrame(frame);
  }, [skin, accessory, size, animated, happy, fill]);

  return (
    <canvas
      ref={ref}
      style={{ width: size, height: size }}
      className={locked ? 'opacity-45 grayscale' : ''}
      role="img"
      aria-label={skin.name}
    />
  );
};
