export interface Release {
  version: string;
  /** Release day in Japan, YYYY-MM-DD. */
  date: string;
  /** What players will notice. */
  notes: string[];
}

/** Every public update adds an entry at the top; the game shows the first one as its version. */
export const RELEASES: Release[] = [
  { version: '1.0', date: '2027-01-01', notes: ['「さくらキャッチ！」正式公開！'] },
];

export const CURRENT = RELEASES[0];

export const releaseDay = (date: string) => {
  const [year, month, day] = date.split('-').map(Number);
  return `${year}年${month}月${day}日`;
};
