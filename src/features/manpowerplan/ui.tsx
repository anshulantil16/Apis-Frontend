/* The pieces every Manpower Planning screen is built from.
 *
 * One place for them so a tile on Overview and a tile on Workforce cannot
 * drift apart, and so the chart colours are declared once. Those four hues are
 * the ones already validated for the attendance dashboards and the Plant
 * Manpower screens — teal, amber, rose, violet, in that fixed order. **Do not
 * re-pick them by eye and do not cycle a fifth**: the worst adjacent pair under
 * colour-vision deficiency is ΔE 16.6, and amber is the one hue under 3:1
 * contrast on white, which is why every bar drawn in it carries its number as
 * a visible label.
 *
 * Everything here is light-ground on purpose. The page sits inside the shell's
 * light content area, and a dark slab in the middle of it reads as a different
 * product — the Plant Manpower dashboard was built that way once and had to be
 * redone. */
import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  AlertTriangle, Check, ChevronDown, Info, Search, SlidersHorizontal, X,
} from 'lucide-react';

export const HUE = {
  teal: '#0d9488',
  amber: '#f59e0b',
  rose: '#e11d48',
  violet: '#7c3aed',
  slate: '#64748b',
} as const;

/* Local date as yyyy-mm-dd. Never toISOString(): in IST that returns
   yesterday for anything before 05:30. */
export function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function dmy(value: string) {
  if (!value) return '';
  const [y, m, d] = value.split('-');
  return `${d}-${m}-${y}`;
}

/* "3 d 4 h" rather than "76.4". Hours past a couple of days are a number
   nobody reads as a duration. */
export function since(hours: number | null | undefined) {
  if (hours == null) return '';
  if (hours < 1) return `${Math.round(hours * 60)} min`;
  if (hours < 48) return `${Math.round(hours)} h`;
  const days = Math.floor(hours / 24);
  const rest = Math.round(hours - days * 24);
  return rest ? `${days} d ${rest} h` : `${days} d`;
}

/* The look that goes with each of the four validated hues (plus slate), for
 * the decorative parts of a tile or card: the icon bubble, its glow, the tint
 * when a toggle is on. These are not data encodings — every figure beside
 * them is printed — so they may be gradients. Callers still pass the old
 * `border-l-<hue>-<step>` class; the hue name is read out of it so no screen
 * had to change to get the new face. */
const LOOK = {
  teal: { bubble: 'from-teal-400 to-teal-600', shadow: 'shadow-teal-500/30', soft: 'bg-teal-50/70', ring: 'ring-teal-400', text: 'text-teal-700', wash: 'from-teal-50' },
  amber: { bubble: 'from-amber-300 to-amber-500', shadow: 'shadow-amber-500/30', soft: 'bg-amber-50/70', ring: 'ring-amber-400', text: 'text-amber-700', wash: 'from-amber-50' },
  rose: { bubble: 'from-rose-400 to-rose-600', shadow: 'shadow-rose-500/30', soft: 'bg-rose-50/70', ring: 'ring-rose-400', text: 'text-rose-700', wash: 'from-rose-50' },
  violet: { bubble: 'from-violet-400 to-violet-600', shadow: 'shadow-violet-500/30', soft: 'bg-violet-50/70', ring: 'ring-violet-400', text: 'text-violet-700', wash: 'from-violet-50' },
  slate: { bubble: 'from-slate-400 to-slate-600', shadow: 'shadow-slate-500/25', soft: 'bg-slate-50', ring: 'ring-slate-400', text: 'text-slate-700', wash: 'from-slate-50' },
} as const;
export type LookName = keyof typeof LOOK;

export function lookOf(tone: string | undefined) {
  const m = (tone ?? '').match(/teal|amber|rose|violet|slate/);
  return LOOK[(m?.[0] as LookName) ?? 'slate'];
}

function lookFromHex(hex: string | undefined) {
  const name = (Object.keys(HUE) as (keyof typeof HUE)[]).find((k) => HUE[k] === hex);
  return LOOK[(name ?? 'teal') as LookName];
}

/* A figure that counts up to itself when it first appears, so a screen
 * opening reads as something arriving rather than a wall of digits. Strings
 * ("3 d", "—") and reduced-motion readers get the value straight away, and
 * the final frame is always the exact number the server sent. */
export function CountUp({ value, ms = 900 }: { value: string | number; ms?: number }) {
  const target = typeof value === 'number' && Number.isFinite(value) ? value : null;
  const [shown, setShown] = useState<number | null>(target === null ? null : 0);
  useEffect(() => {
    if (target === null) { setShown(null); return; }
    const still = typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (still || target === 0) { setShown(target); return; }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(p >= 1 ? target : Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return <>{target === null ? value : shown}</>;
}

export function IconBubble({ icon: Icon, tone, size = 'md' }: {
  icon: React.ComponentType<{ className?: string }>; tone?: string; size?: 'sm' | 'md' | 'lg';
}) {
  const look = lookOf(tone);
  const box = size === 'lg' ? 'w-11 h-11 rounded-2xl' : size === 'sm' ? 'w-7 h-7 rounded-lg' : 'w-9 h-9 rounded-xl';
  const ico = size === 'lg' ? 'w-5.5 h-5.5' : size === 'sm' ? 'w-3.5 h-3.5' : 'w-4.5 h-4.5';
  return (
    <span className={`${box} shrink-0 inline-flex items-center justify-center bg-gradient-to-br
      ${look.bubble} text-white shadow-lg ${look.shadow} ring-1 ring-white/40`} aria-hidden>
      <Icon className={ico} />
    </span>
  );
}

export function Tile({ icon: Icon, label, value, hint, tone, onClick, active }: {
  icon: React.ComponentType<{ className?: string }>;
  label: string; value: string | number; hint?: string; tone: string;
  onClick?: () => void; active?: boolean;
}) {
  const Box = onClick ? 'button' : 'div';
  const look = lookOf(tone);
  return (
    <Box
      {...(onClick ? { type: 'button' as const, onClick, 'aria-pressed': !!active } : {})}
      className={`group relative overflow-hidden flex-1 min-w-[170px] text-left rounded-2xl
        px-4 py-3.5 bg-gradient-to-br ${look.wash} via-white to-white
        ${active ? `ring-2 ${look.ring} shadow-md` : 'ring-1 ring-slate-200 shadow-sm'}
        ${onClick ? 'hover-lift cursor-pointer' : ''} animate-pop`}
    >
      {/* the same icon, large and faint, in the corner: decoration only */}
      <Icon className={`absolute -right-3 -bottom-3 w-20 h-20 opacity-[0.07] ${look.text}
        transition-transform duration-500 group-hover:scale-110 group-hover:-rotate-6`} />
      <div className="relative flex items-center gap-2.5">
        <IconBubble icon={Icon} tone={tone} />
        <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 leading-tight">
          {label}
        </span>
        {active && (
          <span className={`ml-auto rounded-full p-0.5 bg-white ring-1 ${look.ring} ${look.text}`}>
            <Check className="w-3 h-3" />
          </span>
        )}
      </div>
      <p className="relative mt-2 text-[28px] leading-none font-black text-slate-900 tabular-nums">
        <CountUp value={value} />
      </p>
      {hint && <p className="relative text-[11px] text-slate-500 mt-1">{hint}</p>}
    </Box>
  );
}

export function Banner({ kind, children }: { kind: 'warn' | 'error' | 'ok' | 'info'; children: ReactNode }) {
  const tone = kind === 'error' ? 'bg-rose-50 ring-rose-200 text-rose-800'
    : kind === 'ok' ? 'bg-emerald-50 ring-emerald-200 text-emerald-800'
      : kind === 'info' ? 'bg-slate-50 ring-slate-200 text-slate-700'
        : 'bg-amber-50 ring-amber-200 text-amber-900';
  const Icon = kind === 'info' ? Info : kind === 'ok' ? Check : AlertTriangle;
  const bubble = kind === 'error' ? 'bg-rose-500' : kind === 'ok' ? 'bg-emerald-500'
    : kind === 'info' ? 'bg-sky-500' : 'bg-amber-500';
  return (
    <div className={`rounded-2xl ring-1 px-4 py-3 text-[12.5px] font-semibold shadow-sm
      animate-slide-down ${tone}`}>
      <div className="flex gap-3">
        <span className={`shrink-0 w-7 h-7 rounded-full ${bubble} text-white inline-flex
          items-center justify-center shadow-md`} aria-hidden>
          <Icon className="w-3.5 h-3.5" />
        </span>
        <div className="min-w-0 pt-1">{children}</div>
      </div>
    </div>
  );
}

export function Chip({ children, tone = 'bg-slate-100 text-slate-600 ring-slate-200' }: {
  children: ReactNode; tone?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px]
      font-bold uppercase tracking-wide ring-1 ${tone}`}>
      {children}
    </span>
  );
}

export function Card({ title, subtitle, right, children, icon, tone }: {
  title: string; subtitle?: string; right?: ReactNode; children: ReactNode;
  /* Optional: a picture for the heading, so a screen of cards can be scanned
     by shape before anything is read. */
  icon?: React.ComponentType<{ className?: string }>;
  tone?: string;
}) {
  return (
    <section className="bg-white rounded-2xl ring-1 ring-slate-200 shadow-sm
      hover:shadow-md transition-shadow duration-300 animate-rise">
      <header className="flex items-start gap-3 px-4 py-3 border-b border-slate-100
        bg-gradient-to-r from-slate-50/80 to-white rounded-t-2xl">
        {icon ? <IconBubble icon={icon} tone={tone} size="sm" /> : (
          <span className="mt-[3px] w-1.5 h-4 rounded-full bg-gradient-to-b from-amber-400
            to-teal-500 shrink-0" aria-hidden />
        )}
        <div className="min-w-0 flex-1">
          <h3 className="text-[13.5px] font-black text-slate-800">{title}</h3>
          {subtitle && <p className="text-[11px] text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {right}
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}

/* A ring showing one share. Used for "how full is this department" — a figure
   that is a proportion of a known whole, which a bar on its own cannot say. */
export function Gauge({ value, label, hue = HUE.teal, size = 120 }: {
  value: number | null; label: string; hue?: string; size?: number;
}) {
  /* The ring caps at 100%, the printed number does not: a department at 112%
     shows a full ring and says 112%. */
  const pct = Math.max(0, Math.min(100, value ?? 0));
  const stroke = Math.round(size / 9);
  const r = (size - stroke - 4) / 2;
  const c = 2 * Math.PI * r;
  const [drawn, setDrawn] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setDrawn(pct), 60);
    return () => clearTimeout(t);
  }, [pct]);
  const gid = useId().replace(/:/g, '');
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img"
          aria-label={`${label}: ${value == null ? 'not known' : `${value}%`}`}>
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={hue} stopOpacity="0.55" />
              <stop offset="100%" stopColor={hue} />
            </linearGradient>
          </defs>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#f1f5f9"
            strokeWidth={stroke} />
          {value != null && drawn > 0 && (
            <circle
              cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`url(#${gid})`}
              strokeWidth={stroke} strokeLinecap="round"
              strokeDasharray={`${(drawn / 100) * c} ${c}`}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
              style={{ transition: 'stroke-dasharray 1.1s cubic-bezier(0.22, 1, 0.36, 1)' }}
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-black text-slate-900 tabular-nums leading-none"
            style={{ fontSize: Math.round(size / 4.6) }}>
            {value == null ? '—' : <><CountUp value={value} />%</>}
          </span>
        </div>
      </div>
      <span className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">{label}</span>
    </div>
  );
}

/* One labelled horizontal bar. The number is always printed beside it, which
   is what makes amber legal as a fill. */
export function BarRow({ label, value, max, hue = HUE.teal, suffix = '', note }: {
  label: string; value: number; max: number; hue?: string; suffix?: string; note?: string;
}) {
  const width = max > 0 ? Math.max(2, Math.round((Math.abs(value) / max) * 100)) : 0;
  return (
    <div className="group grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 items-center py-[3px]">
      <div className="min-w-0">
        <div className="flex items-baseline gap-2">
          <span className="truncate text-[12px] font-semibold text-slate-700">{label}</span>
          {note && <span className="text-[10.5px] text-slate-400 shrink-0">{note}</span>}
        </div>
        <div className="mt-1 h-[9px] rounded-full bg-slate-100 overflow-hidden shadow-inner">
          <div className="h-full rounded-full transition-[width] duration-500 animate-grow-x"
            style={{ width: `${width}%`, background: `linear-gradient(90deg, ${hue}b3, ${hue})` }} />
        </div>
      </div>
      <span className="text-[12.5px] font-black tabular-nums text-slate-900">
        {value}{suffix}
      </span>
    </div>
  );
}

/* Sanctioned against who is actually there, as one bar per department.
   Two series on one scale, both counts of people, so they share an axis
   honestly — and never a second axis. */
export function PlanBar({ sanctioned, extra, actual, max }: {
  sanctioned: number; extra: number; actual: number; max: number;
}) {
  const w = (n: number) => (max > 0 ? `${Math.max(0, Math.round((n / max) * 100))}%` : '0%');
  return (
    <div className="space-y-[3px]" aria-hidden>
      <div className="h-[7px] rounded-full bg-slate-100 overflow-hidden flex">
        <div className="h-full animate-grow-x" style={{ width: w(sanctioned), background: HUE.slate }} />
        {extra > 0 && (
          <div className="h-full border-l-2 border-white"
            style={{ width: w(extra), background: HUE.violet }} />
        )}
      </div>
      <div className="h-[7px] rounded-full bg-slate-100 overflow-hidden">
        <div className="h-full rounded-full animate-grow-x"
          style={{ width: w(actual), background: HUE.teal }} />
      </div>
    </div>
  );
}

/* The arrival distribution: one column per quarter hour.
 *
 * Hover is not decoration here — the buckets are 15 minutes wide and the axis
 * can only label a few of them, so the tooltip is the only way to read one. */
export function Histogram({ data, hue = HUE.teal, mark, markLabel }: {
  data: { time: string; people: number }[]; hue?: string;
  mark?: string; markLabel?: string;
}) {
  if (!data.length) return <p className="text-[12px] text-slate-500">Nobody has swiped in yet.</p>;
  const max = Math.max(...data.map((d) => d.people));
  const every = Math.max(1, Math.ceil(data.length / 8));
  return (
    <div>
      <div className="flex items-end gap-[3px] h-28">
        {data.map((d, i) => (
          <div key={d.time} className="group relative flex-1 min-w-[5px] h-full flex items-end">
            <div
              className="w-full rounded-t-[3px] transition-opacity group-hover:opacity-80"
              style={{
                height: `${Math.max(3, (d.people / max) * 100)}%`,
                background: d.time === mark ? HUE.rose : hue,
              }}
            />
            <div className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1
              hidden group-hover:block whitespace-nowrap rounded-md bg-slate-900 px-2 py-1
              text-[10.5px] font-semibold text-white shadow-lg z-10">
              {d.time} · {d.people} {d.people === 1 ? 'person' : 'people'}
              {d.time === mark && markLabel ? ` · ${markLabel}` : ''}
            </div>
            {i % every === 0 && (
              <span className="absolute top-full mt-1 left-0 text-[9.5px] text-slate-400 tabular-nums">
                {d.time}
              </span>
            )}
          </div>
        ))}
      </div>
      <div className="h-4" />
    </div>
  );
}

/* Requests raised per month, as an area with its endpoint emphasised.
   One series, so no legend — the card's title names it. */
export function Trend({ data }: { data: { month: string; raised: number }[] }) {
  if (data.length < 2) {
    return <p className="text-[12px] text-slate-500">Not enough months yet to draw a trend.</p>;
  }
  const w = 320; const h = 76; const pad = 4;
  const max = Math.max(...data.map((d) => d.raised), 1);
  const x = (i: number) => pad + (i * (w - pad * 2)) / (data.length - 1);
  const y = (v: number) => h - pad - (v / max) * (h - pad * 2);
  const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i)},${y(d.raised)}`).join(' ');
  const last = data[data.length - 1];
  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[76px]" role="img"
        aria-label="Requests raised per month">
        <path d={`${line} L${x(data.length - 1)},${h - pad} L${x(0)},${h - pad} Z`}
          fill={HUE.teal} opacity="0.1" />
        <path d={line} fill="none" stroke={HUE.teal} strokeWidth="2"
          strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(data.length - 1)} cy={y(last.raised)} r="3.5" fill={HUE.teal} />
      </svg>
      <div className="flex justify-between text-[10px] text-slate-400 tabular-nums">
        <span>{data[0].month}</span>
        <span className="font-bold text-slate-600">{last.month} · {last.raised}</span>
      </div>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 px-4 py-8
      text-center animate-fade">
      <span className="mx-auto mb-2 w-11 h-11 rounded-2xl bg-white ring-1 ring-slate-200 shadow-sm
        inline-flex items-center justify-center text-slate-400 animate-float" aria-hidden>
        <Search className="w-5 h-5" />
      </span>
      <p className="text-[12.5px] font-semibold text-slate-500">{children}</p>
    </div>
  );
}

/* The headline band at the top of a screen: one figure that is the answer,
 * with the figures that qualify it beside it.
 *
 * It exists because the Overview opened on a table of twenty departments and
 * the first question anybody asks — "are we under our number or over it" —
 * took a minute of reading to answer. The ground stays light: a dark slab in
 * the middle of the shell's content area reads as a different product, which
 * the Plant Manpower dashboard had to be rebuilt once to learn. */
export function Hero({ figure, unit, label, note, tone = HUE.teal, stats, right, mood, children }: {
  figure: string | number; unit?: string; label: string; note?: string; tone?: string;
  stats?: { label: string; value: string | number; hint?: string;
    icon?: React.ComponentType<{ className?: string }>; tone?: string }[];
  right?: ReactNode;
  /* One line in plain words saying what the figure means — "you can still
     hire 13 people" — for somebody who does not read dashboards. */
  mood?: { icon: React.ComponentType<{ className?: string }>; text: string };
  /* Anything drawn under the figure, such as the PeopleMeter. */
  children?: ReactNode;
}) {
  const look = lookFromHex(tone);
  return (
    <section className="relative overflow-hidden rounded-3xl ring-1 ring-slate-200 bg-white
      shadow-[0_18px_50px_-24px_rgba(15,23,42,0.35)] animate-pop">
      {/* Soft colour drifting in two corners and a faint dot field: light
          ground still, but alive. Decorative, so hidden from readers. */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -top-28 left-1/3 w-72 h-72 rounded-full blur-3xl opacity-[0.18]
          animate-aurora" style={{ background: tone }} />
        <div className="absolute -bottom-28 right-10 w-80 h-80 rounded-full blur-3xl opacity-25
          bg-amber-300 animate-aurora-slow" />
        <div className="absolute inset-0 dotfield opacity-60" />
      </div>
      <div className="absolute inset-x-0 top-0 h-1" style={{
        background: `linear-gradient(90deg, ${tone}, #f59e0b)` }} />
      <div className="relative px-5 sm:px-6 pt-6 pb-5">
        <div className="flex flex-wrap items-start gap-x-8 gap-y-5">
          <div className="min-w-0 flex-1 basis-[340px]">
            <p className={`inline-flex items-center gap-1.5 rounded-full bg-white/80 ring-1
              ring-slate-200 px-2.5 py-1 text-[10.5px] font-black uppercase tracking-[0.1em]
              ${look.text} shadow-sm`}>
              <span className="relative flex w-2 h-2">
                <span className="absolute inset-0 rounded-full animate-ping opacity-60"
                  style={{ background: tone }} />
                <span className="relative w-2 h-2 rounded-full" style={{ background: tone }} />
              </span>
              {label}
            </p>
            <p className="mt-3 flex items-baseline gap-2 flex-wrap">
              <span className="text-[60px] leading-none font-black tracking-tight tabular-nums
                bg-clip-text text-transparent"
                style={{ backgroundImage: `linear-gradient(135deg, #0f172a 30%, ${tone})` }}>
                <CountUp value={figure} ms={1200} />
              </span>
              {unit && <span className="text-[15px] font-bold text-slate-400">{unit}</span>}
            </p>
            {mood && (
              <p className={`mt-3 inline-flex items-center gap-2 rounded-xl px-3 py-2
                text-[13.5px] font-black ${look.soft} ${look.text} ring-1 ring-white shadow-sm`}>
                <mood.icon className="w-4.5 h-4.5" />{mood.text}
              </p>
            )}
            {note && <p className="mt-2.5 text-[11.5px] text-slate-500 max-w-[58ch]">{note}</p>}
            {children && <div className="mt-4">{children}</div>}
          </div>
          {stats && stats.length > 0 && (
            <dl className="grid grid-cols-2 gap-2.5 w-full sm:w-auto sm:min-w-[360px] stagger">
              {stats.map((s) => {
                const Icon = s.icon;
                const sl = lookOf(s.tone);
                return (
                  <div key={s.label} className="rounded-2xl bg-white/85 backdrop-blur-sm ring-1
                    ring-slate-200 px-3.5 py-3 shadow-sm hover-lift">
                    <dt className="flex items-center gap-2 text-[10.5px] font-bold uppercase
                      tracking-wide text-slate-500">
                      {Icon && (
                        <span className={`w-6 h-6 rounded-lg inline-flex items-center
                          justify-center bg-gradient-to-br ${sl.bubble} text-white shadow ${sl.shadow}`}>
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                      )}
                      {s.label}
                    </dt>
                    <dd className="mt-1.5 text-[24px] font-black text-slate-900 tabular-nums leading-none">
                      <CountUp value={s.value} />
                    </dd>
                    {s.hint && <dd className="mt-1 text-[10.5px] text-slate-400">{s.hint}</dd>}
                  </div>
                );
              })}
            </dl>
          )}
          {right}
        </div>
      </div>
    </section>
  );
}

/* People as people: a row of little figures, filled for who is here and
 * outlined for the places still open, so "312 of 367" is something you see
 * before you read it.
 *
 * **Each figure stands for a fixed number of people and the legend says
 * which**, because forty figures cannot be 367 people one to one. Rounding is
 * to the nearest figure and the exact counts are printed beside the row, so
 * the picture never carries a number on its own. Over the allowed figure the
 * extra figures are drawn in rose, past the end of the row, not squeezed in. */
export function PeopleMeter({ here, allowed, slots = 40, hue = HUE.teal }: {
  here: number; allowed: number; slots?: number; hue?: string;
}) {
  if (allowed <= 0 && here <= 0) return null;
  const base = Math.max(allowed, 1);
  const per = Math.max(1, Math.ceil(base / slots));
  const total = Math.max(1, Math.round(base / per));
  const filled = Math.min(total, Math.round(here / per));
  const over = here > allowed ? Math.max(1, Math.round((here - allowed) / per)) : 0;
  const open = Math.max(0, allowed - here);
  return (
    <div>
      <div className="flex flex-wrap gap-[3px] max-w-[560px]" role="img"
        aria-label={`${here} here of ${allowed} allowed`}>
        {Array.from({ length: total + over }, (_, i) => {
          const isOver = i >= total;
          const on = isOver || i < filled;
          return (
            <PersonGlyph key={i} delay={i * 18}
              colour={isOver ? HUE.rose : on ? hue : undefined} />
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <PersonGlyph colour={hue} still />{here} here
        </span>
        {open > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <PersonGlyph still />{open} places still open
          </span>
        )}
        {here > allowed && (
          <span className="inline-flex items-center gap-1.5 text-rose-700 font-bold">
            <PersonGlyph colour={HUE.rose} still />{here - allowed} over the number
          </span>
        )}
        <span className="text-slate-400">each figure ≈ {per} {per === 1 ? 'person' : 'people'}</span>
      </div>
    </div>
  );
}

function PersonGlyph({ colour, delay = 0, still }: { colour?: string; delay?: number; still?: boolean }) {
  return (
    <svg viewBox="0 0 12 16" className="w-[11px] h-[15px] shrink-0" aria-hidden
      style={still ? undefined : { animation: `pop 0.45s cubic-bezier(0.22,1,0.36,1) ${delay}ms both` }}>
      <circle cx="6" cy="3.4" r="2.9" fill={colour ?? 'none'}
        stroke={colour ?? '#cbd5e1'} strokeWidth="1.1" />
      <path d="M1 15.2c0-3.4 2.2-6.2 5-6.2s5 2.8 5 6.2z" fill={colour ?? 'none'}
        stroke={colour ?? '#cbd5e1'} strokeWidth="1.1" strokeLinejoin="round" />
    </svg>
  );
}

/* One whole, split into parts that are each named and counted.
 *
 * **Three segments at most, and every one of them labelled.** The budget
 * splits five ways on paper and five categorical hues cannot be drawn
 * honestly: the validator fails a fifth (slate reads grey — chroma 0.041,
 * under the floor), so the five columns are grouped into the three a plant
 * actually talks in and the five-way figures stay in the table. Each segment
 * prints its own number, which is also what makes amber legal here. */
export function Stack({ parts, total }: {
  parts: { label: string; value: number; hue: string }[]; total?: number;
}) {
  const sum = total ?? parts.reduce((n, p) => n + p.value, 0);
  if (sum <= 0) return <Empty>Nothing is sanctioned here yet.</Empty>;
  return (
    <div>
      <div className="flex h-4 rounded-full overflow-hidden bg-slate-100 shadow-inner animate-grow-x">
        {parts.filter((p) => p.value > 0).map((p, i) => (
          <div key={p.label} className={i ? 'border-l-2 border-white' : ''}
            style={{ width: `${(p.value / sum) * 100}%`, background: p.hue }}
            title={`${p.label}: ${p.value}`} />
        ))}
      </div>
      <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
        {parts.map((p) => (
          <div key={p.label} className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: p.hue }} />
            <dt className="text-[11.5px] text-slate-600">{p.label}</dt>
            <dd className="text-[12px] font-black text-slate-900 tabular-nums">{p.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/* A short series as columns, with the last one emphasised and every column
 * readable on hover. Used for joiners per month, where the shape matters more
 * than any one figure — and a month with nobody is a real zero, so it is
 * drawn as a baseline tick rather than left out. */
export function Spark({ data, hue = HUE.teal, suffix = '' }: {
  data: { label: string; value: number }[]; hue?: string; suffix?: string;
}) {
  if (!data.length) return <Empty>Nothing to plot yet.</Empty>;
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div>
      <div className="flex items-end gap-[3px] h-24">
        {data.map((d, i) => {
          const last = i === data.length - 1;
          return (
            <div key={d.label} className="group relative flex-1 min-w-[6px] h-full flex items-end">
              <div className="w-full rounded-t-[3px] transition-opacity group-hover:opacity-75"
                style={{
                  height: d.value ? `${Math.max(4, (d.value / max) * 100)}%` : '2px',
                  background: d.value ? hue : '#cbd5e1',
                  opacity: last ? 1 : 0.78,
                }} />
              <div className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2
                mb-1 hidden group-hover:block whitespace-nowrap rounded-md bg-slate-900 px-2 py-1
                text-[10.5px] font-semibold text-white shadow-lg z-10">
                {d.label} · {d.value}{suffix}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-slate-400 tabular-nums">
        <span>{data[0].label}</span>
        <span className="font-bold text-slate-600">
          {data[data.length - 1].label} · {data[data.length - 1].value}{suffix}
        </span>
      </div>
    </div>
  );
}

/* ───────────────────────── Layers ─────────────────────────
 *
 * Everything below this line exists because the tool could only ever show
 * one thing at a time. A department opened an inline row that pushed the
 * table down; a person could not be opened at all. Detail now comes forward
 * over the page and leaves the list where it was, which is what lets a long
 * table stay a long table.
 *
 * Two shells, used for two different jobs, and not interchangeable:
 *   Modal  — a decision. It interrupts: raise this, approve this, confirm.
 *   Drawer — a reading. It slides in beside the list you came from, because
 *            the next thing you want is usually the row below.
 *
 * Both are real dialogs: Escape closes them, the page behind them stops
 * scrolling, the backdrop is clickable, and focus moves into the panel so a
 * keyboard lands inside it rather than back at the top of the document.
 * ────────────────────────────────────────────────────────── */

/* The behaviour shared by both. Returns the ref to hang on the panel.
 *
 * The scroll lock restores whatever `overflow` was there before rather than
 * clearing it: two layers open at once (a drawer, then a confirm over it)
 * would otherwise have the inner one unlock the page as it closes. */
function useLayer(open: boolean, onClose: () => void) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const focused = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', onKey);
      focused?.focus?.();
    };
  }, [open, onClose]);
  return panel;
}

const WIDTH = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' } as const;

export function Modal({ open, title, subtitle, onClose, children, footer, size = 'md', tone, icon: Icon }: {
  open: boolean; title: string; subtitle?: string; onClose: () => void;
  children: ReactNode; footer?: ReactNode; size?: keyof typeof WIDTH; tone?: string;
  /* A picture for the heading. Decorative; the title says it in words. */
  icon?: React.ComponentType<{ className?: string }>;
}) {
  const panel = useLayer(open, onClose);
  const titleId = useId();
  if (!open) return null;
  const hue = tone ?? HUE.teal;
  const look = lookFromHex(hue);
  return (
    <div className="fixed inset-0 z-[120] flex items-start sm:items-center justify-center
      px-3 py-6 sm:p-6 bg-slate-900/45 backdrop-blur-[3px] animate-fade overflow-y-auto"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId}
        className={`animate-pop relative w-full ${WIDTH[size]} rounded-3xl bg-white
          shadow-[0_40px_100px_-24px_rgba(15,23,42,0.55)] ring-1 ring-slate-900/10
          outline-none my-auto overflow-hidden`}>
        <header className="relative overflow-hidden px-5 sm:px-6 pt-5 pb-4 border-b border-slate-100">
          {/* colour drifting behind the heading, decoration only */}
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <div className="absolute -top-16 -left-10 w-56 h-56 rounded-full blur-3xl opacity-25
              animate-aurora" style={{ background: hue }} />
            <div className="absolute -top-20 right-0 w-52 h-52 rounded-full blur-3xl opacity-20
              bg-amber-300 animate-aurora-slow" />
            <div className="absolute inset-0 dotfield opacity-40" />
          </div>
          <div className="absolute inset-x-0 top-0 h-1"
            style={{ background: `linear-gradient(90deg, ${hue}, #f59e0b)` }} />
          <div className="relative flex items-start gap-3.5">
            {Icon && (
              <span className={`w-11 h-11 shrink-0 rounded-2xl inline-flex items-center
                justify-center bg-gradient-to-br ${look.bubble} text-white shadow-lg ${look.shadow}
                ring-1 ring-white/50 animate-pop`} aria-hidden>
                <Icon className="w-5 h-5" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-[17px] font-black tracking-tight text-slate-900">
                {title}
              </h2>
              {subtitle && <p className="mt-0.5 text-[12px] text-slate-600">{subtitle}</p>}
            </div>
            <button type="button" onClick={onClose} aria-label="Close"
              className="shrink-0 -mt-1 -mr-1 w-8 h-8 rounded-full inline-flex items-center
                justify-center bg-white/80 ring-1 ring-slate-200 text-slate-500 shadow-sm
                hover:text-slate-900 hover:rotate-90 transition-all duration-300">
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>
        <div className="px-5 sm:px-6 py-5 max-h-[66vh] overflow-y-auto">{children}</div>
        {footer && (
          <footer className="flex flex-wrap items-center gap-2 px-5 sm:px-6 py-4 border-t
            border-slate-100 bg-gradient-to-r from-slate-50 to-white">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}

/* ───────────────────────── Form parts ─────────────────────────
 *
 * One look for every field in every popup, so the raise form, the budget
 * correction and the confirms read as one product. Bigger targets than the
 * old 1.5-padding boxes: these are filled in by people on the plant floor,
 * often on a phone.
 * ────────────────────────────────────────────────────────── */

export const FIELD = 'w-full rounded-xl bg-white ring-1 ring-slate-200 px-3 py-2.5 text-[13px] '
  + 'font-semibold text-slate-800 shadow-sm outline-none transition-shadow '
  + 'placeholder:font-medium placeholder:text-slate-400 hover:ring-slate-300 '
  + 'focus:ring-2 focus:ring-teal-500 focus:shadow-[0_0_0_4px_rgba(13,148,136,0.12)]';

export function Field({ label, icon: Icon, hint, children }: {
  label: string; icon?: React.ComponentType<{ className?: string }>;
  hint?: ReactNode; children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="flex items-center gap-1.5 text-[10.5px] font-black uppercase tracking-wide
        text-slate-500">
        {Icon && <Icon className="w-3.5 h-3.5 text-teal-600" />}{label}
      </span>
      <span className="block mt-1">{children}</span>
      {hint && <span className="block mt-1 text-[10.5px] font-semibold text-slate-400">{hint}</span>}
    </label>
  );
}

/* A numbered group of fields — "1 · Where", "2 · Who" — so a long form reads
   as four small questions. */
export function FormStep({ n, title, done, children }: {
  n: number; title: string; done?: boolean; children: ReactNode;
}) {
  return (
    <section className="rounded-2xl ring-1 ring-slate-200 bg-gradient-to-br from-white to-slate-50/60
      p-4 animate-rise">
      <p className="flex items-center gap-2 text-[12.5px] font-black text-slate-800 mb-3">
        <span className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-[11px]
          font-black transition-colors duration-300
          ${done ? 'bg-teal-600 text-white' : 'bg-slate-200 text-slate-600'}`}>
          {done ? <Check className="w-3.5 h-3.5" /> : n}
        </span>
        {title}
      </p>
      {children}
    </section>
  );
}

/* A short list of choices as pills rather than a dropdown: every option is
   visible and one press picks it. For lists of a handful only. */
export function ChoicePills<T extends string>({ value, onChange, options, label, tone = 'teal' }: {
  value: T; onChange: (v: T) => void; label: string;
  options: { value: T; label: string; icon?: React.ComponentType<{ className?: string }>;
    tone?: LookName }[];
  tone?: LookName;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value === o.value;
        const look = LOOK[o.tone ?? tone];
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on}
            onClick={() => onChange(o.value)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[12.5px]
              font-bold transition-all duration-200
              ${on ? `bg-gradient-to-br ${look.bubble} text-white shadow-md ${look.shadow} scale-[1.03]`
                : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-slate-300 hover:bg-slate-50'}`}>
            {o.icon && <o.icon className="w-3.5 h-3.5" />}{o.label}
            {on && <Check className="w-3.5 h-3.5" />}
          </button>
        );
      })}
    </div>
  );
}

/* − 3 + : a count you can set without the keyboard, and still type into. */
export function NumberStepper({ value, onChange, min = 1, max = 999, label }: {
  value: number; onChange: (n: number) => void; min?: number; max?: number; label: string;
}) {
  const set = (n: number) => onChange(Math.max(min, Math.min(max, Number.isFinite(n) ? n : min)));
  const btn = 'w-10 h-10 rounded-xl inline-flex items-center justify-center text-[18px] font-black '
    + 'ring-1 ring-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50 '
    + 'active:scale-95 transition-transform disabled:opacity-30';
  return (
    <div className="inline-flex items-center gap-2">
      <button type="button" className={btn} onClick={() => set(value - 1)} disabled={value <= min}
        aria-label={`One fewer — ${label}`}>−</button>
      <input type="number" min={min} max={max} value={value} aria-label={label}
        onChange={(e) => set(Number(e.target.value))}
        className="w-20 h-10 rounded-xl ring-2 ring-teal-500/60 bg-teal-50/60 text-center
          text-[20px] font-black tabular-nums text-slate-900 outline-none
          focus:ring-teal-600 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" />
      <button type="button" className={btn} onClick={() => set(value + 1)} disabled={value >= max}
        aria-label={`One more — ${label}`}>+</button>
    </div>
  );
}

export function PrimaryButton({ children, onClick, disabled, tone = 'teal', icon: Icon }: {
  children: ReactNode; onClick: () => void; disabled?: boolean; tone?: LookName;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  const look = LOOK[tone];
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className={`group inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-[13px]
        font-black text-white bg-gradient-to-br ${look.bubble} shadow-lg ${look.shadow}
        hover:-translate-y-0.5 hover:shadow-xl active:translate-y-0 transition-all
        disabled:opacity-40 disabled:shadow-none disabled:translate-y-0 disabled:cursor-not-allowed`}>
      {Icon && <Icon className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />}
      {children}
    </button>
  );
}

export function GhostButton({ children, onClick, disabled }: {
  children: ReactNode; onClick: () => void; disabled?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className="rounded-xl ring-1 ring-slate-200 bg-white px-4 py-2.5 text-[13px] font-bold
        text-slate-600 shadow-sm hover:bg-slate-50 hover:text-slate-900 transition-colors
        disabled:opacity-40">
      {children}
    </button>
  );
}

export function Drawer({ open, title, subtitle, onClose, children, footer, chips }: {
  open: boolean; title: string; subtitle?: string; onClose: () => void;
  children: ReactNode; footer?: ReactNode; chips?: ReactNode;
}) {
  const panel = useLayer(open, onClose);
  const titleId = useId();
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[120] flex justify-end bg-slate-900/40
      backdrop-blur-[2px] animate-fade"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId}
        style={{ animation: 'drawer-in 0.32s cubic-bezier(0.22, 1, 0.36, 1) both' }}
        className="relative w-full sm:max-w-[520px] h-full bg-white shadow-2xl
          ring-1 ring-slate-900/10 outline-none flex flex-col">
        <header className="relative px-5 pt-5 pb-3 border-b border-slate-100 bg-gradient-to-br
          from-teal-50/70 via-white to-amber-50/60">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-teal-500 to-amber-400"
            aria-hidden />
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-[16px] font-black tracking-tight text-slate-900">
                {title}
              </h2>
              {subtitle && <p className="mt-0.5 text-[11.5px] text-slate-500">{subtitle}</p>}
            </div>
            <button type="button" onClick={onClose} aria-label="Close"
              className="shrink-0 -mt-1 -mr-1 p-1.5 rounded-lg text-slate-400 hover:bg-slate-100
                hover:text-slate-700 transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>
          {chips && <div className="mt-2.5 flex flex-wrap gap-1.5">{chips}</div>}
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">{children}</div>
        {footer && (
          <footer className="flex flex-wrap items-center gap-2 px-5 py-3.5 border-t
            border-slate-100 bg-slate-50/70">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}

/* ───────────────────────── Controls ─────────────────────────
 *
 * A filter is only useful if you can see it is on. Every control here shows
 * its current value in its own face rather than in a panel somewhere else,
 * and `Toolbar` prints a running count of what survives plus one button that
 * puts everything back — which is the control people actually reach for once
 * they have narrowed too far.
 * ────────────────────────────────────────────────────────── */

export function Toolbar({ children, count, of, onClear, extra }: {
  children: ReactNode; count?: number; of?: number; onClear?: () => void; extra?: ReactNode;
}) {
  const narrowed = count != null && of != null && count !== of;
  return (
    <div className="sticky top-0 z-20 px-3 py-2 bg-white/95 backdrop-blur-md rounded-2xl
      ring-1 ring-slate-200 shadow-[0_8px_24px_-16px_rgba(15,23,42,0.35)]">
      <div className="flex flex-wrap items-center gap-2">
        <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden />
        {children}
        <div className="flex-1" />
        {count != null && of != null && (
          <span className={`text-[11.5px] font-bold tabular-nums whitespace-nowrap
            ${narrowed ? 'text-slate-900' : 'text-slate-500'}`}>
            {narrowed ? `${count} of ${of}` : `${of}`} shown
          </span>
        )}
        {narrowed && onClear && (
          <button type="button" onClick={onClear}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px]
              font-bold text-slate-500 ring-1 ring-slate-200 bg-white hover:text-slate-900
              hover:ring-slate-300 transition-colors">
            <X className="w-3 h-3" />Clear filters
          </button>
        )}
        {extra}
      </div>
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder, wide }: {
  value: string; onChange: (v: string) => void; placeholder: string; wide?: boolean;
}) {
  return (
    <div className={`relative ${wide ? 'flex-1 min-w-[180px]' : 'w-[190px]'}`}>
      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2"
        aria-hidden />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
        aria-label={placeholder}
        className="w-full rounded-lg bg-white ring-1 ring-slate-200 pl-8 pr-7 py-1.5
          text-[12.5px] font-medium text-slate-800 placeholder:text-slate-400
          focus:ring-2 focus:ring-slate-400 outline-none transition-shadow" />
      {value && (
        <button type="button" onClick={() => onChange('')} aria-label="Clear the search"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded
            text-slate-400 hover:text-slate-700">
          <X className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}

/* A select that looks like the rest of the bar and says what it is filtering
   even when nothing is chosen — "All departments" rather than a blank box. */
export function Picker<T extends string>({ value, onChange, options, label }: {
  value: T; onChange: (v: T) => void; label: string;
  options: { value: T; label: string }[];
}) {
  const on = options.length > 0 && value !== options[0].value;
  return (
    <div className="relative">
      <select value={value} onChange={(e) => onChange(e.target.value as T)} aria-label={label}
        className={`appearance-none rounded-lg pl-2.5 pr-7 py-1.5 text-[11.5px] font-bold
          ring-1 outline-none cursor-pointer transition-colors max-w-[200px] truncate
          ${on ? 'bg-slate-900 text-white ring-slate-900'
            : 'bg-white text-slate-600 ring-slate-200 hover:ring-slate-300'}`}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronDown className={`w-3 h-3 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none
        ${on ? 'text-white/70' : 'text-slate-400'}`} aria-hidden />
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label }: {
  value: T; onChange: (v: T) => void; label: string;
  options: { value: T; label: string; icon?: React.ComponentType<{ className?: string }> }[];
}) {
  return (
    <div role="group" aria-label={label}
      className="inline-flex rounded-lg bg-slate-100 p-0.5 ring-1 ring-slate-200">
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={`inline-flex items-center gap-1 rounded-[6px] px-2.5 py-1 text-[11.5px]
            font-bold transition-all
            ${value === o.value ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-500 hover:text-slate-700'}`}>
          {o.icon && <o.icon className="w-3.5 h-3.5" />}{o.label}
        </button>
      ))}
    </div>
  );
}

/* A toggle that carries its own count, so you can see there is nothing behind
   it before you press it. Disabled at nil rather than hidden: a filter that
   disappears when it is empty makes the row of them move under the cursor. */
export function Toggle({ on, onClick, children, count, tone = 'slate' }: {
  on: boolean; onClick: () => void; children: ReactNode; count?: number;
  tone?: 'slate' | 'amber' | 'rose' | 'teal' | 'violet';
}) {
  const live: Record<string, string> = {
    slate: 'bg-slate-900 text-white ring-slate-900',
    amber: 'bg-amber-500 text-white ring-amber-500',
    rose: 'bg-rose-600 text-white ring-rose-600',
    teal: 'bg-teal-600 text-white ring-teal-600',
    violet: 'bg-violet-600 text-white ring-violet-600',
  };
  const empty = count === 0;
  return (
    <button type="button" onClick={onClick} disabled={empty} aria-pressed={on}
      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px]
        font-bold ring-1 transition-all
        ${on ? live[tone]
          : 'bg-white text-slate-600 ring-slate-200 hover:ring-slate-300 hover:bg-slate-50'}
        ${empty ? 'opacity-40 cursor-not-allowed' : ''}`}>
      {children}
      {count != null && (
        <span className={`rounded-full px-1.5 text-[10px] font-black tabular-nums
          ${on ? 'bg-white/25' : 'bg-slate-100 text-slate-500'}`}>{count}</span>
      )}
    </button>
  );
}

/* A sortable column heading. The arrow only appears on the column in force —
   three greyed arrows across a header row read as decoration and stop
   meaning "press me". */
export function SortHead<T extends string>({ col, by, dir, onSort, children, right }: {
  col: T; by: T; dir: 'asc' | 'desc'; onSort: (c: T) => void;
  children: ReactNode; right?: boolean;
}) {
  const on = by === col;
  return (
    <th scope="col" className={`pb-2 ${right ? 'text-right' : 'text-left'} px-2 first:pl-0 last:pr-0`}
      aria-sort={on ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => onSort(col)}
        className={`inline-flex items-center gap-1 text-[10.5px] font-bold uppercase
          tracking-wide transition-colors ${right ? 'flex-row-reverse' : ''}
          ${on ? 'text-slate-900' : 'text-slate-500 hover:text-slate-700'}`}>
        {children}
        <ChevronDown aria-hidden
          className={`w-3 h-3 transition-[transform,opacity] ${on ? 'opacity-100' : 'opacity-0'}
            ${on && dir === 'asc' ? 'rotate-180' : ''}`} />
      </button>
    </th>
  );
}

/* Sorting state, in one place because four screens were about to grow their
   own. Pressing the column already in force flips the direction; a new
   column starts descending, which for every figure in this tool ("biggest
   gap", "longest waiting", "most people") is the order somebody wants first. */
export function useSort<T extends string>(initial: T, initialDir: 'asc' | 'desc' = 'desc') {
  const [by, setBy] = useState<T>(initial);
  const [dir, setDir] = useState<'asc' | 'desc'>(initialDir);
  const onSort = (c: T) => {
    if (c === by) setDir(dir === 'asc' ? 'desc' : 'asc');
    else { setBy(c); setDir('desc'); }
  };
  return { by, dir, onSort, sign: dir === 'asc' ? 1 : -1 };
}

/* ───────────────────────── More charts ───────────────────── */

/* A ring split into named parts, with the whole printed in the middle.
 *
 * Same rule as Stack and for the same reason: **three parts, four at the
 * very most, every one of them labelled with its own number.** The validated
 * order is teal, violet, amber — a fifth hue cannot be drawn so that
 * everybody can tell it apart, and amber is under 3:1 on white, which the
 * printed number is what makes legal.
 *
 * The 2px gap between segments is drawn as surface, not as a stroke: a ring
 * whose parts touch reads as one part at a glance. */
export function Donut({ parts, centre, caption, size = 132 }: {
  parts: { label: string; value: number; hue: string }[];
  centre?: string | number; caption?: string; size?: number;
}) {
  const live = parts.filter((p) => p.value > 0);
  const sum = live.reduce((n, p) => n + p.value, 0);
  if (sum <= 0) return <Empty>Nothing to split up yet.</Empty>;
  const stroke = 14;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const gap = live.length > 1 ? 3 : 0;
  let run = 0;
  return (
    <div className="flex items-center gap-4 flex-wrap">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img"
        aria-label={live.map((p) => `${p.label}: ${p.value}`).join(', ')} className="shrink-0">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#f1f5f9"
          strokeWidth={stroke} />
        {live.map((p) => {
          const len = (p.value / sum) * c;
          const seg = (
            <circle key={p.label} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.hue}
              strokeWidth={stroke} strokeDasharray={`${Math.max(0, len - gap)} ${c}`}
              strokeDashoffset={-run} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
          );
          run += len;
          return seg;
        })}
        {centre != null && (
          <>
            <text x={size / 2} y={size / 2 + 2} textAnchor="middle"
              className="fill-slate-900 font-black tabular-nums" style={{ fontSize: 23 }}>
              {centre}
            </text>
            {caption && (
              <text x={size / 2} y={size / 2 + 17} textAnchor="middle"
                className="fill-slate-400 font-bold" style={{ fontSize: 9, letterSpacing: 0.4 }}>
                {caption.toUpperCase()}
              </text>
            )}
          </>
        )}
      </svg>
      <dl className="min-w-[128px] space-y-1.5">
        {parts.map((p) => (
          <div key={p.label} className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: p.hue }} />
            <dt className="text-[11.5px] text-slate-600 flex-1 truncate">{p.label}</dt>
            <dd className="text-[12.5px] font-black tabular-nums text-slate-900">{p.value}</dd>
            <dd className="text-[10.5px] tabular-nums text-slate-400 w-9 text-right">
              {sum ? Math.round((100 * p.value) / sum) : 0}%
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/* Asked for → approved → joined, as the shape it actually is.
 *
 * Three bars on one scale with the drop named between them. A funnel is the
 * one form where the gaps are the content: "47 asked for, 31 approved" is
 * two numbers, and "16 never approved" is the sentence somebody repeats in a
 * meeting. Drawn as plain bars, not a tapering polygon — a taper encodes the
 * same number twice, in width and in area, and the area always lies. */
export function Funnel({ steps }: {
  steps: { label: string; value: number; hue: string; note?: string }[];
}) {
  const top = Math.max(1, ...steps.map((s) => s.value));
  return (
    <div className="space-y-1">
      {steps.map((s, i) => {
        const before = i > 0 ? steps[i - 1] : null;
        const drop = before ? before.value - s.value : 0;
        return (
          <div key={s.label}>
            {before && (
              <div className="flex items-center gap-2 pl-1 py-1">
                <span className="w-px h-4 bg-slate-200" aria-hidden />
                <span className={`text-[10.5px] font-bold tabular-nums
                  ${drop > 0 ? 'text-slate-500' : 'text-slate-300'}`}>
                  {drop > 0 ? `− ${drop} did not carry through`
                    : drop < 0 ? `+ ${Math.abs(drop)} more than the step above`
                      : 'all carried through'}
                </span>
              </div>
            )}
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 items-center">
              <div className="min-w-0">
                <div className="flex items-baseline gap-2">
                  <span className="text-[12px] font-semibold text-slate-700">{s.label}</span>
                  {s.note && <span className="text-[10.5px] text-slate-400">{s.note}</span>}
                </div>
                <div className="mt-1 h-[12px] rounded-full bg-slate-100 overflow-hidden shadow-inner">
                  <div className="h-full rounded-full transition-[width] duration-700 animate-grow-x"
                    style={{ width: `${Math.max(1.5, (s.value / top) * 100)}%`, background: s.hue }} />
                </div>
              </div>
              <span className="text-[14px] font-black tabular-nums text-slate-900">{s.value}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* A proportion inside a table cell, where there is no room for an axis. The
   number stays in its own column beside it — this is the shading, not the
   figure. */
export function MiniBar({ value, max, hue = HUE.teal }: {
  value: number; max: number; hue?: string;
}) {
  return (
    <span className="inline-block w-full h-[6px] rounded-full bg-slate-100 overflow-hidden"
      aria-hidden>
      <span className="block h-full rounded-full animate-grow-x"
        style={{ width: `${max > 0 ? Math.min(100, Math.max(2, (value / max) * 100)) : 0}%`,
          background: hue }} />
    </span>
  );
}

/* ───────────────────────── Small parts ───────────────────── */

/* A labelled fact in a drawer. Dash for absent, never a blank: an empty
   right-hand column reads as a page that failed to load. */
export function KeyRow({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[120px_minmax(0,1fr)] gap-3 py-1.5 border-b
      border-slate-100 last:border-0">
      <dt className="text-[10.5px] font-bold uppercase tracking-wide text-slate-400 pt-0.5">
        {k}
      </dt>
      <dd className="text-[12.5px] font-semibold text-slate-800 min-w-0">
        {children === '' || children == null ? <span className="text-slate-300">—</span> : children}
      </dd>
    </div>
  );
}

/* The shape of what is coming, while it comes. A spinner says "something is
   happening"; this says "a table of rows is happening", which is the
   difference between waiting and wondering. */
export function Skeleton({ rows = 5, tiles = 0 }: { rows?: number; tiles?: number }) {
  const bar = 'rounded-lg bg-gradient-to-r from-slate-100 via-slate-200/70 to-slate-100'
    + ' bg-[length:200%_100%] animate-shimmer';
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading</span>
      {tiles > 0 && (
        <div className="flex flex-wrap gap-3">
          {Array.from({ length: tiles }, (_, i) => (
            <div key={i} className={`${bar} flex-1 min-w-[158px] h-[76px]`} />
          ))}
        </div>
      )}
      <div className="rounded-xl ring-1 ring-slate-200 bg-white p-4 space-y-3">
        <div className={`${bar} h-4 w-48`} />
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className={`${bar} h-7`} style={{ opacity: 1 - i * 0.12 }} />
        ))}
      </div>
    </div>
  );
}

/* Confirmation that something left the building.
 *
 * Actions in here send mail and change what other people see, and the old
 * screens answered a press by quietly re-fetching — which looks identical to
 * a press that did nothing. Errors stay until dismissed; successes go on
 * their own, because nobody needs to clear away good news. */
export interface Toast { id: number; text: string; kind: 'ok' | 'error' }

export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(1);
  const drop = (id: number) => setToasts((list) => list.filter((t) => t.id !== id));
  const push = (text: string, kind: 'ok' | 'error' = 'ok') => {
    const id = next.current++;
    setToasts((list) => [...list, { id, text, kind }]);
    if (kind === 'ok') setTimeout(() => drop(id), 4200);
  };
  return { toasts, push, drop };
}

export function Toasts({ toasts, onDrop }: { toasts: Toast[]; onDrop: (id: number) => void }) {
  if (!toasts.length) return null;
  return (
    <div className="fixed bottom-5 right-5 z-[130] flex flex-col gap-2 max-w-[360px]"
      role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id}
          className={`animate-slide-down flex items-start gap-2.5 rounded-xl px-3.5 py-2.5
            shadow-lg ring-1 text-[12.5px] font-semibold
            ${t.kind === 'ok' ? 'bg-white ring-teal-200 text-slate-800'
              : 'bg-white ring-rose-200 text-rose-800'}`}>
          <span className={`mt-0.5 shrink-0 rounded-full p-0.5
            ${t.kind === 'ok' ? 'bg-teal-100 text-teal-700' : 'bg-rose-100 text-rose-700'}`}>
            {t.kind === 'ok' ? <Check className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
          </span>
          <p className="min-w-0 flex-1">{t.text}</p>
          <button type="button" onClick={() => onDrop(t.id)} aria-label="Dismiss"
            className="shrink-0 text-slate-300 hover:text-slate-600">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
