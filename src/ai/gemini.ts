/**
 * Google Gemini API, במסלול החינמי עם מפתח מ-Google AI Studio (בלי כרטיס אשראי).
 * הקריאות יוצאות ישירות מהטלפון ל-Google. אין שרת ביניים, והמפתח נשמר רק במכשיר.
 */
const BASE = 'https://generativelanguage.googleapis.com/v1beta';
const WORKING_MODEL_KEY = 'legend.gemini.working-model';

/** מודלים עם מסלול חינמי, לפי סדר הניסיון (ינואר 2027) */
export const MAIN_MODELS = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-flash-latest', 'gemini-2.5-flash'];
export const LITE_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-flash-lite-latest', 'gemini-2.5-flash-lite', 'gemini-flash-latest'];

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public retryAfterSec?: number,
    public quotaExhausted = false,
    public modelUnavailable = false,
    public blocked = false,
  ) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// קרבות ואלימות ברמה של ספר פנטזיה: מאפשרים תוכן "מסוכן" ברמה נמוכה, כמו שגוגל ממליצה למשחקים
const SAFETY = [
  { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' },
  { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
  { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
  { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
];

export interface GenOptions {
  apiKey: string;
  models: string[];
  prompt: string;
  system?: string;
  schema?: object;
  temperature?: number;
  onStatus?: (t: string) => void;
}

async function callOnce(model: string, o: GenOptions): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': o.apiKey.trim() },
      body: JSON.stringify({
        ...(o.system ? { systemInstruction: { parts: [{ text: o.system }] } } : {}),
        contents: [{ role: 'user', parts: [{ text: o.prompt }] }],
        safetySettings: SAFETY,
        generationConfig: {
          temperature: o.temperature ?? 0.9,
          ...(o.schema ? { responseMimeType: 'application/json', responseSchema: o.schema } : {}),
        },
      }),
    });
  } catch (e) {
    if (!navigator.onLine) throw new ApiError('אין חיבור לאינטרנט. המשחק שמור, אפשר להמשיך כשתחזור הרשת.', 0);
    throw new ApiError(`תקלת רשת: ${(e as Error)?.message ?? e}`, 0);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw toApiError(res.status, body, model);
  if (body?.promptFeedback?.blockReason) throw new ApiError('המספר סירב לבקשה הזו', 422, undefined, false, false, true);
  const cand = body?.candidates?.[0];
  const text = (cand?.content?.parts ?? [])
    .filter((p: { thought?: boolean }) => !p.thought)
    .map((p: { text?: string }) => p.text ?? '')
    .join('');
  if (!text) {
    const blocked = cand?.finishReason === 'SAFETY' || cand?.finishReason === 'PROHIBITED_CONTENT';
    throw new ApiError(`המספר לא החזיר תשובה (${cand?.finishReason ?? 'ריק'})`, 422, undefined, false, false, blocked);
  }
  return text;
}

function toApiError(status: number, body: any, model: string): ApiError {
  const msg: string = body?.error?.message ?? `שגיאה ${status}`;
  const details: any[] = body?.error?.details ?? [];
  const retry = details.find((d) => String(d['@type']).includes('RetryInfo'))?.retryDelay as string | undefined;
  const retryAfterSec = retry ? parseFloat(retry) : undefined;
  const quotaFailure = details.find((d) => String(d['@type']).includes('QuotaFailure'));
  const perDay = /PerDay/i.test(JSON.stringify(quotaFailure ?? '')) || /limit:\s*0\b|per day|PerDay/i.test(msg);
  if (status === 400 && /api key not valid|API_KEY_INVALID/i.test(msg)) return new ApiError('מפתח ה-Gemini לא תקין. בדוק אותו בהגדרות.', 400);
  if (status === 403) return new ApiError(`אין הרשאה ל-Gemini: ${msg}`, 403);
  if (status === 404 || (status === 400 && /not found|not supported|is not available/i.test(msg)))
    return new ApiError(`המודל ${model} לא זמין`, status, undefined, false, true);
  if (status === 429)
    return new ApiError(perDay ? `המכסה החינמית היומית של ${model} נגמרה` : 'יותר מדי בקשות, ממתין...', 429, retryAfterSec, !!perDay);
  return new ApiError(`Gemini: ${msg}`, status, retryAfterSec);
}

async function withRetry<T>(fn: () => Promise<T>, onWait?: (s: number) => void): Promise<T> {
  let last: unknown;
  for (let i = 0; i < 4; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      const api = e instanceof ApiError ? e : null;
      const transient = !api || api.status === 429 || api.status >= 500 || api.status === 0;
      if (!transient || api?.quotaExhausted || api?.modelUnavailable || api?.blocked || (api?.status === 0 && !navigator.onLine) || i === 3) throw e;
      const wait = Math.min(40, api?.retryAfterSec ?? 3 * 2 ** i);
      onWait?.(wait);
      await sleep(wait * 1000);
    }
  }
  throw last;
}

/** מפעיל את הבקשה, ואם מודל לא זמין או שהמכסה שלו נגמרה עובר למודל החינמי הבא */
export async function geminiGenerate(o: GenOptions): Promise<{ text: string; model: string }> {
  const remembered = localStorage.getItem(WORKING_MODEL_KEY + o.models[0]);
  const order = [...new Set([...(remembered ? [remembered] : []), ...o.models])];
  let lastErr: unknown;
  for (const model of order) {
    try {
      const text = await withRetry(() => callOnce(model, o), (s) => o.onStatus?.(`Gemini עמוס, מנסה שוב בעוד ${Math.round(s)} שניות`));
      localStorage.setItem(WORKING_MODEL_KEY + o.models[0], model);
      return { text, model };
    } catch (e) {
      lastErr = e;
      if (e instanceof ApiError && (e.modelUnavailable || e.quotaExhausted)) {
        o.onStatus?.(`${e.message}, עובר למודל אחר`);
        if (remembered === model) localStorage.removeItem(WORKING_MODEL_KEY + o.models[0]);
        continue;
      }
      throw e;
    }
  }
  if (lastErr instanceof ApiError && lastErr.quotaExhausted)
    throw new ApiError('המכסה החינמית היומית של Gemini נגמרה בכל המודלים. המשחק שמור, אפשר להמשיך מחר.', 429, undefined, true);
  throw lastErr;
}

/** בדיקת מפתח מהירה */
export async function testGeminiKey(apiKey: string): Promise<{ ok: boolean; message: string }> {
  try {
    const r = await geminiGenerate({ apiKey, models: LITE_MODELS, prompt: 'ענה במילה אחת: שלום', temperature: 0 });
    return { ok: true, message: `המפתח עובד (מודל: ${r.model})` };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

/** מפענח JSON גם כשהמודל עוטף אותו בטקסט או בגדר קוד */
export function parseJsonLoose<T>(text: string): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    const m = text.match(/\{[\s\S]*\}/);
    if (m) return JSON.parse(m[0]) as T;
    throw new ApiError('המספר החזיר תשובה לא תקינה', 422);
  }
}
