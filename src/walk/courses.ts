// お花見さんぽ（試作）: where everything stands on each course.
import { type Course, type Petal, floorAt } from './world';

const line = (x: number, y: number, n: number, gap = 42): Petal[] =>
  Array.from({ length: n }, (_, i) => ({ x: x + i * gap, y }));
const arc = (x: number, w: number, top: number, n = 7, base = 35): Petal[] =>
  Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    return { x: x + t * w, y: -base - top * 4 * t * (1 - t) };
  });

const MORNING: Course = {
  id: 'MORNING', name: '朝の桜並木', level: 'やさしい',
  goal: 10900,
  path: [[0, 0]],
  puddles: [
    { x: 950, w: 80 }, { x: 2620, w: 120 },
    { x: 5640, w: 90 }, { x: 6230, w: 110 },
    { x: 7300, w: 640 },
    { x: 9280, w: 110 }, { x: 9620, w: 150 },
  ],
  stands: [
    { x: 1180, y: -95, w: 170 },
    { x: 1700, y: -90, w: 170 }, { x: 1950, y: -180, w: 180 }, { x: 2210, y: -110, w: 170 },
    { x: 4250, y: -100, w: 190 },
    { x: 7270, y: -70, w: 130 }, { x: 7480, y: -120, w: 140 }, { x: 7710, y: -80, w: 130 },
    { x: 8500, y: -100, w: 160 }, { x: 8730, y: -195, w: 190 },
  ],
  lanterns: [120, 1480, 3150, 5000, 6900, 8250, 9950],
  hills: [{ x: 4850, to: 3330, every: 190 }, { x: 10780, to: 10130, every: 170 }],
  winds: [{ from: 5200, to: 6750, push: -1.9 }],
  petals: [
    ...line(300, -35, 6), ...arc(630, 180, 80), ...arc(890, 200, 90), ...line(1200, -130, 4),
    ...line(1720, -125, 4), ...line(1975, -215, 4), ...line(2230, -145, 4), ...arc(2570, 220, 95), ...line(2880, -35, 5),
    ...line(3330, -35, 6), ...arc(3680, 180, 85), ...line(4265, -135, 5), ...line(4560, -35, 5),
    ...line(5110, -35, 5), ...arc(5585, 200, 90), ...line(5880, -35, 6), ...arc(6180, 210, 95), ...line(6520, -35, 6),
    ...line(7020, -35, 4), ...line(7300, -105, 3), ...line(7505, -155, 3), ...line(7732, -115, 3), ...line(7990, -35, 5),
    ...line(8520, -135, 4), ...line(8760, -230, 4), ...line(9020, -35, 4), ...arc(9230, 210, 95), ...arc(9580, 230, 105),
    ...line(10130, -35, 5), ...arc(10380, 180, 85), ...line(10620, -35, 5),
    { x: 2040, y: -345, big: true }, { x: 7550, y: -300, big: true }, { x: 8825, y: -370, big: true },
  ],
};

/** Stones, boats and a wind that carries: the river is the playground. */
const DUSK: Course = {
  id: 'DUSK', name: '夕暮れの川辺', level: 'ふつう',
  goal: 11900,
  path: [[0, 0]],
  puddles: [
    { x: 620, w: 100 }, { x: 920, w: 410, river: true },
    { x: 1900, w: 660, river: true },
    { x: 3700, w: 240, river: true }, { x: 4130, w: 400, river: true },
    { x: 6800, w: 1250, river: true },
    { x: 8900, w: 100 }, { x: 9420, w: 120 },
    { x: 10700, w: 390, river: true },
  ],
  stands: [
    { x: 985, y: -14, w: 62, kind: 'stone' }, { x: 1112, y: -14, w: 62, kind: 'stone' }, { x: 1240, y: -14, w: 62, kind: 'stone' },
    { x: 2165, y: -16, w: 130, kind: 'boat', dx: 245, period: 560 },
    { x: 2760, y: -100, w: 180 },
    { x: 5580, y: -100, w: 190 },
    { x: 6875, y: -14, w: 70, kind: 'stone' }, { x: 7130, y: -16, w: 130, kind: 'boat', dx: 130, period: 360 },
    { x: 7450, y: -14, w: 100, kind: 'stone' }, { x: 7700, y: -16, w: 130, kind: 'boat', dx: 130, period: 360 },
    { x: 9040, y: -100, w: 160 }, { x: 9230, y: -190, w: 160 },
  ],
  lanterns: [120, 1480, 3150, 4880, 6520, 8320, 10080, 11150],
  hills: [{ x: 6340, to: 5080, every: 150 }, { x: 11780, to: 11330, every: 150 }],
  winds: [{ from: 3350, to: 4640, push: 2.6 }, { from: 8500, to: 9850, push: -1.9 }, { from: 10280, to: 11100, push: 2.6 }],
  petals: [
    ...line(260, -35, 6), ...arc(570, 200, 90), ...line(990, -60, 2), ...line(1120, -60, 2), ...line(1250, -60, 2), ...line(1600, -35, 5),
    ...line(1960, -66, 8, 75), ...line(2785, -135, 4), ...line(2960, -35, 4),
    ...line(3250, -35, 5), ...arc(3660, 320, 120, 8), ...arc(4090, 480, 170, 11), ...line(4660, -35, 4),
    ...line(5000, -35, 4), ...arc(5240, 180, 85), ...line(5605, -135, 4), ...arc(5930, 180, 85),
    ...line(6600, -35, 4), ...line(6890, -60, 2), ...line(7010, -66, 5, 85), ...line(7470, -60, 2), ...line(7580, -66, 5, 85), ...line(8120, -35, 5),
    ...line(8430, -35, 6), ...arc(8850, 200, 90), ...line(9060, -135, 4), ...line(9255, -225, 4), ...arc(9380, 210, 95), ...line(9700, -35, 4),
    ...line(10180, -35, 4), ...arc(10660, 470, 170, 11), ...line(11230, -35, 4), ...arc(11420, 180, 85), ...line(11660, -35, 4),
    { x: 7500, y: -285, big: true }, { x: 9310, y: -375, big: true }, { x: 10885, y: -285, big: true },
  ],
};

const STEPS: Course['path'] = [
  [0, 0], [1000, 0], [1700, -220], [3000, -220], [3700, -440], [5300, -440], [6200, -700], [7860, -700], [8600, -900],
];
/** Petals laid along the path, whatever its slope. */
const along = (x: number, n: number, gap = 42): Petal[] =>
  line(x, 0, n, gap).map((petal) => ({ ...petal, y: floorAt({ path: STEPS }, petal.x) - 35 }));
const over = (x: number, w: number, top: number, n = 7): Petal[] =>
  arc(x, w, top, n).map((petal) => ({ ...petal, y: petal.y + floorAt({ path: STEPS }, x) }));

/** Up the stone steps in the dark, over floating lamps, from one lantern to the next. */
const NIGHT: Course = {
  id: 'NIGHT', name: '夜桜の石段', level: 'むずかしい',
  goal: 10850,
  path: STEPS,
  puddles: [
    { x: 580, w: 110 }, { x: 2150, w: 520, river: true }, { x: 4100, w: 130 }, { x: 4500, w: 560, river: true },
    { x: 6650, w: 820, river: true }, { x: 9000, w: 120 }, { x: 9250, w: 640, river: true },
  ],
  stands: [
    { x: 2235, y: -285, w: 105, kind: 'lamp', dy: 45, period: 260 }, { x: 2425, y: -285, w: 105, kind: 'lamp', dy: -45, period: 260 },
    { x: 4270, y: -540, w: 160 },
    { x: 4725, y: -470, w: 115, kind: 'lamp', dx: 150, period: 420 },
    { x: 6725, y: -765, w: 105, kind: 'lamp', dy: 40, period: 260 }, { x: 6905, y: -845, w: 105, kind: 'lamp' },
    { x: 7085, y: -810, w: 105, kind: 'lamp', dy: 50, period: 240 }, { x: 7270, y: -760, w: 105, kind: 'lamp' },
    { x: 9310, y: -965, w: 120, kind: 'lamp' }, { x: 9510, y: -1035, w: 120, kind: 'lamp', dy: 35, period: 260 },
    { x: 9705, y: -965, w: 110, kind: 'lamp' },
  ],
  lanterns: [120, 1860, 2860, 3790, 5180, 6290, 7740, 8720, 9990],
  hills: [
    { x: 1740, to: 880, every: 190 }, { x: 3710, to: 3120, every: 165 },
    { x: 8620, to: 7990, every: 150 }, { x: 10730, to: 10170, every: 145 },
  ],
  winds: [{ from: 5350, to: 6180, push: -1.7 }],
  petals: [
    ...along(260, 6), ...over(530, 210, 95), ...along(820, 4), ...along(1060, 6), ...along(1420, 6), ...along(1920, 5),
    ...line(2240, -345, 3), ...line(2430, -345, 3), ...along(2710, 4),
    ...along(3050, 5), ...along(3380, 6), ...along(3830, 5), ...over(4060, 210, 95), ...line(4285, -575, 4),
    ...line(4570, -520, 7, 65), ...along(5090, 3), ...along(5290, 5), ...along(5640, 5), ...along(5980, 6), ...along(6380, 6),
    ...line(6735, -830, 3), ...line(6915, -885, 3), ...line(7095, -880, 3), ...line(7280, -800, 3), ...along(7510, 5),
    ...along(7900, 6), ...along(8260, 6), ...along(8760, 5), ...over(8955, 210, 95),
    ...line(9325, -1005, 3), ...line(9525, -1100, 3), ...line(9720, -1005, 3), ...along(9920, 4),
    ...over(10230, 180, 85), ...along(10480, 6), ...along(10740, 3),
    { x: 2382, y: -540, big: true }, { x: 6957, y: -1085, big: true }, { x: 9570, y: -1270, big: true },
  ],
};

export const COURSES = [MORNING, DUSK, NIGHT];
export const petalTotal = (course: Course) => course.petals.filter((petal) => !petal.big).length;
export const bigTotal = (course: Course) => course.petals.length - petalTotal(course);
