import { POWERS } from './classes';
import { addXp, clampHero, effectiveMaxHp, makeItem } from './character';
import type { Attr, Choice, Difficulty, GameState, ItemKind, NpcStatus, Outcome } from './types';
import { ATTRS } from './types';

/** מה שהמספר מחזיר בכל תור (אחרי פענוח JSON). הקוד מאשר רק מה שמתאים לחוקים */
export interface NarratorTurn {
  narration: string;
  choices: { text: string; attribute?: string; difficulty?: string; power?: string }[];
  changes?: {
    hp?: number;
    energy?: number;
    gold?: number;
    add_items?: { name: string; kind: string; note?: string }[];
    remove_items?: string[];
    location?: string;
    new_places?: string[];
    npcs?: { name: string; attitude?: number; status?: string; note?: string }[];
    quests?: { title: string; status?: string; note?: string }[];
    decision?: string;
    rest?: string;
    xp_award?: number;
  };
  beat_reached?: boolean;
  combat?: { name: string; description?: string; tier?: string; style?: string } | null;
  adventure_complete?: boolean;
  memory?: string;
}

const ITEM_KINDS: ItemKind[] = ['weapon', 'armor', 'healing', 'tonic', 'bomb', 'key', 'treasure', 'misc'];
const DIFFS: Difficulty[] = ['easy', 'normal', 'hard', 'very_hard'];
const NPC_STATUSES: NpcStatus[] = ['alive', 'dead', 'missing', 'captured'];

export function sanitizeChoices(raw: NarratorTurn['choices'] | undefined, state: GameState): Choice[] {
  const out: Choice[] = [];
  for (const c of raw ?? []) {
    const text = String(c?.text ?? '').trim().slice(0, 160);
    if (!text) continue;
    const ch: Choice = { text };
    if (c.attribute && (ATTRS as string[]).includes(c.attribute)) {
      ch.attr = c.attribute as Attr;
      ch.difficulty = DIFFS.includes(c.difficulty as Difficulty) ? (c.difficulty as Difficulty) : 'normal';
    }
    if (c.power && POWERS[c.power] && state.hero.powers.some((p) => p.id === c.power)) {
      ch.powerId = c.power;
      if (!ch.attr) {
        ch.attr = POWERS[c.power].attr;
        ch.difficulty = 'normal';
      }
    }
    out.push(ch);
    if (out.length >= 4) break;
  }
  if (out.length === 0) {
    out.push({ text: 'להמשיך הלאה בזהירות' }, { text: 'לבחון את הסביבה', attr: 'int', difficulty: 'normal' });
  }
  return out;
}

export interface ApplyContext {
  /** תוצאת הבדיקה של הפעולה בתור הזה, אם הייתה */
  outcome?: Outcome;
  inCombatAftermath?: boolean;
}

export interface ApplyResult {
  state: GameState;
  notes: string[];
  levelUps: number;
}

/** מאשר את השינויים שהמספר הציע, לפי החוקים, ומחזיר מצב חדש והערות לשחקן */
export function applyChanges(stateIn: GameState, t: NarratorTurn, ctx: ApplyContext): ApplyResult {
  const s: GameState = structuredClone(stateIn);
  const notes: string[] = [];
  const ch = t.changes ?? {};
  let hero = s.hero;
  const maxHp = effectiveMaxHp(hero);

  // חיים: נזק רק כשהפעולה לא הצליחה לגמרי, וריפוי מוגבל
  if (typeof ch.hp === 'number' && Number.isFinite(ch.hp) && ch.hp !== 0) {
    let d = Math.round(ch.hp);
    if (d < 0) {
      const cap = ctx.outcome === 'fail' ? 0.35 : ctx.outcome === 'partial' ? 0.2 : ctx.outcome ? 0 : 0.15;
      d = Math.max(d, -Math.ceil(maxHp * cap));
      if (hero.hp + d < 1) d = 1 - hero.hp; // נזק מחוץ לקרב לא מפיל
    } else {
      d = Math.min(d, Math.ceil(maxHp * 0.3));
    }
    if (d !== 0) {
      hero = { ...hero, hp: hero.hp + d };
      notes.push(d < 0 ? `איבדת ${-d} חיים` : `חזרו לך ${d} חיים`);
    }
  }
  if (typeof ch.energy === 'number' && Number.isFinite(ch.energy) && ch.energy !== 0) {
    const d = Math.max(-4, Math.min(4, Math.round(ch.energy)));
    hero = { ...hero, energy: hero.energy + d };
    if (d) notes.push(d < 0 ? `איבדת ${-d} אנרגיה` : `קיבלת ${d} אנרגיה`);
  }
  if (typeof ch.gold === 'number' && Number.isFinite(ch.gold) && ch.gold !== 0) {
    let d = Math.round(ch.gold);
    d = Math.max(-hero.gold, Math.min(d, 25 + hero.level * 15));
    hero = { ...hero, gold: hero.gold + d };
    if (d) notes.push(d > 0 ? `קיבלת ${d} מטבעות` : `שילמת ${-d} מטבעות`);
  }
  // מנוחה: קצרה בכל זמן, ארוכה פעם אחת בכל מערכה
  if (ch.rest === 'short') {
    hero = { ...hero, hp: hero.hp + Math.ceil(maxHp * 0.25), energy: hero.energy + Math.ceil(hero.maxEnergy * 0.5) };
    notes.push('מנוחה קצרה: חזרו לך חיים ואנרגיה');
  } else if (ch.rest === 'long') {
    if (s.world.longRestsThisAct < 1) {
      hero = { ...hero, hp: maxHp, energy: hero.maxEnergy };
      s.world.longRestsThisAct += 1;
      notes.push('מנוחה ארוכה: החיים והאנרגיה מלאים');
    } else {
      hero = { ...hero, hp: hero.hp + Math.ceil(maxHp * 0.25), energy: hero.energy + Math.ceil(hero.maxEnergy * 0.5) };
      notes.push('מנוחה קצרה: חזרו לך חיים ואנרגיה');
    }
  }
  // חפצים: עד 2 חדשים בכל תור, ומחיקה רק של מה שיש
  for (const it of (ch.add_items ?? []).slice(0, 2)) {
    const name = String(it?.name ?? '').trim();
    if (!name || hero.inventory.length >= 16) continue;
    const kind = ITEM_KINDS.includes(it.kind as ItemKind) ? (it.kind as ItemKind) : 'misc';
    hero = { ...hero, inventory: [...hero.inventory, makeItem(name, kind, it.note)] };
    notes.push(`קיבלת: ${name.slice(0, 40)}`);
  }
  for (const name of ch.remove_items ?? []) {
    const n = String(name).trim();
    const idx = hero.inventory.findIndex((i) => i.name === n) >= 0 ? hero.inventory.findIndex((i) => i.name === n) : hero.inventory.findIndex((i) => n && (i.name.includes(n) || n.includes(i.name)));
    if (idx >= 0) {
      notes.push(`איבדת: ${hero.inventory[idx].name}`);
      hero = { ...hero, inventory: hero.inventory.filter((_, i) => i !== idx) };
    }
  }
  s.hero = clampHero(hero);

  // מקומות
  if (ch.location && String(ch.location).trim()) {
    const loc = String(ch.location).trim().slice(0, 60);
    if (loc !== s.world.location) {
      s.world.location = loc;
      if (!s.world.places.includes(loc)) s.world.places.push(loc);
    }
  }
  for (const p of ch.new_places ?? []) {
    const name = String(p).trim().slice(0, 60);
    if (name && !s.world.places.includes(name)) s.world.places.push(name);
  }
  // דמויות: מת לא חוזר לחיים
  for (const n of (ch.npcs ?? []).slice(0, 4)) {
    const name = String(n?.name ?? '').trim().slice(0, 40);
    if (!name) continue;
    let npc = s.world.npcs.find((x) => x.name === name);
    if (!npc) {
      npc = { name, attitude: 0, status: 'alive', note: '' };
      s.world.npcs.push(npc);
    }
    if (typeof n.attitude === 'number' && Number.isFinite(n.attitude)) {
      const target = Math.max(-3, Math.min(3, Math.round(n.attitude)));
      npc.attitude = Math.max(npc.attitude - 2, Math.min(npc.attitude + 2, target));
    }
    if (n.status && NPC_STATUSES.includes(n.status as NpcStatus) && npc.status !== 'dead') npc.status = n.status as NpcStatus;
    if (n.note) npc.note = String(n.note).slice(0, 140);
  }
  // משימות
  for (const q of (ch.quests ?? []).slice(0, 3)) {
    const title = String(q?.title ?? '').trim().slice(0, 80);
    if (!title) continue;
    let quest = s.world.quests.find((x) => x.title === title);
    if (!quest) {
      quest = { title, status: 'open', note: '' };
      s.world.quests.push(quest);
      notes.push(`משימה חדשה: ${title}`);
    }
    const st = q.status === 'done' || q.status === 'failed' ? q.status : undefined;
    if (st && quest.status === 'open') {
      quest.status = st;
      if (st === 'done') notes.push(`משימה הושלמה: ${title}`);
    }
    if (q.note) quest.note = String(q.note).slice(0, 140);
  }
  if (ch.decision && String(ch.decision).trim()) {
    s.world.decisions = [...s.world.decisions, String(ch.decision).trim().slice(0, 140)].slice(-20);
  }

  // ניסיון: הקוד קובע את הבסיס, והמספר יכול להוסיף מעט על פתרון יצירתי
  let xp = 0;
  if (ctx.outcome === 'crit' || ctx.outcome === 'success') xp += 10;
  else if (ctx.outcome === 'partial') xp += 5;
  if (typeof ch.xp_award === 'number' && Number.isFinite(ch.xp_award)) xp += Math.max(0, Math.min(25, Math.round(ch.xp_award)));
  const questsDone = (ch.quests ?? []).filter((q) => q.status === 'done').length;
  xp += questsDone * 40;

  // התקדמות בעלילה: רק צעד אחד בכל פעם
  s.story.turnsSinceBeat += 1;
  if (t.beat_reached && s.story.beatIndex < s.bible.beats.length) {
    const prevAct = s.bible.beats[s.story.beatIndex]?.act;
    s.story.beatIndex += 1;
    s.story.turnsSinceBeat = 0;
    xp += 40;
    const nextAct = s.bible.beats[s.story.beatIndex]?.act;
    if (nextAct && prevAct && nextAct !== prevAct) {
      s.world.longRestsThisAct = 0;
      notes.push(`מערכה ${nextAct} מתחילה`);
    }
  }
  let levelUps = 0;
  if (xp > 0) {
    const r = addXp(s.hero, xp);
    s.hero = r.hero;
    levelUps = r.levelUps;
    notes.push(`+${xp} ניסיון`);
  }
  s.pendingLevelUps += levelUps;
  return { state: s, notes, levelUps };
}

export function currentAct(s: GameState): 1 | 2 | 3 {
  const b = s.bible.beats[Math.min(s.story.beatIndex, s.bible.beats.length - 1)];
  return b?.act ?? 3;
}

/** האם מותר למספר לסיים את ההרפתקה עכשיו */
export function canComplete(s: GameState): boolean {
  return s.story.beatIndex >= s.bible.beats.length - 1;
}
