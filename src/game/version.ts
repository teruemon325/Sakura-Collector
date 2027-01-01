export interface Release {
  version: string;
  /** Release day in Japan, YYYY-MM-DD. */
  date: string;
  /** What players will notice. */
  notes: string[];
}

/** Every public update adds an entry at the top; the game shows the first one as its version. */
export const RELEASES: Release[] = [
  { version: '1.0.2', date: '2027-01-01', notes: ['「遊び方」に、ゲームの絵についての案内をのせたよ。'] },
  {
    version: '1.0.1',
    date: '2027-01-01',
    notes: [
      'ゲームの記録が、もっとしっかり保存されるようになったよ。',
      'スマートフォンを横にしたときの画面を見やすくしたよ。',
      '記録の一部がこわれていても、遊べるようになったよ。',
    ],
  },
  { version: '1.0', date: '2027-01-01', notes: ['「さくらキャッチ！」正式公開！'] },
];

export const CURRENT = RELEASES[0];

export const releaseDay = (date: string) => {
  const [year, month, day] = date.split('-').map(Number);
  return `${year}年${month}月${day}日`;
};
