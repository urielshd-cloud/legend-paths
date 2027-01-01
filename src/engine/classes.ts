import type { Attr } from './types';

export type PowerKind =
  | 'damage'
  | 'multi'
  | 'heal'
  | 'shield'
  | 'stun'
  | 'weaken'
  | 'mark'
  | 'poison'
  | 'riposte'
  | 'evade'
  | 'expose';

export interface PowerDef {
  id: string;
  name: string;
  desc: string;
  rank2: string;
  cost: number;
  kind: PowerKind;
  attr: Attr;
  /** אפשר להשתמש בו גם מחוץ לקרב (ריפוי) */
  outside?: boolean;
}

export interface ClassDef {
  id: string;
  name: string;
  tagline: string;
  attrs: Record<Attr, number>;
  baseHp: number;
  hpPerLevel: number;
  baseEnergy: number;
  energyPerLevel: number;
  weaponAttr: Attr;
  weaponName: string;
  startPowers: string[];
  unlockPowers: string[];
  startItems: { name: string; kind: 'weapon' | 'armor' | 'healing' | 'tonic' | 'bomb' | 'misc' }[];
  lookHint: string;
}

export const POWERS: Record<string, PowerDef> = {
  // שומר הלהב
  storm_strike: { id: 'storm_strike', name: 'מכת סערה', desc: 'מכה עוצמתית שתמיד פוגעת: קוביית 6 ועוד כוח ועוד 4.', rank2: 'עוד 3 נזק.', cost: 3, kind: 'damage', attr: 'str' },
  shield_wall: { id: 'shield_wall', name: 'חומת מגן', desc: 'מגן שסופג 6 נזק ועוד הרמה שלך.', rank2: 'המגן סופג עוד 4.', cost: 2, kind: 'shield', attr: 'str' },
  battle_roar: { id: 'battle_roar', name: 'שאגת קרב', desc: 'האויב מבוהל: הנזק שלו קטן ב-3 לשני סבבים.', rank2: 'נמשך 3 סבבים.', cost: 3, kind: 'weaken', attr: 'spi' },
  riposte: { id: 'riposte', name: 'עמדת נגד', desc: 'כשהאויב תוקף אותך בסבב הזה, אתה מחזיר לו מכה של קוביית 6 ועוד כוח.', rank2: 'המכה החוזרת חזקה ב-3.', cost: 2, kind: 'riposte', attr: 'str' },
  second_wind: { id: 'second_wind', name: 'נשימה שנייה', desc: 'מחזיר 6 חיים ועוד פעמיים הרמה. עובד גם מחוץ לקרב.', rank2: 'מחזיר עוד 4 חיים.', cost: 4, kind: 'heal', attr: 'str', outside: true },
  rending_fury: { id: 'rending_fury', name: 'זעם השבר', desc: 'שתי התקפות רצופות, כל אחת עם גלגול פגיעה.', rank2: 'כל התקפה עושה עוד 2 נזק.', cost: 5, kind: 'multi', attr: 'str' },

  // צייד הצללים
  shadow_stab: { id: 'shadow_stab', name: 'דקירה מן הצל', desc: 'פוגעת תמיד ועוקפת הגנה: קוביית 6 ועוד זריזות ועוד 3.', rank2: 'עוד 3 נזק.', cost: 2, kind: 'damage', attr: 'dex' },
  smoke_veil: { id: 'smoke_veil', name: 'ענן עשן', desc: 'ההתקפה הבאה של האויב מחטיאה אותך.', rank2: 'וההתקפה הבאה שלך מקבלת 2 בונוס.', cost: 3, kind: 'evade', attr: 'dex' },
  hunters_mark: { id: 'hunters_mark', name: 'סימן הטורף', desc: 'לשני סבבים: 3 בונוס לפגיעה ועוד קוביית 6 נזק.', rank2: 'נמשך 3 סבבים.', cost: 2, kind: 'mark', attr: 'dex' },
  venom: { id: 'venom', name: 'ארס', desc: 'רעל שפוגע באויב 3 נזק בכל סבב, למשך 3 סבבים.', rank2: '5 נזק בכל סבב.', cost: 3, kind: 'poison', attr: 'dex' },
  pinning_shot: { id: 'pinning_shot', name: 'חץ משתק', desc: 'בדיקת זריזות מול ההגנה של האויב. בהצלחה הוא מאבד את הסבב הבא.', rank2: '2 בונוס לבדיקה.', cost: 4, kind: 'stun', attr: 'dex' },
  weak_spot: { id: 'weak_spot', name: 'נקודת תורפה', desc: 'חושף חולשה: ההגנה של האויב יורדת ב-2 עד סוף הקרב.', rank2: 'יורדת ב-3.', cost: 2, kind: 'expose', attr: 'int' },

  // אורג הרוחות
  light_lance: { id: 'light_lance', name: 'רומח אור', desc: 'פוגע תמיד: 2 קוביות 6 ועוד תבונה.', rank2: 'עוד 3 נזק.', cost: 3, kind: 'damage', attr: 'int' },
  mending_touch: { id: 'mending_touch', name: 'מגע מרפא', desc: 'מחזיר 6 חיים ועוד פעמיים רוח. עובד גם מחוץ לקרב.', rank2: 'מחזיר עוד 4 חיים.', cost: 3, kind: 'heal', attr: 'spi', outside: true },
  spirit_bonds: { id: 'spirit_bonds', name: 'כבלי רוח', desc: 'בדיקת רוח מול ההגנה של האויב. בהצלחה הוא מאבד את הסבב הבא.', rank2: '2 בונוס לבדיקה.', cost: 4, kind: 'stun', attr: 'spi' },
  radiant_ward: { id: 'radiant_ward', name: 'מגן זוהר', desc: 'מגן שסופג 8 נזק ועוד הרמה שלך.', rank2: 'סופג עוד 4.', cost: 3, kind: 'shield', attr: 'spi' },
  flame_storm: { id: 'flame_storm', name: 'סערת להבות', desc: 'פוגעת תמיד: 3 קוביות 6 ועוד תבונה.', rank2: 'עוד קוביית 6.', cost: 6, kind: 'damage', attr: 'int' },
  truth_whisper: { id: 'truth_whisper', name: 'לחישת אמת', desc: 'הרוחות לוחשות לך את החולשה שלו: ההגנה שלו יורדת ב-2 עד סוף הקרב.', rank2: 'יורדת ב-3.', cost: 2, kind: 'expose', attr: 'spi' },
};

export const CLASSES: ClassDef[] = [
  {
    id: 'warden',
    name: 'שומר הלהב',
    tagline: 'לוחם חזית עם מגן וחרב, עמיד וקשה להפיל.',
    attrs: { str: 3, dex: 1, int: 0, spi: 1 },
    baseHp: 24,
    hpPerLevel: 6,
    baseEnergy: 8,
    energyPerLevel: 2,
    weaponAttr: 'str',
    weaponName: 'חרב',
    startPowers: ['storm_strike', 'shield_wall'],
    unlockPowers: ['battle_roar', 'riposte', 'second_wind', 'rending_fury'],
    startItems: [
      { name: 'חרב ארוכה', kind: 'weapon' },
      { name: 'מגן עץ מחוזק', kind: 'armor' },
      { name: 'שיקוי ריפוי', kind: 'healing' },
    ],
    lookHint: 'שריון עור משומש, גלימה ירוקה, צלקת בגבה',
  },
  {
    id: 'stalker',
    name: 'צייד הצללים',
    tagline: 'מהיר ושקט, פוגע בנקודות התורפה ונעלם.',
    attrs: { str: 1, dex: 3, int: 1, spi: 0 },
    baseHp: 19,
    hpPerLevel: 5,
    baseEnergy: 10,
    energyPerLevel: 2,
    weaponAttr: 'dex',
    weaponName: 'פגיונות',
    startPowers: ['shadow_stab', 'smoke_veil'],
    unlockPowers: ['hunters_mark', 'venom', 'pinning_shot', 'weak_spot'],
    startItems: [
      { name: 'זוג פגיונות', kind: 'weapon' },
      { name: 'קשת קצרה', kind: 'weapon' },
      { name: 'שיקוי ריפוי', kind: 'healing' },
      { name: 'פצצת עשן', kind: 'bomb' },
    ],
    lookHint: 'ברדס כהה, צעיף על הפנים, עיניים חדות',
  },
  {
    id: 'weaver',
    name: 'אורג הרוחות',
    tagline: 'מכשף שמדבר עם רוחות הטבע, מרפא ומשחרר אור ואש.',
    attrs: { str: 0, dex: 1, int: 2, spi: 3 },
    baseHp: 16,
    hpPerLevel: 4,
    baseEnergy: 13,
    energyPerLevel: 3,
    weaponAttr: 'spi',
    weaponName: 'מטה',
    startPowers: ['light_lance', 'mending_touch'],
    unlockPowers: ['spirit_bonds', 'radiant_ward', 'flame_storm', 'truth_whisper'],
    startItems: [
      { name: 'מטה מגולף', kind: 'weapon' },
      { name: 'שיקוי ריפוי', kind: 'healing' },
      { name: 'משקה אנרגיה', kind: 'tonic' },
    ],
    lookHint: 'גלימה כחולה עם רקמת כוכבים, שיער ארוך, קמע ירח',
  },
];

export function classById(id: string): ClassDef {
  return CLASSES.find((c) => c.id === id) ?? CLASSES[0];
}

export const XP_FOR_LEVEL = [0, 0, 100, 250, 450, 700, 1000, 1400, 1900];
export const MAX_LEVEL = XP_FOR_LEVEL.length - 1;
