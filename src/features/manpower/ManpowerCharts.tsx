/* Plant Manpower — the four charts, kept apart from the page.

   The four hues are the ones already validated for the attendance
   dashboards (frontend CLAUDE.md): teal, amber, rose, violet. Worst
   adjacent pair under colour-vision deficiency is ΔE 16.6, worst
   normal-vision pair 25.6. Do not swap them for Tailwind's chip colours —
   that set was tested and FAILED at ΔE 12.7.

   One axis per chart, always. Hours and head-count are different units, so
   they are two charts rather than two y-scales on one. */
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';

import type { DayPoint, DeptRow, Shifts } from './api';

export const TEAL = '#0d9488';
export const AMBER = '#f59e0b';
export const ROSE = '#e11d48';
export const VIOLET = '#7c3aed';

const AXIS = { fontSize: 11, fill: '#64748b' };
const dayLabel = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7);

/* Recharts 3 hands a formatter `ValueType | undefined`, so every figure is
   narrowed here rather than cast at four call sites. */
const num = (v: unknown) => (typeof v === 'number' ? v : Number(v ?? 0));

const tip = {
  contentStyle: { fontSize: 12, borderRadius: 10, border: '1px solid #e2e8f0' },
  labelStyle: { fontWeight: 700, color: '#0f172a' },
};

export function Frame({ title, note, children, height = 240 }: {
  title: string; note?: string; children: React.ReactNode; height?: number;
}) {
  return (
    <div className="rounded-2xl bg-white ring-1 ring-slate-200 p-4">
      <h3 className="text-[13px] font-bold text-slate-800">{title}</h3>
      {note && <p className="text-[11px] text-slate-500 mt-0.5 mb-2">{note}</p>}
      <div style={{ height }} className={note ? '' : 'mt-2'}>{children}</div>
    </div>
  );
}

/* Hours day by day: shift hours and extra hours, stacked. Both are hours,
   so they share an axis honestly. */
export function HoursTrend({ data }: { data: DayPoint[] }) {
  const rows = data.map(d => ({
    ...d, label: dayLabel(d.date),
    shiftHours: Math.round((d.totalHours - d.extraHours) * 100) / 100,
  }));
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={rows} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
        <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={{ stroke: '#e2e8f0' }} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} />
        <Tooltip {...tip} formatter={(v, n) =>
          [`${num(v)} hrs`, n === 'shiftHours' ? 'On shift' : 'Beyond shift']} />
        <Legend wrapperStyle={{ fontSize: 11 }} iconType="circle"
          formatter={v => (v === 'shiftHours' ? 'On shift' : 'Beyond shift')} />
        <Area type="monotone" dataKey="shiftHours" stackId="h" stroke={TEAL}
          fill={TEAL} fillOpacity={0.18} strokeWidth={2} />
        <Area type="monotone" dataKey="extraHours" stackId="h" stroke={AMBER}
          fill={AMBER} fillOpacity={0.3} strokeWidth={2} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/* How many people were on the register each day — a count, so its own
   chart rather than a second axis on the hours. */
export function HeadcountTrend({ data }: { data: DayPoint[] }) {
  const rows = data.map(d => ({ ...d, label: dayLabel(d.date) }));
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={rows} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
        <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={{ stroke: '#e2e8f0' }} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip {...tip} formatter={v => [`${num(v)} people`, 'On the register']} />
        <Line type="monotone" dataKey="people" stroke={VIOLET} strokeWidth={2}
          dot={{ r: 3, fill: VIOLET }} activeDot={{ r: 5 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}

/* Hours per person by department, so a department of 40 and one of 4 are
   comparable at a glance. A department's bar is amber once more than a
   third of its hours are beyond the shift. */
export function DepartmentBars({ data }: { data: DeptRow[] }) {
  const rows = [...data].sort((a, b) => b.hoursPerPerson - a.hoursPerPerson).slice(0, 12);
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 28, left: 8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
        <XAxis type="number" tick={AXIS} tickLine={false} axisLine={{ stroke: '#e2e8f0' }} />
        <YAxis type="category" dataKey="department" width={108} tick={{ ...AXIS, fontSize: 10 }}
          tickLine={false} axisLine={false} />
        <Tooltip {...tip} formatter={v => [`${num(v)} hrs per person`, 'Over the window']} />
        <Bar dataKey="hoursPerPerson" radius={[0, 4, 4, 0]} barSize={14}>
          {rows.map(r => (
            <Cell key={r.department} fill={r.extraShare > 33 ? AMBER : TEAL} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/* When shifts actually start. Reads the shift text, so rows it could not
   read are reported beside the chart, never folded into one side. */
export function ShiftStarts({ shifts }: { shifts: Shifts }) {
  const rows = shifts.startHours.map(s => ({
    label: `${String(s.hour).padStart(2, '0')}:00`,
    rows: s.rows,
    night: s.hour >= 18 || s.hour < 6,
  }));
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={rows} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
        <XAxis dataKey="label" tick={{ ...AXIS, fontSize: 10 }} tickLine={false}
          axisLine={{ stroke: '#e2e8f0' }} interval={0} angle={-40} textAnchor="end" height={44} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip {...tip} formatter={(v, _n, item) =>
          [`${num(v)} shifts`,
           (item?.payload as { night?: boolean } | undefined)?.night ? 'Night start' : 'Day start']} />
        <Bar dataKey="rows" radius={[4, 4, 0, 0]}>
          {rows.map(r => <Cell key={r.label} fill={r.night ? VIOLET : TEAL} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export const CHART_ROSE = ROSE;
