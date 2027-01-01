import { useState } from 'react';
import { classById } from '../engine/classes';
import { SLOT_COUNT, deleteSlot, loadChronicle, loadSlot } from '../store/storage';

function Emblem() {
  return (
    <svg viewBox="0 0 320 140" className="w-full h-auto" aria-hidden>
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3e3552" />
          <stop offset="1" stopColor="#d98a2b" stopOpacity="0.55" />
        </linearGradient>
      </defs>
      <rect width="320" height="140" rx="22" fill="url(#sky)" />
      <circle cx="238" cy="52" r="20" fill="#f6c37a" opacity="0.9" />
      <path d="M0 110 L60 62 L95 88 L150 40 L205 92 L250 70 L320 112 L320 140 L0 140Z" fill="#241f2f" />
      <path d="M150 40 L162 58 L139 58Z" fill="#f3e9d6" opacity="0.85" />
      <path d="M0 126 Q80 100 160 118 T320 116 L320 140 L0 140Z" fill="#120f18" />
      <path d="M40 132 Q120 112 178 124 Q230 134 300 118" stroke="#eea94f" strokeWidth="2.5" fill="none" strokeDasharray="6 7" strokeLinecap="round" />
    </svg>
  );
}

export function Home(props: { hasKey: boolean; activeSlot: number; onContinue: (i: number) => void; onNew: () => void; onSettings: () => void }) {
  const [, force] = useState(0);
  const slots = Array.from({ length: SLOT_COUNT }, (_, i) => loadSlot(i));
  const active = slots[props.activeSlot];
  const chronicle = loadChronicle();

  return (
    <div className="px-4 pt-6 pb-10 fade-in">
      <Emblem />
      <h1 className="mt-5 text-4xl font-story font-bold text-parch-50 text-center">שבילי האגדה</h1>
      <p className="text-center text-parch-200 mt-2">משחק תפקידים בעברית, עם מספר שמגיב לכל בחירה שלך</p>

      {!props.hasKey && (
        <div className="card p-4 mt-6 border-ember-500/50">
          <p className="font-semibold text-ember-300">כדי לשחק צריך מפתח Gemini חינמי</p>
          <p className="text-sm text-parch-200 mt-1">לוקח דקה, בלי כרטיס אשראי. המפתח נשמר רק בטלפון שלך.</p>
          <button className="btn-primary w-full mt-3" onClick={props.onSettings}>
            להגדרת המפתח
          </button>
        </div>
      )}

      <div className="mt-6 grid gap-3">
        {active && !active.ended && (
          <button className="btn-primary w-full text-lg" onClick={() => props.onContinue(props.activeSlot)}>
            להמשיך: {active.bible.title}
          </button>
        )}
        <button className={active && !active.ended ? 'btn-ghost w-full' : 'btn-primary w-full text-lg'} onClick={props.onNew}>
          הרפתקה חדשה
        </button>
        <button className="btn-ghost w-full" onClick={props.onSettings}>
          הגדרות וגיבוי
        </button>
      </div>

      <h2 className="mt-8 mb-2 text-sm font-bold text-ember-300">משבצות שמירה</h2>
      <div className="grid gap-2">
        {slots.map((s, i) => (
          <div key={i} className="card p-3 flex items-center gap-3">
            <div className="h-10 w-10 shrink-0 rounded-xl bg-ink-600 grid place-items-center font-bold text-ember-300">{i + 1}</div>
            {s ? (
              <>
                <button className="flex-1 min-w-0 text-right" onClick={() => props.onContinue(i)}>
                  <div className="font-semibold truncate">{s.bible.title}</div>
                  <div className="text-xs text-parch-300 truncate">
                    {s.hero.name}, {classById(s.hero.classId).name}, רמה {s.hero.level}
                    {s.ended ? ' · הסתיימה' : ` · תור ${s.story.turn}`}
                  </div>
                </button>
                <button
                  className="text-xs text-blood-400 px-2 py-1"
                  onClick={() => {
                    if (confirm(`למחוק את השמירה "${s.bible.title}"? אי אפשר לבטל את זה.`)) {
                      deleteSlot(i);
                      force((n) => n + 1);
                    }
                  }}
                >
                  מחיקה
                </button>
              </>
            ) : (
              <div className="flex-1 text-parch-300/60 text-sm">ריקה</div>
            )}
          </div>
        ))}
      </div>

      {chronicle.length > 0 && (
        <>
          <h2 className="mt-8 mb-2 text-sm font-bold text-ember-300">כרוניקת העולם</h2>
          <ul className="card p-3 text-sm text-parch-200 space-y-1.5">
            {chronicle.map((c, i) => (
              <li key={i}>◆ {c}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
