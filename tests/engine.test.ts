import { describe, expect, it } from 'vitest';
import { Rng, check, outcomeFor } from '../src/engine/dice';
import { createHero, addXp, applyLevelUp, levelUpOptions } from '../src/engine/character';
import { resolveRound, startCombat } from '../src/engine/combat';
import { applyChanges, sanitizeChoices } from '../src/engine/rules';
import { newGameState, applyTurn } from '../src/game/controller';
import { MockNarrator } from '../src/ai/mock';
import { CLASSES } from '../src/engine/classes';

const mock = new MockNarrator();

describe('dice', () => {
  it('outcomes', () => {
    expect(outcomeFor([6, 6], 12, 20)).toBe('crit');
    expect(outcomeFor([1, 1], 20, 5)).toBe('fail');
    expect(outcomeFor([3, 4], 9, 9)).toBe('success');
    expect(outcomeFor([3, 3], 8, 9)).toBe('partial');
    expect(outcomeFor([2, 3], 5, 9)).toBe('fail');
  });
  it('deterministic rng', () => {
    const a = new Rng(42), b = new Rng(42);
    expect(check(a, 'str', 2, 9)).toEqual(check(b, 'str', 2, 9));
  });
});

describe('character', () => {
  it('levels', () => {
    const h = createHero('warden', 'טל', '');
    const r = addXp(h, 260);
    expect(r.levelUps).toBe(2);
    const opts = levelUpOptions(r.hero);
    const h2 = applyLevelUp(r.hero, opts[0]);
    expect(h2.level).toBe(2);
    expect(h2.powers.length).toBe(3);
    expect(h2.maxHp).toBe(h.maxHp + 6);
  });
});

describe('combat', () => {
  for (const cls of CLASSES) {
    it(`a fight finishes for ${cls.id}`, () => {
      let wins = 0;
      for (let seed = 1; seed <= 200; seed++) {
        const rng = new Rng(seed);
        let hero = createHero(cls.id, 'x', '');
        let c = startCombat(hero, { name: 'שודד', description: '', tier: 'standard', style: 'brute' }, rng);
        let rounds = 0;
        while (!c.result && rounds < 40) {
          const power = hero.powers.find((p) => p.id === cls.startPowers[0])!;
          const action = hero.energy >= 3 && rounds % 2 === 0 ? { type: 'power' as const, powerId: power.id } : c.enemy.intent.kind === 'heavy' ? { type: 'defend' as const } : { type: 'attack' as const };
          const r = resolveRound(hero, c, action, rng);
          hero = r.hero; c = r.combat; rounds++;
        }
        expect(c.result).toBeTruthy();
        if (c.result === 'victory') wins++;
      }
      // קרב רגיל ברמה 1 צריך להיות ניתן לניצחון ברוב המקרים, אבל לא תמיד
      expect(wins).toBeGreaterThan(120);
      console.log(cls.id, 'wins vs standard', wins, '/200');
    });
  }
  it('boss is hard', () => {
    let wins = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const rng = new Rng(seed);
      let hero = createHero('warden', 'x', '');
      hero = applyLevelUp(applyLevelUp(hero, null), null); // רמה 3
      let c = startCombat(hero, { name: 'בוס', description: '', tier: 'boss', style: 'caster' }, rng);
      let n = 0;
      while (!c.result && n < 60) {
        const k = c.enemy.intent.kind;
        const a = (k === 'heavy' || k === 'spell') ? { type: 'defend' as const } : hero.energy >= 3 ? { type: 'power' as const, powerId: 'storm_strike' } : { type: 'attack' as const };
        const r = resolveRound(hero, c, a, rng); hero = r.hero; c = r.combat; n++;
      }
      if (c.result === 'victory') wins++;
    }
    console.log('warden L3 vs boss wins', wins, '/200');
    expect(wins).toBeGreaterThan(40);
    expect(wins).toBeLessThan(195);
  });
});

describe('rules', () => {
  it('caps narrator changes', async () => {
    const hero = createHero('stalker', 'נועה', '', 'f');
    const bible = await mock.createBible(hero);
    const s = newGameState(hero, bible);
    const r = applyChanges(s, { narration: 'x', choices: [], changes: { hp: -100, gold: 9999, add_items: [{ name: 'a', kind: 'weapon' }, { name: 'b', kind: 'x' }, { name: 'c', kind: 'misc' }], remove_items: ['לא קיים'] } }, { outcome: 'fail' });
    expect(r.state.hero.hp).toBeGreaterThan(0);
    expect(r.state.hero.hp).toBeGreaterThanOrEqual(hero.hp - Math.ceil(hero.maxHp * 0.35));
    expect(r.state.hero.gold).toBeLessThanOrEqual(hero.gold + 40);
    expect(r.state.hero.inventory.length).toBe(hero.inventory.length + 2);
    const noDmg = applyChanges(s, { narration: 'x', choices: [], changes: { hp: -5 } }, { outcome: 'success' });
    expect(noDmg.state.hero.hp).toBe(hero.hp);
  });
  it('dead stays dead and beats advance one at a time', async () => {
    const hero = createHero('weaver', 'א', '');
    const s = newGameState(hero, await mock.createBible(hero));
    let r = applyChanges(s, { narration: 'x', choices: [], changes: { npcs: [{ name: 'ילנה', status: 'dead' }] }, beat_reached: true }, {});
    r = applyChanges(r.state, { narration: 'x', choices: [], changes: { npcs: [{ name: 'ילנה', status: 'alive' }] }, beat_reached: true }, {});
    expect(r.state.world.npcs[0].status).toBe('dead');
    expect(r.state.story.beatIndex).toBe(2);
  });
  it('choices sanitized', async () => {
    const hero = createHero('warden', 'א', '');
    const s = newGameState(hero, await mock.createBible(hero));
    const c = sanitizeChoices([{ text: 'א', attribute: 'str', difficulty: 'bogus' }, { text: 'ב', power: 'venom' }, { text: '' }], s);
    expect(c.length).toBe(2);
    expect(c[0].difficulty).toBe('normal');
    expect(c[1].powerId).toBeUndefined();
  });
  it('no early ending, boss downgraded', async () => {
    const hero = createHero('warden', 'א', '');
    const s = newGameState(hero, await mock.createBible(hero));
    const p = { action: 'x' };
    const s2 = applyTurn(s, { narration: 'סוף', choices: [{ text: 'a' }], adventure_complete: true, combat: { name: 'דרקון', tier: 'boss', style: 'beast' } }, p);
    expect(s2.ended).toBeUndefined();
    expect(s2.combat?.enemy.tier).toBe('standard');
  });
});

import { checkNarration } from '../src/ai/style';
describe('style check', () => {
  it('flags cliches, length and repetition', () => {
    const good = 'הגשר תלוי מעל התהום כמו חוט כסף, ורוח ההרים מנגנת על החבלים שלו. הרחק למטה זורם נהר הערפל ומסתיר את כל מה שנפל אליו במשך מאות שנים. בקצה השני עומדת שומרת הגשר, אישה זקנה בגלימה אפורה, ובידה פנס שהאור שלו כחול מכדי להיות אש. החבל הראשון חורק תחת כף היד שלך.';
    expect(checkNarration(good, []).ok).toBe(true);
    const bad = 'אתה מוצא את עצמך ' + good;
    expect(checkNarration(bad, []).ok).toBe(false);
    expect(checkNarration('קצר מדי.', []).ok).toBe(false);
    expect(checkNarration(good, [good]).ok).toBe(false);
  });
});
