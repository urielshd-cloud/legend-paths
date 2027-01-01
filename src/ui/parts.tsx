import type { ReactNode } from 'react';
import type { CheckResult } from '../engine/types';
import { ATTR_NAMES, OUTCOME_NAMES } from '../engine/types';

export function Bar({ value, max, color, label }: { value: number; max: number; color: string; label?: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className="flex-1 min-w-0">
      {label && (
        <div className="flex justify-between text-[11px] text-parch-200 mb-1">
          <span>{label}</span>
          <span dir="ltr">
            {value}/{max}
          </span>
        </div>
      )}
      <div className="bar">
        <span style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

const OUTCOME_STYLE: Record<string, string> = {
  crit: 'bg-ember-400/20 text-ember-300 border-ember-400/50',
  success: 'bg-moss-500/15 text-moss-400 border-moss-500/40',
  partial: 'bg-ember-600/15 text-ember-400 border-ember-600/40',
  fail: 'bg-blood-500/15 text-blood-400 border-blood-500/40',
};

export function DiceChip({ c }: { c: CheckResult }) {
  return (
    <div className={`fade-in inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border px-3 py-1.5 text-sm ${OUTCOME_STYLE[c.outcome]}`}>
      <span aria-hidden>🎲</span>
      <span className="font-semibold">{ATTR_NAMES[c.attr]}</span>
      <span dir="ltr" className="tabular-nums opacity-90">
        {c.dice[0]}+{c.dice[1]} {c.mod >= 0 ? '+' : ''}
        {c.mod}
        {c.bonus ? ` +${c.bonus}` : ''} = {c.total}
      </span>
      <span className="opacity-70">מול {c.dc}</span>
      <span className="font-bold">· {OUTCOME_NAMES[c.outcome]}</span>
    </div>
  );
}

export function Modal({ children, onClose, title }: { children: ReactNode; onClose?: () => void; title?: string }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div className="card w-full max-w-md max-h-[88vh] overflow-y-auto p-5 rounded-b-none sm:rounded-b-2xl fade-in safe-bottom" onClick={(e) => e.stopPropagation()}>
        {title && <h2 className="text-xl font-bold text-ember-300 mb-3">{title}</h2>}
        {children}
      </div>
    </div>
  );
}

export function Spinner({ text }: { text: string }) {
  return (
    <div className="flex items-center gap-3 text-parch-200 py-3" role="status">
      <span className="inline-block h-5 w-5 rounded-full border-2 border-ember-400 border-t-transparent animate-spin" />
      <span>{text}</span>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-5">
      <h3 className="text-sm font-bold text-ember-300 mb-2 tracking-wide">{title}</h3>
      {children}
    </section>
  );
}
