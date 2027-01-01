import type { FreeEffect } from '../engine/combat';
import type { NarratorTurn } from '../engine/rules';
import type { Attr, Bible, Character, Difficulty, GameState } from '../engine/types';
import { ATTRS } from '../engine/types';
import { ApiError, LITE_MODELS, MAIN_MODELS, geminiGenerate, parseJsonLoose } from './gemini';
import { MockNarrator } from './mock';
import {
  BIBLE_SCHEMA,
  BIBLE_SYSTEM,
  INTERPRET_SCHEMA,
  TURN_SCHEMA,
  biblePrompt,
  combatNarrationPrompt,
  compressPrompt,
  genderOf,
  interpretPrompt,
  narratorSystem,
  turnPrompt,
  type TurnInput,
} from './prompts';
import { checkNarration, type Tone } from './style';

export interface Interpretation {
  attr: Attr | 'none';
  difficulty: Difficulty;
  powerId?: string;
  effect: FreeEffect;
  bonus: number;
  summary: string;
  allowed: boolean;
}

export interface Narrator {
  createBible(hero: Character, theme: string, chronicle: string[]): Promise<Bible>;
  turn(s: GameState, input: TurnInput): Promise<NarratorTurn>;
  interpret(s: GameState, text: string, inCombat: boolean): Promise<Interpretation>;
  combatRound(s: GameState, facts: string[], actionText: string): Promise<string>;
  compress(summary: string, lines: string[]): Promise<string>;
}

type Status = (t: string) => void;

const DIFFS: Difficulty[] = ['easy', 'normal', 'hard', 'very_hard'];
const EFFECTS: FreeEffect[] = ['damage', 'stun', 'defend', 'escape', 'weaken', 'advantage'];

export function normalizeBible(raw: any): Bible {
  const beats = (Array.isArray(raw?.beats) ? raw.beats : [])
    .map((b: any) => ({ act: Math.max(1, Math.min(3, Math.round(Number(b?.act) || 1))) as 1 | 2 | 3, text: String(b?.text ?? '').slice(0, 200) }))
    .filter((b: any) => b.text)
    .slice(0, 8);
  if (beats.length < 3) throw new ApiError('המספר לא בנה עלילה שלמה, מנסה שוב', 422);
  // סדר המערכות חייב לעלות
  for (let i = 1; i < beats.length; i++) if (beats[i].act < beats[i - 1].act) beats[i].act = beats[i - 1].act;
  if (beats[beats.length - 1].act !== 3) beats[beats.length - 1].act = 3;
  const str = (v: unknown, n = 300) => String(v ?? '').slice(0, n);
  return {
    title: str(raw.title, 60) || 'הרפתקה ללא שם',
    region: str(raw.region, 80),
    tone: str(raw.tone, 80),
    premise: str(raw.premise, 500),
    secret: str(raw.secret, 300),
    heroHook: str(raw.hero_hook, 300),
    beats,
    npcs: (Array.isArray(raw.npcs) ? raw.npcs : []).slice(0, 6).map((n: any) => ({ name: str(n?.name, 40), role: str(n?.role, 80), want: str(n?.want, 120) })),
    places: (Array.isArray(raw.places) ? raw.places : []).slice(0, 6).map((p: any) => ({ name: str(p?.name, 50), desc: str(p?.desc, 160) })),
    openingLocation: str(raw.opening_location, 60) || 'פונדק בצומת דרכים',
    firstQuest: str(raw.first_quest, 160),
    heroLookEn: str(raw.hero_look_en, 200),
    magicLocal: str(raw.magic_local, 240),
    clues: (Array.isArray(raw.clues) ? raw.clues : []).slice(0, 4).map((c: unknown) => str(c, 200)).filter(Boolean),
  };
}

export function normalizeInterp(raw: any): Interpretation {
  const attr = (ATTRS as string[]).includes(raw?.attribute) ? (raw.attribute as Attr) : 'none';
  return {
    attr,
    difficulty: DIFFS.includes(raw?.difficulty) ? raw.difficulty : 'normal',
    powerId: raw?.power ? String(raw.power) : undefined,
    effect: EFFECTS.includes(raw?.effect) ? raw.effect : 'damage',
    bonus: Math.max(0, Math.min(3, Math.round(Number(raw?.bonus) || 0))),
    summary: String(raw?.summary ?? '').slice(0, 80),
    allowed: raw?.allowed !== false,
  };
}

export class GeminiNarrator implements Narrator {
  constructor(private apiKey: string, private onStatus?: Status, private tone: Tone = 'epic') {}

  private async json<T>(models: string[], prompt: string, system: string | undefined, schema: object, temperature: number): Promise<T> {
    let lastErr: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const extra = attempt === 1 ? '\n\n(נסה שוב בעדינות: נסח את הסצנה בטון מתון יותר, בלי תיאורים קשים.)' : '';
        const r = await geminiGenerate({ apiKey: this.apiKey, models, prompt: prompt + extra, system, schema, temperature, onStatus: this.onStatus });
        return parseJsonLoose<T>(r.text);
      } catch (e) {
        lastErr = e;
        // תשובה חסומה או לא תקינה: ניסיון אחד נוסף בניסוח עדין
        if (e instanceof ApiError && (e.blocked || e.status === 422)) continue;
        throw e;
      }
    }
    throw lastErr;
  }

  async createBible(hero: Character, theme: string, chronicle: string[]): Promise<Bible> {
    const raw = await this.json<any>(MAIN_MODELS, biblePrompt(hero, theme, chronicle), BIBLE_SYSTEM, BIBLE_SCHEMA, 1.0);
    return normalizeBible(raw);
  }

  async turn(s: GameState, input: TurnInput): Promise<NarratorTurn> {
    const system = narratorSystem(genderOf(s.hero), this.tone);
    const prompt = turnPrompt(s, input);
    const recent = s.story.recent.map((r) => r.narration);
    const first = await this.json<NarratorTurn>(MAIN_MODELS, prompt, system, TURN_SCHEMA, 0.9);
    if (!first || typeof first.narration !== 'string' || !first.narration.trim()) throw new ApiError('המספר החזיר תשובה ריקה', 422);
    // בדיקת איכות בקוד. אם יש בעיה, ניסיון אחד נוסף עם הערות עריכה
    const q1 = checkNarration(first.narration, recent, input.opening ? { max: 230 } : {});
    if (q1.ok) return first;
    try {
      this.onStatus?.('המספר מלטש את הניסוח...');
      const fix = `\n\nהערות עורך על הטיוטה הקודמת שלך, תקן אותן בגרסה החדשה: ${q1.issues.join('; ')}.\nהטיוטה הקודמת: ${first.narration}`;
      const second = await this.json<NarratorTurn>(MAIN_MODELS, prompt + fix, system, TURN_SCHEMA, 0.85);
      if (second && typeof second.narration === 'string' && second.narration.trim()) {
        const q2 = checkNarration(second.narration, recent, input.opening ? { max: 230 } : {});
        if (q2.issues.length <= q1.issues.length) return second;
      }
    } catch {
      // אם הניסיון השני נכשל, הטיוטה הראשונה טובה מספיק
    }
    return first;
  }

  async interpret(s: GameState, text: string, inCombat: boolean): Promise<Interpretation> {
    const raw = await this.json<any>(LITE_MODELS, interpretPrompt(s, text, inCombat), undefined, INTERPRET_SCHEMA, 0.2);
    return normalizeInterp(raw);
  }

  async combatRound(s: GameState, facts: string[], actionText: string): Promise<string> {
    const r = await geminiGenerate({ apiKey: this.apiKey, models: LITE_MODELS, prompt: combatNarrationPrompt(s, facts, actionText, this.tone), temperature: 0.9, onStatus: this.onStatus });
    return r.text.trim().slice(0, 600);
  }

  async compress(summary: string, lines: string[]): Promise<string> {
    const r = await geminiGenerate({ apiKey: this.apiKey, models: LITE_MODELS, prompt: compressPrompt(summary, lines), temperature: 0.3, onStatus: this.onStatus });
    return r.text.trim().slice(0, 1500);
  }
}

/** מצב בדיקות בלבד: ?mock=1 בכתובת מפעיל מספר מדומה בלי רשת */
export function isMockMode(): boolean {
  try {
    return new URLSearchParams(location.search).get('mock') === '1';
  } catch {
    return false;
  }
}

export function makeNarrator(apiKey: string, onStatus?: Status, tone: Tone = 'epic'): Narrator | null {
  if (isMockMode()) return new MockNarrator();
  if (!apiKey.trim()) return null;
  return new GeminiNarrator(apiKey, onStatus, tone);
}
