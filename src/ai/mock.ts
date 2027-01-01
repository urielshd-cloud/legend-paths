import type { NarratorTurn } from '../engine/rules';
import type { Bible, Character, GameState } from '../engine/types';
import type { Interpretation, Narrator } from './narrator';
import type { TurnInput } from './prompts';

/** מספר מדומה לבדיקות אוטומטיות בלבד (מופעל עם ?mock=1). לא משמש בזמן משחק אמיתי */
export class MockNarrator implements Narrator {
  async createBible(hero: Character): Promise<Bible> {
    await tick();
    return {
      title: 'הפעמון שבמעמקים',
      region: 'עמק הערפל',
      tone: 'מסתורי וחם',
      premise: `כפר הדייגים מרדוף שומע כל לילה פעמון מתחת לאגם. ${hero.name} מגיע בדיוק כשהמים מתחילים לסגת.`,
      secret: 'הפעמון מעיר שומר עתיק שנשבע להגן על הכפר, אבל שכח ממי.',
      heroHook: 'ראש הכפר מבקש עזרה.',
      beats: [
        { act: 1, text: 'הגיבור שומע את הפעמון ומגלה שהאגם נסוג' },
        { act: 1, text: 'הגיבור מקבל על עצמו לרדת אל קרקעית האגם' },
        { act: 2, text: 'בקרקעית נמצאת עיר טבועה עם שומרים ישנים' },
        { act: 2, text: 'מתגלה שהפעמון מעיר שומר עתיק' },
        { act: 3, text: 'עימות מול השומר העתיק' },
        { act: 3, text: 'הכפר ניצל או אבד' },
      ],
      npcs: [
        { name: 'ילנה', role: 'ראש הכפר', want: 'להציל את האנשים שלה' },
        { name: 'תומר הדייג', role: 'דייג זקן', want: 'לגלות מה קרה לאחיו' },
      ],
      places: [
        { name: 'מרדוף', desc: 'כפר דייגים על עמודים' },
        { name: 'העיר הטבועה', desc: 'חורבות מתחת לאגם' },
      ],
      openingLocation: 'מרדוף',
      firstQuest: 'לגלות מאיפה מגיע צליל הפעמון',
      heroLookEn: 'young traveler with a green cloak',
      magicLocal: 'ההד של העיר הטבועה מתעורר רק כשהפעמון מצלצל',
      clues: ['דגים שוחים נגד הזרם ליד המזח', 'חריטה של פעמון על סירה ישנה', 'שיר ערש שילדי הכפר שרים'],
    };
  }

  async turn(s: GameState, input: TurnInput): Promise<NarratorTurn> {
    await tick();
    const n = s.story.turn;
    if (input.opening) {
      return {
        narration: `ערב יורד על מרדוף. ${s.hero.name} עומד על המזח כשצליל פעמון עמוק עולה מתחת למים. ילנה, ראש הכפר, ניגשת אליך בפנים חיוורות.`,
        choices: [
          { text: 'לשאול את ילנה מה קורה', attribute: 'none' },
          { text: 'להקשיב לצליל מקרוב', attribute: 'spi', difficulty: 'normal' },
          { text: 'לקפוץ למים ולחפש את המקור', attribute: 'str', difficulty: 'hard' },
        ],
        changes: { quests: [{ title: 'לגלות מאיפה מגיע צליל הפעמון', status: 'open' }], npcs: [{ name: 'ילנה', attitude: 1 }], location: 'מרדוף' },
        memory: 'הגיבור הגיע למרדוף ושמע את הפעמון',
      };
    }
    const lastBeat = s.story.beatIndex >= s.bible.beats.length - 1;
    const startFight = n > 0 && n % 4 === 2 && !lastBeat;
    const out: NarratorTurn = {
      narration: `${input.check ? `(${input.check.outcome}) ` : ''}בעקבות "${input.action}" העולם משתנה. הערפל מתפזר מעט, ומשהו נע בין העמודים. תור ${n + 1}.`,
      choices: [
        { text: 'לחקור את העקבות', attribute: 'int', difficulty: 'normal' },
        { text: 'לדבר עם תומר הדייג', attribute: 'none' },
        { text: 'לרוץ קדימה לעבר הצליל', attribute: 'dex', difficulty: 'hard' },
      ],
      changes: n === 1 ? { add_items: [{ name: 'מפתח חלוד', kind: 'key' }], gold: 5 } : n === 3 ? { hp: -3, rest: 'none' } : {},
      beat_reached: n % 3 === 1,
      memory: `תור ${n + 1}: ${input.action}`,
    };
    if (startFight) out.combat = { name: 'סרטן הבוץ', description: 'סרטן ענק עם צבת כבדה', tier: 'standard', style: 'brute' };
    if (lastBeat && n > 3) {
      out.adventure_complete = true;
      out.narration = 'הפעמון משתתק. הכפר נושם לרווחה, ואתה יודע שהסיפור הזה הסתיים.';
    }
    return out;
  }

  async interpret(_s: GameState, text: string, inCombat: boolean): Promise<Interpretation> {
    await tick();
    const t = text;
    if (inCombat) {
      if (/נברשת|חול|להפיל/.test(t)) return { attr: 'dex', difficulty: 'normal', effect: 'stun', bonus: 2, summary: 'מפיל משהו על האויב', allowed: true };
      if (/מחסה|להסתתר/.test(t)) return { attr: 'dex', difficulty: 'easy', effect: 'defend', bonus: 0, summary: 'מחפש מחסה', allowed: true };
      return { attr: 'str', difficulty: 'normal', effect: 'damage', bonus: 1, summary: t.slice(0, 30), allowed: true };
    }
    if (/מנצח מיד/.test(t)) return { attr: 'none', difficulty: 'normal', effect: 'damage', bonus: 0, summary: t, allowed: false };
    if (/לדבר|לשאול|להגיד/.test(t)) return { attr: 'none', difficulty: 'easy', effect: 'damage', bonus: 0, summary: t.slice(0, 30), allowed: true };
    return { attr: 'dex', difficulty: 'normal', effect: 'damage', bonus: 0, summary: t.slice(0, 30), allowed: true };
  }

  async combatRound(_s: GameState, facts: string[]): Promise<string> {
    await tick();
    return `הקרב סוער. ${facts.slice(-2).join('. ')}.`;
  }

  async compress(summary: string, lines: string[]): Promise<string> {
    return `${summary} ${lines.join('; ')}`.trim().slice(0, 800);
  }
}

const tick = () => new Promise((r) => setTimeout(r, 30));
