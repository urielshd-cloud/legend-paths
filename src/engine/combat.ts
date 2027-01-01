import { POWERS, classById } from './classes';
import { armorValue, clampHero, healAmount, weaponBonus } from './character';
import { check, isSuccess, type Rng } from './dice';
import { advanceIntent, buildEnemy, TIER_XP } from './enemies';
import type {
  Attr,
  Character,
  CheckResult,
  CombatState,
  Difficulty,
  Effect,
  EnemyStyle,
  EnemyTier,
} from './types';
import { DIFFICULTY_DC } from './types';

export type FreeEffect = 'damage' | 'stun' | 'defend' | 'escape' | 'weaken' | 'advantage';
export interface FreeInterp {
  attr: Attr;
  difficulty: Difficulty;
  effect: FreeEffect;
  /** בונוס על שימוש חכם בסביבה, 0 עד 3 */
  bonus: number;
  summary: string;
}

export type CombatAction =
  | { type: 'attack' }
  | { type: 'power'; powerId: string }
  | { type: 'defend' }
  | { type: 'item'; itemId: string }
  | { type: 'flee' }
  | { type: 'free'; text: string; interp: FreeInterp };

export interface RoundResult {
  hero: Character;
  combat: CombatState;
  facts: string[];
  check?: CheckResult;
}

export function startCombat(
  hero: Character,
  spec: { name: string; description: string; tier: EnemyTier; style: EnemyStyle },
  rng: Rng,
): CombatState {
  const enemy = buildEnemy(spec, hero.level, rng);
  return { enemy, round: 1, effects: [], log: [], lastRoundFacts: [] };
}

function hasEff(c: CombatState, id: Effect['id'], target: Effect['target']) {
  return c.effects.find((e) => e.id === id && e.target === target);
}
function addEff(c: CombatState, e: Effect): CombatState {
  return { ...c, effects: [...c.effects.filter((x) => !(x.id === e.id && x.target === e.target)), e] };
}
function dropEff(c: CombatState, id: Effect['id'], target: Effect['target']): CombatState {
  return { ...c, effects: c.effects.filter((x) => !(x.id === id && x.target === target)) };
}

export function canFlee(c: CombatState): boolean {
  return c.enemy.tier !== 'boss';
}

export function fleeDc(c: CombatState): number {
  return { minion: 7, standard: 9, elite: 11, boss: 99 }[c.enemy.tier];
}

export function enemyDef(c: CombatState): number {
  const exposed = hasEff(c, 'exposed', 'enemy')?.value ?? 0;
  const guard = c.enemy.intent.kind === 'guard' ? 3 : 0;
  return c.enemy.def - exposed + guard;
}

export function xpForVictory(c: CombatState): number {
  return TIER_XP[c.enemy.tier];
}

/** סבב אחד: פעולת השחקן, ואז האויב מבצע את מה שהכריז עליו */
export function resolveRound(heroIn: Character, combatIn: CombatState, action: CombatAction, rng: Rng): RoundResult {
  let hero = { ...heroIn };
  let c: CombatState = { ...combatIn, enemy: { ...combatIn.enemy }, effects: [...combatIn.effects] };
  const facts: string[] = [];
  let mainCheck: CheckResult | undefined;
  let dealtThisRound = 0;
  let extraIncoming = 0;
  const cls = classById(hero.classId);
  const en = c.enemy;

  const dealDamage = (amount: number, source: string) => {
    const d = Math.max(1, Math.round(amount));
    en.hp = Math.max(0, en.hp - d);
    dealtThisRound += d;
    facts.push(`${source}: ${d} נזק ל${en.name} (נשארו לו ${en.hp} מתוך ${en.maxHp})`);
  };

  const attackRoll = (extraBonus = 0, ignoreGuard = false) => {
    let bonus = extraBonus;
    const mark = hasEff(c, 'mark', 'hero');
    if (mark) bonus += 3;
    const adv = hasEff(c, 'advantage', 'hero');
    if (adv) {
      bonus += adv.value;
      c = dropEff(c, 'advantage', 'hero');
    }
    const dc = ignoreGuard && en.intent.kind === 'guard' ? enemyDef(c) - 3 : enemyDef(c);
    const r = check(rng, cls.weaponAttr, hero.attrs[cls.weaponAttr], dc, bonus);
    return { r, mark: !!mark };
  };

  switch (action.type) {
    case 'attack': {
      const { r, mark } = attackRoll();
      mainCheck = r;
      if (r.outcome === 'fail') {
        facts.push(`התקפה עם ה${cls.weaponName}: החטאה`);
      } else {
        let dmg = rng.die(6) + hero.attrs[cls.weaponAttr] + weaponBonus(hero) + (mark ? rng.die(6) : 0);
        if (r.outcome === 'crit') dmg = Math.round(dmg * 1.5) + 2;
        dealDamage(dmg, r.outcome === 'crit' ? 'פגיעה מושלמת' : 'פגיעה');
        if (r.outcome === 'partial') {
          extraIncoming += 2;
          facts.push('הפגיעה השאירה אותך חשוף לרגע');
        }
      }
      break;
    }
    case 'power': {
      const def = POWERS[action.powerId];
      const owned = hero.powers.find((p) => p.id === action.powerId);
      if (!def || !owned) throw new Error('כוח לא מוכר');
      if (hero.energy < def.cost) throw new Error('אין מספיק אנרגיה');
      hero.energy -= def.cost;
      if (hero.energy <= 0) {
        hero.hp = Math.max(1, hero.hp - 2);
        facts.push('התרוקנת עד הסוף: קהות הד, איבדת 2 חיים');
      }
      const r2 = owned.rank === 2;
      const a = hero.attrs[def.attr];
      facts.push(`השתמשת בכוח "${def.name}"`);
      switch (def.kind) {
        case 'damage': {
          let dmg = 0;
          if (def.id === 'storm_strike') dmg = rng.die(6) + a + 4;
          else if (def.id === 'shadow_stab') dmg = rng.die(6) + a + 3;
          else if (def.id === 'light_lance') dmg = rng.roll(2, 6) + a;
          else if (def.id === 'flame_storm') dmg = rng.roll(r2 ? 4 : 3, 6) + a;
          else dmg = rng.die(6) + a + 2;
          if (r2 && def.id !== 'flame_storm') dmg += 3;
          dealDamage(dmg, def.name);
          break;
        }
        case 'multi': {
          for (let i = 0; i < 2 && en.hp > 0; i++) {
            const { r } = attackRoll();
            if (!mainCheck) mainCheck = r;
            if (r.outcome === 'fail') facts.push('מכה אחת החטיאה');
            else dealDamage(rng.die(6) + a + weaponBonus(hero) + (r2 ? 2 : 0), `מכה ${i + 1}`);
          }
          break;
        }
        case 'heal': {
          const amt = healAmount(hero, 'power', def.id);
          const before = hero.hp;
          hero = clampHero({ ...hero, hp: hero.hp + amt });
          facts.push(`חזרו לך ${hero.hp - before} חיים`);
          break;
        }
        case 'shield': {
          const v = (def.id === 'radiant_ward' ? 8 : 6) + hero.level + (r2 ? 4 : 0);
          c = addEff(c, { id: 'shield', rounds: 99, value: v, target: 'hero' });
          facts.push(`מגן שסופג ${v} נזק`);
          break;
        }
        case 'stun': {
          const r = check(rng, def.attr, a, enemyDef(c), r2 ? 2 : 0);
          mainCheck = r;
          if (isSuccess(r.outcome)) {
            c = addEff(c, { id: 'stun', rounds: 1, value: 1, target: 'enemy' });
            facts.push(`${en.name} משותק ומאבד את הסבב`);
          } else if (r.outcome === 'partial') {
            c = addEff(c, { id: 'weaken', rounds: 1, value: 3, target: 'enemy' });
            facts.push(`${en.name} מתנער חלקית, המכה הבאה שלו חלשה יותר`);
          } else facts.push(`${en.name} משתחרר מהכוח`);
          break;
        }
        case 'weaken': {
          c = addEff(c, { id: 'weaken', rounds: r2 ? 3 : 2, value: 3, target: 'enemy' });
          facts.push(`${en.name} מבוהל, המכות שלו חלשות יותר`);
          break;
        }
        case 'mark': {
          c = addEff(c, { id: 'mark', rounds: r2 ? 3 : 2, value: 3, target: 'hero' });
          facts.push(`סימנת את ${en.name} כטרף`);
          break;
        }
        case 'poison': {
          c = addEff(c, { id: 'poison', rounds: 3, value: r2 ? 5 : 3, target: 'enemy' });
          facts.push(`${en.name} מורעל`);
          break;
        }
        case 'riposte': {
          c = addEff(c, { id: 'riposte', rounds: 1, value: r2 ? 3 : 0, target: 'hero' });
          facts.push('נעמדת בעמדת נגד');
          break;
        }
        case 'evade': {
          c = addEff(c, { id: 'evade', rounds: 3, value: 1, target: 'hero' });
          if (r2) c = addEff(c, { id: 'advantage', rounds: 3, value: 2, target: 'hero' });
          facts.push(`${en.name} מאבד אותך בתוך העשן`);
          break;
        }
        case 'expose': {
          c = addEff(c, { id: 'exposed', rounds: 99, value: r2 ? 3 : 2, target: 'enemy' });
          facts.push(`גילית את נקודת התורפה של ${en.name}`);
          break;
        }
      }
      break;
    }
    case 'defend': {
      c = addEff(c, { id: 'defend', rounds: 1, value: 60, target: 'hero' });
      c = addEff(c, { id: 'advantage', rounds: 3, value: 2, target: 'hero' });
      facts.push('נעמדת בהגנה ומחכה להזדמנות');
      break;
    }
    case 'item': {
      const item = hero.inventory.find((i) => i.id === action.itemId);
      if (!item) throw new Error('החפץ לא נמצא');
      if (item.kind === 'healing') {
        const before = hero.hp;
        hero = clampHero({ ...hero, hp: hero.hp + healAmount(hero, 'potion') });
        facts.push(`שתית ${item.name} וחזרו לך ${hero.hp - before} חיים`);
      } else if (item.kind === 'tonic') {
        const before = hero.energy;
        hero = clampHero({ ...hero, energy: hero.energy + 6 });
        facts.push(`שתית ${item.name} וחזרו לך ${hero.energy - before} אנרגיה`);
      } else if (item.kind === 'bomb') {
        dealDamage(rng.roll(2, 6) + 2, item.name);
      } else throw new Error('אי אפשר להשתמש בחפץ הזה בקרב');
      hero.inventory = hero.inventory.filter((i) => i.id !== item.id);
      break;
    }
    case 'flee': {
      if (!canFlee(c)) throw new Error('אי אפשר לברוח מהאויב הזה');
      const r = check(rng, 'dex', hero.attrs.dex, fleeDc(c));
      mainCheck = r;
      if (isSuccess(r.outcome)) {
        facts.push('ברחת מהקרב');
        c.result = 'fled';
      } else if (r.outcome === 'partial') {
        facts.push('ברחת, אבל לא בלי מכה אחרונה');
        c.result = 'fled';
        extraIncoming += 0;
      } else facts.push('ניסית לברוח ולא הצלחת');
      break;
    }
    case 'free': {
      const it = action.interp;
      const dc = it.effect === 'escape' ? fleeDc(c) : Math.max(DIFFICULTY_DC[it.difficulty], it.effect === 'damage' ? enemyDef(c) - 1 : 0);
      const bonus = Math.max(0, Math.min(3, Math.round(it.bonus || 0)));
      const r = check(rng, it.attr, hero.attrs[it.attr], dc, bonus);
      mainCheck = r;
      facts.push(`פעולה חופשית: ${it.summary || action.text}`);
      const ok = isSuccess(r.outcome);
      switch (it.effect) {
        case 'damage':
          if (r.outcome !== 'fail') {
            let dmg = rng.die(6) + hero.attrs[it.attr] + 2 + bonus;
            if (r.outcome === 'crit') dmg += 4;
            if (r.outcome === 'partial') dmg = Math.ceil(dmg / 2);
            dealDamage(dmg, 'הפעולה שלך');
          } else facts.push('זה לא עבד');
          break;
        case 'stun':
          if (ok) {
            c = addEff(c, { id: 'stun', rounds: 1, value: 1, target: 'enemy' });
            facts.push(`${en.name} מאבד את הסבב הבא`);
          } else facts.push('זה לא עצר אותו');
          break;
        case 'defend':
          c = addEff(c, { id: 'defend', rounds: 1, value: ok ? 80 : 50, target: 'hero' });
          facts.push(ok ? 'מצאת מחסה מצוין' : 'מצאת מחסה חלקי');
          break;
        case 'weaken':
          if (r.outcome !== 'fail') {
            c = addEff(c, { id: 'weaken', rounds: ok ? 2 : 1, value: 3, target: 'enemy' });
            facts.push(`${en.name} נחלש`);
          } else facts.push('זה לא החליש אותו');
          break;
        case 'escape':
          if (canFlee(c) && r.outcome !== 'fail') {
            c.result = 'fled';
            facts.push('הצלחת להימלט');
          } else facts.push('הדרך החוצה חסומה');
          break;
        case 'advantage':
        default:
          if (r.outcome !== 'fail') {
            c = addEff(c, { id: 'advantage', rounds: 3, value: ok ? 3 : 2, target: 'hero' });
            facts.push('יצרת לעצמך יתרון להתקפה הבאה');
          } else facts.push('התכנית לא הצליחה');
      }
      break;
    }
  }

  // ניצחון לפני תור האויב
  if (en.hp <= 0) {
    c.result = 'victory';
  }

  // תור האויב
  if (!c.result || (c.result === 'fled' && mainCheck?.outcome === 'partial')) {
    const stun = hasEff(c, 'stun', 'enemy');
    if (stun) {
      c = dropEff(c, 'stun', 'enemy');
      facts.push(`${en.name} לא מצליח לפעול בסבב הזה`);
    } else {
      const kind = en.intent.kind;
      const interrupted = kind === 'spell' && dealtThisRound >= Math.ceil(en.maxHp * 0.3);
      if (interrupted) {
        facts.push(`קטעת את הכישוף של ${en.name}!`);
      } else if (kind === 'guard') {
        if (en.style === 'brute' || en.style === 'caster') {
          const heal = Math.max(1, Math.round(en.maxHp * 0.08));
          en.hp = Math.min(en.maxHp, en.hp + heal);
          facts.push(`${en.name} מתבצר ומחזיר ${heal} חיים`);
        } else facts.push(`${en.name} נזהר ושומר מרחק`);
      } else {
        const evade = hasEff(c, 'evade', 'hero');
        if (evade) {
          c = dropEff(c, 'evade', 'hero');
          facts.push(`${en.name} תוקף ומחטיא אותך`);
        } else {
          let dmg = rng.die(en.dmgDie) + en.dmgBonus;
          if (kind === 'heavy') dmg *= 2;
          if (kind === 'spell') dmg = Math.round(dmg * 1.6);
          if (kind === 'drain') dmg = Math.round(dmg * 0.7);
          dmg += extraIncoming;
          const weak = hasEff(c, 'weaken', 'enemy');
          if (weak) dmg -= weak.value;
          const defend = hasEff(c, 'defend', 'hero');
          if (defend) dmg = Math.round(dmg * (1 - defend.value / 100));
          if (kind !== 'spell') dmg -= armorValue(hero);
          dmg = Math.max(kind === 'spell' ? 2 : 1, dmg);
          const shield = hasEff(c, 'shield', 'hero');
          if (shield) {
            const absorbed = Math.min(shield.value, dmg);
            dmg -= absorbed;
            const left = shield.value - absorbed;
            c = left > 0 ? addEff(c, { ...shield, value: left }) : dropEff(c, 'shield', 'hero');
            facts.push(`המגן ספג ${absorbed} נזק`);
          }
          hero.hp = Math.max(0, hero.hp - dmg);
          const what = { attack: 'תקף', heavy: 'הנחית מכה מוחצת', spell: 'הטיל כישוף', drain: 'פגע ושאב ממך כוח', guard: '' }[kind];
          facts.push(`${en.name} ${what}: ${dmg} נזק לך (נשארו לך ${hero.hp} חיים)`);
          if (kind === 'drain') {
            const lost = Math.min(2, hero.energy);
            hero.energy -= lost;
            if (lost) facts.push(`איבדת ${lost} אנרגיה`);
          }
          const rip = hasEff(c, 'riposte', 'hero');
          if (rip && en.hp > 0) {
            const d = rng.die(6) + hero.attrs.str + rip.value;
            en.hp = Math.max(0, en.hp - d);
            facts.push(`עמדת הנגד: החזרת ${d} נזק`);
          }
        }
      }
    }
    // רעל
    const poison = hasEff(c, 'poison', 'enemy');
    if (poison && en.hp > 0) {
      en.hp = Math.max(0, en.hp - poison.value);
      facts.push(`הרעל פוגע: ${poison.value} נזק ל${en.name}`);
    }
    if (en.hp <= 0) c.result = 'victory';
    else if (hero.hp <= 0) c.result = 'defeat';
  }

  // סוף סבב: משך ההשפעות
  c.effects = c.effects
    .map((e) => (['shield', 'exposed', 'evade', 'advantage'].includes(e.id) ? e : { ...e, rounds: e.rounds - 1 }))
    .filter((e) => e.rounds > 0);
  if (!c.result) {
    // אנרגיה חוזרת לאט בזמן קרב, כדי שהכוחות יישארו החלטה מעניינת
    hero.energy = Math.min(hero.maxEnergy, hero.energy + 1);
    c.enemy = advanceIntent(en, rng);
    c.round += 1;
  } else c.enemy = en;
  c.lastRoundFacts = facts;
  c.log = [...c.log, ...facts].slice(-40);
  return { hero: clampHero(hero), combat: c, facts, check: mainCheck };
}

export const DEFEAT_OUTCOMES = ['captured', 'lost_item', 'wound'] as const;
export type DefeatOutcome = (typeof DEFEAT_OUTCOMES)[number];

/** הפסד בקרב לא הורג: נבחרת תוצאה, והסיפור ממשיך */
export function applyDefeat(hero: Character, rng: Rng, enemyName: string): { hero: Character; outcome: DefeatOutcome; text: string } {
  const valuable = hero.inventory.filter((i) => i.kind !== 'key');
  const options: DefeatOutcome[] = ['captured', 'wound'];
  if (valuable.length) options.push('lost_item');
  const outcome = rng.pick(options);
  let h = { ...hero };
  let text = '';
  if (outcome === 'lost_item') {
    const lost = rng.pick(valuable);
    h.inventory = h.inventory.filter((i) => i.id !== lost.id);
    text = `הובסת בידי ${enemyName}. כשהתעוררת, ${lost.name} כבר לא היה איתך.`;
  } else if (outcome === 'wound') {
    h.wounds = [...h.wounds, `פצע מהקרב מול ${enemyName}`];
    text = `הובסת בידי ${enemyName} ונשאר לך פצע עמוק (2 חיים פחות עד סוף ההרפתקה).`;
  } else {
    text = `הובסת בידי ${enemyName} ונלקחת בשבי.`;
  }
  h = clampHero({ ...h, hp: Math.max(1, Math.ceil(h.maxHp * 0.3)) });
  return { hero: h, outcome, text };
}
