// お花見さんぽ（試作）: the page around the walk. It never touches the saved game.
import { audioManager } from '../game/audio';
import { WalkView } from './view';
import { COURSES, bigTotal, petalTotal } from './courses';
import { type Course, newWalk, stepWalk, windAt, windWay, type WalkEvent, type WalkInput } from './world';
import './walk.css';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const STEP_MS = 1000 / 60;
const view = new WalkView($<HTMLCanvasElement>('stage'));
const pad = $('pad');
const card = $('card');
let walk = newWalk(COURSES[0]);
/** Quickest walks while this page is open; the trial keeps nothing. */
const best = new Map<Course, number>();
let state: 'ready' | 'walking' | 'paused' | 'done' = 'ready';
let muted = false;
let chain = 0;
let lastPetal = 0;
let spare = 0;
let last = 0;

// Input: each button may be held by several fingers or keys at once.
const KEYS: Record<string, keyof WalkInput> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Space: 'jump', ArrowUp: 'jump', KeyW: 'jump', ShiftLeft: 'dash', ShiftRight: 'dash', ArrowDown: 'dash', KeyS: 'dash',
};
const held = new Map<string | number, keyof WalkInput>();
/** A tap shorter than one frame must still count. */
const tapped = new Set<keyof WalkInput>();
const press = (who: string | number, what: keyof WalkInput) => { held.set(who, what); tapped.add(what); };
const letGo = () => { held.clear(); tapped.clear(); };

addEventListener('keydown', (event) => {
  if (event.code === 'KeyP' || event.code === 'Escape') { if (!event.repeat) togglePause(); return; }
  const what = KEYS[event.code];
  if (!what || state !== 'walking') return;
  event.preventDefault();
  if (!event.repeat) press(event.code, what);
});
addEventListener('keyup', (event) => held.delete(event.code));
pad.addEventListener('pointerdown', (event) => {
  const button = (event.target as HTMLElement).closest('button');
  if (!button) return;
  event.preventDefault();
  button.setPointerCapture(event.pointerId);
  press(event.pointerId, button.dataset.move as keyof WalkInput);
});
// Sliding between the two arrows turns the robot round without lifting the thumb.
pad.addEventListener('pointermove', (event) => {
  const what = held.get(event.pointerId);
  if (what !== 'left' && what !== 'right') return;
  const box = pad.querySelector('.arrows')!.getBoundingClientRect();
  held.set(event.pointerId, event.clientX < box.left + box.width / 2 ? 'left' : 'right');
});
for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
  pad.addEventListener(end, (event) => held.delete(event.pointerId));
}
addEventListener('contextmenu', (event) => event.preventDefault());

type Act = [label: string, run: () => void];
function show(title: string, lines: string[], go: Act | null, again: Act | null = null) {
  $('card-title').textContent = title;
  $('card-text').replaceChildren(...lines.map((line) => Object.assign(document.createElement('p'), { textContent: line })));
  for (const [id, act] of [['go', go], ['again', again]] as const) {
    $(id).hidden = !act;
    $(id).textContent = act?.[0] ?? '';
    $(id).onclick = act?.[1] ?? null;
  }
  $('pick').hidden = !go;
  $('courses').hidden = !!go;
  card.hidden = false;
  (go ? $('go') : $('courses').querySelector('button'))?.focus();
}

function choose() {
  state = 'ready';
  audioManager.stopBGM();
  $('courses').replaceChildren(...COURSES.map((course) => {
    const button = document.createElement('button');
    const time = best.get(course);
    button.type = 'button';
    button.dataset.course = course.id;
    button.append(
      Object.assign(document.createElement('b'), { textContent: course.name }),
      Object.assign(document.createElement('small'), { textContent: time ? `ゴール！ ${clock(time)}` : course.level }),
    );
    button.onclick = () => set(course);
    return button;
  }));
  show('お花見さんぽ', [
    '水たまりと どんぐりは、ジャンプでよけてね。失敗しても 花びらは へらないよ。',
    matchMedia('(pointer: coarse)').matches
      ? '空中で もう一度押すと 2段ジャンプ！'
      : '← → で歩く、Space でジャンプ（2回で 2段ジャンプ）、Shift でダッシュ、P でひとやすみ。',
  ], null);
}

function set(course: Course) {
  walk = newWalk(course);
  view.open(course);
  chain = 0;
  lastPetal = 0;
  begin();
  say(HINTS[course.id]);
}

const HINTS: Record<Course['id'], string> = {
  MORNING: 'お花見会場を めざそう！',
  DUSK: '小舟と 飛び石で 川をわたろう！',
  NIGHT: '石灯籠の 明かりを たどろう！',
};

function begin() {
  letGo();
  card.hidden = true;
  state = 'walking';
  audioManager.init();
  audioManager.startBGM();
  audioManager.resumeBGM();
}

function togglePause() {
  if (state === 'walking') {
    state = 'paused';
    letGo();
    audioManager.pauseBGM();
    show('ひとやすみ', ['じゅんびができたら、続きから歩こう。'], ['続ける', begin], ['最初から', () => set(walk.course)]);
  } else if (state === 'paused') begin();
}

$('pick').onclick = choose;
$('pause').onclick = togglePause;
$('sound').onclick = () => {
  muted = !muted;
  audioManager.setMuted(muted);
  if (!muted && state === 'walking') audioManager.startBGM();
  $('sound').textContent = muted ? '音 オフ' : '音 オン';
  $('sound').setAttribute('aria-pressed', String(!muted));
};
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'walking') togglePause(); });
addEventListener('blur', letGo);

const clock = (steps: number) => {
  const seconds = Math.floor(steps / 60);
  return `${Math.floor(seconds / 60)}分${String(seconds % 60).padStart(2, '0')}秒`;
};

function react(event: WalkEvent) {
  const { x, y } = walk;
  if (event === 'petal') {
    chain = walk.steps - lastPetal < 50 ? chain + 1 : 1;
    lastPetal = walk.steps;
    audioManager.playCollect(chain * 2);
    view.burst(x, y - 34, '#ffa9c6', 4, 1.6);
  } else if (event === 'big') {
    audioManager.playUnlock();
    view.burst(x, y - 34, '#ffd766', 18, 3);
  } else if (event === 'jump' || event === 'double') {
    audioManager.playJump(event === 'double');
    view.burst(x, y, '#fff3f7', event === 'double' ? 8 : 4, 1.3);
  } else if (event === 'dash') audioManager.playDash();
  else if (event === 'land') view.burst(x, y, '#fff3f7', 4, 1);
  else if (event === 'lantern') { audioManager.playPowerup(); say('ここから やり直せるよ'); }
  else if (event === 'splash') { audioManager.playHit(); view.burst(x, y, '#86c9e8', 20, 3.4); say('ばしゃん！ 花びらは へらないよ'); }
  else if (event === 'bump') { audioManager.playHit(); view.burst(x, y - 20, '#ffd766', 10, 2.6); say('こつん！ 花びらは へらないよ'); }
  else if (event === 'goal') finish();
}

let hush = 0;
function say(text: string) {
  $('say').textContent = text;
  $('say').hidden = false;
  clearTimeout(hush);
  hush = window.setTimeout(() => { $('say').hidden = true; }, 1900);
}

function finish() {
  state = 'done';
  const { course } = walk;
  best.set(course, Math.min(walk.steps, best.get(course) ?? Infinity));
  const next = COURSES[COURSES.indexOf(course) + 1];
  const repeat: Act = ['もう一度 歩く', () => set(course)];
  letGo();
  audioManager.stopBGM();
  audioManager.playFeverStart();
  window.setTimeout(() => {
    if (state !== 'done') return;
    show('お花見会場に ついたよ！', [
      `花びら ${walk.petals} / ${petalTotal(course)}枚`,
      `大きな桜 ${walk.bigs} / ${bigTotal(course)}こ`,
      `かかった時間 ${clock(walk.steps)}`,
      walk.stumbles ? `やり直し ${walk.stumbles}回` : 'やり直しなしで 歩けたよ！',
    ], next ? ['次のコースへ', () => set(next)] : repeat, next ? repeat : null);
  }, 1300);
}

function hud() {
  $('petals').textContent = `花びら ${walk.petals}`;
  $('bigs').textContent = `大きな桜 ${walk.bigs}/${bigTotal(walk.course)}`;
  $('way').style.width = `${Math.min(100, (walk.x / walk.course.goal) * 100)}%`;
  const wind = windAt(walk);
  $('wind').hidden = state !== 'walking' || (wind !== 'warn' && wind !== 'blow');
  $('wind').textContent = windWay(walk) > 0
    ? (wind === 'warn' ? '追い風がくるよ！' : '追い風！ 遠くへ とべるよ！')
    : (wind === 'warn' ? '向かい風がくるよ！' : '向かい風！');
}

function resize() {
  view.resize(innerWidth, innerHeight, pad.offsetHeight);
}
view.open(COURSES[0]);
addEventListener('resize', resize);
resize();

function frame(now: number) {
  requestAnimationFrame(frame);
  const passed = Math.min(100, now - last);
  last = now;
  let steps = 0;
  if (state === 'walking') {
    for (spare += passed; spare >= STEP_MS && state === 'walking'; spare -= STEP_MS) {
      const input: WalkInput = {};
      for (const what of [...held.values(), ...tapped]) input[what] = true;
      tapped.clear();
      stepWalk(walk, input);
      walk.events.forEach(react);
      steps++;
    }
  }
  if (state === 'paused') return;
  view.draw(walk, now, state === 'walking' ? steps : passed / STEP_MS);
  hud();
}
requestAnimationFrame(frame);

choose();
