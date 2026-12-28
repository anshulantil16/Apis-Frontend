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

/* The headline band at the top of a screen: one figure that is the answer,
 * with the figures that qualify it beside it.
 *
 * It exists because the Overview opened on a table of twenty departments and
 * the first question anybody asks — "are we under our number or over it" —
 * took a minute of reading to answer. The ground stays light: a dark slab in
 * the middle of the shell's content area reads as a different product, which
 * the Plant Manpower dashboard had to be rebuilt once to learn. */
export function Hero({ figure, unit, label, note, tone = HUE.teal, stats, right }: {
  figure: string | number; unit?: string; label: string; note?: string; tone?: string;
  stats?: { label: string; value: string | number; hint?: string }[];
  right?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden rounded-2xl ring-1 ring-slate-200 bg-white">
      {/* A hairline of the accent rather than a filled panel — it marks the
          band without spending the one bold colour on the whole width. */}
      <div className="absolute inset-x-0 top-0 h-[3px]" style={{ background: tone }} />
      <div className="bg-gradient-to-br from-white via-white to-slate-50/80 px-5 pt-5 pb-4">
        <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">
              {label}
            </p>
            <p className="mt-1 flex items-baseline gap-1.5">
              <span className="text-[44px] leading-none font-black tracking-tight text-slate-900
                tabular-nums">{figure}</span>
              {unit && <span className="text-[13px] font-bold text-slate-400">{unit}</span>}
            </p>
            {note && <p className="mt-1.5 text-[11.5px] text-slate-500 max-w-[46ch]">{note}</p>}
          </div>
          <div className="flex-1" />
          {stats && stats.length > 0 && (
            <dl className="flex flex-wrap gap-x-7 gap-y-3">
              {stats.map((s) => (
                <div key={s.label} className="min-w-[72px]">
                  <dt className="text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                    {s.label}
                  </dt>
                  <dd className="text-[19px] font-black text-slate-800 tabular-nums leading-tight">
                    {s.value}
                  </dd>
                  {s.hint && <dd className="text-[10.5px] text-slate-400">{s.hint}</dd>}
                </div>
              ))}
            </dl>
          )}
          {right}
        </div>
      </div>
    </section>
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
      <div className="flex h-3 rounded-full overflow-hidden bg-slate-100">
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
