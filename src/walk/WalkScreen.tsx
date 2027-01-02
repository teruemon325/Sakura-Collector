import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Lock, Pause, Volume2, VolumeX } from 'lucide-react';
import { audioManager } from '../game/audio';
import { robotSkin } from '../game/garden';
import type { SaveData } from '../game/types';
import { getVisitor } from '../game/visitors';
import { COURSES, bigTotal, petalTotal } from './courses';
import { finished, foundBigs, isOpen, partyGuests, type WalkResult } from './log';
import { WalkView } from './view';
import { type Course, newWalk, stepWalk, type Walk, type WalkEvent, type WalkInput, windAt, windWay } from './world';
import './walk.css';

const STEP_MS = 1000 / 60;
const KEYS: Record<string, keyof WalkInput> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Space: 'jump', ArrowUp: 'jump', KeyW: 'jump', ShiftLeft: 'dash', ShiftRight: 'dash', ArrowDown: 'dash', KeyS: 'dash',
};
const HINTS: Record<Course['id'], string> = {
  MORNING: 'お花見会場を めざそう！',
  DUSK: '小舟と 飛び石で 川をわたろう！',
  NIGHT: '石灯籠の 明かりを たどろう！',
};

const clock = (steps: number) => {
  const seconds = Math.floor(steps / 60);
  return seconds < 60 ? `${seconds}秒` : `${Math.floor(seconds / 60)}分${String(seconds % 60).padStart(2, '0')}秒`;
};

interface Props {
  save: SaveData;
  /** Hand over petals of a walk that ends early. */
  onKeep: (walk: Walk, petals: number) => void;
  onGoal: (walk: Walk, petals: number) => WalkResult;
  onMute: () => void;
  onTitle: () => void;
}

type Phase = 'choose' | 'walking' | 'paused' | 'arriving' | 'done';

export function WalkScreen({ save, onKeep, onGoal, onMute, onTitle }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pad = useRef<HTMLDivElement>(null);
  const way = useRef<HTMLElement>(null);
  const main = useRef<HTMLButtonElement>(null);
  const view = useRef<WalkView | null>(null);
  const walk = useRef<Walk>(newWalk(COURSES[0]));
  /** Petals of this walk that are already in the save. */
  const kept = useRef(0);
  const phase = useRef<Phase>('choose');
  const held = useRef(new Map<string | number, keyof WalkInput>());
  /** A tap shorter than one frame must still count. */
  const tapped = useRef(new Set<keyof WalkInput>());
  const [shown, setShown] = useState<Phase>('choose');
  const [hud, setHud] = useState({ petals: 0, bigs: 0, wind: '' });
  const [note, setNote] = useState('');
  const [result, setResult] = useState<WalkResult | null>(null);
  const latest = useRef({ save, onKeep, onGoal });
  latest.current = { save, onKeep, onGoal };

  const go = useCallback((next: Phase) => { phase.current = next; setShown(next); }, []);
  const letGo = () => { held.current.clear(); tapped.current.clear(); };
  const press = (who: string | number, what: keyof WalkInput) => { held.current.set(who, what); tapped.current.add(what); };

  /** Safe to call at any time: every petal is handed over once. */
  const keep = useCallback(() => {
    const petals = walk.current.petals - kept.current;
    if (walk.current.done || (!petals && !foundBigs(walk.current).length)) return;
    kept.current = walk.current.petals;
    latest.current.onKeep(walk.current, petals);
  }, []);

  const pause = useCallback(() => {
    if (phase.current !== 'walking') return;
    letGo();
    audioManager.pauseBGM();
    go('paused');
  }, [go]);

  const resume = useCallback(() => {
    letGo();
    go('walking');
    audioManager.init();
    audioManager.startBGM();
    audioManager.resumeBGM();
  }, [go]);

  const start = (course: Course) => {
    keep();
    walk.current = newWalk(course);
    kept.current = 0;
    view.current?.open(course, partyGuests(save));
    setResult(null);
    setNote(HINTS[course.id]);
    resume();
  };

  const choose = () => {
    keep();
    kept.current = walk.current.petals;
    audioManager.stopBGM();
    go('choose');
  };

  useEffect(() => {
    if (!note) return;
    const timer = window.setTimeout(() => setNote(''), 1900);
    return () => window.clearTimeout(timer);
  }, [note]);

  useEffect(() => { if (shown !== 'walking') main.current?.focus({ preventScroll: true }); }, [shown]);

  useEffect(() => {
    view.current?.dress(robotSkin(save), save.garden.wearing);
  }, [save]);

  useEffect(() => {
    const scene = new WalkView(canvas.current!);
    view.current = scene;
    scene.open(COURSES[0], partyGuests(latest.current.save));
    scene.dress(robotSkin(latest.current.save), latest.current.save.garden.wearing);
    const resize = () => {
      const { clientWidth, clientHeight } = canvas.current!;
      if (clientWidth && clientHeight) scene.resize(clientWidth, clientHeight, pad.current!.offsetHeight);
    };
    const watch = new ResizeObserver(resize);
    watch.observe(canvas.current!);
    resize();

    const timers: number[] = [];
    const buzz = (pattern: number | number[]) => { if (latest.current.save.vibration) navigator.vibrate?.(pattern); };
    let chain = 0;
    let lastPetal = 0;
    const react = (event: WalkEvent) => {
      const { x, y, steps } = walk.current;
      if (event === 'petal') {
        chain = steps > lastPetal && steps - lastPetal < 50 ? chain + 1 : 1;
        lastPetal = steps;
        audioManager.playCollect(chain * 2);
        scene.burst(x, y - 34, '#ffa9c6', 4, 1.6);
      } else if (event === 'big') {
        audioManager.playUnlock();
        buzz(12);
        scene.burst(x, y - 34, '#ffd766', 18, 3);
      } else if (event === 'jump' || event === 'double') {
        audioManager.playJump(event === 'double');
        scene.burst(x, y, '#fff3f7', event === 'double' ? 8 : 4, 1.3);
      } else if (event === 'dash') audioManager.playDash();
      else if (event === 'land') scene.burst(x, y, '#fff3f7', 4, 1);
      else if (event === 'lantern') { audioManager.playPowerup(); setNote('ここから やり直せるよ'); }
      else if (event === 'splash' || event === 'bump') {
        const wet = event === 'splash';
        audioManager.playHit();
        buzz(60);
        scene.burst(x, wet ? y : y - 20, wet ? '#86c9e8' : '#ffd766', wet ? 20 : 10, 3);
        setNote(`${wet ? 'ばしゃん' : 'こつん'}！ 花びらは へらないよ`);
      } else if (event === 'goal') {
        letGo();
        audioManager.stopBGM();
        audioManager.playFeverStart();
        // Stored at once; the card follows after a moment with the friends.
        setResult(latest.current.onGoal(walk.current, walk.current.petals - kept.current));
        kept.current = walk.current.petals;
        go('arriving');
        timers.push(window.setTimeout(() => { if (phase.current === 'arriving') go('done'); }, 1300));
      }
    };

    let frame = 0;
    let last = performance.now();
    let spare = 0;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const passed = Math.max(0, Math.min(100, now - last));
      last = now;
      if (phase.current === 'paused') return;
      let steps = passed / STEP_MS;
      if (phase.current === 'walking') {
        steps = 0;
        for (spare += passed; spare >= STEP_MS && phase.current === 'walking'; spare -= STEP_MS) {
          const input: WalkInput = {};
          for (const what of [...held.current.values(), ...tapped.current]) input[what] = true;
          tapped.current.clear();
          stepWalk(walk.current, input);
          walk.current.events.forEach(react);
          steps++;
        }
      }
      const now_ = walk.current;
      scene.draw(now_, now, steps);
      if (way.current) way.current.style.width = `${Math.min(100, (now_.x / now_.course.goal) * 100)}%`;
      const state = phase.current === 'walking' ? windAt(now_) : 'none';
      const wind = state !== 'warn' && state !== 'blow' ? ''
        : windWay(now_) > 0 ? (state === 'warn' ? '追い風がくるよ！' : '追い風！ 遠くへ とべるよ！')
          : (state === 'warn' ? '向かい風がくるよ！' : '向かい風！');
      setHud((old) => (old.petals === now_.petals && old.bigs === now_.bigs && old.wind === wind ? old : { petals: now_.petals, bigs: now_.bigs, wind }));
    };
    frame = requestAnimationFrame(loop);

    const down = (event: KeyboardEvent) => {
      if (event.code === 'KeyP' || event.code === 'Escape') {
        if (event.repeat) return;
        if (phase.current === 'paused') resume(); else pause();
        return;
      }
      const what = KEYS[event.code];
      if (!what || phase.current !== 'walking') return;
      event.preventDefault();
      if (!event.repeat) press(event.code, what);
    };
    const up = (event: KeyboardEvent) => held.current.delete(event.code);
    const hide = () => { if (document.hidden) pause(); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', pause);
    window.addEventListener('pagehide', keep);
    document.addEventListener('visibilitychange', hide);
    return () => {
      cancelAnimationFrame(frame);
      timers.forEach((timer) => window.clearTimeout(timer));
      watch.disconnect();
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', pause);
      window.removeEventListener('pagehide', keep);
      document.removeEventListener('visibilitychange', hide);
      audioManager.stopBGM();
    };
  }, [go, keep, pause, resume]);

  const { course } = walk.current;
  const next = COURSES[COURSES.indexOf(course) + 1];
  const release = (event: React.PointerEvent) => held.current.delete(event.pointerId);

  return (
    <main className="walk">
      <canvas ref={canvas} aria-label={`お花見さんぽ ${course.name}`} />
      <header className="walk-hud">
        <span>花びら {hud.petals}</span><span>大きな桜 {hud.bigs}/{bigTotal(course)}</span><i />
        <button type="button" onClick={onMute} aria-label={save.isMuted ? '音をオンにする' : 'ミュートにする'}>{save.isMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}</button>
        <button type="button" onClick={pause} aria-label="一時停止"><Pause size={20} /></button>
        <div className="walk-road"><b ref={way} /></div>
      </header>
      <div className="walk-notes">
        {hud.wind && <p className="windy">{hud.wind}</p>}
        <p role="status" hidden={!note}>{note}</p>
      </div>
      <div className="walk-pad" ref={pad} onContextMenu={(event) => event.preventDefault()}
        onPointerDown={(event) => {
          const button = (event.target as HTMLElement).closest('button');
          if (!button) return;
          event.preventDefault();
          button.setPointerCapture(event.pointerId);
          press(event.pointerId, button.dataset.move as keyof WalkInput);
        }}
        onPointerMove={(event) => {
          // Sliding between the two arrows turns the robot round without lifting the thumb.
          const what = held.current.get(event.pointerId);
          if (what !== 'left' && what !== 'right') return;
          const box = pad.current!.firstElementChild!.getBoundingClientRect();
          held.current.set(event.pointerId, event.clientX < box.left + box.width / 2 ? 'left' : 'right');
        }}
        onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
        <div>
          <button type="button" data-move="left" aria-label="左へ"><svg viewBox="0 0 24 24"><path d="M17 3v18L4 12z" /></svg></button>
          <button type="button" data-move="right" aria-label="右へ"><svg viewBox="0 0 24 24"><path d="M7 3v18l13-9z" /></svg></button>
        </div>
        <div>
          <button type="button" data-move="dash">ダッシュ</button>
          <button type="button" data-move="jump" className="leap">ジャンプ</button>
        </div>
      </div>

      {shown === 'choose' && <div className="walk-card"><section role="dialog" aria-labelledby="walk-name">
        <h2 id="walk-name">お花見さんぽ</h2>
        <p>水たまりと どんぐりは、ジャンプでよけてね。失敗しても 花びらは へらないよ。</p>
        <p>{window.matchMedia('(pointer: coarse)').matches
          ? '空中で もう一度押すと 2段ジャンプ！'
          : '← → で歩く、Space でジャンプ（2回で 2段ジャンプ）、Shift でダッシュ、P で一時停止。'}</p>
        <div className="walk-courses">
          {COURSES.map((each, i) => {
            const open = isOpen(save.walk, each);
            const mine = save.walk[each.id];
            return <button type="button" key={each.id} data-course={each.id} disabled={!open} ref={i === 0 ? main : undefined} onClick={() => start(each)}>
              <b>{!open && <Lock size={16} aria-hidden="true" />}{each.name}</b>
              <small>{!open ? `「${COURSES[i - 1].name}」をゴールすると開くよ`
                : finished(save.walk, each) ? `最短 ${clock(mine!.best!)}・大きな桜 ${mine!.bigs.length}/${bigTotal(each)}`
                  : each.level}</small>
            </button>;
          })}
        </div>
        <button type="button" className="walk-back" onClick={onTitle}><ArrowLeft size={18} />タイトルへ</button>
      </section></div>}

      {shown === 'paused' && <div className="walk-card"><section role="dialog" aria-labelledby="walk-name">
        <h2 id="walk-name">ひとやすみ</h2>
        <p>やめても、ここまでの花びらは もらえるよ。</p>
        <div className="walk-acts">
          <button type="button" className="main" ref={main} onClick={resume}>続ける</button>
          <button type="button" onClick={() => start(course)}>最初から</button>
          <button type="button" onClick={choose}>コースをえらぶ</button>
        </div>
      </section></div>}

      {shown === 'done' && result && <div className="walk-card"><section role="dialog" aria-labelledby="walk-name">
        <h2 id="walk-name">お花見会場に ついたよ！</h2>
        <dl>
          <div><dt>花びら</dt><dd>{walk.current.petals}<small> / {petalTotal(course)}枚</small></dd></div>
          <div><dt>大きな桜</dt><dd>{walk.current.bigs}<small> / {bigTotal(course)}こ</small></dd></div>
          <div><dt>{result.newBest ? '最短記録！' : '時間'}</dt><dd>{clock(walk.current.steps)}</dd></div>
        </dl>
        {result.visit && <p>{getVisitor(result.visit.id).name}が 遊びに来て、お礼に花びらを {result.visit.gift}枚くれたよ。</p>}
        {result.research && <p>研究「{result.research.name}」が 完成したよ！</p>}
        <p className="walk-sum">手持ちの花びら <b>{result.after.toLocaleString('ja-JP')}枚</b></p>
        <div className="walk-acts">
          {next && <button type="button" className="main" ref={main} onClick={() => start(next)}>次のコースへ</button>}
          <button type="button" className={next ? undefined : 'main'} ref={next ? undefined : main} onClick={() => start(course)}>もう一度 歩く</button>
          <button type="button" onClick={choose}>コースをえらぶ</button>
        </div>
      </section></div>}
    </main>
  );
}
