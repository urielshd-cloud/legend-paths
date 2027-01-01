import type { GameState } from '../engine/types';
import type { Tone } from '../ai/style';

/** הכל נשמר בזיכרון הטלפון עצמו (localStorage). שום דבר לא נשלח לשרת שלנו */

export interface Settings {
  apiKey: string;
  aiCombatNarration: boolean;
  textSize: 'md' | 'lg' | 'xl';
  tone: Tone;
}

const SETTINGS_KEY = 'legend.settings';
const SLOT_KEY = (i: number) => `legend.slot.${i}`;
const ACTIVE_KEY = 'legend.activeSlot';
const CHRONICLE_KEY = 'legend.chronicle';
export const SLOT_COUNT = 3;

export const DEFAULT_SETTINGS: Settings = { apiKey: '', aiCombatNarration: true, textSize: 'md', tone: 'epic' };

export function loadSettings(): Settings {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
}

export function loadSlot(i: number): GameState | null {
  try {
    const raw = localStorage.getItem(SLOT_KEY(i));
    if (!raw) return null;
    const s = JSON.parse(raw) as GameState;
    return s && s.version === 1 ? s : null;
  } catch {
    return null;
  }
}

export function saveSlot(i: number, s: GameState): { ok: boolean; error?: string } {
  const trimmed: GameState = { ...s, updatedAt: Date.now(), log: s.log.slice(-400) };
  try {
    localStorage.setItem(SLOT_KEY(i), JSON.stringify(trimmed));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: 'הזיכרון של הדפדפן מלא. מחק שמירה ישנה או ייצא גיבוי.' + String((e as Error)?.message ?? '') };
  }
}

export function deleteSlot(i: number) {
  localStorage.removeItem(SLOT_KEY(i));
}

export function getActiveSlot(): number {
  const n = Number(localStorage.getItem(ACTIVE_KEY));
  return Number.isInteger(n) && n >= 0 && n < SLOT_COUNT ? n : 0;
}

export function setActiveSlot(i: number) {
  localStorage.setItem(ACTIVE_KEY, String(i));
}

export function loadChronicle(): string[] {
  try {
    const c = JSON.parse(localStorage.getItem(CHRONICLE_KEY) || '[]');
    return Array.isArray(c) ? c.map(String).slice(-12) : [];
  } catch {
    return [];
  }
}

export function addToChronicle(line: string) {
  const c = loadChronicle();
  c.push(line.slice(0, 200));
  localStorage.setItem(CHRONICLE_KEY, JSON.stringify(c.slice(-12)));
}

export interface BackupFile {
  app: 'legend-paths';
  version: 1;
  exportedAt: string;
  slots: (GameState | null)[];
  chronicle: string[];
}

/** גיבוי לקובץ: כל השמירות והכרוניקה, בלי מפתח ה-API */
export function exportBackup(): BackupFile {
  return {
    app: 'legend-paths',
    version: 1,
    exportedAt: new Date().toISOString(),
    slots: Array.from({ length: SLOT_COUNT }, (_, i) => loadSlot(i)),
    chronicle: loadChronicle(),
  };
}

export function importBackup(text: string): { ok: boolean; message: string } {
  try {
    const b = JSON.parse(text) as BackupFile;
    if (b?.app !== 'legend-paths' || !Array.isArray(b.slots)) return { ok: false, message: 'הקובץ לא נראה כמו גיבוי של המשחק' };
    let n = 0;
    b.slots.slice(0, SLOT_COUNT).forEach((s, i) => {
      if (s && s.version === 1) {
        saveSlot(i, s);
        n++;
      }
    });
    if (Array.isArray(b.chronicle)) localStorage.setItem(CHRONICLE_KEY, JSON.stringify(b.chronicle.map(String).slice(-12)));
    return { ok: true, message: `שוחזרו ${n} שמירות` };
  } catch {
    return { ok: false, message: 'לא הצלחתי לקרוא את הקובץ' };
  }
}
