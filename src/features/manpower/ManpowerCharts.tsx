/* Plant Manpower — the charts.

   The four hues are the ones already validated for the attendance
   dashboards (frontend CLAUDE.md): teal, amber, rose, violet. Worst
   adjacent pair under colour-vision deficiency is ΔE 16.6, worst
   normal-vision pair 25.6. Do not swap them for Tailwind's chip colours —
   that set was tested and FAILED at ΔE 12.7.

   The page has a light ground, so these are the validated steps as
   published — the 600-level hues that hold their contrast on white.

   One axis per chart, always. Hours and head-count are different units, so
   they are two charts rather than two y-scales on one. */
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart,
  ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';

import type { DayPoint, DeptRow, Shifts } from './api';

export const TEAL = '#0d9488';
export const AMBER = '#f59e0b';
export const ROSE = '#e11d48';
export const VIOLET = '#7c3aed';

const AXIS = { fontSize: 11, fill: '#64748b' };
const GRID = '#e2e8f0';
const dayLabel = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7);

/* Recharts 3 hands a formatter `ValueType | undefined`, so every figure is
   narrowed here rather than cast at each call site. */
const num = (v: unknown) => (typeof v === 'number' ? v : Number(v ?? 0));

const tip = {
  contentStyle: {
    fontSize: 12, borderRadius: 10, border: '1px solid #e2e8f0',
    background: '#ffffff', boxShadow: '0 10px 28px rgba(15,23,42,.12)',
  },
  labelStyle: { fontWeight: 700, color: '#0f172a' },
  itemStyle: { color: '#475569' },
  cursor: { fill: 'rgba(100,116,139,.07)' },
};

/* Hours day by day: on shift and beyond shift, stacked. Both are hours, so
   they share one axis honestly. */
export function HoursTrend({ data }: { data: DayPoint[] }) {
  const rows = data.map(d => ({
    ...d, label: dayLabel(d.date),
    shiftHours: Math.round((d.totalHours - d.extraHours) * 100) / 100,
  }));
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={rows} margin={{ top: 6, right: 10, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id="mpShift" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={TEAL} stopOpacity={0.3} />
            <stop offset="100%" stopColor={TEAL} stopOpacity={0.04} />
          </linearGradient>
          <linearGradient id="mpExtra" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={AMBER} stopOpacity={0.38} />
            <stop offset="100%" stopColor={AMBER} stopOpacity={0.05} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
        <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} />
        <Tooltip {...tip} formatter={(v, n) =>
          [`${num(v)} hrs`, n === 'shiftHours' ? 'On shift' : 'Beyond shift']} />
        <Legend wrapperStyle={{ fontSize: 11 }} iconType="circle"
          formatter={v => (
            <span style={{ color: '#475569' }}>
              {v === 'shiftHours' ? 'On shift' : 'Beyond shift'}
            </span>
          )} />
        <Area type="monotone" dataKey="shiftHours" stackId="h" stroke={TEAL}
          fill="url(#mpShift)" strokeWidth={2} />
        <Area type="monotone" dataKey="extraHours" stackId="h" stroke={AMBER}
          fill="url(#mpExtra)" strokeWidth={2} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/* How many people were on the register each day — a count, so its own
   chart rather than a second axis on the hours. Sundays are marked,
   because a dip on one is the roster and not an absence. */
export function HeadcountTrend({ data }: { data: DayPoint[] }) {
  const rows = data.map(d => ({ ...d, label: dayLabel(d.date) }));
  const sundays = rows.filter(r => r.isSunday).map(r => r.label);
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={rows} margin={{ top: 6, right: 10, left: -18, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
        <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip {...tip} formatter={v => [`${num(v)} people`, 'On the register']} />
        {sundays.map(label => (
          <ReferenceLine key={label} x={label} stroke={ROSE} strokeDasharray="2 4"
            strokeOpacity={0.45} />
        ))}
        <Line type="monotone" dataKey="people" stroke={VIOLET} strokeWidth={2.5}
          dot={{ r: 3, fill: VIOLET, strokeWidth: 0 }} activeDot={{ r: 6 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}

/* Hours per person by department, so a department of 40 and one of 4 are
   comparable at a glance. Amber once more than a third of a department's
   hours were beyond the shift. */
export function DepartmentBars({ data, onPick }: {
  data: DeptRow[]; onPick?: (department: string) => void;
}) {
  const rows = [...data].sort((a, b) => b.hoursPerPerson - a.hoursPerPerson).slice(0, 14);
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 30, left: 8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID} horizontal={false} />
        <XAxis type="number" tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
        <YAxis type="category" dataKey="department" width={120} tick={{ ...AXIS, fontSize: 10 }}
          tickLine={false} axisLine={false} />
        <Tooltip {...tip} formatter={v => [`${num(v)} hrs per person`, 'Over the window']} />
        <Bar dataKey="hoursPerPerson" radius={[0, 5, 5, 0]} barSize={15}
          // Recharts types a bar's click argument as its own rectangle shape;
          // the row it was drawn from rides along on it untyped.
          onClick={onPick ? (bar: unknown) => {
            const name = (bar as { department?: string })?.department;
            if (name) onPick(name);
          } : undefined}
          cursor={onPick ? 'pointer' : undefined}>
          {rows.map(r => <Cell key={r.department} fill={r.extraShare > 33 ? AMBER : TEAL} />)}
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
      <BarChart data={rows} margin={{ top: 6, right: 10, left: -18, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
        <XAxis dataKey="label" tick={{ ...AXIS, fontSize: 10 }} tickLine={false}
          axisLine={{ stroke: GRID }} interval={0} angle={-40} textAnchor="end" height={46} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip {...tip} formatter={(v, _n, item) =>
          [`${num(v)} shifts`,
           (item?.payload as { night?: boolean } | undefined)?.night ? 'Night start' : 'Day start']} />
        <Bar dataKey="rows" radius={[5, 5, 0, 0]}>
          {rows.map(r => <Cell key={r.label} fill={r.night ? VIOLET : TEAL} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/* Overtime by department, as a share of that department's own hours. A
   different question from the hours-per-person chart and deliberately a
   separate plot. */
export function OvertimeShare({ data }: { data: DeptRow[] }) {
  const rows = [...data].sort((a, b) => b.extraShare - a.extraShare).slice(0, 14);
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 30, left: 8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID} horizontal={false} />
        <XAxis type="number" unit="%" tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
        <YAxis type="category" dataKey="department" width={120} tick={{ ...AXIS, fontSize: 10 }}
          tickLine={false} axisLine={false} />
        <Tooltip {...tip} formatter={v => [`${num(v)}%`, 'Of its own hours']} />
        <Bar dataKey="extraShare" radius={[0, 5, 5, 0]} barSize={15}>
          {rows.map(r => <Cell key={r.department} fill={r.extraShare > 33 ? ROSE : AMBER} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
