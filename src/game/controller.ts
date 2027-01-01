import type { Interpretation, Narrator } from '../ai/narrator';
import { POWERS } from '../engine/classes';
import { applyLevelUp, clampHero, healAmount, type LevelUpOption } from '../engine/character';
import { applyDefeat, resolveRound, startCombat, xpForVictory, type CombatAction } from '../engine/combat';
import { addXp } from '../engine/character';
import { Rng, check, newSeed } from '../engine/dice';
import { applyChanges, canComplete, currentAct, sanitizeChoices, type NarratorTurn } from '../engine/rules';
import type {
  Bible,
  Character,
  CheckResult,
  EnemyStyle,
  EnemyTier,
  EntryKind,
  GameState,
  PendingAction,
} from '../engine/types';
import { DIFFICULTY_DC } from '../engine/types';

export interface Ctl {
  narrator: Narrator;
  aiCombatNarration: boolean;
  onStatus?: (t: string) => void;
}

function log(s: GameState, kind: EntryKind, text: string, check?: CheckResult) {
  s.log.push({ id: s.nextLogId++, kind, text, turn: s.story.turn, ...(check ? { check } : {}) });
}

export function newGameState(hero: Character, bible: Bible): GameState {
  return {
    version: 1,
    id: `g${Date.now().toString(36)}`,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    hero,
    bible,
    world: { location: bible.openingLocation, places: [bible.openingLocation], npcs: [], quests: [], decisions: [], longRestsThisAct: 0 },
    story: { turn: 0, beatIndex: 0, turnsSinceBeat: 0, memory: [], summary: '', recent: [] },
    log: [],
    nextLogId: 1,
    choices: [],
    pendingLevelUps: 0,
    seed: newSeed(),
  };
}

/** יצירת עולם והפתיחה של ההרפתקה */
export async function startAdventure(ctl: Ctl, hero: Character, theme: string, chronicle: string[]): Promise<GameState> {
  ctl.onStatus?.('המספר בונה את העולם ואת העלילה...');
  const bible = await ctl.narrator.createBible(hero, theme, chronicle);
  const s = newGameState(hero, bible);
  s.pending = { action: 'פתיחה', opening: true };
  return s;
}

/** שולח למספר את הפעולה שממתינה, ומיישם את התשובה לפי החוקים */
export async function resolvePending(ctl: Ctl, stateIn: GameState): Promise<GameState> {
  const p = stateIn.pending;
  if (!p) return stateIn;
  ctl.onStatus?.('המספר כותב...');
  const t = await ctl.narrator.turn(stateIn, { action: p.action, check: p.check, extra: p.extra, opening: p.opening });
  return applyTurn(stateIn, t, p);
}

export function applyTurn(stateIn: GameState, t: NarratorTurn, p: PendingAction): GameState {
  const { state: s, notes } = applyChanges(stateIn, t, { outcome: p.check?.outcome });
  const narration = String(t.narration).trim();
  log(s, 'scene', narration);
  for (const n of notes) log(s, 'reward', n);
  s.choices = sanitizeChoices(t.choices, s);
  s.story.turn += 1;
  s.story.recent = [...s.story.recent, { action: p.opening ? 'פתיחת ההרפתקה' : p.action, narration }].slice(-6);
  s.story.memory = [...s.story.memory, String(t.memory || narration.slice(0, 120)).slice(0, 200)];
  s.pending = undefined;

  // סיום ההרפתקה מותר רק בנקודת המפתח האחרונה
  if (t.adventure_complete && canComplete(s)) {
    s.ended = { epilogue: narration, victory: true };
    s.choices = [];
    return s;
  }
  // קרב: הקוד קובע את הכוח של האויב, והמספר רק מציע
  if (t.combat && t.combat.name && !s.combat) {
    const rng = new Rng(s.seed);
    let tier = (['minion', 'standard', 'elite', 'boss'].includes(String(t.combat.tier)) ? t.combat.tier : 'standard') as EnemyTier;
    const act = currentAct(s);
    if (tier === 'boss' && s.story.beatIndex < s.bible.beats.length - 2) tier = 'elite';
    if (tier === 'elite' && act < 2) tier = 'standard';
    const style = (['brute', 'agile', 'caster', 'beast'].includes(String(t.combat.style)) ? t.combat.style : 'brute') as EnemyStyle;
    s.combat = startCombat(s.hero, { name: t.combat.name, description: t.combat.description ?? '', tier, style }, rng);
    s.seed = rng.seed;
    log(s, 'system', `קרב! ${s.combat.enemy.name}`);
  }
  return s;
}

/** חוק הקסם: מי שמתרוקן מאנרגיה עד הסוף מאבד 2 חיים */
function echoDullness(s: GameState) {
  if (s.hero.energy <= 0) {
    s.hero = { ...s.hero, hp: Math.max(1, s.hero.hp - 2) };
    log(s, 'reward', 'התרוקנת עד הסוף: קהות הד, איבדת 2 חיים');
  }
}

function needsRoll(s: GameState, attr?: string): boolean {
  return !!attr && attr !== 'none' && !!s;
}

/** בחירה אחת מהבחירות המוצעות */
export async function takeChoice(ctl: Ctl, stateIn: GameState, index: number): Promise<GameState> {
  const s: GameState = structuredClone(stateIn);
  const ch = s.choices[index];
  if (!ch) return stateIn;
  log(s, 'player', ch.text);
  let chk: CheckResult | undefined;
  let extra = '';
  if (needsRoll(s, ch.attr)) {
    const rng = new Rng(s.seed);
    let bonus = 0;
    if (ch.powerId && POWERS[ch.powerId]) {
      const pw = POWERS[ch.powerId];
      if (s.hero.energy >= pw.cost) {
        s.hero = { ...s.hero, energy: s.hero.energy - pw.cost };
        bonus = 3;
        extra = `השחקן משתמש בכוח "${pw.name}" (עלה ${pw.cost} אנרגיה).`;
        log(s, 'reward', `השתמשת ב"${pw.name}" (${pw.cost} אנרגיה)`);
        echoDullness(s);
      }
    }
    chk = check(rng, ch.attr!, s.hero.attrs[ch.attr!], DIFFICULTY_DC[ch.difficulty ?? 'normal'], bonus);
    s.seed = rng.seed;
    log(s, 'check', '', chk);
  }
  s.pending = { action: ch.text, check: chk, extra };
  s.choices = [];
  return s;
}

/** פעולה חופשית: קודם מפרשים אותה לחוקים, אחר כך מגלגלים */
export async function takeFreeAction(ctl: Ctl, stateIn: GameState, text: string): Promise<GameState> {
  const clean = text.trim().slice(0, 300);
  if (!clean) return stateIn;
  ctl.onStatus?.('המספר שוקל את הפעולה...');
  const it = await ctl.narrator.interpret(stateIn, clean, false);
  const s: GameState = structuredClone(stateIn);
  log(s, 'player', clean);
  if (!it.allowed) {
    log(s, 'system', 'הפעולה הזו לא אפשרית בעולם של המשחק. נסה משהו אחר.');
    return s;
  }
  let chk: CheckResult | undefined;
  let extra = '';
  if (it.attr !== 'none') {
    const rng = new Rng(s.seed);
    let bonus = 0;
    const pw = it.powerId ? POWERS[it.powerId] : undefined;
    if (pw && s.hero.powers.some((p) => p.id === pw.id)) {
      if (s.hero.energy >= pw.cost) {
        s.hero = { ...s.hero, energy: s.hero.energy - pw.cost };
        bonus = 3;
        extra = `השחקן משתמש בכוח "${pw.name}".`;
        log(s, 'reward', `השתמשת ב"${pw.name}" (${pw.cost} אנרגיה)`);
        echoDullness(s);
      } else extra = `השחקן ניסה להשתמש בכוח "${pw.name}" אבל אין לו מספיק אנרגיה.`;
    }
    chk = check(rng, it.attr, s.hero.attrs[it.attr], DIFFICULTY_DC[it.difficulty], bonus);
    s.seed = rng.seed;
    log(s, 'check', '', chk);
  }
  s.pending = { action: clean, check: chk, extra };
  s.choices = [];
  return s;
}

function actionLabel(s: GameState, a: CombatAction): string {
  switch (a.type) {
    case 'attack':
      return 'התקפה';
    case 'defend':
      return 'הגנה';
    case 'flee':
      return 'ניסיון בריחה';
    case 'power':
      return `כוח: ${POWERS[a.powerId]?.name ?? ''}`;
    case 'item':
      return `שימוש ב${s.hero.inventory.find((i) => i.id === a.itemId)?.name ?? 'חפץ'}`;
    case 'free':
      return a.text;
  }
}

/** סבב קרב אחד */
export async function combatTurn(ctl: Ctl, stateIn: GameState, action: CombatAction): Promise<GameState> {
  if (!stateIn.combat) return stateIn;
  const s: GameState = structuredClone(stateIn);
  const rng = new Rng(s.seed);
  const label = actionLabel(s, action);
  const r = resolveRound(s.hero, s.combat!, action, rng);
  s.seed = rng.seed;
  s.hero = r.hero;
  s.combat = r.combat;
  log(s, 'player', label);
  if (r.check) log(s, 'check', '', r.check);
  let text = '';
  if (ctl.aiCombatNarration) {
    try {
      ctl.onStatus?.('המספר מתאר את הסבב...');
      text = await ctl.narrator.combatRound(s, r.facts, label);
    } catch {
      text = '';
    }
  }
  log(s, 'combat', text || r.facts.join('. ') + '.');
  if (text) log(s, 'system', r.facts.join(' · '));

  if (r.combat.result) return finishCombat(s, rng);
  return s;
}

export async function combatFree(ctl: Ctl, stateIn: GameState, text: string): Promise<GameState> {
  const clean = text.trim().slice(0, 300);
  if (!clean || !stateIn.combat) return stateIn;
  ctl.onStatus?.('המספר שוקל את הפעולה...');
  const it: Interpretation = await ctl.narrator.interpret(stateIn, clean, true);
  if (!it.allowed) {
    const s: GameState = structuredClone(stateIn);
    log(s, 'player', clean);
    log(s, 'system', 'זה לא אפשרי כאן. נסה פעולה אחרת.');
    return s;
  }
  // אם השחקן כתב שהוא משתמש בכוח, מפעילים את הכוח עצמו
  if (it.powerId && stateIn.hero.powers.some((p) => p.id === it.powerId) && stateIn.hero.energy >= (POWERS[it.powerId]?.cost ?? 99)) {
    return combatTurn(ctl, stateIn, { type: 'power', powerId: it.powerId });
  }
  const attr = it.attr === 'none' ? 'dex' : it.attr;
  return combatTurn(ctl, stateIn, { type: 'free', text: clean, interp: { attr, difficulty: it.difficulty, effect: it.effect, bonus: it.bonus, summary: it.summary } });
}

function finishCombat(s: GameState, rng: Rng): GameState {
  const c = s.combat!;
  const name = c.enemy.name;
  let action = '';
  let extra = '';
  if (c.result === 'victory') {
    const xp = xpForVictory(c);
    const r = addXp(s.hero, xp);
    s.hero = r.hero;
    s.pendingLevelUps += r.levelUps;
    log(s, 'reward', `ניצחת את ${name}! +${xp} ניסיון`);
    action = `הקרב הסתיים: ${s.hero.name} ניצח את ${name}.`;
    extra = 'תאר את הרגע שאחרי הניצחון. אפשר לתת שלל מתאים (עד 2 חפצים או מטבעות) ולהמשיך את העלילה.';
  } else if (c.result === 'fled') {
    log(s, 'reward', `ברחת מ${name}`);
    action = `${s.hero.name} ברח מהקרב מול ${name}.`;
    extra = 'תאר את הבריחה ואת המקום שאליו הגיע. האויב עדיין קיים בעולם.';
  } else {
    const d = applyDefeat(s.hero, rng, name);
    s.hero = d.hero;
    s.seed = rng.seed;
    log(s, 'reward', d.text);
    action = `${s.hero.name} הפסיד בקרב מול ${name}.`;
    extra = `תוצאת ההפסד לפי החוקים: ${d.text} הדמות לא מתה. המשך את הסיפור מהנקודה הזו (${d.outcome === 'captured' ? 'בשבי, עם דרך לצאת' : 'אחרי שהתעורר'}). אל תוריד חיים נוספים.`;
  }
  s.combat = undefined;
  s.pending = { action, extra, afterCombat: true };
  return s;
}

/** שימוש בחפץ או בכוח ריפוי מחוץ לקרב */
export function useOutside(stateIn: GameState, what: { itemId?: string; powerId?: string }): { state: GameState; message: string } {
  const s: GameState = structuredClone(stateIn);
  if (what.itemId) {
    const it = s.hero.inventory.find((i) => i.id === what.itemId);
    if (!it) return { state: stateIn, message: 'החפץ לא נמצא' };
    if (it.kind === 'healing') {
      const before = s.hero.hp;
      s.hero = clampHero({ ...s.hero, hp: s.hero.hp + healAmount(s.hero, 'potion') });
      s.hero.inventory = s.hero.inventory.filter((i) => i.id !== it.id);
      const msg = `שתית ${it.name}: +${s.hero.hp - before} חיים`;
      log(s, 'reward', msg);
      return { state: s, message: msg };
    }
    if (it.kind === 'tonic') {
      const before = s.hero.energy;
      s.hero = clampHero({ ...s.hero, energy: s.hero.energy + 6 });
      s.hero.inventory = s.hero.inventory.filter((i) => i.id !== it.id);
      const msg = `שתית ${it.name}: +${s.hero.energy - before} אנרגיה`;
      log(s, 'reward', msg);
      return { state: s, message: msg };
    }
    return { state: stateIn, message: 'אפשר להשתמש בחפץ הזה דרך הסיפור: כתוב מה אתה עושה איתו' };
  }
  if (what.powerId) {
    const pw = POWERS[what.powerId];
    if (!pw?.outside) return { state: stateIn, message: 'את הכוח הזה מפעילים בקרב או דרך הסיפור' };
    if (s.hero.energy < pw.cost) return { state: stateIn, message: 'אין מספיק אנרגיה' };
    const before = s.hero.hp;
    s.hero = clampHero({ ...s.hero, energy: s.hero.energy - pw.cost, hp: s.hero.hp + healAmount(s.hero, 'power', pw.id) });
    const msg = `${pw.name}: +${s.hero.hp - before} חיים`;
    log(s, 'reward', msg);
    echoDullness(s);
    return { state: s, message: msg };
  }
  return { state: stateIn, message: '' };
}

export function chooseLevelUp(stateIn: GameState, opt: LevelUpOption | null): GameState {
  if (stateIn.pendingLevelUps <= 0) return stateIn;
  const s: GameState = structuredClone(stateIn);
  s.hero = applyLevelUp(s.hero, opt);
  s.pendingLevelUps -= 1;
  const what = opt ? (opt.type === 'new' ? `כוח חדש: ${POWERS[opt.powerId]?.name}` : `שדרוג: ${POWERS[opt.powerId]?.name}`) : '';
  log(s, 'reward', `עלית לרמה ${s.hero.level}! ${what}`);
  return s;
}

/** דוחס זיכרון ישן לתקציר, כדי שהבקשות למספר יישארו קצרות */
export async function maybeCompress(ctl: Ctl, stateIn: GameState): Promise<GameState> {
  const older = stateIn.story.memory.length - stateIn.story.recent.length;
  if (older <= 20) return stateIn;
  const take = stateIn.story.memory.slice(0, 14);
  let summary = stateIn.story.summary;
  try {
    summary = await ctl.narrator.compress(stateIn.story.summary, take);
  } catch {
    summary = `${stateIn.story.summary} ${take.join('; ')}`.slice(-1500);
  }
  const s: GameState = structuredClone(stateIn);
  s.story.summary = summary;
  s.story.memory = s.story.memory.slice(14);
  return s;
}
