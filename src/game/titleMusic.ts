// Title theme, written from scratch for this game: no quoted tune, recording or sample.
// It shares the five-note scale of the in-game music, so the two flow into each other.

export const TITLE_STEP_SECONDS = 60 / 84 / 2; // eighth notes at 84 bpm

/** One row per bar: chord notes, then eight melody steps. MIDI numbers, 0 lets the last note ring. */
const BARS: { chord: number[]; melody: number[] }[] = [
  { chord: [41, 57, 60, 64], melody: [76, 0, 79, 0, 81, 79, 76, 0] },
  { chord: [43, 55, 59, 62], melody: [74, 0, 0, 76, 79, 0, 0, 0] },
  { chord: [40, 55, 59, 64], melody: [76, 0, 79, 84, 0, 79, 76, 0] },
  { chord: [45, 57, 60, 64], melody: [81, 0, 0, 0, 0, 76, 79, 0] },
  { chord: [41, 57, 60, 64], melody: [81, 0, 84, 0, 86, 84, 81, 0] },
  { chord: [43, 55, 59, 62], melody: [79, 0, 0, 76, 74, 0, 0, 0] },
  { chord: [48, 55, 60, 64], melody: [76, 0, 74, 72, 0, 74, 76, 0] },
  { chord: [48, 55, 60, 64], melody: [72, 0, 0, 0, 0, 0, 0, 0] },
  { chord: [45, 57, 60, 64], melody: [72, 0, 76, 0, 81, 0, 79, 76] },
  { chord: [40, 55, 59, 64], melody: [79, 0, 0, 0, 76, 0, 74, 0] },
  { chord: [41, 57, 60, 64], melody: [72, 0, 76, 0, 79, 0, 81, 0] },
  { chord: [48, 55, 60, 64], melody: [79, 0, 0, 0, 0, 0, 76, 0] },
  { chord: [38, 53, 57, 62], melody: [74, 0, 76, 79, 0, 81, 0, 79] },
  { chord: [43, 55, 59, 62], melody: [86, 0, 0, 0, 84, 0, 79, 0] },
  { chord: [48, 55, 60, 64], melody: [84, 0, 0, 79, 76, 0, 74, 0] },
  { chord: [48, 55, 60, 64], melody: [72, 0, 0, 0, 0, 0, 0, 0] },
];

export const TITLE_STEPS = BARS.length * 8;

export interface TitleNote {
  frequency: number;
  volume: number;
  seconds: number;
  /** Melody notes get the bright music-box overtone. */
  bell: boolean;
}

/** Everything that starts on one eighth note; the tune loops. */
export function titleNotesAt(step: number): TitleNote[] {
  const at = step % TITLE_STEPS;
  const { chord, melody } = BARS[at >> 3];
  const beat = at % 8;
  const note = (midi: number, volume: number, seconds: number, bell = false): TitleNote => ({
    frequency: 440 * 2 ** ((midi - 69) / 12), volume, seconds, bell,
  });
  const notes: TitleNote[] = [];
  if (melody[beat]) notes.push(note(melody[beat], 0.05, 1.9, true));
  if (beat === 0) notes.push(note(chord[0], 0.032, 2.6));
  // A slow broken chord underneath
  if (beat % 2 === 0) notes.push(note(chord[1 + [0, 1, 2, 1][beat / 2]], 0.014, 1.5));
  return notes;
}
