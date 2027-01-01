import React, { useState } from 'react';
import { FlaskConical, Lock, Star } from 'lucide-react';
import {
  CareId, CARES, getCare, MAX_TOOL, ResearchId, researchNeeds, researchPlan, robotSkin, TOOL_BONUS, toolLevel, toolName, VARIETIES, VarietyId,
} from '../game/garden';
import { paintVariety } from '../game/tree';
import { ProductId, PRODUCTS } from '../game/products';
import { SaveData } from '../game/types';
import { RobotPreview } from './RobotPreview';
import { Art, CareIcon, PayButton, Petals, ProductIcon } from './Shop';

export function VarietyIcon({ id, size }: { id: VarietyId; size: number }) {
  return <Art size={size} deps={[id]} draw={(ctx) => paintVariety(ctx, id, 100)} />;
}

export function ResearchIcon({ id, size }: { id: ResearchId; size: number }) {
  if (id === 'JUICE' || id === 'INK') return <ProductIcon id={id} size={size} />;
  return VARIETIES.some((v) => v.id === id) ? <VarietyIcon id={id as VarietyId} size={size} /> : <CareIcon id={id as CareId} size={size} />;
}

function Stars({ level }: { level: number }) {
  return (
    <span className="stars" aria-label={`改良 ${level}回`}>
      {Array.from({ length: MAX_TOOL }, (_, i) => <Star key={i} size={13} fill={i < level ? '#f2a91f' : '#e6dce8'} stroke="none" />)}
    </span>
  );
}

interface LabProps {
  save: SaveData;
  onResearch: (id: ResearchId) => void;
  onGraft: (id: VarietyId) => void;
  /** Go and use an invention. */
  onProduct: (id: ProductId) => void;
}

export function Lab({ save, onResearch, onGraft, onProduct }: LabProps) {
  const { garden } = save;
  const { research } = garden;
  const [chosen, setChosen] = useState<ResearchId>(
    research?.id ?? garden.found ?? VARIETIES.find(({ id }) => !garden.varieties.includes(id))?.id ?? garden.variety);
  const plan = researchPlan(garden, chosen);
  const variety = VARIETIES.find(({ id }) => id === chosen);
  const product = PRODUCTS.find(({ id }) => id === chosen);
  const made = product && garden.products.includes(product.id);
  const needs = researchNeeds(garden, chosen);
  const known = variety && garden.varieties.includes(variety.id);
  const level = variety || product ? 0 : toolLevel(garden, chosen as CareId);
  const running = research && researchPlan(garden, research.id);

  return (
    <div className="lab">
      <div className="lab-desk" data-busy={Boolean(research)} aria-live="polite">
        <RobotPreview skin={robotSkin(save)} accessory="GLASSES" size={58} fill={0.3} animated={Boolean(research)} />
        {research && running
          ? <p>「{running.name}」を研究中！<b>あと{research.left}回 遊ぶと完成</b></p>
          : <p>花びらで研究しよう。<br />どれにする？</p>}
        {research ? <FlaskConical size={30} /> : <Petals count={save.totalPetals} />}
      </div>

      <section className="goods">
        <ResearchIcon id={chosen} size={92} />
        <div>
          <h3>{variety || product ? (variety ?? product)!.name : plan?.name ?? toolName(chosen as CareId, level)}</h3>
          {Boolean(variety?.stars) && <p className="rarity" aria-label={`めずらしさ ${variety!.stars}`}>めずらしさ {'★'.repeat(variety!.stars)}</p>}
          <p>
            {variety || product
              ? made ? product!.use : (variety ?? product)!.text
              : plan
                ? `「${toolName(chosen as CareId, level)}」を改良。育ちが${Math.round(TOOL_BONUS * (level + 1) * 100)}%アップ！`
                : `改良は完ぺき！育ちが${Math.round(TOOL_BONUS * level * 100)}%アップ中。`}
          </p>
          {known && (garden.variety === variety.id
            ? <p className="using">いま咲いているよ</p>
            : <button type="button" className="use" onClick={() => onGraft(variety.id)}>接ぎ木して咲かせる</button>)}
          {made && <button type="button" className="use" onClick={() => onProduct(product.id)}>{product.id === 'JUICE' ? 'お客さんのところへ' : 'さくら屋で色をえらぶ'}</button>}
          {plan && (research?.id === chosen
            ? <p className="later"><FlaskConical size={14} />研究中（あと{research.left}回）</p>
            : needs
              ? <p className="later"><Lock size={13} />{needs}</p>
              : research
                ? <p className="later">いまの研究が終わったら始められるよ</p>
                : <><PayButton price={plan.price} have={save.totalPetals} verb="研究" onPay={() => onResearch(chosen)} /><p className="rounds">{plan.rounds}回 遊ぶと完成・失敗なし</p></>)}
        </div>
      </section>
      {(variety || product) && <p className="lab-fact"><b>{chosen === 'NIJI' ? '幻の桜' : '桜の豆知識'}</b>{(variety ?? product)!.fact}</p>}

      <h3>桜の品種 <small>{garden.varieties.length}/{VARIETIES.length}</small></h3>
      <div className="goods-grid varieties">
        {VARIETIES.map(({ id, name }) => {
          const owned = garden.varieties.includes(id);
          return (
            <button key={id} type="button" aria-pressed={chosen === id} data-locked={!owned} onClick={() => setChosen(id)}>
              <VarietyIcon id={id} size={62} />
              {name}
              <small>{garden.variety === id ? '開花中' : owned ? '咲かせられる' : research?.id === id ? '研究中' : '未研究'}</small>
            </button>
          );
        })}
      </div>

      <h3>桜の商品</h3>
      <div className="goods-grid products">
        {PRODUCTS.map(({ id, name }) => (
          <button key={id} type="button" aria-pressed={chosen === id} onClick={() => setChosen(id)}>
            <ProductIcon id={id} size={44} />
            <span>{name}<small>{garden.products.includes(id) ? '発明ずみ' : research?.id === id ? '研究中' : '未研究'}</small></span>
          </button>
        ))}
      </div>

      <h3>お世話の品の改良</h3>
      <div className="care-row">
        {CARES.map(({ id }) => (
          <button key={id} type="button" aria-pressed={chosen === id} onClick={() => setChosen(id)} aria-label={`${getCare(id).name}の改良`}>
            <CareIcon id={id} size={38} />
            <Stars level={toolLevel(garden, id)} />
          </button>
        ))}
      </div>
      <p className="tree-note">接ぎ木をしても、木の育ちはそのままです。品種はいつでも無料で変えられます。</p>
    </div>
  );
}
