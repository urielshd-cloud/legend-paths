// טיפוסי הליבה של המשחק. הקוד מחזיק את האמת: חיים, אנרגיה, ציוד, קוביות ותוצאות.

export type Attr = 'str' | 'dex' | 'int' | 'spi';
export const ATTRS: Attr[] = ['str', 'dex', 'int', 'spi'];
export const ATTR_NAMES: Record<Attr, string> = { str: 'כוח', dex: 'זריזות', int: 'תבונה', spi: 'רוח' };

export type Difficulty = 'easy' | 'normal' | 'hard' | 'very_hard';
export const DIFFICULTY_DC: Record<Difficulty, number> = { easy: 7, normal: 9, hard: 11, very_hard: 13 };
export const DIFFICULTY_NAMES: Record<Difficulty, string> = { easy: 'קל', normal: 'רגיל', hard: 'קשה', very_hard: 'קשה מאוד' };

export type Outcome = 'crit' | 'success' | 'partial' | 'fail';
export const OUTCOME_NAMES: Record<Outcome, string> = {
  crit: 'הצלחה מזהירה',
  success: 'הצלחה',
  partial: 'הצלחה במחיר',
  fail: 'כישלון',
};

export interface CheckResult {
  attr: Attr;
  dice: [number, number];
  mod: number;
  bonus: number;
  total: number;
  dc: number;
  outcome: Outcome;
}

export type ItemKind = 'weapon' | 'armor' | 'healing' | 'tonic' | 'bomb' | 'key' | 'treasure' | 'misc';

export interface Item {
  id: string;
  name: string;
  kind: ItemKind;
  note?: string;
}

export interface OwnedPower {
  id: string;
  rank: 1 | 2;
}

export interface Character {
  name: string;
  classId: string;
  gender: 'm' | 'f';
  look: string;
  attrs: Record<Attr, number>;
  level: number;
  xp: number;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  powers: OwnedPower[];
  inventory: Item[];
  gold: number;
  /** פציעות מתמשכות: כל אחת מורידה 2 חיים מקסימליים עד סוף ההרפתקה */
  wounds: string[];
}

export interface Beat {
  act: 1 | 2 | 3;
  text: string;
}

export interface Bible {
  title: string;
  region: string;
  tone: string;
  premise: string;
  secret: string;
  heroHook: string;
  beats: Beat[];
  npcs: { name: string; role: string; want: string }[];
  places: { name: string; desc: string }[];
  openingLocation: string;
  firstQuest: string;
  heroLookEn: string;
  /** חוק קסם מקומי שקשור לסוד של ההרפתקה */
  magicLocal?: string;
  /** רמזים שנשתלים מוקדם ומתחברים לתפנית בשיא */
  clues?: string[];
}

export type NpcStatus = 'alive' | 'dead' | 'missing' | 'captured';
export interface Npc {
  name: string;
  attitude: number; // -3..3
  status: NpcStatus;
  note: string;
}

export interface Quest {
  title: string;
  status: 'open' | 'done' | 'failed';
  note: string;
}

export interface World {
  location: string;
  places: string[];
  npcs: Npc[];
  quests: Quest[];
  decisions: string[];
  longRestsThisAct: number;
}

export interface Choice {
  text: string;
  attr?: Attr;
  difficulty?: Difficulty;
  powerId?: string;
}

export type EntryKind = 'scene' | 'player' | 'check' | 'combat' | 'system' | 'reward';
export interface LogEntry {
  id: number;
  kind: EntryKind;
  text: string;
  check?: CheckResult;
  turn: number;
}

export type EnemyTier = 'minion' | 'standard' | 'elite' | 'boss';
export type EnemyStyle = 'brute' | 'agile' | 'caster' | 'beast';

export type IntentKind = 'attack' | 'heavy' | 'guard' | 'spell' | 'drain';
export interface Intent {
  kind: IntentKind;
  label: string;
  hint: string;
}

export interface Enemy {
  name: string;
  description: string;
  tier: EnemyTier;
  style: EnemyStyle;
  hp: number;
  maxHp: number;
  def: number;
  dmgDie: number;
  dmgBonus: number;
  intent: Intent;
  patternIndex: number;
}

export interface Effect {
  id: 'shield' | 'weaken' | 'mark' | 'poison' | 'riposte' | 'evade' | 'stun' | 'exposed' | 'defend' | 'advantage';
  /** מספר הסבבים שנותרו */
  rounds: number;
  value: number;
  target: 'hero' | 'enemy';
}

export interface CombatState {
  enemy: Enemy;
  round: number;
  effects: Effect[];
  log: string[];
  /** תיאור מצטבר של הסבב האחרון, עבור המספר */
  lastRoundFacts: string[];
  result?: 'victory' | 'defeat' | 'fled';
}

export interface StoryState {
  turn: number;
  beatIndex: number; // אינדקס נקודת המפתח הבאה שעוד לא הושגה
  turnsSinceBeat: number;
  /** שורת זיכרון אחת לכל תור ישן */
  memory: string[];
  /** סיכום דחוס של זיכרון ישן מאוד */
  summary: string;
  /** התורות האחרונים במלואם, עבור המספר */
  recent: { action: string; narration: string }[];
}

export interface GameState {
  version: 1;
  id: string;
  createdAt: number;
  updatedAt: number;
  hero: Character;
  bible: Bible;
  world: World;
  story: StoryState;
  log: LogEntry[];
  nextLogId: number;
  choices: Choice[];
  combat?: CombatState;
  pendingLevelUps: number;
  ended?: { epilogue: string; victory: boolean };
  /** פעולה שנשלחה למספר ועוד לא קיבלה תשובה (כדי שניסיון חוזר ישתמש באותו גלגול) */
  pending?: PendingAction;
  seed: number;
}

export interface PendingAction {
  action: string;
  check?: CheckResult;
  extra?: string;
  opening?: boolean;
  /** האם הפעולה הזו סוגרת קרב */
  afterCombat?: boolean;
}
