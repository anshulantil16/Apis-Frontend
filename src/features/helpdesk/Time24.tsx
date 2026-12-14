/* A 24-hour time picker for Help Desk: 00-23 and 5-minute steps in one small
   panel, so nobody picks AM or PM. The browser's own <input type="time">
   follows the Windows clock setting and shows AM/PM on most machines here,
   with no way to turn it off.

   Value in and out is "HH:MM" -- exactly what <input type="time"> gave -- or
   "" when `allowEmpty` and nothing is picked, so callers and the server see
   no difference.

   The panel is portalled to <body> with fixed coordinates taken from the
   field. Rendered in place it was clipped by any scrolling box around the
   field and painted under the next card down (each Help Desk card is its own
   stacking context), which cut the minutes off. It opens upwards when there
   is no room below, and follows the field while the page scrolls. */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Clock } from 'lucide-react';

import { toMins } from './timeMath';

const MINS = Array.from({ length: 12 }, (_, j) => j * 5);
const pad = (n: number) => String(n).padStart(2, '0');
const PANEL_W = 264;
const PANEL_H = 300;   // tall enough for both grids and the Clear / hint line

export function Time24({
  value, onChange, className, label, min = '00:00', max = '23:55', alignRight = false, allowEmpty = false, compact = false,
}: {
  value: string; onChange: (v: string) => void; className: string; label: string;
  /** Earliest / latest time offered ("HH:MM", inclusive); the rest are greyed out. */
  min?: string; max?: string;
  /** Open the panel leftwards, for a field at the right edge of a form. */
  alignRight?: boolean;
  /** The field may be blank ("--:--") and the panel offers Clear. */
  allowEmpty?: boolean;
  /** Small field for a table row: no icon, smaller text. */
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const place = () => {
    const r = field.current?.getBoundingClientRect();
    if (!r) return;
    const vw = window.innerWidth, vh = window.innerHeight;
    let left = alignRight ? r.right - PANEL_W : r.left;
    left = Math.max(8, Math.min(left, vw - PANEL_W - 8));
    const below = r.bottom + 6;
    const top = below + PANEL_H > vh - 8 && r.top - PANEL_H - 6 > 8 ? r.top - PANEL_H - 6 : below;
    setPos({ top, left });
  };

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      const t = e.target as Node;
      if (box.current?.contains(t) || panel.current?.contains(t)) return;
      setOpen(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    // capture: the scrolling box is usually not the window
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', esc);
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const empty = !value;
  const [h, m] = empty ? [null, null] : value.split(':').map(Number);
  const lo = toMins(min), hi = toMins(max);
  const ok = (hh: number, mm: number) => { const t = hh * 60 + mm; return t >= lo && t <= hi; };
  const hourOk = (hh: number) => MINS.some(mm => ok(hh, mm));
  // Picking an hour keeps the minutes if still allowed, else the first allowed.
  const pickHour = (hh: number) => {
    const keep = m != null && ok(hh, m) ? m : MINS.find(mm => ok(hh, mm)) ?? 0;
    onChange(`${pad(hh)}:${pad(keep)}`);
  };
  const cell = (on: boolean, can: boolean) =>
    `h-8 rounded-lg text-[12px] font-bold tabular-nums transition-all ${
      on ? 'bg-gradient-to-br from-cyan-500 to-violet-600 text-white shadow-md shadow-cyan-500/30'
        : can ? 'text-slate-700 hover:bg-cyan-50 hover:text-cyan-700'
          : 'text-slate-300 cursor-not-allowed'}`;

  return (
    <div ref={box} className="relative">
      <button ref={field} type="button" onClick={() => { if (!open) place(); setOpen(o => !o); }} aria-label={label} title={label} aria-expanded={open}
        className={`${className} flex items-center justify-between gap-1.5 text-left ${open ? 'border-cyan-400 ring-4 ring-cyan-400/10' : ''}`}>
        <span className="flex items-center gap-2">
          {!compact && <Clock className="w-4 h-4 text-cyan-600" />}
          <span className={`tabular-nums tracking-wide ${empty ? 'text-slate-400 font-bold' : 'font-black'}`}>
            {empty ? '--:--' : `${pad(h!)}:${pad(m!)}`}
          </span>
        </span>
        <ChevronDown className={`${compact ? 'w-3 h-3' : 'w-4 h-4'} text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && createPortal(
        <div ref={panel} style={{ position: 'fixed', top: pos.top, left: pos.left, width: PANEL_W }}
          className="z-[1000] rounded-2xl bg-white p-3 shadow-2xl shadow-slate-900/15 ring-1 ring-slate-200 text-left">
          <div className="mb-1.5 flex items-center justify-between">
            <p className="text-[10px] font-black uppercase tracking-widest text-cyan-700/70">Hour</p>
            {allowEmpty && !empty && (
              <button type="button" onClick={() => { onChange(''); setOpen(false); }}
                className="text-[10.5px] font-black text-slate-400 hover:text-rose-600">Clear</button>
            )}
          </div>
          <div className="grid grid-cols-6 gap-1">
            {Array.from({ length: 24 }, (_, i) => i).map(hh => (
              <button key={hh} type="button" disabled={!hourOk(hh)} onClick={() => pickHour(hh)}
                className={cell(h === hh, hourOk(hh))}>{pad(hh)}</button>
            ))}
          </div>
          <p className="mt-3 mb-1.5 text-[10px] font-black uppercase tracking-widest text-cyan-700/70">Minutes</p>
          <div className="grid grid-cols-6 gap-1">
            {MINS.map(mm => {
              const can = h != null && ok(h, mm);
              return (
                <button key={mm} type="button" disabled={!can}
                  onClick={() => { onChange(`${pad(h!)}:${pad(mm)}`); setOpen(false); }}
                  className={cell(m === mm, can)}>{pad(mm)}</button>
              );
            })}
          </div>
          {empty && <p className="mt-2 text-[10.5px] font-bold text-slate-400">Pick the hour first.</p>}
        </div>,
        document.body,
      )}
    </div>
  );
}
