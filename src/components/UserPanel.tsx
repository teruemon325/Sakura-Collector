import React, { useState } from 'react';
import { Check, Pencil, Trash2, UserPlus } from 'lucide-react';
import { getPlayerTitle } from '../game/playerTitle';
import { freshSave, hasProgress, loadSaveData } from '../game/storage';
import { getSkinById, SaveData } from '../game/types';
import { addUser, deleteUser, listUsers, MAX_NAME, MAX_USERS, nameProblem, renameUser } from '../game/users';
import { RobotPreview } from './RobotPreview';

interface UserPanelProps {
  userId: string | null;
  save: SaveData;
  /** Play as this user from now on; null is the guest. Also reloads their save. */
  onUser: (id: string | null) => void;
}

function NameField({ label, value, onChange }: { label: string; value: string; onChange: (name: string) => void }) {
  return (
    <label className="name-field">{label}
      <input value={value} onChange={(event) => onChange(event.target.value)} placeholder={`${MAX_NAME}文字まで`} autoComplete="off" maxLength={30} enterKeyHint="done" />
    </label>
  );
}

export function UserPanel({ userId, save, onUser }: UserPanelProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [keep, setKeep] = useState(true);
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState<string | null | undefined>(undefined);
  const users = listUsers();
  const guest = userId === null ? save : loadSaveData(null);
  const guestPlayed = hasProgress(guest);
  const people = [{ id: null, name: 'ゲスト', data: guest }, ...users.map((user) => ({ ...user, data: user.id === userId ? save : loadSaveData(user.id) }))];

  const register = (event: React.FormEvent) => {
    event.preventDefault();
    const carry = guestPlayed && keep;
    const result = addUser(name, JSON.stringify(carry ? guest : freshSave(save)), carry);
    if ('error' in result) return setError(result.error);
    setName('');
    setError(null);
    onUser(result.user.id);
  };

  const rename = (event: React.FormEvent) => {
    event.preventDefault();
    const problem = renameUser(editing!.id, editing!.name);
    setError(problem);
    if (problem) return;
    setEditing(null);
    onUser(userId);
  };

  const remove = (id: string | null) => {
    try {
      deleteUser(id);
    } catch {
      return setError('削除できませんでした。もう一度ためしてね');
    }
    setDeleting(undefined);
    setError(null);
    onUser(id === userId ? null : userId);
  };

  return (
    <div className="user-panel">
      <ul>
        {people.map(({ id, name: who, data }) => (
          <li key={id ?? 'guest'} data-current={id === userId}>
            <RobotPreview skin={getSkinById(data.selectedSkin)} accessory={data.garden.wearing} size={50} />
            <div className="who">
              <strong>{who}</strong>
              <small>{getPlayerTitle(data.highScores).title.name}</small><small>花びら {data.totalPetals.toLocaleString('ja-JP')}枚</small>
            </div>
            {id === userId
              ? <span className="playing"><Check size={14} />使用中</span>
              : <button type="button" className="switch" onClick={() => onUser(id)}>切り替え</button>}
            {id !== null && (
              <button type="button" className="icon" aria-label={`${who}の名前変更・削除`} onClick={() => { setEditing({ id, name: who }); setDeleting(undefined); setError(null); }}><Pencil size={16} /></button>
            )}
            {id === null && guestPlayed && (
              <button type="button" className="icon" aria-label="ゲストの記録を消す" onClick={() => { setDeleting(id); setEditing(null); setError(null); }}><Trash2 size={16} /></button>
            )}
            {editing && editing.id === id && (
              <form className="user-form" onSubmit={rename}>
                <NameField label="新しい名前" value={editing.name} onChange={(next) => setEditing({ ...editing, name: next })} />
                {error && <p role="alert">{error}</p>}
                <div><button type="button" onClick={() => { setEditing(null); setError(null); }}>やめる</button><button type="submit" className="go">変える</button></div>
                <button type="button" className="to-delete" onClick={() => { setDeleting(id); setEditing(null); setError(null); }}><Trash2 size={14} />{who}を削除する</button>
              </form>
            )}
            {deleting === id && (
              <div className="user-form danger" role="alertdialog" aria-label="削除の確認">
                <p><b>{id === null ? 'ゲストの記録を消しますか？' : `「${who}」を削除しますか？`}</b><br />
                  花びら、桜の木、スコア、買ったものが すべて消えます。元には戻せません。</p>
                {error && <p role="alert">{error}</p>}
                <div><button type="button" onClick={() => setDeleting(undefined)}>やめる</button><button type="button" className="erase" onClick={() => remove(id)}>{id === null ? '消す' : '削除する'}</button></div>
              </div>
            )}
          </li>
        ))}
      </ul>

      {users.length < MAX_USERS ? (
        <form className="user-form register" onSubmit={register}>
          <h3><UserPlus size={18} />新しく登録する</h3>
          <NameField label="名前（ニックネーム）" value={name} onChange={(next) => { setName(next); if (error) setError(nameProblem(next)); }} />
          {guestPlayed && (
            <fieldset>
              <legend>ゲストの記録をどうする？</legend>
              <label><input type="radio" name="carry" checked={keep} onChange={() => setKeep(true)} /><span>引き継いで保存する<small>花びら {guest.totalPetals.toLocaleString('ja-JP')}枚も桜の木も、そのまま。ゲストは最初からになります。</small></span></label>
              <label><input type="radio" name="carry" checked={!keep} onChange={() => setKeep(false)} /><span>はじめから遊ぶ<small>ゲストの記録は、ゲストに残ります。</small></span></label>
            </fieldset>
          )}
          {error && !editing && deleting === undefined && <p role="alert">{error}</p>}
          <button type="submit" className="go">登録する</button>
        </form>
      ) : <p className="tree-note">登録は{MAX_USERS}人までです。新しく登録するには、だれかを削除してね。</p>}
      <p className="tree-note">記録は、この端末のこのブラウザの中だけに保存されます。ほかの端末とは共有されません。ブラウザのデータを消すと、記録も消えます。</p>
    </div>
  );
}
