/* Plant Manpower — the furniture: tiles, tables, panels and the chrome.

   Kept apart from ManpowerPage so each screen reads as what it shows
   rather than as markup. Everything here is presentation only; no figure
   is worked out in this file.

   Light ground, to sit with the rest of the intranet. The accent colours
   are used as thin edges and tinted chips rather than as fills, so a page
   with six tiles on it still has one thing to look at. */
import type { ComponentType, ReactNode } from 'react';

export const n0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
export const n1 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
export const hrs = (v: number) => `${n1.format(v)} hrs`;

export const day = (iso: string | null) => (iso
  ? new Date(iso + 'T00:00:00').toLocaleDateString('en-IN',
      { day: '2-digit', month: 'short', year: 'numeric' })
  : '—');
export const shortDay = (iso: string | null) => (iso
  ? new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
  : '—');
export const when = (iso: string | null) => (iso
  ? new Date(iso).toLocaleString('en-IN',
      { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
  : '');
export const span = (mins: number | null) => (mins == null ? '—'
  : `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`);

export type Tone = 'slate' | 'teal' | 'amber' | 'violet' | 'rose' | 'cyan';

const TONE: Record<Tone, { edge: string; ink: string; soft: string; bar: string }> = {
  slate:  { edge: 'border-slate-300',  ink: 'text-slate-500',  soft: 'bg-slate-50',  bar: 'bg-slate-400' },
  teal:   { edge: 'border-teal-400',   ink: 'text-teal-600',   soft: 'bg-teal-50',   bar: 'bg-teal-500' },
  amber:  { edge: 'border-amber-400',  ink: 'text-amber-600',  soft: 'bg-amber-50',  bar: 'bg-amber-500' },
  violet: { edge: 'border-violet-400', ink: 'text-violet-600', soft: 'bg-violet-50', bar: 'bg-violet-500' },
  rose:   { edge: 'border-rose-400',   ink: 'text-rose-600',   soft: 'bg-rose-50',   bar: 'bg-rose-500' },
  cyan:   { edge: 'border-cyan-400',   ink: 'text-cyan-600',   soft: 'bg-cyan-50',   bar: 'bg-cyan-500' },
};

/* One headline figure. The tone is a left edge and the icon's colour, not
   a filled card: six filled cards in a row is a row with no hierarchy in
   it at all. */
export function Tile({ label, value, unit, sub, tone = 'slate', icon: Icon, onClick, active }: {
  label: string; value: string; unit?: string; sub?: string; tone?: Tone;
  icon: ComponentType<{ className?: string }>;
  onClick?: () => void; active?: boolean;
}) {
  const t = TONE[tone];
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} type={onClick ? 'button' : undefined}
      className={`text-left rounded-xl bg-white border-l-[3px] ${t.edge} ring-1 p-3.5 transition-all
                 ${active ? 'ring-2 ring-amber-400 shadow-sm' : 'ring-slate-200/80'}
                 ${onClick ? 'cursor-pointer hover:ring-slate-300 hover:shadow-sm' : ''}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[10px] font-bold uppercase tracking-[.1em] text-slate-500">{label}</p>
        <span className={`w-6 h-6 grid place-items-center rounded-md ${t.soft}`}>
          <Icon className={`w-3.5 h-3.5 ${t.ink}`} />
        </span>
      </div>
      <p className="mt-2 text-[25px] leading-none font-black text-slate-900 tabular-nums">
        {value}
        {unit && <span className={`ml-1 text-[13px] font-bold ${t.ink}`}>{unit}</span>}
      </p>
      {sub && <p className="text-[11px] text-slate-500 mt-1.5 leading-snug">{sub}</p>}
    </Tag>
  );
}

export function Panel({ title, note, right, children, className = '' }: {
  title?: string; note?: string; right?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section className={`rounded-xl bg-white ring-1 ring-slate-200/80 overflow-hidden ${className}`}>
      {(title || right) && (
        <header className="flex items-start justify-between gap-3 px-4 pt-3.5 pb-2">
          <div>
            {title && <h3 className="text-[13px] font-bold text-slate-800">{title}</h3>}
            {note && <p className="text-[11px] text-slate-500 mt-0.5 max-w-2xl leading-snug">{note}</p>}
          </div>
          {right}
        </header>
      )}
      {children}
    </section>
  );
}

export function Chart({ title, note, height = 250, children }: {
  title: string; note?: string; height?: number; children: ReactNode;
}) {
  return (
    <Panel title={title} note={note}>
      <div style={{ height }} className="px-2 pb-3">{children}</div>
    </Panel>
  );
}

/* The horizontal scroller is paired with overflow-y-hidden: per the CSS
   spec a non-visible overflow-x forces overflow-y to auto, which paints a
   second vertical scrollbar beside the shell's own. */
export function Table({ cols, children }: { cols: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto overflow-y-hidden">
      <table className="w-full text-[12px]">
        <thead>
          <tr className="bg-slate-50">
            {cols.map((c, i) => (
              <th key={c + i}
                className="px-3 py-2.5 text-left text-[10px] font-bold uppercase tracking-[.1em]
                           text-slate-500 whitespace-nowrap border-b border-slate-200">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Tr({ children, flagged, onClick }: {
  children: ReactNode; flagged?: boolean; onClick?: () => void;
}) {
  return (
    <tr onClick={onClick}
      className={`border-b border-slate-100 transition-colors
                 ${flagged ? 'bg-amber-50/60' : ''}
                 ${onClick ? 'cursor-pointer hover:bg-amber-50' : 'hover:bg-slate-50'}`}>
      {children}
    </tr>
  );
}

export function Td({ children, num, bold, muted }: {
  children: ReactNode; num?: boolean; bold?: boolean; muted?: boolean;
}) {
  return (
    <td className={`px-3 py-2.5 align-top whitespace-nowrap
                   ${num ? 'text-right tabular-nums' : ''}
                   ${bold ? 'font-bold text-slate-900' : muted ? 'text-slate-400' : 'text-slate-600'}`}>
      {children}
    </td>
  );
}

export function Pill({ children, tone = 'slate' }: { children: ReactNode; tone?: Tone }) {
  const t = {
    slate:  'bg-slate-100 text-slate-600 ring-slate-200',
    teal:   'bg-teal-50 text-teal-700 ring-teal-200',
    amber:  'bg-amber-50 text-amber-700 ring-amber-200',
    violet: 'bg-violet-50 text-violet-700 ring-violet-200',
    rose:   'bg-rose-50 text-rose-700 ring-rose-200',
    cyan:   'bg-cyan-50 text-cyan-700 ring-cyan-200',
  }[tone];
  return (
    <span className={`inline-block text-[10px] font-bold px-1.5 py-0.5 rounded ring-1 ${t}`}>
      {children}
    </span>
  );
}

/* A proportion drawn as a bar, for a table cell where a number alone does
   not show how one row compares with the rest of its column. */
export function Meter({ value, max, tone = 'teal' }: { value: number; max: number; tone?: Tone }) {
  const pct = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  return (
    <span className="inline-flex items-center gap-2 w-full">
      <span className="h-1.5 flex-1 min-w-[48px] rounded-full bg-slate-100 overflow-hidden">
        <span className={`block h-full rounded-full ${TONE[tone].bar}`} style={{ width: `${pct}%` }} />
      </span>
    </span>
  );
}

/* Shown instead of a panel that would otherwise render with nothing in it:
   an empty card reads as broken. */
export function Nothing({ message }: { message: string }) {
  return <div className="px-4 py-10 text-center text-[12px] text-slate-400">{message}</div>;
}
