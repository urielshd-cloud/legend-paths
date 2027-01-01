import type { Attr, CheckResult, Outcome } from './types';

/** מחולל אקראי עם זרע, כך שאפשר לשחזר תוצאות ולבדוק אותן */
export class Rng {
  constructor(public seed: number) {}
  next(): number {
    // mulberry32
    let t = (this.seed = (this.seed + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  die(sides: number): number {
    return 1 + Math.floor(this.next() * sides);
  }
  roll(count: number, sides: number): number {
    let s = 0;
    for (let i = 0; i < count; i++) s += this.die(sides);
    return s;
  }
  pick<T>(arr: T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
}

export function outcomeFor(dice: [number, number], total: number, dc: number): Outcome {
  const nat = dice[0] + dice[1];
  if (nat === 12) return 'crit';
  if (nat === 2) return 'fail';
  if (total >= dc + 4) return 'crit';
  if (total >= dc) return 'success';
  if (total >= dc - 2) return 'partial';
  return 'fail';
}

/** בדיקה: 2 קוביות 6 ועוד התכונה ובונוס, מול רמת קושי */
export function check(rng: Rng, attr: Attr, mod: number, dc: number, bonus = 0): CheckResult {
  const dice: [number, number] = [rng.die(6), rng.die(6)];
  const total = dice[0] + dice[1] + mod + bonus;
  return { attr, dice, mod, bonus, total, dc, outcome: outcomeFor(dice, total, dc) };
}

export function isSuccess(o: Outcome): boolean {
  return o === 'success' || o === 'crit';
}

export function newSeed(): number {
  return (Math.random() * 2 ** 32) >>> 0;
}
