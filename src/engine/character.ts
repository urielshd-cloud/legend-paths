import { CLASSES, POWERS, XP_FOR_LEVEL, MAX_LEVEL, classById } from './classes';
import type { Character, Item, ItemKind } from './types';

let itemCounter = 0;
export function makeItem(name: string, kind: ItemKind, note?: string): Item {
  itemCounter++;
  return { id: `i${Date.now().toString(36)}${itemCounter}`, name: name.trim().slice(0, 40), kind, ...(note ? { note: note.slice(0, 120) } : {}) };
}

export function createHero(classId: string, name: string, look: string, gender: 'm' | 'f' = 'm'): Character {
  const c = classById(classId);
  return {
    name: name.trim() || 'נווד',
    classId: c.id,
    gender,
    look: look.trim() || c.lookHint,
    attrs: { ...c.attrs },
    level: 1,
    xp: 0,
    hp: c.baseHp,
    maxHp: c.baseHp,
    energy: c.baseEnergy,
    maxEnergy: c.baseEnergy,
    powers: c.startPowers.map((id) => ({ id, rank: 1 as const })),
    inventory: c.startItems.map((it) => makeItem(it.name, it.kind)),
    gold: 10,
    wounds: [],
  };
}

export function effectiveMaxHp(h: Character): number {
  return Math.max(6, h.maxHp - h.wounds.length * 2);
}

export function clampHero(h: Character): Character {
  const max = effectiveMaxHp(h);
  return {
    ...h,
    hp: Math.max(0, Math.min(max, Math.round(h.hp))),
    energy: Math.max(0, Math.min(h.maxEnergy, Math.round(h.energy))),
    gold: Math.max(0, Math.round(h.gold)),
  };
}

export function healAmount(h: Character, kind: 'potion' | 'power', powerId?: string): number {
  if (kind === 'potion') return 8 + h.level * 2;
  const rank = h.powers.find((p) => p.id === powerId)?.rank ?? 1;
  const base = powerId === 'mending_touch' ? 6 + h.attrs.spi * 2 : 6 + h.level * 2;
  return base + (rank === 2 ? 4 : 0);
}

/** כמה עליות רמה הניסיון הזה פותח */
export function addXp(h: Character, amount: number): { hero: Character; levelUps: number } {
  const xp = h.xp + Math.max(0, Math.round(amount));
  let lvl = h.level;
  let ups = 0;
  while (lvl < MAX_LEVEL && xp >= XP_FOR_LEVEL[lvl + 1]) {
    lvl++;
    ups++;
  }
  return { hero: { ...h, xp }, levelUps: ups };
}

export function xpToNext(h: Character): { have: number; need: number } | null {
  if (h.level >= MAX_LEVEL) return null;
  return { have: h.xp - XP_FOR_LEVEL[h.level], need: XP_FOR_LEVEL[h.level + 1] - XP_FOR_LEVEL[h.level] };
}

export interface LevelUpOption {
  type: 'new' | 'upgrade';
  powerId: string;
}

export function levelUpOptions(h: Character): LevelUpOption[] {
  const c = classById(h.classId);
  const owned = new Set(h.powers.map((p) => p.id));
  const opts: LevelUpOption[] = c.unlockPowers.filter((id) => !owned.has(id)).map((id) => ({ type: 'new', powerId: id }));
  for (const p of h.powers) if (p.rank === 1) opts.push({ type: 'upgrade', powerId: p.id });
  return opts;
}

/** עליית רמה: חיים ואנרגיה מתווספים אוטומטית, והשחקן בוחר כוח חדש או שדרוג */
export function applyLevelUp(h: Character, opt: LevelUpOption | null): Character {
  const c = classById(h.classId);
  const level = h.level + 1;
  let powers = h.powers;
  if (opt) {
    if (opt.type === 'new' && POWERS[opt.powerId] && !powers.some((p) => p.id === opt.powerId)) {
      powers = [...powers, { id: opt.powerId, rank: 1 }];
    } else if (opt.type === 'upgrade') {
      powers = powers.map((p) => (p.id === opt.powerId ? { ...p, rank: 2 as const } : p));
    }
  }
  // כל רמה זוגית מוסיפה נקודה לתכונה הראשית
  const attrs = { ...h.attrs };
  if (level % 2 === 0) attrs[c.weaponAttr] = Math.min(5, attrs[c.weaponAttr] + 1);
  const maxHp = h.maxHp + c.hpPerLevel;
  const maxEnergy = h.maxEnergy + c.energyPerLevel;
  return clampHero({ ...h, level, powers, attrs, maxHp, maxEnergy, hp: h.hp + c.hpPerLevel, energy: h.energy + c.energyPerLevel });
}

export function weaponBonus(h: Character): number {
  return h.inventory.some((i) => i.kind === 'weapon') ? 0 : -2;
}

export function armorValue(h: Character): number {
  return Math.min(2, h.inventory.filter((i) => i.kind === 'armor').length);
}

export function classNameOf(h: Character): string {
  return classById(h.classId).name;
}

export { CLASSES };
