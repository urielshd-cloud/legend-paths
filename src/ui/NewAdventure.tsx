import { useState } from 'react';
import { CLASSES, POWERS } from '../engine/classes';
import { createHero } from '../engine/character';
import type { Character } from '../engine/types';
import { ATTR_NAMES, ATTRS } from '../engine/types';
import { SLOT_COUNT, loadSlot } from '../store/storage';
import { Spinner } from './parts';
import { TONE_DESC, TONE_NAMES, type Tone } from '../ai/style';
import { CLASS_SOURCE } from '../engine/magic';

const NAMES = {
  m: ['אלדור', 'רוֹעֵם', 'טַל', 'אָרִין', 'נִיר', 'קֵדֶם', 'יָרוֹן', 'שַׁחַר'],
  f: ['אֶלָּה', 'מִירָב', 'נוֹגָה', 'טָלְיָה', 'אַיָּלָה', 'לִירוֹן', 'סַהַר', 'עֵדֶן'],
};
const THEMES = ['עיר תעלות קסומה', 'מדבר של זכוכית', 'יער של עצים מהלכים', 'ארכיפלג מרחף', 'מבצר בשלג נצחי', 'כפר על גב צב ענק'];

export function NewAdventure(props: {
  tone: Tone;
  onTone: (t: Tone) => void;
  hasKey: boolean;
  busy: string | null;
  error: string | null;
  activeSlot: number;
  onStart: (hero: Character, theme: string, slot: number) => void;
  onBack: () => void;
  onSettings: () => void;
}) {
  const [classId, setClassId] = useState(CLASSES[0].id);
  const [gender, setGender] = useState<'m' | 'f'>('m');
  const [name, setName] = useState('');
  const [look, setLook] = useState('');
  const [theme, setTheme] = useState('');
  const firstFree = Array.from({ length: SLOT_COUNT }, (_, i) => i).find((i) => !loadSlot(i) || loadSlot(i)?.ended);
  const [slot, setSlot] = useState<number>(firstFree ?? props.activeSlot);
  const cls = CLASSES.find((c) => c.id === classId)!;
  const slotGame = loadSlot(slot);

  const randomName = () => {
    const list = NAMES[gender];
    setName(list[Math.floor(Math.random() * list.length)].replace(/[\u0591-\u05C7]/g, ''));
  };

  const start = () => {
    if (slotGame && !slotGame.ended && !confirm(`במשבצת ${slot + 1} יש הרפתקה פעילה ("${slotGame.bible.title}"). להחליף אותה?`)) return;
    const n = name.trim() || NAMES[gender][0].replace(/[\u0591-\u05C7]/g, '');
    props.onStart(createHero(classId, n, look, gender), theme.trim(), slot);
  };

  if (props.busy) {
    return (
      <div className="px-4 pt-24 text-center fade-in">
        <div className="text-5xl mb-4" aria-hidden>
          🗺️
        </div>
        <h2 className="text-2xl font-story font-bold mb-2">העולם נבנה</h2>
        <p className="text-parch-200 mb-6">המספר כותב את העלילה, את הדמויות ואת הסוד הגדול של ההרפתקה.</p>
        <div className="inline-block">
          <Spinner text={props.busy} />
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 pt-5 pb-10 fade-in">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold">הרפתקה חדשה</h1>
        <button className="btn-ghost py-2" onClick={props.onBack}>
          חזרה
        </button>
      </div>

      <h2 className="label">מי הגיבור שלך?</h2>
      <div className="grid gap-3 mb-5">
        {CLASSES.map((c) => (
          <button
            key={c.id}
            onClick={() => setClassId(c.id)}
            className={`card p-4 text-right transition ${c.id === classId ? 'border-ember-400 ring-2 ring-ember-400/40' : 'opacity-80'}`}
            aria-pressed={c.id === classId}
          >
            <div className="flex items-baseline justify-between">
              <span className="text-lg font-bold text-parch-50">{c.name}</span>
              <span className="text-xs text-parch-300">חיים {c.baseHp} · אנרגיה {c.baseEnergy}</span>
            </div>
            <p className="text-sm text-parch-200 mt-1">{c.tagline}</p>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {ATTRS.map((a) => (
                <span key={a} className="chip bg-ink-600 text-parch-100">
                  {ATTR_NAMES[a]} {c.attrs[a]}
                </span>
              ))}
            </div>
            {c.id === classId && <p className="mt-2 text-xs text-parch-300">{CLASS_SOURCE[c.id]}</p>}
            {c.id === classId && (
              <ul className="mt-2 text-sm space-y-1 text-parch-200">
                {c.startPowers.map((p) => (
                  <li key={p}>
                    <span className="text-ember-300 font-semibold">{POWERS[p].name}:</span> {POWERS[p].desc}
                  </li>
                ))}
              </ul>
            )}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2 mb-4">
        {(['m', 'f'] as const).map((g) => (
          <button key={g} className={gender === g ? 'btn-primary py-2' : 'btn-ghost py-2'} onClick={() => setGender(g)}>
            {g === 'm' ? 'גיבור' : 'גיבורה'}
          </button>
        ))}
      </div>

      <label className="label" htmlFor="hero-name">
        שם
      </label>
      <div className="flex gap-2 mb-4">
        <input id="hero-name" className="input" value={name} maxLength={24} placeholder="למשל אלדור" onChange={(e) => setName(e.target.value)} />
        <button className="btn-ghost px-3 shrink-0" onClick={randomName}>
          🎲 אקראי
        </button>
      </div>

      <label className="label" htmlFor="hero-look">
        מראה (לא חובה)
      </label>
      <input id="hero-look" className="input mb-4" value={look} maxLength={120} placeholder={cls.lookHint} onChange={(e) => setLook(e.target.value)} />

      <label className="label" htmlFor="theme">
        רעיון להרפתקה (לא חובה)
      </label>
      <input id="theme" className="input" value={theme} maxLength={140} placeholder="ריק = המספר מפתיע אותך" onChange={(e) => setTheme(e.target.value)} />
      <div className="flex flex-wrap gap-1.5 mt-2 mb-5">
        {THEMES.map((t) => (
          <button key={t} className="chip bg-ink-700 text-parch-200 border border-ink-500" onClick={() => setTheme(t)}>
            {t}
          </button>
        ))}
      </div>

      <h2 className="label">הטון של המספר</h2>
      <div className="grid grid-cols-3 gap-2 mb-5">
        {(['epic', 'dark', 'light'] as const).map((t) => (
          <button key={t} className={props.tone === t ? 'btn-primary py-2 flex-col gap-0' : 'btn-ghost py-2 flex-col gap-0'} onClick={() => props.onTone(t)}>
            <span>{TONE_NAMES[t]}</span>
            <span className="text-[10px] font-normal opacity-80">{TONE_DESC[t]}</span>
          </button>
        ))}
      </div>

      <h2 className="label">משבצת שמירה</h2>
      <div className="grid grid-cols-3 gap-2 mb-6">
        {Array.from({ length: SLOT_COUNT }, (_, i) => {
          const g = loadSlot(i);
          return (
            <button key={i} className={slot === i ? 'btn-primary py-2 flex-col gap-0' : 'btn-ghost py-2 flex-col gap-0'} onClick={() => setSlot(i)}>
              <span>{i + 1}</span>
              <span className="text-[10px] font-normal opacity-80 truncate max-w-full">{g ? (g.ended ? 'הסתיימה' : 'תפוסה') : 'ריקה'}</span>
            </button>
          );
        })}
      </div>

      {props.error && <p className="text-blood-400 text-sm mb-3">{props.error}</p>}
      {props.hasKey ? (
        <button className="btn-primary w-full text-lg" onClick={start}>
          לצאת להרפתקה
        </button>
      ) : (
        <button className="btn-primary w-full" onClick={props.onSettings}>
          קודם להגדיר מפתח Gemini
        </button>
      )}
    </div>
  );
}
