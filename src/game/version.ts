export interface Release {
  version: string;
  /** Release day in Japan, YYYY-MM-DD. */
  date: string;
  /** What players will notice. */
  notes: string[];
}

/** Every public update adds an entry at the top; the game shows the first one as its version. */
export const RELEASES: Release[] = [
  {
    version: '1.1',
    date: '2027-01-02',
    notes: [
      '新しいモード「お花見さんぽ」ができたよ。桜並木を歩いて、お花見会場をめざそう！',
      'コースは、朝の桜並木・夕暮れの川辺・夜桜の石段の3つ。',
      'さんぽで拾った花びらも、桜の木や さくら屋で使えるよ。',
    ],
  },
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
