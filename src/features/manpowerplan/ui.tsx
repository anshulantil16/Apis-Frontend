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
import type { ReactNode } from 'react';
import { AlertTriangle, Info } from 'lucide-react';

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

export function Tile({ icon: Icon, label, value, hint, tone, onClick, active }: {
  icon: React.ComponentType<{ className?: string }>;
  label: string; value: string | number; hint?: string; tone: string;
  onClick?: () => void; active?: boolean;
}) {
  const Box = onClick ? 'button' : 'div';
  return (
    <Box
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={`flex-1 min-w-[158px] text-left bg-white rounded-xl ring-1 border-l-4 px-4 py-3
        transition-shadow ${tone}
        ${active ? 'ring-slate-400 shadow-sm' : 'ring-slate-200'}
        ${onClick ? 'hover:shadow-md cursor-pointer' : ''}`}
    >
      <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
        <Icon className="w-3.5 h-3.5" />{label}
      </div>
      <p className="mt-1 text-2xl font-black text-slate-900 tabular-nums">{value}</p>
      {hint && <p className="text-[11px] text-slate-500 mt-0.5">{hint}</p>}
    </Box>
  );
}

export function Banner({ kind, children }: { kind: 'warn' | 'error' | 'ok' | 'info'; children: ReactNode }) {
  const tone = kind === 'error' ? 'bg-rose-50 ring-rose-200 text-rose-800'
    : kind === 'ok' ? 'bg-emerald-50 ring-emerald-200 text-emerald-800'
      : kind === 'info' ? 'bg-slate-50 ring-slate-200 text-slate-700'
        : 'bg-amber-50 ring-amber-200 text-amber-900';
  const Icon = kind === 'info' ? Info : AlertTriangle;
  return (
    <div className={`rounded-xl ring-1 px-4 py-3 text-[12.5px] font-semibold ${tone}`}>
      <div className="flex gap-2">
        <Icon className="w-4 h-4 shrink-0 mt-0.5" />
        <div className="min-w-0">{children}</div>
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

export function Card({ title, subtitle, right, children }: {
  title: string; subtitle?: string; right?: ReactNode; children: ReactNode;
}) {
  return (
    <section className="bg-white rounded-xl ring-1 ring-slate-200">
      <header className="flex items-start gap-3 px-4 py-3 border-b border-slate-100">
        <div className="min-w-0 flex-1">
          <h3 className="text-[13px] font-black text-slate-800">{title}</h3>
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
export function Gauge({ value, label, hue = HUE.teal, size = 78 }: {
  value: number | null; label: string; hue?: string; size?: number;
}) {
  const pct = Math.max(0, Math.min(100, value ?? 0));
  const r = (size - 10) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="flex flex-col items-center gap-1">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img"
        aria-label={`${label}: ${value == null ? 'not known' : `${pct}%`}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e2e8f0" strokeWidth="6" />
        {value != null && (
          <circle
            cx={size / 2} cy={size / 2} r={r} fill="none" stroke={hue} strokeWidth="6"
            strokeLinecap="round" strokeDasharray={`${(pct / 100) * c} ${c}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
        <text x={size / 2} y={size / 2 + 5} textAnchor="middle"
          className="fill-slate-900 font-black" style={{ fontSize: 17 }}>
          {value == null ? '—' : `${pct}%`}
        </text>
      </svg>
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
        <div className="mt-1 h-[7px] rounded-full bg-slate-100 overflow-hidden">
          <div className="h-full rounded-full transition-[width] duration-500"
            style={{ width: `${width}%`, background: hue }} />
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
        <div className="h-full" style={{ width: w(sanctioned), background: HUE.slate }} />
        {extra > 0 && (
          <div className="h-full border-l-2 border-white"
            style={{ width: w(extra), background: HUE.violet }} />
        )}
      </div>
      <div className="h-[7px] rounded-full bg-slate-100 overflow-hidden">
        <div className="h-full rounded-full" style={{ width: w(actual), background: HUE.teal }} />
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
    <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center">
      <p className="text-[12.5px] text-slate-500">{children}</p>
    </div>
  );
}
