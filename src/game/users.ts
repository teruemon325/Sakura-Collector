// Players who share this browser. Everything stays on the device; there is no server.
// The guest keeps using the original save key, so existing progress is never moved on its own.

import { list, record } from './read';

const USERS_KEY = 'sakura_collector_users_v1';
const WELCOME_KEY = 'sakura_collector_welcome_v1';
const GUEST_SAVE_KEY = 'sakura_collector_save_v2';

export const MAX_USERS = 8;
export const MAX_NAME = 10;

export interface User {
  id: string;
  name: string;
}

interface UserBook {
  users: User[];
  /** Who played last; null is the guest. */
  active: string | null;
}

function readBook(): UserBook {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    return raw === null ? { users: [], active: null } : parseBook(raw);
  } catch {
    return { users: [], active: null };
  }
}

function parseBook(raw: string): UserBook {
  let book: Record<string, unknown> = {};
  try {
    book = record(JSON.parse(raw));
  } catch { /* The saves themselves still tell who plays here. */ }
  const users: User[] = [];
  for (const { id, name } of list(book.users).map(record)) {
    if (typeof id === 'string' && id && typeof name === 'string' && cleanName(name) && !users.some((user) => user.id === id)) {
      users.push({ id, name });
    }
  }
  // Damaged: a player whose entry is lost is found again by their save, under a stand-in name.
  if (!Array.isArray(book.users) || users.length < book.users.length) {
    const prefix = saveKey('');
    const lost = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? '')
      .filter((key) => key.length > prefix.length && key.startsWith(prefix))
      .map((key) => key.slice(prefix.length))
      .filter((id) => !users.some((user) => user.id === id))
      .sort();
    for (const id of lost) {
      let number = 1;
      while (users.some((user) => user.name === `プレイヤー${number}`)) number++;
      users.push({ id, name: `プレイヤー${number}` });
    }
  }
  return { users, active: users.find(({ id }) => id === book.active)?.id ?? null };
}

const writeBook = (book: UserBook) => localStorage.setItem(USERS_KEY, JSON.stringify(book));

// Kept per tab: switching in one tab must not redirect the saves of another.
let current: string | null | undefined;

export function currentUserId(): string | null {
  if (current === undefined) current = readBook().active;
  return current;
}

export const listUsers = () => readBook().users;
export const userExists = (id: string | null) => id === null || listUsers().some((user) => user.id === id);
export const saveKey = (id: string | null) => (id === null ? GUEST_SAVE_KEY : `${GUEST_SAVE_KEY}:${id}`);
/** Where a damaged save is put aside before it is replaced. */
export const backupKey = (id: string | null) => `sakura_collector_damaged_v1${id === null ? '' : `:${id}`}`;

export function switchUser(id: string | null) {
  current = userExists(id) ? id : null;
  try {
    writeBook({ ...readBook(), active: current });
  } catch {
    // The choice still holds until the page closes.
  }
}

/** Read the last active user again, as on a fresh page load. */
export function forgetCurrentUser() {
  current = undefined;
}

let welcomed = false;

/** Ask who is playing once, until someone registers or chooses to stay a guest. */
export function needsWelcome(): boolean {
  if (welcomed || listUsers().length) return false;
  try {
    return localStorage.getItem(WELCOME_KEY) === null;
  } catch {
    return true;
  }
}

export function finishWelcome() {
  welcomed = true;
  try {
    localStorage.setItem(WELCOME_KEY, '1');
  } catch {
    // Asked again on the next visit.
  }
}

export const cleanName = (name: string) => name.normalize('NFC').replace(/\s+/g, ' ').trim();

/** Why this name cannot be used, or null when it is fine. */
export function nameProblem(name: string, self: string | null = null): string | null {
  const clean = cleanName(name);
  if (!clean) return '名前を入れてね';
  if (Array.from(clean).length > MAX_NAME) return `名前は${MAX_NAME}文字までだよ`;
  if (clean === 'ゲスト') return '「ゲスト」は使えないよ';
  if (listUsers().some((user) => user.name === clean && user.id !== self)) return '同じ名前の人がいるよ';
  return null;
}

const NO_STORAGE = 'この端末に保存できませんでした。ブラウザの設定や空き容量を確かめてね';

/**
 * Add a player and switch to them. `save` is their first save as JSON.
 * With `fromGuest` the guest starts over, but only after the new copy is safely stored.
 */
export function addUser(name: string, save: string, fromGuest: boolean): { error: string } | { user: User } {
  const error = nameProblem(name);
  if (error) return { error };
  const book = readBook();
  if (book.users.length >= MAX_USERS) return { error: `登録できるのは${MAX_USERS}人までだよ` };
  const user = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, name: cleanName(name) };
  try {
    localStorage.setItem(saveKey(user.id), save);
    writeBook({ users: [...book.users, user], active: user.id });
    if (localStorage.getItem(saveKey(user.id)) !== save) throw new Error('not stored');
  } catch {
    try {
      localStorage.removeItem(saveKey(user.id));
      writeBook(book);
    } catch { /* Nothing was stored. */ }
    return { error: NO_STORAGE };
  }
  if (fromGuest) localStorage.removeItem(GUEST_SAVE_KEY);
  current = user.id;
  return { user };
}

export function renameUser(id: string, name: string): string | null {
  const error = nameProblem(name, id);
  if (error) return error;
  const book = readBook();
  try {
    writeBook({ ...book, users: book.users.map((user) => (user.id === id ? { id, name: cleanName(name) } : user)) });
    return null;
  } catch {
    return NO_STORAGE;
  }
}

/** Remove a player with all their progress; null clears the guest's progress. */
export function deleteUser(id: string | null) {
  const book = readBook();
  if (id !== null) {
    writeBook({ users: book.users.filter((user) => user.id !== id), active: book.active === id ? null : book.active });
    if (current === id) current = null;
  }
  localStorage.removeItem(saveKey(id));
  localStorage.removeItem(backupKey(id));
}
