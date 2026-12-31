/* Who is actually on the floor, person by person, with today's punch.
 *
 * **The punch columns are drawn from the payload, never from a right checked
 * here.** A supervisor without the attendance right gets rows with no
 * `inTime` key at all and `canSeeTimes: false`; this screen reads that flag
 * and the columns simply do not exist. Do not fall back to `?? '—'` on a
 * missing time — that turns "you may not see this" into "they did not swipe",
 * which is an accusation about a named colleague.
 *
 * **Lateness is only ever shown where it means something.** It is measured
 * against the 09:30 general-shift start, so a night-shift punch is never
 * called late. Where the feed carries no shift column at all the figure is
 * marked assumed on screen, because then nothing can say which shift anybody
 * was on.
 *
 * **Cards count the scope, the table counts the filter.** The KPI tiles read
 * the whole board and the table reads what the toolbar left, so clicking one
 * card never zeroes the others and there is always something left to click.
 *
 * **A person opens in a drawer.** Three thousand rows of eight columns can
 * never carry a full punch history, a shift, a category and a designation at
 * once; the row carries what is scanned and the drawer carries the rest. */
import { useMemo, useState } from 'react';
import {
  AlarmClock, CalendarDays, CheckCircle2, Clock, DoorOpen, Download, Layers, PieChart, RefreshCw, Rows3, Search, UserX, Users,
} from 'lucide-react';
import type { Me, WorkerRow, WorkforceBoard } from './api';
import {
  Banner, Card, Chip, Donut, Drawer, Empty, Histogram, HUE, iso, KeyRow, MiniBar, Picker,
  Segmented, SortHead, Tile, Toolbar, useSort,
} from './ui';

type Flag = 'present' | 'absent' | 'late' | 'onFloor';
type Col = 'name' | 'department' | 'designation' | 'shift' | 'inTime' | 'hours';
type Group = 'none' | 'department' | 'shift';

const PAGE = 150;
const ALL = '__all__';

export default function WorkforceScreen({
  data, me, day, onDay, onSearch, search, busy, onRefresh, onExport,
}: {
  data: WorkforceBoard; me: Me; day: string; onDay: (d: string) => void;
  search: string; onSearch: (s: string) => void; busy: boolean; onRefresh: () => void;
  /* Absent unless this person may export. The CSV asks the same two
     questions the screen does — the server refuses a board of named people
     without the people right, and leaves the punch columns out without the
     attendance one. */
  onExport?: () => void;
}) {
  const [flag, setFlag] = useState<Flag | null>(null);
  const [dept, setDept] = useState<string>(ALL);
  const [shift, setShift] = useState<string>(ALL);
  const [group, setGroup] = useState<Group>('none');
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<WorkerRow | null>(null);
  const { by, dir, onSort, sign } = useSort<Col>('name', 'asc');
  const times = data.canSeeTimes;

  /* Built from the rows actually present rather than from the department
     master: a facet offering twenty departments where the board holds three
     is a dropdown that mostly answers "nobody". */
  const depts = useMemo(() => {
    const seen = new Map<string, number>();
    for (const p of data.people) {
      const k = p.department || '';
      seen.set(k, (seen.get(k) ?? 0) + 1);
    }
    return [...seen.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [data.people]);

  const shifts = useMemo(() => {
    const seen = new Map<string, number>();
    for (const p of data.people) if (p.shift) seen.set(p.shift, (seen.get(p.shift) ?? 0) + 1);
    return [...seen.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [data.people]);

  const rows = useMemo(() => {
    const list = data.people.filter((p) => {
      if (dept !== ALL && (p.department || '') !== dept) return false;
      if (shift !== ALL && p.shift !== shift) return false;
      if (!flag) return true;
      if (flag === 'present') return p.present === true;
      if (flag === 'absent') return p.present === false;
      if (flag === 'late') return p.late === true;
      return p.present === true && !p.outTime;
    });
    const key = (p: WorkerRow): string | number => {
      switch (by) {
        case 'department': return p.department || '';
        case 'designation': return p.designation || '';
        case 'shift': return p.shift || '';
        /* Blank sorts last in both directions rather than ahead of 06:00 —
           "no punch" is not an early arrival. */
        case 'inTime': return p.inTime || '~';
        case 'hours': return p.hours ?? -1;
        default: return p.name || '';
      }
    };
    return [...list].sort((a, b) => {
      const x = key(a); const y = key(b);
      if (typeof x === 'number' && typeof y === 'number') return sign * (x - y);
      return sign * String(x).localeCompare(String(y));
    });
  }, [data.people, dept, shift, flag, by, sign]);

  /* Grouping is applied after the sort, so the order inside a group is the
     order the column asked for. */
  const groups = useMemo(() => {
    if (group === 'none') return null;
    const out = new Map<string, WorkerRow[]>();
    for (const p of rows) {
      const k = (group === 'department' ? p.department : p.shift) || 'Not recorded';
      const list = out.get(k);
      if (list) list.push(p); else out.set(k, [p]);
    }
    return [...out.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [rows, group]);

  const s = data.summary;
  const toggle = (f: Flag) => { setFlag(flag === f ? null : f); setShown(PAGE); };
  const narrowed = rows.length !== data.people.length;
  const clear = () => { setFlag(null); setDept(ALL); setShift(ALL); setShown(PAGE); };
  const index = open ? rows.findIndex((p) => (p.code || p.name) === (open.code || open.name)) : -1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
          Day
          <div className="flex items-center gap-1.5 mt-0.5">
            <CalendarDays className="w-3.5 h-3.5 text-slate-400" />
            <input type="date" value={day} max={iso(new Date())}
              onChange={(e) => onDay(e.target.value)}
              className="rounded-lg ring-1 ring-slate-200 px-2 py-1.5 text-[12.5px]
                font-semibold text-slate-700" />
          </div>
        </label>
        <label className="flex-1 min-w-[200px] text-[10.5px] font-bold uppercase
          tracking-wide text-slate-500">
          Name or employee number
          <div className="relative mt-0.5">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2
              -translate-y-1/2" />
            <input value={search} onChange={(e) => onSearch(e.target.value)}
              placeholder="Nobody in particular"
              className="w-full rounded-lg ring-1 ring-slate-200 pl-8 pr-2.5 py-1.5
                text-[12.5px] font-medium text-slate-800 outline-none
                focus:ring-2 focus:ring-slate-400" />
          </div>
        </label>
        <button type="button" onClick={onRefresh} disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-lg ring-1 ring-slate-200 bg-white
            px-2.5 py-2 text-[11.5px] font-bold text-slate-600 hover:bg-slate-50
            disabled:opacity-50">
          <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />Refresh
        </button>
        {onExport && (
          <button type="button" onClick={onExport}
            className="inline-flex items-center gap-1.5 rounded-lg ring-1 ring-slate-200 bg-white
              px-2.5 py-2 text-[11.5px] font-bold text-slate-600 hover:bg-slate-50">
            <Download className="w-3.5 h-3.5" />CSV
          </button>
        )}
      </div>

      {data.partial && (
        <Banner kind="warn">
          The punch feed could not be read, so this is the directory: names and departments only,
          with no punches at all. Nobody below is marked absent, because nothing here can say
          whether they swiped in.
        </Banner>
      )}

      {times && s && (
        <div className="flex flex-wrap gap-3">
          <Tile icon={Users} label="In scope" value={s.total}
            hint={me.plantWide ? 'the whole plant'
              : me.scopeDepartments.join(', ') || 'your department'}
            tone="border-l-slate-400" />
          <Tile icon={CheckCircle2} label="Swiped in" value={s.present}
            hint={`${s.total ? Math.round((100 * s.present) / s.total) : 0}% of the list`}
            tone="border-l-teal-600" onClick={() => toggle('present')}
            active={flag === 'present'} />
          <Tile icon={UserX} label="No punch" value={s.absent} hint="nothing recorded today"
            tone="border-l-rose-500" onClick={() => toggle('absent')} active={flag === 'absent'} />
          <Tile icon={AlarmClock} label="In after 09:30" value={s.late}
            hint={data.hasShiftColumn ? 'general shift only' : 'shift unknown — assumed'}
            tone="border-l-amber-500" onClick={() => toggle('late')} active={flag === 'late'} />
          <Tile icon={DoorOpen} label="Still on the floor" value={s.onFloor}
            hint={`${s.completed} have punched out`}
            tone="border-l-violet-500" onClick={() => toggle('onFloor')}
            active={flag === 'onFloor'} />
        </div>
      )}

      {!times && (
        <Banner kind="info">
          You can see who is on the roll, not when they came in. Punch times need the
          "See punch in and punch out" right, which an administrator grants under Access.
        </Banner>
      )}

      {times && s && (
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <Card icon={Clock} tone="teal" title="When people arrived"
            subtitle="Each column is a quarter of an hour. Hover one to read it.">
            <Histogram data={s.arrivals} mark="09:30" markLabel="shift starts" />
            <p className="mt-2 text-[11px] text-slate-500">
              {s.averageHours != null
                ? `Average on site, of the ${s.completed} who have punched out: ${s.averageHours} hours.`
                : 'Nobody has punched out yet, so there is no time on site to average.'}
            </p>
          </Card>
          <Card icon={PieChart} tone="violet" title="How the day stands"
            subtitle="Everybody in scope, by what the feed says about them right now.">
            <Donut centre={s.total} caption="in scope"
              parts={[
                { label: 'Still on the floor', value: s.onFloor, hue: HUE.violet },
                { label: 'Punched out', value: s.completed, hue: HUE.teal },
                { label: 'No punch', value: s.absent, hue: HUE.rose },
              ]} />
            <p className="mt-3 text-[11px] text-slate-500 leading-relaxed">
              Lateness is not a slice here — somebody who came in late is also on the floor or
              gone home, and one person cannot sit in two parts of one whole.
              {s.late > 0 && ` ${s.late} of them came in after 09:30.`}
            </p>
          </Card>
        </div>
      )}

      {data.unmatched.length > 0 && (
        <Banner kind="warn">
          {data.unmatched.reduce((n, u) => n + u.people, 0)} people are filed under a department
          that matches nothing in the master. They are in the list below with no department
          against them, never dropped.
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {data.unmatched.map((u) => (
              <li key={u.department}>
                <Chip tone="bg-white text-amber-900 ring-amber-300">{u.department} · {u.people}</Chip>
              </li>
            ))}
          </ul>
        </Banner>
      )}

      <Toolbar count={rows.length} of={data.people.length} onClear={clear}
        extra={(
          <Segmented<Group> value={group} onChange={setGroup} label="Group the list"
            options={[
              { value: 'none', label: 'Flat', icon: Rows3 },
              { value: 'department', label: 'By department', icon: Layers },
              ...(data.hasShiftColumn
                ? [{ value: 'shift' as const, label: 'By shift', icon: Clock }]
                : []),
            ]} />
        )}>
        <Picker value={dept} onChange={setDept} label="Filter by department"
          options={[
            { value: ALL, label: `All departments (${data.people.length})` },
            ...depts.map(([k, n]) => ({ value: k, label: `${k || 'Not in the master'} (${n})` })),
          ]} />
        {data.hasShiftColumn && shifts.length > 0 && (
          <Picker value={shift} onChange={setShift} label="Filter by shift"
            options={[
              { value: ALL, label: 'Any shift' },
              ...shifts.map(([k, n]) => ({ value: k, label: `${k} (${n})` })),
            ]} />
        )}
        {flag && (
          <Chip tone="bg-slate-900 text-white ring-slate-900">
            {flag === 'present' ? 'swiped in' : flag === 'absent' ? 'no punch'
              : flag === 'late' ? 'in after 09:30' : 'still on the floor'}
          </Chip>
        )}
      </Toolbar>

      <Card
        title={narrowed ? `${rows.length} of ${data.count} people` : `${data.count} people`}
        subtitle={`${data.date === iso(new Date()) ? 'Today' : data.date}`
          + `${narrowed ? ' · narrowed by the filters above' : ''} · press a row to open it`}
      >
        {rows.length === 0 ? (
          <Empty>Nobody in your scope matches that.</Empty>
        ) : groups ? (
          <div className="space-y-4">
            {groups.map(([name, people]) => (
              <div key={name}>
                <div className="flex items-center gap-2 mb-1.5">
                  <h4 className="text-[12px] font-black text-slate-800">{name}</h4>
                  <span className="text-[11px] font-bold tabular-nums text-slate-400">
                    {people.length}
                  </span>
                  <div className="flex-1 max-w-[180px]">
                    <MiniBar value={people.length} max={groups[0][1].length} />
                  </div>
                </div>
                <PeopleTable rows={people.slice(0, PAGE)} times={times}
                  shiftColumn={data.hasShiftColumn} by={by} dir={dir} onSort={onSort}
                  onOpen={setOpen} />
                {people.length > PAGE && (
                  <p className="mt-1.5 text-[11px] text-slate-400">
                    {people.length - PAGE} more in this group — narrow the filters to see them.
                  </p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <>
            <PeopleTable rows={rows.slice(0, shown)} times={times}
              shiftColumn={data.hasShiftColumn} by={by} dir={dir} onSort={onSort}
              onOpen={setOpen} />
            {rows.length > shown && (
              <button type="button" onClick={() => setShown(shown + PAGE)}
                className="mt-3 w-full rounded-lg ring-1 ring-slate-200 py-2 text-[12px]
                  font-bold text-slate-600 hover:bg-slate-50">
                Show {Math.min(PAGE, rows.length - shown)} more
              </button>
            )}
          </>
        )}
      </Card>

      {open && (
        <PersonDrawer p={open} times={times} day={data.date} onClose={() => setOpen(null)}
          step={(n) => { const next = rows[index + n]; if (next) setOpen(next); }}
          hasPrev={index > 0} hasNext={index >= 0 && index < rows.length - 1}
          position={index >= 0 ? `${index + 1} of ${rows.length}` : ''} />
      )}
    </div>
  );
}

function PeopleTable({ rows, times, shiftColumn, by, dir, onSort, onOpen }: {
  rows: WorkerRow[]; times: boolean; shiftColumn: boolean;
  by: Col; dir: 'asc' | 'desc'; onSort: (c: Col) => void;
  onOpen: (p: WorkerRow) => void;
}) {
  return (
    <div className="overflow-x-auto overflow-y-hidden">
      <table className="w-full text-[12.5px]">
        <thead>
          <tr>
            <SortHead col="name" by={by} dir={dir} onSort={onSort}>Name</SortHead>
            <SortHead col="department" by={by} dir={dir} onSort={onSort}>Department</SortHead>
            <SortHead col="designation" by={by} dir={dir} onSort={onSort}>Designation</SortHead>
            {shiftColumn && <SortHead col="shift" by={by} dir={dir} onSort={onSort}>Shift</SortHead>}
            {times && <SortHead col="inTime" by={by} dir={dir} onSort={onSort}>In → out</SortHead>}
            {times && <SortHead col="hours" by={by} dir={dir} onSort={onSort} right>On site</SortHead>}
            {times && (
              <th scope="col" className="pb-2 pl-2 text-left text-[10.5px] font-bold
                uppercase tracking-wide text-slate-500">State</th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((p) => (
            <Row key={p.code || p.name} p={p} times={times} shiftColumn={shiftColumn}
              onOpen={() => onOpen(p)} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Row({ p, times, shiftColumn, onOpen }: {
  p: WorkerRow; times: boolean; shiftColumn: boolean; onOpen: () => void;
}) {
  const absent = times && p.present === false;
  return (
    <tr onClick={onOpen} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') onOpen(); }}
      aria-label={`Open ${p.name}`}
      className={`cursor-pointer outline-none transition-colors hover:bg-slate-50
        focus:bg-slate-50 ${absent ? 'bg-rose-50/40' : ''}`}>
      <td className="py-2 pr-2">
        <span className="font-bold text-slate-800">{p.name}</span>
        {p.code && <span className="ml-1.5 text-[10.5px] text-slate-400 tabular-nums">{p.code}</span>}
      </td>
      <td className="py-2 px-2 text-slate-600">
        {p.department || <span className="text-amber-700 font-semibold">not in the master</span>}
      </td>
      <td className="py-2 px-2 text-slate-500">{p.designation || '—'}</td>
      {shiftColumn && <td className="py-2 px-2 text-slate-500">{p.shift || '—'}</td>}
      {times && (
        <td className="py-2 px-2 tabular-nums text-slate-700">
          {p.inTime
            ? <>{p.inTime} <span className="text-slate-300">→</span>{' '}
              {p.outTime || <span className="text-slate-400">still in</span>}</>
            : <span className="text-slate-300">—</span>}
        </td>
      )}
      {times && (
        <td className="py-2 px-2 text-right tabular-nums text-slate-700">
          {p.hours != null ? `${p.hours} h` : <span className="text-slate-300">—</span>}
        </td>
      )}
      {times && (
        <td className="py-2 pl-2">
          <div className="flex flex-wrap gap-1">
            {p.present === false && <Chip tone="bg-rose-50 text-rose-700 ring-rose-200">no punch</Chip>}
            {p.late && (
              <Chip tone="bg-amber-50 text-amber-800 ring-amber-200">
                <Clock className="w-3 h-3" />{p.lateAssumed ? 'late (shift unknown)' : 'late'}
              </Chip>
            )}
            {p.present && !p.outTime && (
              <Chip tone="bg-violet-50 text-violet-700 ring-violet-200">on the floor</Chip>
            )}
            {p.present && p.outTime && !p.late && (
              <Chip tone="bg-teal-50 text-teal-700 ring-teal-200">done</Chip>
            )}
          </div>
        </td>
      )}
    </tr>
  );
}

/* One person's day.
 *
 * The punch block is rendered only where `times` is true — and where it is
 * false the drawer says so in words, rather than showing a block of dashes
 * that reads as a person who did not come in. */
function PersonDrawer({ p, times, day, onClose, step, hasPrev, hasNext, position }: {
  p: WorkerRow; times: boolean; day: string; onClose: () => void;
  step: (n: number) => void; hasPrev: boolean; hasNext: boolean; position: string;
}) {
  return (
    <Drawer open onClose={onClose} title={p.name}
      subtitle={`${p.code || 'no employee number'}${position ? ` · ${position} in this list` : ''}`}
      chips={(
        <>
          {times && p.present === false && (
            <Chip tone="bg-rose-50 text-rose-700 ring-rose-200">no punch today</Chip>
          )}
          {times && p.present && !p.outTime && (
            <Chip tone="bg-violet-50 text-violet-700 ring-violet-200">still on the floor</Chip>
          )}
          {times && p.present && p.outTime && (
            <Chip tone="bg-teal-50 text-teal-700 ring-teal-200">punched out</Chip>
          )}
          {times && p.late && (
            <Chip tone="bg-amber-50 text-amber-800 ring-amber-200">
              {p.lateAssumed ? 'late — shift unknown' : 'in after 09:30'}
            </Chip>
          )}
          {!p.department && (
            <Chip tone="bg-amber-50 text-amber-800 ring-amber-200">not in the master</Chip>
          )}
        </>
      )}
      footer={(
        <>
          <button type="button" onClick={() => step(-1)} disabled={!hasPrev}
            className="rounded-lg ring-1 ring-slate-200 bg-white px-3 py-1.5 text-[12px]
              font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40">
            ← Previous
          </button>
          <button type="button" onClick={() => step(1)} disabled={!hasNext}
            className="rounded-lg ring-1 ring-slate-200 bg-white px-3 py-1.5 text-[12px]
              font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40">
            Next →
          </button>
          <div className="flex-1" />
          <span className="text-[11px] text-slate-400">{day}</span>
        </>
      )}>

      {times && (
        <div className="grid grid-cols-3 gap-2">
          <Slot label="In" value={p.inTime || '—'} />
          <Slot label="Out" value={p.outTime || (p.present ? 'still in' : '—')} />
          <Slot label="On site" value={p.hours != null ? `${p.hours} h` : '—'} />
        </div>
      )}

      <dl>
        <KeyRow k="Department">
          {p.department || <span className="text-amber-700">Not in the master</span>}
        </KeyRow>
        <KeyRow k="Designation">{p.designation}</KeyRow>
        <KeyRow k="Shift">{p.shift}</KeyRow>
        <KeyRow k="Category">{p.category}</KeyRow>
        <KeyRow k="Employee no.">{p.code}</KeyRow>
        {times && p.shiftEnd && <KeyRow k="Shift ends">{p.shiftEnd}</KeyRow>}
      </dl>

      {!times && (
        <p className="rounded-xl bg-slate-50 ring-1 ring-slate-200 px-3 py-2.5
          text-[12px] text-slate-600">
          Punch times are not shown to you. That needs the "See punch in and punch out" right —
          this is not a statement about whether {p.name.split(' ')[0]} came in.
        </p>
      )}

      {times && p.lateAssumed && (
        <p className="rounded-xl bg-amber-50 ring-1 ring-amber-200 px-3 py-2.5
          text-[12px] font-semibold text-amber-900">
          Counted late against the 09:30 general shift, but the feed carries no shift column —
          so nothing here can say which shift this was. Treat it as assumed, not measured.
        </p>
      )}

      {times && p.present === false && (
        <p className="rounded-xl bg-slate-50 ring-1 ring-slate-200 px-3 py-2.5
          text-[12px] text-slate-600">
          Nothing was recorded against this employee number on {day}. That is what the feed
          says; it is not proof of absence — approved leave looks identical here.
        </p>
      )}
    </Drawer>
  );
}

function Slot({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl ring-1 ring-slate-200 px-3 py-2.5">
      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-0.5 text-[17px] font-black tabular-nums leading-none text-slate-900">
        {value}
      </p>
    </div>
  );
}
