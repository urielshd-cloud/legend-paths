import { useRef, useState } from 'react';
import { testGeminiKey } from '../ai/gemini';
import { exportBackup, importBackup, type Settings } from '../store/storage';
import { TONE_DESC, TONE_NAMES } from '../ai/style';

export function SettingsPage({ settings, onChange, onBack }: { settings: Settings; onChange: (s: Settings) => void; onBack: () => void }) {
  const [key, setKey] = useState(settings.apiKey);
  const [show, setShow] = useState(false);
  const [test, setTest] = useState<{ ok: boolean; message: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const [msg, setMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const saveKey = () => {
    onChange({ ...settings, apiKey: key.trim() });
    setMsg('המפתח נשמר בטלפון');
  };

  const runTest = async () => {
    setTesting(true);
    setTest(null);
    const r = await testGeminiKey(key.trim());
    setTest(r);
    setTesting(false);
    if (r.ok) onChange({ ...settings, apiKey: key.trim() });
  };

  const doExport = () => {
    const blob = new Blob([JSON.stringify(exportBackup(), null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `legend-paths-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const doImport = async (f: File) => {
    const r = importBackup(await f.text());
    setMsg(r.message);
  };

  return (
    <div className="px-4 pt-5 pb-10 fade-in">
      <div className="flex items-center justify-between mb-5">
        <h1 className="text-2xl font-bold">הגדרות</h1>
        <button className="btn-ghost py-2" onClick={onBack}>
          חזרה
        </button>
      </div>

      <div className="card p-4 mb-5">
        <label className="label" htmlFor="gemini-key">
          מפתח Gemini API
        </label>
        <div className="flex gap-2">
          <input
            id="gemini-key"
            className="input"
            type={show ? 'text' : 'password'}
            autoComplete="off"
            spellCheck={false}
            dir="ltr"
            placeholder="AIza..."
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
          <button className="btn-ghost px-3" onClick={() => setShow((v) => !v)} aria-label="הצג או הסתר">
            {show ? 'הסתר' : 'הצג'}
          </button>
        </div>
        <div className="flex gap-2 mt-3">
          <button className="btn-primary flex-1" onClick={saveKey} disabled={!key.trim()}>
            שמירה
          </button>
          <button className="btn-ghost flex-1" onClick={runTest} disabled={!key.trim() || testing}>
            {testing ? 'בודק...' : 'בדיקת המפתח'}
          </button>
        </div>
        {test && <p className={`mt-2 text-sm ${test.ok ? 'text-moss-400' : 'text-blood-400'}`}>{test.message}</p>}
        <details className="mt-4 text-sm text-parch-200">
          <summary className="cursor-pointer font-semibold text-ember-300">איך יוצרים מפתח חינמי</summary>
          <ol className="list-decimal pr-5 mt-2 space-y-1.5">
            <li>
              לפתוח את{' '}
              <a className="text-ember-300 underline" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
                Google AI Studio
              </a>{' '}
              ולהתחבר עם חשבון Google.
            </li>
            <li>ללחוץ על Create API key, ולבחור פרויקט (או ליצור חדש).</li>
            <li>להעתיק את המפתח, להדביק אותו כאן וללחוץ על "בדיקת המפתח".</li>
          </ol>
          <p className="mt-2 text-parch-300">לא צריך כרטיס אשראי. כשהמכסה היומית החינמית נגמרת, המשחק פשוט נעצר עד מחר, בלי חיוב.</p>
        </details>
      </div>

      <div className="card p-4 mb-5 space-y-4">
        <label className="flex items-center justify-between gap-3">
          <span>
            <span className="font-semibold block">תיאור קולנועי לכל סבב בקרב</span>
            <span className="text-xs text-parch-300">משתמש בעוד בקשה למספר בכל סבב. כבוי = תיאור קצר ומהיר.</span>
          </span>
          <input
            type="checkbox"
            className="h-6 w-6 accent-amber-500"
            checked={settings.aiCombatNarration}
            onChange={(e) => onChange({ ...settings, aiCombatNarration: e.target.checked })}
          />
        </label>
        <div>
          <span className="font-semibold block mb-2">הטון של המספר</span>
          <div className="grid grid-cols-3 gap-2">
            {(['epic', 'dark', 'light'] as const).map((t) => (
              <button key={t} className={settings.tone === t ? 'btn-primary py-2 flex-col gap-0' : 'btn-ghost py-2 flex-col gap-0'} onClick={() => onChange({ ...settings, tone: t })}>
                <span>{TONE_NAMES[t]}</span>
                <span className="text-[10px] font-normal opacity-80">{TONE_DESC[t]}</span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="font-semibold block mb-2">גודל טקסט</span>
          <div className="grid grid-cols-3 gap-2">
            {(['md', 'lg', 'xl'] as const).map((s) => (
              <button key={s} className={settings.textSize === s ? 'btn-primary py-2' : 'btn-ghost py-2'} onClick={() => onChange({ ...settings, textSize: s })}>
                {{ md: 'רגיל', lg: 'גדול', xl: 'גדול מאוד' }[s]}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="card p-4 mb-5">
        <span className="font-semibold block mb-1">גיבוי שמירות</span>
        <p className="text-xs text-parch-300 mb-3">קובץ עם כל השמירות וכרוניקת העולם. המפתח לא נכלל בקובץ.</p>
        <div className="flex gap-2">
          <button className="btn-ghost flex-1" onClick={doExport}>
            ייצוא לקובץ
          </button>
          <button className="btn-ghost flex-1" onClick={() => fileRef.current?.click()}>
            שחזור מקובץ
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
        </div>
      </div>
      {msg && <p className="text-moss-400 text-sm mb-4">{msg}</p>}

      <div className="text-xs text-parch-300 space-y-2 leading-relaxed">
        <p>המפתח והשמירות נשמרים רק בטלפון הזה. הבקשות למספר יוצאות ישירות מהטלפון ל-Google.</p>
        <p>במסלול החינמי של Gemini, Google רשאית להשתמש בטקסט לשיפור השירות, לכן לא כדאי לכתוב במשחק פרטים אישיים. לפי התנאים של Gemini API, המשחק מיועד לגילאי 18 ומעלה.</p>
      </div>
    </div>
  );
}
