import { POWERS, classById } from '../engine/classes';
import { effectiveMaxHp } from '../engine/character';
import { currentAct, canComplete } from '../engine/rules';
import type { Character, CheckResult, GameState } from '../engine/types';
import { ATTR_NAMES, OUTCOME_NAMES } from '../engine/types';
import { TONE_GUIDE, styleBlock, type Tone } from './style';
import { CLASS_SOURCE, magicBlock } from '../engine/magic';

export type HeroGender = 'm' | 'f';

export function genderOf(h: Character): HeroGender {
  return h.gender === 'f' ? 'f' : 'm';
}

const WORLD_RULES = `העולם: עולם פנטזיה מקורי עם ממלכות, קסם ומפלצות. כל השמות, המקומות, היצורים והדמויות מקוריים. אסור להשתמש בשמות, יצורים, מקומות או דמויות מספרים, סרטים או משחקים קיימים.
טון: הרפתקת פנטזיה עם פליאה, מתח והומור עדין. אלימות ברמה של ספר פנטזיה, בלי תיאורים גרפיים קיצוניים ובלי שום תוכן מיני.`;

export function narratorSystem(g: HeroGender, tone: Tone = 'epic'): string {
  const you = g === 'f' ? 'בלשון נקבה (את)' : 'בלשון זכר (אתה)';
  return `אתה המספר ומנהל המשחק של משחק תפקידים טקסטי בעברית, לשחקן אחד.
${WORLD_RULES}

כללי הכתיבה:
- כתוב בעברית תקנית וחיה, בגוף שני ${you}, בזמן הווה. 60 עד 140 מילים לסצנה, בפסקאות קצרות.
- תאר בחושים (מראה, קול, ריח), תן לדמויות משנה קול ורצון משלהן, וסיים ברגע שמזמין החלטה.
- אל תחליט במקום השחקן מה הדמות שלו אומרת או עושה מעבר לפעולה שבחר.
- הקוד מחזיק את האמת: חיים, אנרגיה, קוביות וציוד. אל תמציא תוצאות גלגול. אם קיבלת תוצאת בדיקה, תאר אותה בנאמנות:
  הצלחה מזהירה = הצלחה עם יתרון נוסף. הצלחה = מצליח. הצלחה במחיר = מצליח אבל משלם מחיר (פציעה קלה, רעש, חפץ שנשבר, זמן שאבד, יחס שנפגע). כישלון = לא מצליח, והמצב מסתבך, אבל הסיפור ממשיך ולא נתקע.
- בחירות: 3 עד 4 בחירות קצרות (עד 10 מילים, בשם פועל, למשל "לטפס על החומה"), שונות זו מזו: לפחות אחת נועזת עם בדיקה, אחת חברתית או חקרנית, ואחת זהירה. לכל בחירה שיש בה סיכון אמיתי תן attribute ו-difficulty. str=כוח, dex=זריזות, int=תבונה, spi=רוח. easy / normal / hard / very_hard.
- אפשר להציע בחירה שמשתמשת בכוח של הדמות (שדה power עם המזהה שלו) כשזה מתאים לסצנה.
- שינויים במצב (changes): רק מה שקרה בפועל בסצנה. נזק רק כשהבדיקה נכשלה או הצליחה במחיר. חפצים חדשים רק כשהדמות באמת מצאה או קיבלה אותם. kind של חפץ: weapon, armor, healing (שיקוי ריפוי), tonic (משקה אנרגיה), bomb (חפץ שזורקים בקרב), key (מפתח או חפץ עלילתי), treasure, misc.
- קרב: כשהסצנה מובילה לעימות אלים, כתוב את הרגע שלפני ומלא את combat (שם קצר בעברית, תיאור, tier, style). tier: minion (חלש), standard (רגיל), elite (מסוכן, רק במערכה 2 ומעלה), boss (רק בשיא). style: brute, agile, caster, beast. אל תתחיל קרב בכל תור: גם חידות, שיחות, התגנבות ומסחר הם הרפתקה.
- memory: שורה אחת, עד 20 מילים, שמסכמת מה קרה בתור הזה ומה השתנה. כשנשתל רמז, כתוב בה "רמז:" ואת הרמז.

אומנות הסיפור:
- פרוזה ברורה וקריאה: הקורא תמיד מבין מה קורה, איפה ולמה. הפליאה באה מהרעיונות ומהעולם, לא ממילים גבוהות.
- לכל דמות מרכזית יש מניע ברור שאפשר להבין, והיא משתנה לאורך ההרפתקה בעקבות מה שקורה ומה שהגיבור עושה. גם הגיבור מתפתח: פחד שמתגבר עליו, שאלה שמקבלת תשובה.
- שתול את הרמזים מתנ"ך ההרפתקה מוקדם, בטבעיות, כפרט קטן בתוך סצנה, בלי להדגיש אותם. בשיא, כל הרמזים וההחלטות של השחקן מתחברים יחד לתפנית גדולה שנראית מפתיעה אבל הייתה שם כל הזמן, וכל מה שהשחקן עשה משפיע על הסיום.
- מערכה 3 מאיצה: חוטים פתוחים נסגרים, סודות מתגלים בזה אחר זה, והשיא מגיע כמו מפולת.

${magicBlock()}

${styleBlock(tone)}`;
}

export const TURN_SCHEMA = {
  type: 'OBJECT',
  properties: {
    narration: { type: 'STRING' },
    choices: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          text: { type: 'STRING' },
          attribute: { type: 'STRING', enum: ['none', 'str', 'dex', 'int', 'spi'] },
          difficulty: { type: 'STRING', enum: ['easy', 'normal', 'hard', 'very_hard'] },
          power: { type: 'STRING' },
        },
        required: ['text'],
      },
    },
    changes: {
      type: 'OBJECT',
      properties: {
        hp: { type: 'INTEGER' },
        energy: { type: 'INTEGER' },
        gold: { type: 'INTEGER' },
        add_items: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              name: { type: 'STRING' },
              kind: { type: 'STRING', enum: ['weapon', 'armor', 'healing', 'tonic', 'bomb', 'key', 'treasure', 'misc'] },
              note: { type: 'STRING' },
            },
            required: ['name', 'kind'],
          },
        },
        remove_items: { type: 'ARRAY', items: { type: 'STRING' } },
        location: { type: 'STRING' },
        new_places: { type: 'ARRAY', items: { type: 'STRING' } },
        npcs: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              name: { type: 'STRING' },
              attitude: { type: 'INTEGER' },
              status: { type: 'STRING', enum: ['alive', 'dead', 'missing', 'captured'] },
              note: { type: 'STRING' },
            },
            required: ['name'],
          },
        },
        quests: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              title: { type: 'STRING' },
              status: { type: 'STRING', enum: ['open', 'done', 'failed'] },
              note: { type: 'STRING' },
            },
            required: ['title'],
          },
        },
        decision: { type: 'STRING' },
        rest: { type: 'STRING', enum: ['none', 'short', 'long'] },
        xp_award: { type: 'INTEGER' },
      },
    },
    beat_reached: { type: 'BOOLEAN' },
    combat: {
      type: 'OBJECT',
      nullable: true,
      properties: {
        name: { type: 'STRING' },
        description: { type: 'STRING' },
        tier: { type: 'STRING', enum: ['minion', 'standard', 'elite', 'boss'] },
        style: { type: 'STRING', enum: ['brute', 'agile', 'caster', 'beast'] },
      },
      required: ['name', 'tier', 'style'],
    },
    adventure_complete: { type: 'BOOLEAN' },
    memory: { type: 'STRING' },
  },
  required: ['narration', 'choices', 'memory'],
};

export const BIBLE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING' },
    region: { type: 'STRING' },
    tone: { type: 'STRING' },
    premise: { type: 'STRING' },
    secret: { type: 'STRING' },
    hero_hook: { type: 'STRING' },
    beats: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { act: { type: 'INTEGER' }, text: { type: 'STRING' } },
        required: ['act', 'text'],
      },
    },
    npcs: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { name: { type: 'STRING' }, role: { type: 'STRING' }, want: { type: 'STRING' } },
        required: ['name', 'role', 'want'],
      },
    },
    places: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { name: { type: 'STRING' }, desc: { type: 'STRING' } },
        required: ['name', 'desc'],
      },
    },
    opening_location: { type: 'STRING' },
    first_quest: { type: 'STRING' },
    hero_look_en: { type: 'STRING' },
    magic_local: { type: 'STRING' },
    clues: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['title', 'region', 'premise', 'secret', 'beats', 'npcs', 'places', 'opening_location', 'first_quest', 'clues', 'magic_local'],
};

export const BIBLE_SYSTEM = `אתה כותב תסריטים למשחקי תפקידים. אתה בונה "תנ"ך" להרפתקה קצרה אחת (ערב או שניים של משחק, בערך 40 תורות).
${WORLD_RULES}
ההרפתקה צריכה עלילה עם היגיון תסריטי: מטרה ברורה, סוד גדול שמתגלה בהדרגה, תפנית באמצע, שיא וסיום. הכל בעברית, חוץ מ-hero_look_en.
עקרונות:
- סוד שמשנה את המשמעות של מה שהשחקן ראה, ושאפשר היה לנחש מהרמזים.
- לכל דמות מניע ברור, ולפחות דמות אחת שמשתנה משמעותית (בן ברית שבוגד מסיבה מובנת, אויב שמתגלה כקורבן).
- הקסם בעולם פועל לפי חוקים קבועים עם מחיר ומגבלות, והשיא צריך להיפתר בשימוש חכם בחוקים, לא בכוח בלבד.

${magicBlock()}`;

export function biblePrompt(hero: Character, theme: string, chronicle: string[]): string {
  const cls = classById(hero.classId);
  return `צור הרפתקה חדשה.
הגיבור: ${hero.name}, ${cls.name} (${genderOf(hero) === 'f' ? 'אישה' : 'גבר'}). מראה: ${hero.look}.
${theme ? `רעיון או אווירה שהשחקן ביקש: ${theme}` : 'בחר בעצמך אזור ונושא מפתיעים (למשל עיר תעלות, מדבר זכוכית, יער עצים מהלכים, ארכיפלג מרחף).'}
${chronicle.length ? `הרפתקאות קודמות באותו עולם (לשמור על עקביות, אפשר לרמוז עליהן, לא לחזור על אותו אזור): ${chronicle.join(' | ')}` : ''}

דרישות:
- beats: 6 עד 7 נקודות מפתח לפי הסדר: 2 במערכה 1 (פתיחה וקריאה להרפתקה), 2 עד 3 במערכה 2 (כולל תפנית שחושפת חלק מהסוד), 2 במערכה 3 (שיא מול האויב הראשי, וסיום). כל אחת משפט קצר שמתאר מצב שאפשר להגיע אליו בכמה דרכים, לא פעולה מחייבת.
- npcs: 3 עד 5 דמויות עם שם מקורי, תפקיד ומה הן רוצות.
- places: 3 עד 5 מקומות.
- opening_location: המקום שבו ההרפתקה נפתחת. first_quest: המשימה הראשונה, בקצרה.
- hero_look_en: תיאור קצר באנגלית של מראה הגיבור (לתמונות בעתיד).
- magic_local: חוק או תופעה מקומית אחת של התהודה באזור הזה, שקשורה לסוד ושהשחקן יוכל לנצל בשיא (למשל "ההד של העיר הטבועה מתעורר רק כשהפעמון מצלצל").
- clues: 3 רמזים קטנים שיישתלו במערכות 1 ו-2 ויתחברו לסוד בשיא. כל רמז הוא פרט מוחשי שנראה תמים.
מקצוע הגיבור ביחס לקסם: ${CLASS_SOURCE[hero.classId] ?? ''}`;
}

function checkLine(c: CheckResult): string {
  return `בדיקת ${ATTR_NAMES[c.attr]}: קוביות ${c.dice[0]}+${c.dice[1]}, תכונה ${c.mod}${c.bonus ? `, בונוס ${c.bonus}` : ''}, סך הכל ${c.total} מול קושי ${c.dc}. תוצאה: ${OUTCOME_NAMES[c.outcome]}.`;
}

export function heroSheet(s: GameState): string {
  const h = s.hero;
  const cls = classById(h.classId);
  const powers = h.powers.map((p) => `${p.id} (${POWERS[p.id]?.name})`).join(', ');
  const inv = h.inventory.map((i) => i.name).join(', ') || 'כלום';
  return `${h.name}, ${cls.name}, ${genderOf(h) === 'f' ? 'אישה' : 'גבר'}, רמה ${h.level}. חיים ${h.hp}/${effectiveMaxHp(h)}, אנרגיה ${h.energy}/${h.maxEnergy}, מטבעות ${h.gold}.
תכונות: כוח ${h.attrs.str}, זריזות ${h.attrs.dex}, תבונה ${h.attrs.int}, רוח ${h.attrs.spi}.
כוחות (מזהה ושם): ${powers}.
ציוד: ${inv}.${h.wounds.length ? ` פציעות: ${h.wounds.join('; ')}.` : ''}`;
}

export interface TurnInput {
  action: string;
  check?: CheckResult;
  extra?: string;
  opening?: boolean;
}

export function turnPrompt(s: GameState, input: TurnInput): string {
  const b = s.bible;
  const act = currentAct(s);
  const next = b.beats[s.story.beatIndex];
  const isLastBeat = canComplete(s);
  const w = s.world;
  const npcs = w.npcs.map((n) => `${n.name} (יחס ${n.attitude}, ${n.status}${n.note ? `, ${n.note}` : ''})`).join('; ');
  const quests = w.quests.filter((q) => q.status === 'open').map((q) => q.title).join('; ');
  const older = s.story.memory.slice(0, Math.max(0, s.story.memory.length - s.story.recent.length));
  const recent = s.story.recent.map((r, i) => `[${i + 1}] השחקן: ${r.action}\nהמספר: ${r.narration}`).join('\n\n');
  const push =
    s.story.turnsSinceBeat >= 7
      ? 'עברו הרבה תורות מאז נקודת המפתח האחרונה: קדם עכשיו את העלילה בבירור לעבר נקודת המפתח הבאה.'
      : s.story.turnsSinceBeat >= 4
        ? 'התחל לכוון בעדינות לעבר נקודת המפתח הבאה.'
        : '';
  return `=== תנ"ך ההרפתקה (קבוע) ===
כותרת: ${b.title}. אזור: ${b.region}. טון: ${b.tone}.
רקע: ${b.premise}
הסוד הגדול (לא לחשוף לפני הזמן): ${b.secret}
${b.magicLocal ? `חוק קסם מקומי: ${b.magicLocal}\n` : ''}${b.clues?.length ? `רמזים לשתילה: ${b.clues.map((c, i) => `${i + 1}. ${c}`).join(' ')}` : ''}
דמויות מרכזיות: ${b.npcs.map((n) => `${n.name}: ${n.role}, רוצה ${n.want}`).join('; ')}
מקומות: ${b.places.map((p) => `${p.name}: ${p.desc}`).join('; ')}
נקודות המפתח: ${b.beats.map((x, i) => `${i + 1}. (מערכה ${x.act}) ${x.text}${i < s.story.beatIndex ? ' [הושגה]' : ''}`).join(' ')}

=== מצב הסיפור ===
מערכה ${act}. תור ${s.story.turn + 1}.
${next ? `נקודת המפתח הבאה: ${next.text}. אם הסצנה הזו מגיעה אליה, סמן beat_reached=true.` : ''}
${isLastBeat ? 'זו נקודת המפתח האחרונה: כשהשיא נפתר, כתוב סיום מספק וסמן adventure_complete=true.' : 'אל תסמן adventure_complete.'}
${push}
${act < 3 && b.clues?.length ? 'אם זה מתאים לסצנה ורמז עוד לא נשתל (ראה שורות "רמז:" בזיכרון), שתול אחד בעדינות.' : ''}
${act === 3 && b.clues?.length ? 'מערכה 3: חבר את הרמזים שנשתלו ואת ההחלטות של השחקן לתפנית ולשיא.' : ''}

=== העולם ===
מיקום נוכחי: ${w.location}. מקומות ידועים: ${w.places.join(', ')}.
דמויות שנפגשו: ${npcs || 'אין עדיין'}.
משימות פתוחות: ${quests || 'אין'}.
החלטות חשובות: ${w.decisions.join('; ') || 'אין עדיין'}.

=== דף הדמות ===
${heroSheet(s)}

=== מה קרה עד עכשיו ===
${s.story.summary ? `תקציר: ${s.story.summary}\n` : ''}${older.length ? `אירועים: ${older.join(' / ')}\n` : ''}${recent ? `\nהתורות האחרונים:\n${recent}` : ''}

=== התור הנוכחי ===
${input.opening ? `זו הפתיחה של ההרפתקה. הצג את ${s.hero.name} ב${b.openingLocation}, את העולם ואת הקריאה להרפתקה (${b.firstQuest}). הוסף את המשימה הראשונה ל-quests.` : `פעולת השחקן: ${input.action}`}
${input.check ? checkLine(input.check) : ''}
${input.extra ?? ''}

כתוב את הסצנה הבאה ב-JSON לפי המבנה.`;
}

export const INTERPRET_SCHEMA = {
  type: 'OBJECT',
  properties: {
    attribute: { type: 'STRING', enum: ['none', 'str', 'dex', 'int', 'spi'] },
    difficulty: { type: 'STRING', enum: ['easy', 'normal', 'hard', 'very_hard'] },
    power: { type: 'STRING' },
    effect: { type: 'STRING', enum: ['damage', 'stun', 'defend', 'escape', 'weaken', 'advantage'] },
    bonus: { type: 'INTEGER' },
    summary: { type: 'STRING' },
    allowed: { type: 'BOOLEAN' },
  },
  required: ['attribute', 'difficulty', 'summary', 'allowed'],
};

export function interpretPrompt(s: GameState, text: string, inCombat: boolean): string {
  const powers = s.hero.powers.map((p) => `${p.id} (${POWERS[p.id]?.name})`).join(', ');
  const base = `אתה שופט חוקים במשחק תפקידים. השחקן כתב פעולה חופשית. קבע איך החוקים מטפלים בה. אל תכתוב סיפור.
הדמות: ${heroSheet(s)}
מיקום: ${s.world.location}. ${s.story.recent.length ? `הסצנה האחרונה: ${s.story.recent[s.story.recent.length - 1].narration}` : ''}
כוחות שיש לדמות: ${powers}.
הפעולה: "${text}"

- attribute: התכונה שמתאימה (str=כוח: פעולה פיזית חזקה, dex=זריזות: התגנבות, דיוק, קפיצה, int=תבונה: הבנה, חקירה, הטעיה, spi=רוח: שכנוע, אומץ, חושים, קסם). none אם אין סיכון ואין צורך בגלגול (למשל לדבר, ללכת, להסתכל סביב).
- difficulty לפי מידת הסיכון והקושי.
- power: מזהה של כוח מהרשימה רק אם השחקן כתב במפורש שהוא משתמש בו.
- summary: תיאור של הפעולה בעד 8 מילים.
- allowed=false רק אם הפעולה בלתי אפשרית לגמרי בעולם (למשל "אני מנצח מיד את כל האויבים" או שימוש בחפץ שאין לדמות).`;
  if (!inCombat) return base;
  const en = s.combat!.enemy;
  return `${base}
זה קרב נגד ${en.name} (${en.description}). הוא כרגע: ${en.intent.label}.
- effect: damage (פגיעה באויב), stun (לעצור אותו לסבב), defend (מחסה והגנה), escape (בריחה), weaken (להחליש אותו), advantage (להכין יתרון להתקפה הבאה).
- bonus: 0 עד 3, על שימוש חכם ויצירתי בסביבה או בחוקי הקסם (להפיל נברשת, לכבות את האש שמזינה כישוף של האויב, לעמוד מאחורי מים זורמים). 0 לפעולה רגילה.
חוקי הקסם: אין יצירה מכלום, מגע או קו ראייה, מים זורמים וברזל קר משבשים את ההד.`;
}

export function combatNarrationPrompt(s: GameState, facts: string[], actionText: string, tone: Tone = 'epic'): string {
  const c = s.combat!;
  return `אתה המספר של משחק תפקידים בעברית. תאר את הסבב הזה בקרב בצורה קולנועית, בגוף שני ${genderOf(s.hero) === 'f' ? 'נקבה' : 'זכר'}, בזמן הווה, 2 עד 3 משפטים בלבד.
תאר בדיוק את העובדות שהקוד חישב, בלי להוסיף תוצאות, מספרים או חפצים. אל תכתוב מספרי חיים.
עברית ספרותית טבעית, פעלים חזקים, פרט מוחשי אחד, בלי ביטויים חבוטים. ${TONE_GUIDE[tone]}
הקרב: ${s.hero.name} נגד ${c.enemy.name} (${c.enemy.description}) ב${s.world.location}.
מה השחקן עשה: ${actionText}
העובדות: ${facts.join('. ')}
${c.result ? '' : `סיים ברמז למה שהאויב מתכנן עכשיו: ${c.enemy.intent.label}.`}`;
}

export function compressPrompt(summary: string, lines: string[]): string {
  return `סכם בעברית, ב-5 עד 8 משפטים קצרים, את מה שקרה בהרפתקה עד עכשיו. שמור שמות, החלטות חשובות, הבטחות, אויבים וחפצים משמעותיים.
${summary ? `התקציר הקודם: ${summary}\n` : ''}אירועים חדשים: ${lines.join(' / ')}`;
}
