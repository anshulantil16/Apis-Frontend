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
 * was on. */
import { useMemo, useState } from 'react';
import {
  AlarmClock, CalendarDays, CheckCircle2, Clock, DoorOpen, Download, RefreshCw,
  Search, UserX, Users,
} from 'lucide-react';
import type { Me, WorkerRow, WorkforceBoard } from './api';
import { Banner, Card, Chip, Empty, Histogram, HUE, iso, Tile } from './ui';

type Flag = 'present' | 'absent' | 'late' | 'onFloor';

const PAGE = 150;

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
  const [shown, setShown] = useState(PAGE);
  const times = data.canSeeTimes;

  /* The cards count every row in scope; the table counts the flag. Reading the
     cards off the filtered set zeroes every other card the moment one is
     clicked, leaving nothing to click next. */
  const rows = useMemo(() => {
    if (!flag) return data.people;
    return data.people.filter((p) => {
      if (flag === 'present') return p.present === true;
      if (flag === 'absent') return p.present === false;
      if (flag === 'late') return p.late === true;
      return p.present === true && !p.outTime;
    });
  }, [data.people, flag]);

  const s = data.summary;
  const toggle = (f: Flag) => { setFlag(flag === f ? null : f); setShown(PAGE); };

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
        <label className="flex-1 min-w-[200px] text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
          Name or employee number
          <div className="relative mt-0.5">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input value={search} onChange={(e) => onSearch(e.target.value)}
              placeholder="Nobody in particular"
              className="w-full rounded-lg ring-1 ring-slate-200 pl-8 pr-2.5 py-1.5
                text-[12.5px] font-medium text-slate-800" />
          </div>
        </label>
        <button type="button" onClick={onRefresh} disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-lg ring-1 ring-slate-200
            px-2.5 py-2 text-[11.5px] font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50">
          <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />Refresh
        </button>
        {onExport && (
          <button type="button" onClick={onExport}
            className="inline-flex items-center gap-1.5 rounded-lg ring-1 ring-slate-200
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
            hint={me.plantWide ? 'the whole plant' : me.scopeDepartments.join(', ') || 'your department'}
            tone="border-l-slate-400" />
          <Tile icon={CheckCircle2} label="Swiped in" value={s.present}
            hint={`${s.total ? Math.round((100 * s.present) / s.total) : 0}% of the list`}
            tone="border-l-teal-600" onClick={() => toggle('present')} active={flag === 'present'} />
          <Tile icon={UserX} label="No punch" value={s.absent} hint="nothing recorded today"
            tone="border-l-rose-500" onClick={() => toggle('absent')} active={flag === 'absent'} />
          <Tile icon={AlarmClock} label="In after 09:30" value={s.late}
            hint={data.hasShiftColumn ? 'general shift only' : 'shift unknown — assumed'}
            tone="border-l-amber-500" onClick={() => toggle('late')} active={flag === 'late'} />
          <Tile icon={DoorOpen} label="Still on the floor" value={s.onFloor}
            hint={`${s.completed} have punched out`}
            tone="border-l-violet-500" onClick={() => toggle('onFloor')} active={flag === 'onFloor'} />
        </div>
      )}

      {!times && (
        <Banner kind="info">
          You can see who is on the roll, not when they came in. Punch times need the
          "See punch in and punch out" right, which an administrator grants under Access.
        </Banner>
      )}

      {times && s && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="When people arrived"
            subtitle="Each column is a quarter of an hour. Hover one to read it.">
            <Histogram data={s.arrivals} mark="09:30" markLabel="shift starts" />
            <p className="mt-2 text-[11px] text-slate-500">
              {s.averageHours != null
                ? `Average on site, of the ${s.completed} who have punched out: ${s.averageHours} hours.`
                : 'Nobody has punched out yet, so there is no time on site to average.'}
            </p>
          </Card>
          <Card title="Shift split"
            subtitle={data.hasShiftColumn
              ? 'As the attendance feed records it.'
              : 'The feed carries no shift column — nothing here can say which shift anybody is on.'}>
            {data.hasShiftColumn ? (
              <div className="space-y-1.5">
                {s.shifts.map((row) => (
                  <div key={row.shift} className="flex items-center gap-2">
                    <span className="w-28 truncate text-[12px] font-semibold text-slate-700">
                      {row.shift}
                    </span>
                    <div className="flex-1 h-[7px] rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full rounded-full"
                        style={{ width: `${(100 * row.people) / Math.max(1, s.total)}%`,
                          background: HUE.violet }} />
                    </div>
                    <span className="w-8 text-right text-[12.5px] font-black tabular-nums">
                      {row.people}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <Empty>
                Ask whoever administers HRMS to include the shift column in the attendance feed.
                Until then a 05:40 punch and a 09:40 punch cannot be told apart from each other.
              </Empty>
            )}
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

      <Card
        title={flag ? `${rows.length} of ${data.count} people` : `${data.count} people`}
        subtitle={`${data.date === iso(new Date()) ? 'Today' : data.date}${flag ? ' · filtered by the card above' : ''}`}
        right={flag ? (
          <button type="button" onClick={() => setFlag(null)}
            className="rounded-lg ring-1 ring-slate-200 px-2.5 py-1.5 text-[11.5px] font-bold
              text-slate-600 hover:bg-slate-50">
            Clear filter
          </button>
        ) : undefined}
      >
        {rows.length === 0 ? (
          <Empty>Nobody in your scope matches that.</Empty>
        ) : (
          <>
            <div className="overflow-x-auto overflow-y-hidden">
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr className="text-left text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
                    <th className="pb-2 pr-2">Name</th>
                    <th className="pb-2 px-2">Department</th>
                    <th className="pb-2 px-2">Designation</th>
                    {data.hasShiftColumn && <th className="pb-2 px-2">Shift</th>}
                    {times && <th className="pb-2 px-2">In → out</th>}
                    {times && <th className="pb-2 px-2 text-right">On site</th>}
                    {times && <th className="pb-2 pl-2">State</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.slice(0, shown).map((p) => (
                    <Row key={p.code || p.name} p={p} times={times}
                      shiftColumn={data.hasShiftColumn} />
                  ))}
                </tbody>
              </table>
            </div>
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
    </div>
  );
}

function Row({ p, times, shiftColumn }: { p: WorkerRow; times: boolean; shiftColumn: boolean }) {
  const absent = times && p.present === false;
  return (
    <tr className={absent ? 'bg-rose-50/40' : undefined}>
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
            ? <>{p.inTime} <span className="text-slate-300">→</span> {p.outTime || <span className="text-slate-400">still in</span>}</>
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
