import React from 'react';
import { Check, Medal } from 'lucide-react';
import { getPlayerTitle, modeSkill, PLAYER_TITLES, TITLE_MODES } from '../game/playerTitle';
import { GameMode, MODE_META } from '../game/types';

export function PlayerTitlePanel({ highScores }: { highScores: Record<GameMode, number> }) {
  const { skill, index, title, next, ratio } = getPlayerTitle(highScores);
  return (
    <section className="title-panel">
      <header>
        <Medal size={34} />
        <div><small>いまの称号</small><strong>{title.name}</strong></div>
      </header>
      <p>{title.message}</p>
      <div className="tree-bar">
        <div role="progressbar" aria-label="次の称号まで" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(ratio * 100)}>
          <i style={{ width: `${Math.max(3, ratio * 100)}%` }} />
        </div>
        <span>{next ? <>次は「{next.name}」 うでまえ あと<b>{next.at - skill}</b></> : 'すべての称号を極めました！'}</span>
      </div>
      <dl>
        {TITLE_MODES.map((mode) => (
          <div key={mode}><dt>{MODE_META[mode].label}</dt><dd>{modeSkill(mode, highScores[mode])}<small>/100</small></dd></div>
        ))}
      </dl>
      <p className="tree-note">3つのモードのベストスコアで、うでまえが上がります。</p>
      <details>
        <summary>称号の一覧</summary>
        <ol>
          {PLAYER_TITLES.map((t, i) => (
            <li key={t.at} data-state={i < index ? 'done' : i === index ? 'now' : 'later'}>
              <i>{i < index ? <Check size={11} strokeWidth={4} /> : i + 1}</i>{t.name}<small>うでまえ {t.at}</small>
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}
