import React from 'react';
import { SkinDef } from '../game/types';

interface RobotPreviewProps {
  skin: SkinDef;
  size?: number;
  locked?: boolean;
}

export const RobotPreview: React.FC<RobotPreviewProps> = ({ skin, size = 56, locked = false }) => {
  const c = skin.colors;
  const uid = `robo-${skin.id}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 74"
      className={locked ? 'opacity-45 grayscale' : 'drop-shadow-xs'}
      aria-label={skin.name}
    >
      <defs>
        <linearGradient id={`${uid}-body`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={c.bodyDay} stopOpacity="1" />
          <stop offset="100%" stopColor={c.bodyNight} stopOpacity="0.95" />
        </linearGradient>
        <linearGradient id={`${uid}-basket`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={c.basketDay} />
          <stop offset="100%" stopColor={c.basketNight} />
        </linearGradient>
      </defs>

      {/* Optional Spirit Halo */}
      {skin.id === 'SPIRIT' && (
        <ellipse cx="32" cy="6.5" rx="13" ry="3" fill="none" stroke="#facc15" strokeWidth="2.2" />
      )}

      {/* Basket interior shadow */}
      <ellipse cx="32" cy="14" rx="22" ry="4" fill={c.basketLineNight} />

      {/* Petals nestled in basket */}
      <ellipse cx="23" cy="14" rx="4.5" ry="2.2" fill="#ffd1dc" transform="rotate(-18 23 14)" />
      <ellipse cx="32" cy="12.5" rx="4.8" ry="2.4" fill="#ffb7c5" transform="rotate(10 32 12.5)" />
      <ellipse cx="41" cy="14.5" rx="4.2" ry="2.2" fill="#f9a8d4" transform="rotate(22 41 14.5)" />

      {/* Basket Head */}
      <polygon
        points="16,34 48,34 54,14 10,14"
        fill={`url(#${uid}-basket)`}
        stroke="rgba(41,31,38,0.5)"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <line x1="13" y1="20" x2="51" y2="20" stroke={c.basketLineDay} strokeWidth="1.1" opacity="0.7" />
      <line x1="14.5" y1="26" x2="49.5" y2="26" stroke={c.basketLineDay} strokeWidth="1.1" opacity="0.7" />
      <line x1="16" y1="31" x2="48" y2="31" stroke={c.basketLineDay} strokeWidth="1.1" opacity="0.7" />

      {/* Golden woven rim highlight */}
      <path
        d="M10.5 14.5 Q32 18 53.5 14.5"
        fill="none"
        stroke="#fde68a"
        strokeWidth="2.2"
        strokeLinecap="round"
      />

      {/* Side blossom pin */}
      <circle cx="51" cy="19" r="3" fill="#fda4af" />
      <circle cx="51" cy="19" r="1.2" fill="#fef08a" />

      {/* Arms */}
      <rect x="8.5" y="42.5" width="6.5" height="12.5" rx="3.2" fill={c.armsDay} stroke="rgba(41,31,38,0.45)" strokeWidth="1.2" />
      <rect x="49" y="42.5" width="6.5" height="12.5" rx="3.2" fill={c.armsDay} stroke="rgba(41,31,38,0.45)" strokeWidth="1.2" />

      {/* Legs */}
      <rect x="19.5" y="62.5" width="8.5" height="6.5" rx="3.2" fill={c.armsDay} stroke="rgba(41,31,38,0.45)" strokeWidth="1.2" />
      <rect x="36" y="62.5" width="8.5" height="6.5" rx="3.2" fill={c.armsDay} stroke="rgba(41,31,38,0.45)" strokeWidth="1.2" />

      {/* Body */}
      <rect
        x="14"
        y="34.5"
        width="36"
        height="30"
        rx="8.5"
        fill={`url(#${uid}-body)`}
        stroke="rgba(41,31,38,0.5)"
        strokeWidth="1.4"
      />
      {/* Specular body highlight */}
      <rect x="16.5" y="37" width="3.5" height="22" rx="1.75" fill="#ffffff" opacity="0.28" />

      {/* Accent bar */}
      {c.accent && <rect x="19" y="57" width="26" height="3" rx="1.5" fill={c.accent} />}

      {/* Face visor screen */}
      <rect x="19" y="39" width="26" height="15" rx="5" fill={c.faceScreen} />
      <rect x="20.5" y="40" width="23" height="5" rx="2.5" fill="#ffffff" opacity="0.1" />

      {/* Cheeks */}
      <circle cx="22.5" cy="47.5" r="2.3" fill={c.cheek} opacity="0.7" />
      <circle cx="41.5" cy="47.5" r="2.3" fill={c.cheek} opacity="0.7" />

      {/* Smiling Eyes & Mouth */}
      <path d="M24 46.5 Q26.5 43.5 29 46.5" fill="none" stroke={c.eyesDay} strokeWidth="2.1" strokeLinecap="round" />
      <path d="M35 46.5 Q37.5 43.5 40 46.5" fill="none" stroke={c.eyesDay} strokeWidth="2.1" strokeLinecap="round" />
      <path d="M29.5 48.5 Q32 51 34.5 48.5" fill="none" stroke={c.eyesDay} strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
};
