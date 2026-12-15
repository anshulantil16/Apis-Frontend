/* Plant Manpower — the furniture: tiles, tables, panels and the tab strip.

   Kept apart from ManpowerPage so each screen reads as what it shows
   rather than as markup. Everything here is presentation only; no figure
   is worked out in this file. */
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

const TONE: Record<Tone, { ring: string; text: string; glow: string; bar: string }> = {
  slate:  { ring: 'ring-slate-600/40',  text: 'text-slate-300',  glow: 'rgba(148,163,184,.18)', bar: 'bg-slate-400' },
  teal:   { ring: 'ring-teal-400/30',   text: 'text-teal-300',   glow: 'rgba(45,212,191,.22)',  bar: 'bg-teal-400' },
  amber:  { ring: 'ring-amber-400/30',  text: 'text-amber-300',  glow: 'rgba(251,191,36,.22)',  bar: 'bg-amber-400' },
  violet: { ring: 'ring-violet-400/30', text: 'text-violet-300', glow: 'rgba(167,139,250,.22)', bar: 'bg-violet-400' },
  rose:   { ring: 'ring-rose-400/30',   text: 'text-rose-300',   glow: 'rgba(251,113,133,.22)', bar: 'bg-rose-400' },
  cyan:   { ring: 'ring-cyan-400/30',   text: 'text-cyan-300',   glow: 'rgba(34,211,238,.22)',  bar: 'bg-cyan-400' },
};

/* One headline figure. `onClick` makes it a filter toggle — used only
   where the tile itself raises the question it filters on. */
export function Tile({ label, value, unit, sub, tone = 'slate', icon: Icon, onClick, active }: {
  label: string; value: string; unit?: string; sub?: string; tone?: Tone;
  icon: ComponentType<{ className?: string }>;
  onClick?: () => void; active?: boolean;
}) {
  const t = TONE[tone];
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} type={onClick ? 'button' : undefined}
      className={`group relative text-left overflow-hidden rounded-2xl p-4 ring-1 transition-all
                 bg-gradient-to-br from-white/[.07] to-white/[.02] backdrop-blur
                 ${active ? 'ring-amber-400/70' : `${t.ring} hover:ring-white/25`}
                 ${onClick ? 'cursor-pointer' : ''}`}>
      <span aria-hidden className="pointer-events-none absolute -top-10 -right-10 w-28 h-28 rounded-full blur-2xl
                                   opacity-60 transition-opacity group-hover:opacity-100"
        style={{ background: t.glow }} />
      <div className="relative flex items-start justify-between gap-2">
        <p className="text-[10px] font-bold uppercase tracking-[.12em] text-slate-400">{label}</p>
        <Icon className={`w-4 h-4 ${t.text}`} />
      </div>
      <p className="relative mt-2.5 text-[26px] leading-none font-black text-white tabular-nums">
        {value}
        {unit && <span className={`ml-1 text-[13px] font-bold ${t.text}`}>{unit}</span>}
      </p>
      {sub && <p className="relative text-[11px] text-slate-400 mt-1.5">{sub}</p>}
      <span aria-hidden className={`absolute bottom-0 left-0 h-[2px] w-full opacity-70 ${t.bar}`} />
    </Tag>
  );
}

export function Panel({ title, note, right, children, className = '' }: {
  title?: string; note?: string; right?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section className={`rounded-2xl ring-1 ring-white/10 bg-white/[.04] backdrop-blur
                        overflow-hidden ${className}`}>
      {(title || right) && (
        <header className="flex items-start justify-between gap-3 px-4 pt-4 pb-2">
          <div>
            {title && <h3 className="text-[13px] font-bold text-white">{title}</h3>}
            {note && <p className="text-[11px] text-slate-400 mt-0.5 max-w-2xl">{note}</p>}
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
          <tr className="bg-white/[.05]">
            {cols.map((c, i) => (
              <th key={c + i}
                className="px-3 py-2.5 text-left text-[10px] font-bold uppercase tracking-[.1em]
                           text-slate-400 whitespace-nowrap border-b border-white/10">{c}</th>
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
      className={`border-b border-white/5 transition-colors
                 ${flagged ? 'bg-amber-400/[.06]' : ''}
                 ${onClick ? 'cursor-pointer hover:bg-white/[.07]' : 'hover:bg-white/[.04]'}`}>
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
                   ${bold ? 'font-bold text-white' : muted ? 'text-slate-500' : 'text-slate-300'}`}>
      {children}
    </td>
  );
}

export function Pill({ children, tone = 'slate' }: { children: ReactNode; tone?: Tone }) {
  const t = {
    slate:  'bg-slate-500/15 text-slate-300 ring-slate-400/20',
    teal:   'bg-teal-500/15 text-teal-300 ring-teal-400/25',
    amber:  'bg-amber-500/15 text-amber-300 ring-amber-400/25',
    violet: 'bg-violet-500/15 text-violet-300 ring-violet-400/25',
    rose:   'bg-rose-500/15 text-rose-300 ring-rose-400/25',
    cyan:   'bg-cyan-500/15 text-cyan-300 ring-cyan-400/25',
  }[tone];
  return (
    <span className={`inline-block text-[10px] font-bold px-1.5 py-0.5 rounded ring-1 ${t}`}>
      {children}
    </span>
  );
}

/* A proportion drawn as a bar, for a table cell where a number alone does
   not show how one row compares with the rest of the column. */
export function Meter({ value, max, tone = 'teal' }: { value: number; max: number; tone?: Tone }) {
  const pct = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  return (
    <span className="inline-flex items-center gap-2 w-full">
      <span className="h-1.5 flex-1 min-w-[48px] rounded-full bg-white/10 overflow-hidden">
        <span className={`block h-full rounded-full ${TONE[tone].bar}`} style={{ width: `${pct}%` }} />
      </span>
    </span>
  );
}

/* Shown instead of a panel that would otherwise render with nothing in it:
   an empty card reads as broken. */
export function Nothing({ message }: { message: string }) {
  return (
    <div className="px-4 py-10 text-center text-[12px] text-slate-500">{message}</div>
  );
}
