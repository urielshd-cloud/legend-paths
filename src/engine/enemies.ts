import type { Rng } from './dice';
import type { Enemy, EnemyStyle, EnemyTier, Intent, IntentKind } from './types';

const TIER_HP: Record<EnemyTier, number> = { minion: 9, standard: 18, elite: 28, boss: 40 };
const TIER_DEF: Record<EnemyTier, number> = { minion: 8, standard: 9, elite: 10, boss: 11 };
const TIER_DIE: Record<EnemyTier, number> = { minion: 4, standard: 6, elite: 6, boss: 8 };
export const TIER_XP: Record<EnemyTier, number> = { minion: 15, standard: 30, elite: 60, boss: 120 };
export const TIER_NAMES: Record<EnemyTier, string> = { minion: 'חלש', standard: 'רגיל', elite: 'מסוכן', boss: 'אויב ראשי' };

/** דפוס הפעולות של כל סגנון אויב. חוזר במחזוריות, עם קצת אקראיות */
const PATTERNS: Record<EnemyStyle, IntentKind[]> = {
  brute: ['attack', 'heavy', 'attack', 'guard', 'heavy'],
  agile: ['attack', 'attack', 'drain', 'attack', 'heavy'],
  caster: ['spell', 'attack', 'guard', 'spell', 'drain'],
  beast: ['attack', 'heavy', 'attack', 'attack', 'drain'],
};

const INTENT_TEXT: Record<EnemyStyle, Record<IntentKind, { label: string; hint: string }>> = {
  brute: {
    attack: { label: 'מניף את הנשק לעברך', hint: 'מכה רגילה' },
    heavy: { label: 'מרים את הנשק גבוה למכה מוחצת', hint: 'נזק כפול. הגנה חוסמת את רובו' },
    guard: { label: 'מתבצר מאחורי הנשק', hint: 'קשה לפגוע בו בסבב הזה, והוא מחזיר מעט חיים' },
    spell: { label: 'נושם עמוק', hint: 'מכה רגילה' },
    drain: { label: 'מחפש לתפוס אותך', hint: 'מכה שגם שורפת לך אנרגיה' },
  },
  agile: {
    attack: { label: 'מסתובב סביבך ומחפש פרצה', hint: 'מכה רגילה' },
    heavy: { label: 'מתכונן לזינוק מהיר', hint: 'נזק כפול. הגנה חוסמת את רובו' },
    guard: { label: 'נסוג צעד אחורה', hint: 'קשה לפגוע בו בסבב הזה' },
    spell: { label: 'זורק משהו לעברך', hint: 'מכה רגילה' },
    drain: { label: 'מכוון לנקודה רגישה', hint: 'מכה שגם שורפת לך אנרגיה' },
  },
  caster: {
    attack: { label: 'שולח הבזק קטן', hint: 'מכה רגילה' },
    heavy: { label: 'מתכונן להטיל כישוף הרסני', hint: 'נזק כפול. הגנה חוסמת את רובו' },
    guard: { label: 'מקיף את עצמו במחסום קסום', hint: 'קשה לפגוע בו בסבב הזה, והוא מחזיר מעט חיים' },
    spell: { label: 'אוסף כוח קסום בין הידיים', hint: 'כישוף חזק שעוקף שריון. נזק גדול או שיתוק יקטעו אותו' },
    drain: { label: 'לוחש לחש שואב', hint: 'מכה שגם שורפת לך אנרגיה' },
  },
  beast: {
    attack: { label: 'חושף שיניים ומסתער', hint: 'מכה רגילה' },
    heavy: { label: 'מתכווץ לזינוק', hint: 'נזק כפול. הגנה חוסמת את רובו' },
    guard: { label: 'מסתובב סביבך בזהירות', hint: 'קשה לפגוע בו בסבב הזה' },
    spell: { label: 'משמיע יללה מצמררת', hint: 'מכה רגילה' },
    drain: { label: 'מנסה לנעוץ בך שיניים', hint: 'מכה שגם שורפת לך אנרגיה' },
  },
};

export function intentFor(style: EnemyStyle, kind: IntentKind): Intent {
  const t = INTENT_TEXT[style][kind];
  return { kind, label: t.label, hint: t.hint };
}

export function buildEnemy(
  spec: { name: string; description: string; tier: EnemyTier; style: EnemyStyle },
  heroLevel: number,
  rng: Rng,
): Enemy {
  const tier: EnemyTier = TIER_HP[spec.tier] ? spec.tier : 'standard';
  const style: EnemyStyle = PATTERNS[spec.style] ? spec.style : 'brute';
  const scale = 1 + 0.22 * (heroLevel - 1);
  const hp = Math.round(TIER_HP[tier] * scale);
  const patternIndex = Math.floor(rng.next() * 2);
  return {
    name: (spec.name || 'יריב').slice(0, 40),
    description: (spec.description || '').slice(0, 200),
    tier,
    style,
    hp,
    maxHp: hp,
    def: TIER_DEF[tier] + Math.floor((heroLevel - 1) / 3),
    dmgDie: TIER_DIE[tier],
    dmgBonus: Math.floor(heroLevel / 2) + (tier === 'boss' ? 2 : tier === 'elite' ? 2 : tier === 'standard' ? 1 : 0),
    intent: intentFor(style, PATTERNS[style][patternIndex]),
    patternIndex,
  };
}

export function advanceIntent(e: Enemy, rng: Rng): Enemy {
  const pat = PATTERNS[e.style];
  // לפעמים מדלגים צעד בדפוס כדי שלא יהיה צפוי מדי
  const step = rng.next() < 0.2 ? 2 : 1;
  const idx = (e.patternIndex + step) % pat.length;
  return { ...e, patternIndex: idx, intent: intentFor(e.style, pat[idx]) };
}
