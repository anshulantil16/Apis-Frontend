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
import {
  Check, Flame, GraduationCap, Heart, Lightbulb, Rocket, ShieldCheck, Target, Users, X,
} from 'lucide-react';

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

/* ── The eight values ──────────────────────────────────────────────────── */

/* An icon and a hue per value. Like the avatar skins these are **decorative
   identity, not a data encoding** - no figure is read off one - so the chart
   palette rules do not apply; they are picked to be told apart at a glance
   and to carry white on the gradient.

   **All eight are drawn identically**, which is the point of the change that
   introduced this map. Commitment and Creativity used to render as a hollow
   `+` because both start with C and a single letter cannot separate them, so
   two of the eight looked like a different kind of thing. They carry `Co` and
   `Cr` now and wear the same badge as the rest. */
export const ART: Record<string, { icon: React.ReactNode; grad: string; soft: string; ink: string }> = {
  unity:          { icon: <Users className="w-full h-full" />,         grad: 'from-teal-400 to-emerald-500',   soft: 'bg-teal-50 ring-teal-200',       ink: 'text-teal-700' },
  passion:        { icon: <Flame className="w-full h-full" />,         grad: 'from-rose-400 to-pink-500',      soft: 'bg-rose-50 ring-rose-200',       ink: 'text-rose-700' },
  learning:       { icon: <GraduationCap className="w-full h-full" />, grad: 'from-sky-400 to-blue-500',       soft: 'bg-sky-50 ring-sky-200',         ink: 'text-sky-700' },
  integrity:      { icon: <ShieldCheck className="w-full h-full" />,   grad: 'from-violet-400 to-purple-500',  soft: 'bg-violet-50 ring-violet-200',   ink: 'text-violet-700' },
  customer:       { icon: <Heart className="w-full h-full" />,         grad: 'from-amber-400 to-orange-500',   soft: 'bg-amber-50 ring-amber-200',     ink: 'text-amber-700' },
  transformation: { icon: <Rocket className="w-full h-full" />,        grad: 'from-fuchsia-400 to-rose-500',   soft: 'bg-fuchsia-50 ring-fuchsia-200', ink: 'text-fuchsia-700' },
  commitment:     { icon: <Target className="w-full h-full" />,        grad: 'from-lime-400 to-green-500',     soft: 'bg-lime-50 ring-lime-200',       ink: 'text-lime-700' },
  creativity:     { icon: <Lightbulb className="w-full h-full" />,     grad: 'from-cyan-400 to-teal-500',      soft: 'bg-cyan-50 ring-cyan-200',       ink: 'text-cyan-700' },
};

const FALLBACK = { icon: null, grad: 'from-amber-400 to-orange-500', soft: 'bg-amber-50 ring-amber-200', ink: 'text-amber-700' };
export const artFor = (key: string) => ART[key] ?? FALLBACK;

const BADGE = {
  sm: { box: 'w-7 h-7', one: 'text-[12px]', two: 'text-[10px]' },
  md: { box: 'w-11 h-11', one: 'text-[17px]', two: 'text-[14px]' },
  lg: { box: 'w-14 h-14', one: 'text-[22px]', two: 'text-[18px]' },
  xl: { box: 'w-20 h-20', one: 'text-[32px]', two: 'text-[26px]' },
} as const;

/* The letter mark. Two-letter marks step down a size so `Cr` occupies the
   same visual weight as `U` rather than crowding its own badge. */
export function Badge({ v, size = 'md' }: { v: Value; size?: keyof typeof BADGE }) {
  const s = BADGE[size];
  return (
    <span className={`${s.box} ${v.letter.length > 1 ? s.two : s.one} flex-shrink-0 rounded-xl
                      bg-gradient-to-br ${artFor(v.key).grad} text-white shadow-sm
                      flex items-center justify-center font-black select-none`}>
      {v.letter}
    </span>
  );
}

/* The same value as a picture rather than a letter - what the big cards and
   the popups lead with. */
export function ValueIcon({ v, size = 'md' }: { v: Value; size?: 'md' | 'lg' | 'xl' }) {
  const box = size === 'xl' ? 'w-16 h-16 p-4' : size === 'lg' ? 'w-12 h-12 p-3' : 'w-10 h-10 p-2.5';
  return (
    <span className={`${box} flex-shrink-0 rounded-2xl bg-gradient-to-br ${artFor(v.key).grad}
                      text-white shadow-lg flex items-center justify-center`}>
      {artFor(v.key).icon}
    </span>
  );
}

/* ── Modal ─────────────────────────────────────────────────────────────── */

/* Escape closes, the page behind stops scrolling, the backdrop is clickable,
   and focus moves into the panel and returns to where it was. The scroll lock
   restores the previous `overflow` rather than clearing it, so a dialog opened
   over another one does not unlock the page as it closes - the same rule
   Manpower Planning's `useLayer` keeps, for the same reason. */
export function Modal({ open, onClose, title, subtitle, children, footer, wide, art }: {
  open: boolean; onClose: () => void; title: string; subtitle?: string;
  children: React.ReactNode; footer?: React.ReactNode; wide?: boolean; art?: React.ReactNode;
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
        className={`relative w-full ${wide ? 'max-w-6xl' : 'max-w-3xl'} max-h-[92vh] flex flex-col
                    rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200 animate-pop outline-none`}>
        <div className="px-6 py-5 border-b border-slate-100 flex items-start gap-3">
          {art}
          <div className="min-w-0 flex-1">
            <h2 className="text-[19px] font-black text-slate-900 leading-tight">{title}</h2>
            {subtitle && <p className="mt-1 text-[13px] text-slate-500">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} title="Close"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/60 rounded-b-2xl">{footer}</div>}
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

/* ── The page's weather ────────────────────────────────────────────────── */

/* Four blurred colour fields drifting behind the content, over a faint dot
   grid. It is **light ground still** — the washes sit at 20-30% opacity on
   white, so the page stays part of the intranet rather than becoming a dark
   slab in the middle of it, which is the mistake Plant Manpower had to undo.

   `fixed` rather than absolute: the shell's content area is the scroller, so
   an absolutely-positioned layer would scroll away and leave the lower half
   of a long page bare. Pointer events are off, and the whole thing is inert
   under prefers-reduced-motion because that block blankets `animation`. */
export function Backdrop() {
  return (
    <div aria-hidden className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
      <div className="absolute inset-0 bg-gradient-to-br from-amber-50/80 via-white to-violet-50/60" />
      <div className="absolute inset-0 dotfield opacity-50" />
      <span className="absolute -left-24 -top-20 w-[30rem] h-[30rem] rounded-full blur-3xl opacity-30
                       bg-gradient-to-br from-amber-300 to-orange-400 animate-aurora" />
      <span className="absolute -right-28 top-10 w-[26rem] h-[26rem] rounded-full blur-3xl opacity-25
                       bg-gradient-to-br from-violet-300 to-fuchsia-400 animate-aurora-slow" />
      <span className="absolute left-1/3 bottom-0 w-[28rem] h-[28rem] rounded-full blur-3xl opacity-25
                       bg-gradient-to-br from-teal-300 to-cyan-400 animate-aurora"
        style={{ animationDelay: '-7s' }} />
      <span className="absolute right-1/4 -bottom-24 w-[22rem] h-[22rem] rounded-full blur-3xl opacity-20
                       bg-gradient-to-br from-rose-300 to-pink-400 animate-aurora-slow"
        style={{ animationDelay: '-13s' }} />
    </div>
  );
}

/* ── The values ribbon ─────────────────────────────────────────────────── */

/* The eight values travelling slowly across the hero. The list is rendered
   twice and the track moves exactly -50%, which is what makes the loop
   seamless; hovering stops it, because a moving list you cannot read is an
   irritation rather than an ornament. */
export function Ribbon({ values }: { values: Value[] }) {
  if (!values.length) return null;
  const run = [...values, ...values];
  return (
    <div className="marquee-pause relative overflow-hidden rounded-xl bg-white/50 ring-1 ring-white/70 py-2">
      <div className="marquee-track animate-marquee gap-2 px-2">
        {run.map((v, i) => (
          <span key={`${v.key}-${i}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/80 ring-1 ring-slate-200/80 px-2.5 py-1
                       text-[11.5px] font-black text-slate-700 whitespace-nowrap">
            <span className={`w-3.5 h-3.5 ${artFor(v.key).ink}`}>{artFor(v.key).icon}</span>
            {v.name}
          </span>
        ))}
      </div>
      <span aria-hidden className="absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-amber-50 to-transparent" />
      <span aria-hidden className="absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-orange-50 to-transparent" />
    </div>
  );
}

/* ── Progress ring ─────────────────────────────────────────────────────── */

/* How many of the required colleagues are chosen. An SVG ring rather than a
   bar because it sits beside the hero's title, where a bar would read as a
   loading indicator. The number is printed inside it — the arc alone encodes
   the same fact in a form nobody reads off precisely. */
export function Ring({ done, need, max }: { done: number; need: number; max: number }) {
  const R = 30, C = 2 * Math.PI * R;
  const share = Math.min(1, done / Math.max(1, max));
  const enough = done >= need;
  return (
    <span className="relative w-[76px] h-[76px] flex-shrink-0 flex items-center justify-center">
      <svg viewBox="0 0 76 76" className="absolute inset-0 -rotate-90">
        <circle cx="38" cy="38" r={R} fill="none" stroke="#fef3c7" strokeWidth="7" />
        <circle cx="38" cy="38" r={R} fill="none" strokeWidth="7" strokeLinecap="round"
          stroke={enough ? '#0d9488' : '#f59e0b'}
          strokeDasharray={C} strokeDashoffset={C * (1 - share)}
          style={{ transition: 'stroke-dashoffset 0.6s cubic-bezier(0.22,1,0.36,1)' }} />
      </svg>
      <span className="relative text-center leading-none">
        <span className="block text-[19px] font-black text-slate-900 tabular-nums">{done}</span>
        <span className="block text-[9.5px] font-black uppercase tracking-wide text-slate-400">of {max}</span>
      </span>
    </span>
  );
}

/* ── The two steps ────────────────────────────────────────────────────────
   UPLIFT Stars is two activities, not one form: nominate colleagues, then
   decide whether to take a resolution. They have separate sends and
   separate winners, so the page has to make the separation visible before
   somebody reaches the second one and reads it as a leftover field.

   `Stepper` is that: two rungs with a rail between them that fills as they
   are finished. The rail is `animate-grow-x`, the live rung carries
   `animate-glow` and the finished one a tick -- all three already in
   `index.css`, where `prefers-reduced-motion` switches every one of them
   off. Nothing here defines a keyframe of its own, which is the rule for
   this whole feature.

   `state` per rung: 'done' | 'live' | 'waiting'. A waiting rung is drawn
   plainly and is not pressable -- step 2 genuinely cannot be reached until
   step 1 is sent, and a button that refuses is worse than no button. */
export type StepState = 'done' | 'live' | 'waiting';

export function Stepper({ steps, onGo }: {
  steps: { key: string; label: string; hint: string; state: StepState }[];
  onGo?: (key: string) => void;
}) {
  return (
    <ol className="relative flex flex-wrap items-stretch gap-2 sm:gap-0">
      {steps.map((s, i) => {
        const live = s.state === 'live';
        const done = s.state === 'done';
        const go = onGo && s.state !== 'waiting' ? () => onGo(s.key) : undefined;
        return (
          <li key={s.key} className="flex items-center min-w-0">
            {i > 0 && (
              <span aria-hidden className="hidden sm:block relative mx-2 h-[3px] w-10 rounded-full bg-amber-200/70 overflow-hidden">
                {(done || live) && (
                  <span className="block h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 animate-grow-x" />
                )}
              </span>
            )}
            <button type="button" onClick={go} disabled={!go}
              aria-current={live ? 'step' : undefined}
              className={`group flex items-center gap-2.5 rounded-2xl px-3 py-2 text-left transition-all
                          ${go ? 'hover:bg-white/80 cursor-pointer' : 'cursor-default'}
                          ${live ? 'bg-white/80 ring-1 ring-amber-300 shadow-sm' : ''}`}>
              <span className={`relative w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0
                                text-[12.5px] font-black transition-all
                                ${done ? 'bg-gradient-to-br from-teal-400 to-emerald-500 text-white shadow-md shadow-emerald-500/25'
                                  : live ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-md shadow-orange-500/30 animate-glow'
                                    : 'bg-white ring-1 ring-slate-200 text-slate-400'}`}>
                {done ? <Check className="w-4 h-4" /> : i + 1}
              </span>
              <span className="min-w-0">
                <span className={`block text-[12.5px] font-black leading-tight truncate
                                  ${s.state === 'waiting' ? 'text-slate-400' : 'text-amber-900'}`}>
                  {s.label}
                </span>
                <span className={`block text-[11px] leading-tight truncate
                                  ${s.state === 'waiting' ? 'text-slate-400' : 'text-amber-800/70'}`}>
                  {s.hint}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
