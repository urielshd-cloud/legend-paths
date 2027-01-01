import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { makeNarrator, isMockMode } from './ai/narrator';
import { classById } from './engine/classes';
import type { Character, GameState } from './engine/types';
import { maybeCompress, resolvePending, startAdventure, type Ctl } from './game/controller';
import {
  addToChronicle,
  getActiveSlot,
  loadChronicle,
  loadSettings,
  loadSlot,
  saveSettings,
  saveSlot,
  setActiveSlot,
  type Settings,
} from './store/storage';
import { Game, setCtl } from './ui/Game';
import { Home } from './ui/Home';
import { NewAdventure } from './ui/NewAdventure';
import { SettingsPage } from './ui/SettingsPage';

export type Screen = 'home' | 'settings' | 'new' | 'game';

export default function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [settings, setSettingsState] = useState<Settings>(loadSettings);
  const [game, setGame] = useState<GameState | null>(null);
  const [slot, setSlot] = useState<number>(getActiveSlot);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const gameRef = useRef<GameState | null>(null);
  gameRef.current = game;

  const updateSettings = (s: Settings) => {
    setSettingsState(s);
    saveSettings(s);
  };

  const narrator = useMemo(() => makeNarrator(settings.apiKey, (t) => setBusy(t), settings.tone), [settings.apiKey, settings.tone]);
  const ctl: Ctl | null = narrator ? { narrator, aiCombatNarration: settings.aiCombatNarration, onStatus: (t) => setBusy(t) } : null;
  setCtl(ctl);

  useEffect(() => {
    document.documentElement.style.fontSize = { md: '16px', lg: '17.5px', xl: '19px' }[settings.textSize];
  }, [settings.textSize]);

  const commit = useCallback(
    (s: GameState) => {
      const prev = gameRef.current;
      if (s.ended && !prev?.ended) addToChronicle(`${s.bible.title} (${s.bible.region}): ${s.hero.name}, ${classById(s.hero.classId).name}`);
      gameRef.current = s;
      setGame(s);
      const r = saveSlot(slot, s);
      if (!r.ok) setError(r.error ?? 'השמירה נכשלה');
    },
    [slot],
  );

  /** מריץ פעולה במשחק: מיישם, שומר, ואם יש פעולה ממתינה שולח אותה למספר */
  const act = useCallback(
    async (fn: (s: GameState) => Promise<GameState> | GameState) => {
      const cur = gameRef.current;
      if (!cur || busy) return;
      if (!ctl) {
        setError('צריך מפתח Gemini כדי להמשיך. אפשר להוסיף אותו בהגדרות.');
        return;
      }
      setError(null);
      setBusy('...');
      try {
        let s = await fn(cur);
        commit(s);
        if (s.pending) {
          s = await resolvePending(ctl, s);
          commit(s);
        }
        const c = await maybeCompress(ctl, s);
        if (c !== s) commit(c);
      } catch (e) {
        setError((e as Error).message || 'משהו השתבש');
      } finally {
        setBusy(null);
      }
    },
    [busy, ctl, commit],
  );

  const retryPending = () => act((s) => s);

  const begin = async (hero: Character, theme: string, targetSlot: number) => {
    if (!ctl) {
      setError('צריך מפתח Gemini כדי להתחיל. אפשר להוסיף אותו בהגדרות.');
      return;
    }
    setError(null);
    setBusy('המספר בונה את העולם...');
    try {
      setSlot(targetSlot);
      setActiveSlot(targetSlot);
      let s = await startAdventure(ctl, hero, theme, loadChronicle());
      gameRef.current = s;
      setGame(s);
      saveSlot(targetSlot, s);
      setScreen('game');
      s = await resolvePending(ctl, s);
      gameRef.current = s;
      setGame(s);
      saveSlot(targetSlot, s);
    } catch (e) {
      setError((e as Error).message || 'לא הצלחתי להתחיל את ההרפתקה');
    } finally {
      setBusy(null);
    }
  };

  const openSlot = (i: number) => {
    const s = loadSlot(i);
    if (!s) return;
    setSlot(i);
    setActiveSlot(i);
    setGame(s);
    setError(null);
    setScreen('game');
  };

  const hasKey = !!settings.apiKey.trim() || isMockMode();

  return (
    <div className="mx-auto max-w-md min-h-full">
      {screen === 'home' && (
        <Home hasKey={hasKey} activeSlot={slot} onContinue={openSlot} onNew={() => { setError(null); setScreen('new'); }} onSettings={() => setScreen('settings')} />
      )}
      {screen === 'settings' && <SettingsPage settings={settings} onChange={updateSettings} onBack={() => setScreen(game ? 'game' : 'home')} />}
      {screen === 'new' && (
        <NewAdventure tone={settings.tone} onTone={(t) => updateSettings({ ...settings, tone: t })} hasKey={hasKey} busy={busy} error={error} activeSlot={slot} onStart={begin} onBack={() => setScreen('home')} onSettings={() => setScreen('settings')} />
      )}
      {screen === 'game' && game && (
        <Game
          game={game}
          busy={busy}
          error={error}
          slot={slot}
          act={act}
          commit={commit}
          onRetry={retryPending}
          onDismissError={() => setError(null)}
          onHome={() => setScreen('home')}
          onSettings={() => setScreen('settings')}
          onNewAdventure={() => setScreen('new')}
        />
      )}
    </div>
  );
}
