/* The pieces the three Nominations screens are built from.

   **There are no employee photographs anywhere in this system**, and that is
   not an omission here. `accounts.PortalUser` is the HRMS directory and HRMS
   sends no photo field; the only photos the portal holds are on
   `accounts.TreeProfile`, keyed by an org-chart slug that cannot be joined
   back to an employee code. So `Avatar` draws initials on a colour derived
   from the person's own employee code - stable, so the same colleague is the
   same colour on every screen and in every month - and nothing here pretends
   to be a face. If HRMS ever gains a photo URL, this component is the one
   place that has to learn about it. */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

import type { Value } from './api';

/* ── Identity colour ───────────────────────────────────────────────────── */

/* Eight gradient pairs. These are decorative identity, not a data encoding -
   nothing is measured by them and no figure is read off one - so the chart
   palette rules in the dataviz notes deliberately do not apply. They are
   picked for contrast against white initials and for telling two adjacent
   cards apart at a glance. */
const SKINS = [
  'from-amber-400 to-orange-500', 'from-teal-400 to-emerald-500',
  'from-violet-400 to-purple-500', 'from-rose-400 to-pink-500',
  'from-sky-400 to-blue-500', 'from-lime-400 to-green-500',
  'from-fuchsia-400 to-rose-500', 'from-cyan-400 to-teal-500',
];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export const skinFor = (seed: string) => SKINS[hash(seed || '?') % SKINS.length];

export function initials(name: string) {
  const words = (name || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  return (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase();
}

const AVATAR_SIZE = {
  sm: 'w-9 h-9 text-[12px]', md: 'w-11 h-11 text-[14px]',
  lg: 'w-14 h-14 text-[18px]', xl: 'w-20 h-20 text-[26px]',
} as const;

export function Avatar({ name, seed, size = 'md', ring = false }: {
  name: string; seed?: string; size?: keyof typeof AVATAR_SIZE; ring?: boolean;
}) {
  return (
    <span aria-hidden
      className={`${AVATAR_SIZE[size]} flex-shrink-0 rounded-full bg-gradient-to-br ${skinFor(seed || name)}
                  text-white font-black flex items-center justify-center select-none
                  ${ring ? 'ring-2 ring-white shadow-md' : ''}`}>
      {initials(name)}
    </span>
  );
}

/* ── The eight value badges ────────────────────────────────────────────── */

export function Badge({ v, size = 'md' }: { v: Value; size?: 'sm' | 'md' | 'lg' }) {
  const plus = v.letter === 'Plus';
  const box = size === 'sm' ? 'w-6 h-6 text-[11px]' : size === 'lg' ? 'w-11 h-11 text-[18px]' : 'w-9 h-9 text-[15px]';
  return (
    <span className={`${box} flex-shrink-0 rounded-lg flex items-center justify-center font-black
                      ${plus ? 'bg-white text-amber-700 ring-1 ring-amber-300'
                             : 'bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm'}`}>
      {plus ? '+' : v.letter}
    </span>
  );
}

/* ── Modal ─────────────────────────────────────────────────────────────── */

/* Escape closes, the page behind stops scrolling, the backdrop is clickable,
   and focus moves into the panel and returns to where it was. The scroll lock
   restores the previous `overflow` rather than clearing it, so a dialog opened
   over another one does not unlock the page as it closes - the same rule
   Manpower Planning's `useLayer` keeps, for the same reason. */
export function Modal({ open, onClose, title, subtitle, children, footer, wide }: {
  open: boolean; onClose: () => void; title: string; subtitle?: string;
  children: React.ReactNode; footer?: React.ReactNode; wide?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const was = document.activeElement as HTMLElement | null;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    panel.current?.focus();
    return () => {
      window.removeEventListener('keydown', key);
      document.body.style.overflow = prev;
      was?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-start sm:items-center justify-center p-3 sm:p-6">
      <button type="button" aria-label="Close" onClick={onClose}
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px] animate-fade" />
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
        className={`relative w-full ${wide ? 'max-w-4xl' : 'max-w-2xl'} max-h-[90vh] flex flex-col
                    rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200 animate-pop outline-none`}>
        <div className="px-5 py-4 border-b border-slate-100 flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-[16px] font-black text-slate-900 leading-tight">{title}</h2>
            {subtitle && <p className="mt-0.5 text-[12.5px] text-slate-500">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} title="Close"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/60 rounded-b-2xl">{footer}</div>}
      </div>
    </div>,
    document.body);
}

/* ── Celebration ───────────────────────────────────────────────────────── */

/* Twenty paper squares falling once. Pointer-events are off and it unmounts
   itself, so it can never sit over the page swallowing clicks; the keyframes
   are the shared `confetti` ones, which `prefers-reduced-motion` already
   switches off across the whole app. */
export function Confetti({ run }: { run: boolean }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!run) return;
    setOn(true);
    const t = window.setTimeout(() => setOn(false), 1600);
    return () => window.clearTimeout(t);
  }, [run]);
  if (!on) return null;
  const hues = ['bg-amber-400', 'bg-orange-500', 'bg-teal-400', 'bg-violet-400', 'bg-rose-400'];
  return createPortal(
    <div aria-hidden className="fixed inset-0 z-[120] pointer-events-none overflow-hidden">
      {Array.from({ length: 20 }, (_, i) => (
        <span key={i}
          className={`absolute w-2.5 h-3.5 rounded-[2px] animate-confetti ${hues[i % hues.length]}`}
          style={{ left: `${4 + (i * 4.7) % 92}%`, top: '14%', animationDelay: `${(i % 7) * 0.08}s` }} />
      ))}
    </div>,
    document.body);
}

/* ── Counter ───────────────────────────────────────────────────────────── */

/* Counts up to its value once. Figures on this page are small (a few hundred
   at most) so the whole run is 600ms and lands exactly on the real number -
   it is never left showing an approximation. */
export function Counter({ to, className }: { to: number; className?: string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (to <= 0) { setN(to); return; }
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { setN(to); return; }
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 600);
      setN(Math.round(to * (1 - Math.pow(1 - t, 3))));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <span className={className}>{n.toLocaleString('en-IN')}</span>;
}

/* ── Tile ──────────────────────────────────────────────────────────────── */

export function Tile({ label, value, hint, tone = 'amber' }: {
  label: string; value: number; hint?: string; tone?: 'amber' | 'teal' | 'violet' | 'rose';
}) {
  const edge = { amber: 'border-l-amber-400', teal: 'border-l-teal-500',
                 violet: 'border-l-violet-500', rose: 'border-l-rose-500' }[tone];
  return (
    <div className={`rounded-2xl bg-white ring-1 ring-slate-200 border-l-4 ${edge} px-4 py-3.5 hover-lift`}>
      <p className="text-[11.5px] font-bold uppercase tracking-wide text-slate-500">{label}</p>
      <Counter to={value} className="mt-1.5 block text-[28px] font-black text-slate-900 leading-none tabular-nums" />
      {hint && <p className="mt-1 text-[11.5px] text-slate-500">{hint}</p>}
    </div>
  );
}

/* ── Skeleton ──────────────────────────────────────────────────────────── */

export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-16 rounded-2xl bg-slate-100 animate-pulse" />
      ))}
    </div>
  );
}
