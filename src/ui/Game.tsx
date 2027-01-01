import { useEffect, useRef, useState } from 'react';
import { POWERS, classById } from '../engine/classes';
import { effectiveMaxHp, levelUpOptions, xpToNext, type LevelUpOption } from '../engine/character';
import { canFlee, enemyDef } from '../engine/combat';
import { TIER_NAMES } from '../engine/enemies';
import { currentAct } from '../engine/rules';
import type { Choice, GameState, LogEntry } from '../engine/types';
import { ATTR_NAMES, ATTRS, DIFFICULTY_NAMES } from '../engine/types';
import { chooseLevelUp, combatFree, combatTurn, takeChoice, takeFreeAction, useOutside } from '../game/controller';
import { Bar, DiceChip, Modal, Section, Spinner } from './parts';
import { CLASS_SOURCE, MAGIC_NAME, MAGIC_RULES } from '../engine/magic';

type Act = (fn: (s: GameState) => Promise<GameState> | GameState) => Promise<void>;

interface Props {
  game: GameState;
  busy: string | null;
  error: string | null;
  slot: number;
  act: Act;
  commit: (s: GameState) => void;
  onRetry: () => void;
  onDismissError: () => void;
  onHome: () => void;
  onSettings: () => void;
  onNewAdventure: () => void;
}

export function Game(p: Props) {
  const g = p.game;
  const [sheet, setSheet] = useState<null | 'hero' | 'bag' | 'journal'>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const [toast, setToast] = useState('');

  useEffect(() => {
    // גוללים לסוף העמוד, כדי שהסצנה האחרונה לא תסתתר מאחורי אזור הפעולה
    requestAnimationFrame(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' }));
  }, [g.log.length, p.busy, g.combat?.round]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const h = g.hero;
  const maxHp = effectiveMaxHp(h);
  const xp = xpToNext(h);
  const showLevelUp = g.pendingLevelUps > 0 && !p.busy && !g.pending && !g.combat;

  return (
    <div className="flex flex-col min-h-screen">
      {/* כותרת ומצב הדמות */}
      <header className="sticky top-0 z-30 bg-ink-900/95 backdrop-blur border-b border-ink-600/60 px-3 pt-2 pb-2.5">
        <div className="flex items-center gap-2">
          <button className="text-parch-200 px-2 py-1 rounded-lg hover:bg-ink-700" onClick={p.onHome} aria-label="לתפריט הראשי">
            ☰
          </button>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold truncate font-story">{g.bible.title}</div>
            <div className="text-[11px] text-parch-300 truncate">
              מערכה {currentAct(g)} · {g.world.location}
            </div>
          </div>
          <button className="chip bg-ink-700 text-parch-100 border border-ink-500" onClick={() => setSheet('journal')}>
            📜 יומן
          </button>
          <button className="chip bg-ink-700 text-parch-100 border border-ink-500" onClick={() => setSheet('bag')}>
            🎒 ציוד
          </button>
        </div>
        <button className="w-full flex items-center gap-3 mt-2 text-right" onClick={() => setSheet('hero')} aria-label="דף הדמות">
          <div className="shrink-0 text-center">
            <div className="text-xs font-bold text-ember-300">רמה {h.level}</div>
            {xp && (
              <div className="w-12 bar mt-1" style={{ height: 4 }}>
                <span style={{ width: `${(xp.have / xp.need) * 100}%`, background: '#eea94f' }} />
              </div>
            )}
          </div>
          <Bar value={h.hp} max={maxHp} color="linear-gradient(90deg,#c44b3d,#e06b5d)" label="חיים" />
          <Bar value={h.energy} max={h.maxEnergy} color="linear-gradient(90deg,#5590cf,#7fb2e5)" label="אנרגיה" />
        </button>
      </header>

      {/* הסיפור */}
      <main className="flex-1 px-4 pt-4 pb-6 space-y-4">
        {g.log.map((e) => (
          <Entry key={e.id} e={e} />
        ))}
        {g.ended && <EndCard g={g} onNew={p.onNewAdventure} onHome={p.onHome} />}
        <div ref={endRef} />
      </main>

      {/* אזור הפעולה */}
      {!g.ended && (
        <footer className="sticky bottom-0 z-20 bg-gradient-to-t from-ink-900 via-ink-900 to-ink-900/80 px-3 pt-3 safe-bottom border-t border-ink-700/60">
          {p.error ? (
            <div className="card p-3 mb-2 border-blood-500/50">
              <p className="text-blood-400 text-sm mb-2">{p.error}</p>
              <div className="flex gap-2">
                {g.pending && (
                  <button className="btn-primary flex-1 py-2" onClick={p.onRetry}>
                    לנסות שוב
                  </button>
                )}
                <button className="btn-ghost flex-1 py-2" onClick={p.onDismissError}>
                  סגירה
                </button>
              </div>
            </div>
          ) : p.busy ? (
            <Spinner text={p.busy === '...' ? 'רגע...' : p.busy} />
          ) : g.pending ? (
            <button className="btn-primary w-full mb-2" onClick={p.onRetry}>
              להמשיך את הסיפור
            </button>
          ) : g.combat ? (
            <CombatPanel g={g} act={p.act} />
          ) : (
            <StoryActions g={g} act={p.act} />
          )}
        </footer>
      )}

      {sheet && (
        <Sheet
          g={g}
          tab={sheet}
          setTab={setSheet}
          onUse={(what) => {
            const r = useOutside(g, what);
            if (r.state !== g) p.commit(r.state);
            setToast(r.message);
          }}
          onSettings={p.onSettings}
        />
      )}
      {showLevelUp && <LevelUp g={g} onPick={(o) => p.commit(chooseLevelUp(g, o))} />}
      {toast && (
        <div className="fixed bottom-28 inset-x-0 z-[60] flex justify-center pointer-events-none">
          <div className="chip bg-ink-600 text-parch-50 text-sm px-4 py-2 shadow-xl fade-in">{toast}</div>
        </div>
      )}
    </div>
  );
}

function Entry({ e }: { e: LogEntry }) {
  switch (e.kind) {
    case 'scene':
      return (
        <article className="story text-[1.08rem] whitespace-pre-line fade-in">
          {e.text}
        </article>
      );
    case 'player':
      return (
        <div className="flex justify-start fade-in">
          <div className="max-w-[90%] rounded-2xl rounded-tr-sm bg-ember-500/15 border border-ember-500/30 px-3.5 py-2 text-ember-300 font-semibold">
            ◆ {e.text}
          </div>
        </div>
      );
    case 'check':
      return e.check ? <DiceChip c={e.check} /> : null;
    case 'combat':
      return <p className="story italic text-parch-100/95 fade-in border-r-2 border-blood-500/50 pr-3">{e.text}</p>;
    case 'reward':
      return <p className="text-sm text-moss-400 fade-in">✦ {e.text}</p>;
    case 'system':
      return <p className="text-xs text-parch-300/80 fade-in">{e.text}</p>;
  }
}

function choiceTag(c: Choice): string {
  if (!c.attr) return '';
  const pw = c.powerId ? ` · ${POWERS[c.powerId]?.name}` : '';
  return `${ATTR_NAMES[c.attr]} · ${DIFFICULTY_NAMES[c.difficulty ?? 'normal']}${pw}`;
}

function StoryActions({ g, act }: { g: GameState; act: Act }) {
  const [text, setText] = useState('');
  const submit = () => {
    const t = text.trim();
    if (!t) return;
    setText('');
    act((s) => takeFreeAction(getCtl(), s, t));
  };
  return (
    <div className="space-y-2 pb-1">
      {g.choices.map((c, i) => (
        <button key={i} className="w-full text-right card px-4 py-3 hover:border-ember-400/70 active:scale-[0.99] transition fade-in" onClick={() => act((s) => takeChoice(getCtl(), s, i))}>
          <span className="block font-semibold text-parch-50">{c.text}</span>
          {c.attr && <span className="block text-xs text-ember-300 mt-0.5">🎲 {choiceTag(c)}</span>}
        </button>
      ))}
      <form
        className="flex gap-2 pt-1"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input className="input py-2.5" value={text} maxLength={300} placeholder="או כתוב מה אתה עושה..." onChange={(e) => setText(e.target.value)} aria-label="פעולה חופשית" />
        <button className="btn-primary px-4 py-2.5" disabled={!text.trim()}>
          שליחה
        </button>
      </form>
    </div>
  );
}

/** את ה-Ctl האמיתי מזריק App דרך act. כאן רק מסמנים: הפונקציות מקבלות אותו ממנו */
let injectedCtl: Parameters<typeof takeChoice>[0] | null = null;
export function setCtl(c: Parameters<typeof takeChoice>[0] | null) {
  injectedCtl = c;
}
function getCtl() {
  if (!injectedCtl) throw new Error('צריך מפתח Gemini כדי להמשיך. אפשר להוסיף אותו בהגדרות.');
  return injectedCtl;
}

const EFFECT_NAMES: Record<string, string> = {
  shield: '🛡 מגן',
  weaken: '😨 מבוהל',
  mark: '🎯 מסומן',
  poison: '☠ מורעל',
  riposte: '⚔ עמדת נגד',
  evade: '💨 בעשן',
  stun: '⛓ משותק',
  exposed: '🔍 חשוף',
  defend: '🛡 בהגנה',
  advantage: '✨ יתרון',
};

function CombatPanel({ g, act }: { g: GameState; act: Act }) {
  const c = g.combat!;
  const e = c.enemy;
  const h = g.hero;
  const [menu, setMenu] = useState<null | 'powers' | 'items'>(null);
  const [text, setText] = useState('');
  const usable = h.inventory.filter((i) => ['healing', 'tonic', 'bomb'].includes(i.kind));
  const run = (a: Parameters<typeof combatTurn>[2]) => {
    setMenu(null);
    act((s) => combatTurn(getCtl(), s, a));
  };
  const dangerous = e.intent.kind === 'heavy' || e.intent.kind === 'spell';

  return (
    <div className="pb-1">
      <div className="card p-3 mb-2 border-blood-500/40">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-bold text-lg text-parch-50 truncate">{e.name}</span>
          <span className="chip bg-blood-500/20 text-blood-400">{TIER_NAMES[e.tier]}</span>
        </div>
        <div className="mt-1.5">
          <Bar value={e.hp} max={e.maxHp} color="linear-gradient(90deg,#8e2f25,#c44b3d)" />
        </div>
        <div className={`mt-2 rounded-xl px-3 py-2 text-sm ${dangerous ? 'bg-blood-500/15 border border-blood-500/40 shake' : 'bg-ink-700'}`} key={c.round}>
          <span className="font-semibold">{dangerous ? '⚠ ' : '👁 '}
            {e.intent.label}</span>
          <span className="block text-xs text-parch-300 mt-0.5">{e.intent.hint}</span>
        </div>
        <div className="flex flex-wrap gap-1.5 mt-2 text-[11px]">
          <span className="chip bg-ink-700 text-parch-300">סבב {c.round}</span>
          <span className="chip bg-ink-700 text-parch-300">הגנה {enemyDef(c)}</span>
          {c.effects.map((f, i) => (
            <span key={i} className={`chip ${f.target === 'hero' ? 'bg-mana-500/15 text-mana-400' : 'bg-ember-500/15 text-ember-300'}`}>
              {EFFECT_NAMES[f.id]}
              {f.id === 'shield' ? ` ${f.value}` : ''}
            </span>
          ))}
        </div>
      </div>

      {menu === 'powers' ? (
        <div className="grid gap-2 mb-2">
          {h.powers.map((pw) => {
            const d = POWERS[pw.id];
            return (
              <button key={pw.id} className="card px-3 py-2 text-right disabled:opacity-40" disabled={h.energy < d.cost} onClick={() => run({ type: 'power', powerId: pw.id })}>
                <span className="flex justify-between font-semibold">
                  <span>
                    {d.name}
                    {pw.rank === 2 ? ' ★' : ''}
                  </span>
                  <span className="text-mana-400 text-sm">{d.cost} אנרגיה</span>
                </span>
                <span className="block text-xs text-parch-300">{d.desc}</span>
              </button>
            );
          })}
          <button className="btn-ghost py-2" onClick={() => setMenu(null)}>
            חזרה
          </button>
        </div>
      ) : menu === 'items' ? (
        <div className="grid gap-2 mb-2">
          {usable.length === 0 && <p className="text-sm text-parch-300">אין חפצים שאפשר להשתמש בהם בקרב.</p>}
          {usable.map((it) => (
            <button key={it.id} className="card px-3 py-2 text-right" onClick={() => run({ type: 'item', itemId: it.id })}>
              {it.name}
              <span className="block text-xs text-parch-300">{{ healing: 'מרפא חיים', tonic: 'מחזיר אנרגיה', bomb: 'זורקים על האויב' }[it.kind as 'healing']}</span>
            </button>
          ))}
          <button className="btn-ghost py-2" onClick={() => setMenu(null)}>
            חזרה
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 mb-2">
            <button className="btn-primary py-3" onClick={() => run({ type: 'attack' })}>
              ⚔ התקפה
            </button>
            <button className="btn-ghost py-3" onClick={() => setMenu('powers')}>
              ✨ כוח
            </button>
            <button className={`py-3 ${dangerous ? 'btn-primary bg-mana-500 hover:bg-mana-400' : 'btn-ghost'}`} onClick={() => run({ type: 'defend' })}>
              🛡 הגנה
            </button>
            <button className="btn-ghost py-3" onClick={() => setMenu('items')}>
              🧪 חפץ
            </button>
            <button className="btn-ghost py-3 col-span-2" disabled={!canFlee(c)} onClick={() => run({ type: 'flee' })}>
              🏃 {canFlee(c) ? 'בריחה' : 'אין בריחה מהאויב הזה'}
            </button>
          </div>
          <form
            className="flex gap-2"
            onSubmit={(ev) => {
              ev.preventDefault();
              const t = text.trim();
              if (!t) return;
              setText('');
              act((s) => combatFree(getCtl(), s, t));
            }}
          >
            <input className="input py-2.5" value={text} maxLength={200} placeholder="פעולה חופשית, למשל להפיל עליו את המדף" onChange={(ev) => setText(ev.target.value)} aria-label="פעולה חופשית בקרב" />
            <button className="btn-ghost px-4 py-2.5" disabled={!text.trim()}>
              שליחה
            </button>
          </form>
        </>
      )}
    </div>
  );
}

function LevelUp({ g, onPick }: { g: GameState; onPick: (o: LevelUpOption | null) => void }) {
  const opts = levelUpOptions(g.hero);
  const cls = classById(g.hero.classId);
  return (
    <Modal title={`עלית לרמה ${g.hero.level + 1}!`}>
      <p className="text-sm text-parch-200 mb-3">
        +{cls.hpPerLevel} חיים, +{cls.energyPerLevel} אנרגיה{(g.hero.level + 1) % 2 === 0 ? `, +1 ל${ATTR_NAMES[cls.weaponAttr]}` : ''}. בחר כוח חדש או שדרוג:
      </p>
      <div className="grid gap-2">
        {opts.map((o) => {
          const d = POWERS[o.powerId];
          return (
            <button key={o.type + o.powerId} className="card px-3 py-2.5 text-right hover:border-ember-400" onClick={() => onPick(o)}>
              <span className="flex justify-between font-semibold">
                <span>{o.type === 'new' ? d.name : `שדרוג: ${d.name}`}</span>
                <span className="text-mana-400 text-sm">{d.cost} אנרגיה</span>
              </span>
              <span className="block text-xs text-parch-300">{o.type === 'new' ? d.desc : d.rank2}</span>
            </button>
          );
        })}
        {opts.length === 0 && (
          <button className="btn-primary" onClick={() => onPick(null)}>
            להמשיך
          </button>
        )}
      </div>
    </Modal>
  );
}

function Sheet({
  g,
  tab,
  setTab,
  onUse,
  onSettings,
}: {
  g: GameState;
  tab: 'hero' | 'bag' | 'journal';
  setTab: (t: null | 'hero' | 'bag' | 'journal') => void;
  onUse: (w: { itemId?: string; powerId?: string }) => void;
  onSettings: () => void;
}) {
  const h = g.hero;
  const cls = classById(h.classId);
  const xp = xpToNext(h);
  const attitude = (n: number) => (n >= 2 ? 'ידידותי' : n === 1 ? 'חיובי' : n === 0 ? 'ניטרלי' : n === -1 ? 'חשדן' : 'עוין');
  const status = { alive: '', dead: ' · מת', missing: ' · נעלם', captured: ' · בשבי' };
  return (
    <Modal onClose={() => setTab(null)}>
      <div className="grid grid-cols-3 gap-1.5 mb-4 -mt-1">
        {(['hero', 'bag', 'journal'] as const).map((t) => (
          <button key={t} className={tab === t ? 'btn-primary py-2 text-sm' : 'btn-ghost py-2 text-sm'} onClick={() => setTab(t)}>
            {{ hero: 'דמות', bag: 'ציוד', journal: 'יומן' }[t]}
          </button>
        ))}
      </div>
      {tab === 'hero' && (
        <>
          <h2 className="text-xl font-bold font-story">{h.name}</h2>
          <p className="text-sm text-parch-300 mb-3">
            {cls.name}, רמה {h.level}
            {xp ? ` · ${xp.have}/${xp.need} ניסיון לרמה הבאה` : ''}
          </p>
          <p className="text-sm text-parch-200 mb-4">{h.look}</p>
          <Section title="תכונות">
            <div className="grid grid-cols-4 gap-2 text-center">
              {ATTRS.map((a) => (
                <div key={a} className="rounded-xl bg-ink-700 py-2">
                  <div className="text-2xl font-bold text-ember-300">{h.attrs[a]}</div>
                  <div className="text-xs text-parch-200">{ATTR_NAMES[a]}</div>
                </div>
              ))}
            </div>
            <p className="text-xs text-parch-300 mt-2">כל בדיקה: 2 קוביות 6 ועוד התכונה, מול קושי. קל 7, רגיל 9, קשה 11, קשה מאוד 13. עד 2 מתחת לקושי = הצלחה במחיר.</p>
          </Section>
          <Section title="כוחות">
            <div className="grid gap-2">
              {h.powers.map((pw) => {
                const d = POWERS[pw.id];
                return (
                  <div key={pw.id} className="rounded-xl bg-ink-700 px-3 py-2">
                    <div className="flex justify-between font-semibold">
                      <span>
                        {d.name}
                        {pw.rank === 2 ? ' ★' : ''}
                      </span>
                      <span className="text-mana-400 text-sm">{d.cost} אנרגיה</span>
                    </div>
                    <p className="text-xs text-parch-300">
                      {d.desc}
                      {pw.rank === 2 ? ` ${d.rank2}` : ''}
                    </p>
                    {d.outside && (
                      <button className="btn-ghost py-1.5 px-3 text-sm mt-2" disabled={h.energy < d.cost || !!g.combat} onClick={() => onUse({ powerId: pw.id })}>
                        להשתמש עכשיו
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </Section>
          {h.wounds.length > 0 && (
            <Section title="פציעות">
              <ul className="text-sm text-blood-400 space-y-1">
                {h.wounds.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </Section>
          )}
        </>
      )}
      {tab === 'bag' && (
        <>
          <p className="mb-3 text-ember-300 font-semibold">🪙 {h.gold} מטבעות</p>
          <div className="grid gap-2">
            {h.inventory.map((it) => (
              <div key={it.id} className="rounded-xl bg-ink-700 px-3 py-2 flex items-center gap-2">
                <div className="flex-1 min-w-0">
                  <div className="font-semibold truncate">{it.name}</div>
                  {it.note && <div className="text-xs text-parch-300">{it.note}</div>}
                </div>
                {(it.kind === 'healing' || it.kind === 'tonic') && !g.combat && (
                  <button className="btn-ghost py-1.5 px-3 text-sm" onClick={() => onUse({ itemId: it.id })}>
                    לשתות
                  </button>
                )}
              </div>
            ))}
            {h.inventory.length === 0 && <p className="text-sm text-parch-300">התיק ריק.</p>}
          </div>
          <p className="text-xs text-parch-300 mt-3">חפצים אחרים משתמשים בהם דרך הסיפור: כתוב מה אתה עושה איתם.</p>
        </>
      )}
      {tab === 'journal' && (
        <>
          <Section title="ההרפתקה">
            <p className="font-story font-bold">{g.bible.title}</p>
            <p className="text-sm text-parch-200">{g.bible.region}</p>
            <p className="text-sm text-parch-300 mt-1">
              מערכה {currentAct(g)} · {Math.min(g.story.beatIndex, g.bible.beats.length)} מתוך {g.bible.beats.length} נקודות מפתח
            </p>
          </Section>
          <Section title="משימות">
            <ul className="text-sm space-y-1.5">
              {g.world.quests.map((q, i) => (
                <li key={i} className={q.status === 'open' ? '' : 'text-parch-300 line-through'}>
                  {q.status === 'open' ? '○' : q.status === 'done' ? '✓' : '✗'} {q.title}
                  {q.note && q.status === 'open' && <span className="block text-xs text-parch-300 no-underline">{q.note}</span>}
                </li>
              ))}
              {g.world.quests.length === 0 && <li className="text-parch-300">אין עדיין</li>}
            </ul>
          </Section>
          <Section title="דמויות">
            <ul className="text-sm space-y-1.5">
              {g.world.npcs.map((n, i) => (
                <li key={i}>
                  <span className="font-semibold">{n.name}</span>
                  <span className="text-parch-300">
                    {' '}
                    · {attitude(n.attitude)}
                    {status[n.status]}
                  </span>
                  {n.note && <span className="block text-xs text-parch-300">{n.note}</span>}
                </li>
              ))}
              {g.world.npcs.length === 0 && <li className="text-parch-300">אין עדיין</li>}
            </ul>
          </Section>
          <Section title={`חוקי הקסם (${MAGIC_NAME})`}>
            <p className="text-xs text-parch-300 mb-2">{CLASS_SOURCE[g.hero.classId]}</p>
            <ul className="text-sm space-y-2">
              {MAGIC_RULES.map((r) => (
                <li key={r.title}>
                  <span className="font-semibold text-ember-300">{r.title}:</span> <span className="text-parch-200">{r.text}</span>
                </li>
              ))}
              {g.bible.magicLocal && (
                <li>
                  <span className="font-semibold text-ember-300">באזור הזה:</span> <span className="text-parch-200">{g.bible.magicLocal}</span>
                </li>
              )}
            </ul>
          </Section>
          <Section title="מקומות">
            <p className="text-sm text-parch-200">{g.world.places.join(' · ')}</p>
          </Section>
          <button className="btn-ghost w-full py-2 text-sm" onClick={onSettings}>
            הגדרות
          </button>
        </>
      )}
    </Modal>
  );
}

function EndCard({ g, onNew, onHome }: { g: GameState; onNew: () => void; onHome: () => void }) {
  const done = g.world.quests.filter((q) => q.status === 'done').length;
  return (
    <div className="card p-5 text-center fade-in border-ember-400/60">
      <div className="text-4xl mb-2" aria-hidden>
        🏆
      </div>
      <h2 className="text-2xl font-story font-bold text-ember-300">סוף ההרפתקה</h2>
      <p className="text-parch-200 mt-1">{g.bible.title}</p>
      <div className="grid grid-cols-3 gap-2 my-4 text-sm">
        <div className="rounded-xl bg-ink-700 py-2">
          <div className="text-xl font-bold">{g.hero.level}</div>רמה
        </div>
        <div className="rounded-xl bg-ink-700 py-2">
          <div className="text-xl font-bold">{g.story.turn}</div>תורות
        </div>
        <div className="rounded-xl bg-ink-700 py-2">
          <div className="text-xl font-bold">{done}</div>משימות
        </div>
      </div>
      <p className="text-sm text-parch-300 mb-4">ההרפתקה נכנסה לכרוניקת העולם. ההרפתקה הבאה תתרחש באזור אחר של אותו עולם.</p>
      <button className="btn-primary w-full mb-2" onClick={onNew}>
        הרפתקה חדשה
      </button>
      <button className="btn-ghost w-full" onClick={onHome}>
        לתפריט
      </button>
    </div>
  );
}
