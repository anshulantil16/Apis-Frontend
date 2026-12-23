/* Honey customer insights - the pop-up behind Market Watch's "Honey customer
 * insights" button. A TEST view: every figure is typed in from marketplace
 * brand-analytics screenshots (Aug-Nov 2026), not fetched. When this is wired
 * to a real feed, replace the constants below and keep the derived figures
 * (regions, gap, shares) computed from them, so a tile and the chart beside it
 * cannot disagree.
 *
 * Written for someone opening it for the first time: big numbers, plain
 * headings, as few words as possible.
 *
 * Colours: APIS orange vs competitor indigo, validated for colour-blind
 * separation (worst ΔE 32). The state map is one hue, light to dark. */
import { useMemo, useState } from 'react';
import {
  CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';

const APIS_C = '#ea580c';
const RIVAL_C = '#4f46e5';

/* Average rating per product, by month. */
const RATINGS = [
  { month: 'Aug', apis: 3.0, rival: 3.5 },
  { month: 'Sep', apis: 3.0, rival: 3.5 },
  { month: 'Oct', apis: 2.7, rival: 3.7 },
  { month: 'Nov', apis: 3.6, rival: 4.0 },
];

/* Share of APIS gross sales by state, %. [code, name, share, region, col, row] -
   col/row place the state on the tile map, roughly where it sits in India. */
type Region = 'South' | 'North' | 'East' | 'West' | 'Central' | 'North-East';
const STATES: [string, string, number, Region, number, number][] = [
  ['JK', 'Jammu & Kashmir', 0.3, 'North', 2, 0], ['LA', 'Ladakh', 0, 'North', 3, 0],
  ['CH', 'Chandigarh', 0.2, 'North', 1, 1], ['PB', 'Punjab', 2.1, 'North', 2, 1],
  ['HP', 'Himachal Pradesh', 0.3, 'North', 3, 1], ['UK', 'Uttarakhand', 0.6, 'North', 4, 1],
  ['RJ', 'Rajasthan', 1.1, 'North', 1, 2], ['HR', 'Haryana', 2.3, 'North', 2, 2],
  ['DL', 'Delhi', 3.9, 'North', 3, 2], ['UP', 'Uttar Pradesh', 7.8, 'North', 4, 2],
  ['BR', 'Bihar', 2.6, 'East', 5, 2], ['SK', 'Sikkim', 0, 'North-East', 6, 2], ['AR', 'Arunachal Pradesh', 0, 'North-East', 7, 2],
  ['GJ', 'Gujarat', 2.7, 'West', 1, 3], ['MP', 'Madhya Pradesh', 0.9, 'Central', 2, 3],
  ['CG', 'Chhattisgarh', 0.3, 'Central', 3, 3], ['JH', 'Jharkhand', 0.7, 'East', 4, 3],
  ['WB', 'West Bengal', 9.6, 'East', 5, 3], ['AS', 'Assam', 0.4, 'North-East', 6, 3], ['NL', 'Nagaland', 0, 'North-East', 7, 3],
  ['DD', 'Dadra, Daman & Diu', 0, 'West', 0, 4], ['MH', 'Maharashtra', 11.3, 'West', 1, 4],
  ['TG', 'Telangana', 14.8, 'South', 2, 4], ['OR', 'Odisha', 1.8, 'East', 4, 4],
  ['ML', 'Meghalaya', 0.1, 'North-East', 6, 4], ['MN', 'Manipur', 0, 'North-East', 7, 4],
  ['GA', 'Goa', 0.9, 'West', 1, 5], ['KA', 'Karnataka', 9.9, 'South', 2, 5],
  ['AP', 'Andhra Pradesh', 11.2, 'South', 3, 5], ['TR', 'Tripura', 0, 'North-East', 6, 5], ['MZ', 'Mizoram', 0, 'North-East', 7, 5],
  ['LD', 'Lakshadweep', 0, 'South', 0, 6], ['KL', 'Kerala', 2.7, 'South', 2, 6],
  ['TN', 'Tamil Nadu', 11.1, 'South', 3, 6], ['PY', 'Puducherry', 0.3, 'South', 4, 6],
  ['AN', 'Andaman & Nicobar', 0, 'South', 6, 6],
];

/* Share of APIS customers by city, %. */
const CITIES: [string, number][] = [
  ['Hyderabad', 8.5], ['Bengaluru', 8.1], ['New Delhi', 5.7], ['Chennai', 4.1], ['Mumbai', 3.1],
];

/* One hue, light to dark, for the share of sales. 0% stays near the surface. */
const RAMP = ['#f8fafc', '#fef3c7', '#fde68a', '#fbbf24', '#f59e0b', '#d97706', '#b45309', '#92400e'];
const shade = (v: number, max: number) => (v <= 0 ? RAMP[0] : RAMP[Math.min(RAMP.length - 1, 1 + Math.floor((v / max) * (RAMP.length - 2)))]);
const pct = (v: number) => `${+v.toFixed(1)}%`;

export function HoneyInsights() {
  const [hover, setHover] = useState<string | null>(null);

  const d = useMemo(() => {
    const max = Math.max(...STATES.map(s => s[2]));
    const byRegion = new Map<Region, number>();
    STATES.forEach(([, , v, r]) => byRegion.set(r, (byRegion.get(r) ?? 0) + v));
    const regions = [...byRegion.entries()].sort((a, b) => b[1] - a[1]);
    const best = [...STATES].sort((a, b) => b[2] - a[2])[0];
    const last = RATINGS[RATINGS.length - 1], prev = RATINGS[RATINGS.length - 2];
    return { max, regions, best, last, prev, gap: +(last.rival - last.apis).toFixed(1) };
  }, []);

  const south = d.regions.find(r => r[0] === 'South')?.[1] ?? 0;
  const hovered = STATES.find(s => s[0] === hover);

  return (
    <div>
      {/* ── Header ── */}
      <div className="px-6 py-5 pr-14 bg-gradient-to-r from-amber-100 via-amber-50 to-orange-50 border-b border-amber-100">
        <p className="text-[22px] font-black text-slate-900">🍯 Honey — how APIS is doing on e-commerce</p>
        <p className="mt-0.5 text-[14px] font-semibold text-amber-900/70">August – November 2026</p>
      </div>

      <div className="p-6 space-y-6">
        {/* ── Four big numbers ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Tile label="Our rating" value={d.last.apis.toFixed(1)} unit="/ 5" sub={`Competitors: ${d.last.rival.toFixed(1)}`} highlight />
          <Tile label="Best state" value={pct(d.best[2])} sub={`${d.best[1]}`} />
          <Tile label="South India" value={pct(south)} sub="of our sales" />
          <Tile label="Top city" value={pct(CITIES[0][1])} sub={`${CITIES[0][0]} customers`} />
        </div>

        {/* ── Ratings ── */}
        <Section emoji="⭐" title="Customer rating (out of 5)" aside={<Legend />}>
          <div className="grid lg:grid-cols-[1fr_15rem] gap-5 p-5 items-center">
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={RATINGS} margin={{ top: 16, right: 120, left: -10, bottom: 0 }}>
                  <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 14, fill: '#334155', fontWeight: 700 }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                  <YAxis domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} tick={{ fontSize: 13, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip content={<RatingTip />} cursor={{ stroke: '#94a3b8', strokeDasharray: '3 3' }} />
                  <Line dataKey="rival" stroke={RIVAL_C} strokeWidth={3}
                    dot={{ r: 5, strokeWidth: 2.5, fill: '#fff' }} activeDot={{ r: 7 }} isAnimationActive={false}
                    label={<EndLabel n={RATINGS.length} text="Competitors" />} />
                  <Line dataKey="apis" stroke={APIS_C} strokeWidth={3}
                    dot={{ r: 5, strokeWidth: 2.5, fill: '#fff' }} activeDot={{ r: 7 }} isAnimationActive={false}
                    label={<EndLabel n={RATINGS.length} text="APIS" below />} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-3">
              <div className="rounded-2xl bg-rose-50 ring-1 ring-rose-200 px-4 py-3">
                <p className="text-[13px] font-bold text-rose-700">Behind competitors by</p>
                <p className="text-[32px] font-black text-rose-700 leading-none mt-1">{d.gap.toFixed(1)}</p>
              </div>
              <div className="rounded-2xl bg-emerald-50 ring-1 ring-emerald-200 px-4 py-3">
                <p className="text-[13px] font-bold text-emerald-700">Up since {d.prev.month}</p>
                <p className="text-[32px] font-black text-emerald-700 leading-none mt-1">▲ {(d.last.apis - d.prev.apis).toFixed(1)}</p>
              </div>
            </div>
          </div>
        </Section>

        {/* ── Where sales come from ── */}
        <Section emoji="📍" title="Where our sales come from">
          <div className="grid lg:grid-cols-[auto_1fr] gap-8 p-5 items-start">
            <div>
              <div className="grid gap-1" style={{ gridTemplateColumns: 'repeat(8, 3.1rem)', gridTemplateRows: 'repeat(7, 3.1rem)' }}
                onMouseLeave={() => setHover(null)}>
                {STATES.map(([code, name, v, , c, r]) => {
                  const dark = v / d.max > 0.55;
                  return (
                    <div key={code} onMouseEnter={() => setHover(code)} title={`${name}: ${pct(v)}`}
                      style={{ gridColumn: c + 1, gridRow: r + 1, background: shade(v, d.max) }}
                      className={`rounded-lg flex flex-col items-center justify-center cursor-default ring-1 transition-transform ${
                        hover === code ? 'ring-2 ring-slate-800 scale-105' : 'ring-slate-200'}`}>
                      <span className={`text-[11px] font-black leading-none ${dark ? 'text-white' : 'text-slate-700'}`}>{code}</span>
                      <span className={`mt-1 text-[11px] font-bold leading-none ${dark ? 'text-white' : 'text-slate-600'}`}>{v ? pct(v) : '–'}</span>
                    </div>
                  );
                })}
              </div>
              <p className="mt-3 h-6 text-[14px] font-bold text-slate-800">
                {hovered ? <>{hovered[1]}: {pct(hovered[2])}</> : <span className="text-slate-400 font-semibold">Darker = more sales</span>}
              </p>
            </div>

            <ul className="space-y-3.5 pt-1">
              {d.regions.map(([name, v]) => (
                <li key={name}>
                  <div className="flex items-baseline justify-between">
                    <span className="text-[15px] font-bold text-slate-800">{name}</span>
                    <span className="text-[17px] font-black text-slate-900">{pct(v)}</span>
                  </div>
                  <div className="mt-1 h-3 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full rounded-full bg-amber-500" style={{ width: `${(v / d.regions[0][1]) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </Section>

        {/* ── Cities ── */}
        <Section emoji="🏙️" title="Top 5 cities (% of our customers)">
          <ol className="p-5 space-y-3">
            {CITIES.map(([city, v], i) => (
              <li key={city} className="flex items-center gap-4">
                <span className="w-32 text-[15px] font-black text-slate-800">{i + 1}. {city}</span>
                <span className="flex-1 h-5 rounded-full bg-slate-100 overflow-hidden">
                  <span className="block h-full rounded-full" style={{ width: `${(v / CITIES[0][1]) * 100}%`, background: APIS_C }} />
                </span>
                <span className="w-14 text-right text-[17px] font-black text-slate-900">{pct(v)}</span>
              </li>
            ))}
          </ol>
        </Section>

        {/* ── What to do ── */}
        <Section emoji="💡" title="What to do">
          <ul className="p-5 grid md:grid-cols-3 gap-3">
            <Todo tone="rose" title="Improve ratings" text="We are still below competitors." />
            <Todo tone="amber" title="Protect the South" text={`It is ${pct(south)} of our sales.`} />
            <Todo tone="indigo" title="Grow North & North-East" text="Sales there are very low." />
          </ul>
        </Section>
      </div>
    </div>
  );
}

function Tile({ label, value, unit, sub, highlight }: {
  label: string; value: string; unit?: string; sub: string; highlight?: boolean;
}) {
  return (
    <div className={`rounded-2xl px-4 py-3.5 ring-1 ${highlight ? 'bg-amber-50 ring-amber-300' : 'bg-white ring-slate-200'}`}>
      <p className="text-[13px] font-bold text-slate-500">{label}</p>
      <p className="mt-1 text-[30px] font-black text-slate-900 leading-none">
        {value}{unit && <span className="ml-1 text-[16px] font-bold text-slate-400">{unit}</span>}
      </p>
      <p className="mt-1.5 text-[13.5px] font-semibold text-slate-600">{sub}</p>
    </div>
  );
}

function Section({ emoji, title, aside, children }: {
  emoji: string; title: string; aside?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 px-5 py-3.5 border-b border-slate-100 bg-amber-50/50">
        <span className="text-[18px]" aria-hidden>{emoji}</span>
        <p className="text-[17px] font-black text-slate-800">{title}</p>
        <div className="ml-auto">{aside}</div>
      </div>
      {children}
    </div>
  );
}

function Todo({ tone, title, text }: { tone: 'rose' | 'amber' | 'indigo'; title: string; text: string }) {
  const c = { rose: 'bg-rose-50 ring-rose-200', amber: 'bg-amber-50 ring-amber-200', indigo: 'bg-indigo-50 ring-indigo-200' }[tone];
  return (
    <li className={`rounded-2xl ring-1 px-4 py-3 ${c}`}>
      <p className="text-[15px] font-black text-slate-900">{title}</p>
      <p className="mt-0.5 text-[13.5px] font-semibold text-slate-600">{text}</p>
    </li>
  );
}

function Legend() {
  const item = (c: string, t: string) => (
    <span className="inline-flex items-center gap-2 text-[14px] font-bold text-slate-700">
      <span className="w-5 h-1 rounded" style={{ background: c }} />{t}
    </span>
  );
  return <span className="flex gap-5">{item(APIS_C, 'APIS')}{item(RIVAL_C, 'Competitors')}</span>;
}

/* Name and value at the end of each line only - the tooltip carries the rest. */
function EndLabel(props: { x?: number; y?: number; index?: number; value?: number; n: number; text: string; below?: boolean }) {
  const { x, y, index, value, n, text, below } = props;
  if (index !== n - 1 || x == null || y == null || value == null) return null;
  return (
    <text x={x + 10} y={y + (below ? 14 : -4)} fontSize={14} fontWeight={900} fill="#1e293b">
      {text} {value.toFixed(1)}
    </text>
  );
}

function RatingTip({ active, payload, label }: { active?: boolean; payload?: { value: number; dataKey: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  const a = payload.find(p => p.dataKey === 'apis')?.value ?? 0;
  const r = payload.find(p => p.dataKey === 'rival')?.value ?? 0;
  return (
    <div className="rounded-xl bg-white px-3.5 py-2.5 shadow-lg ring-1 ring-slate-200 text-[14px]">
      <p className="font-black text-slate-800">{label}</p>
      <p className="mt-1 flex items-center gap-2 text-slate-700"><span className="w-3 h-3 rounded-full" style={{ background: APIS_C }} />APIS <b className="ml-auto pl-4">{a.toFixed(1)}</b></p>
      <p className="flex items-center gap-2 text-slate-700"><span className="w-3 h-3 rounded-full" style={{ background: RIVAL_C }} />Competitors <b className="ml-auto pl-4">{r.toFixed(1)}</b></p>
    </div>
  );
}
