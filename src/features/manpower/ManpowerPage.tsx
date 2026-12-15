/* Plant Manpower — the plants' daily manpower register, as a dashboard.

   The register already exists: one row per person per day, kept by hand in
   a workbook per plant per month. Nobody could see it across plants or
   across a week, so the sheet stays the input — upload a day, a week or a
   month and every figure here is worked out from it by the `manpower`
   Django app (manpower/summary.py). Nothing on this page re-derives a
   number the server already answered: a figure on a card, the same figure
   in a chart and the same figure in the table cannot be allowed to
   disagree.

   The one rule worth knowing before reading the code: the register adds up
   two different ways, and both are right.

       working day    Total = shift hours (8.5) + extra hours
       weekly off     Total = extra hours alone

   The weekly off is per person, not per date — a continuous plant rosters
   its off days across the week — and the plant states it in the Remark
   column. See the backend's sheet.py for why the calendar must not decide
   it. */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle, CalendarDays, CheckCircle2, Download, Factory, FileSpreadsheet,
  Filter, Loader2, Moon, Trash2, TriangleAlert, UploadCloud, Users, X,
} from 'lucide-react';

import {
  ManpowerUploadError, deleteUpload, downloadManpowerTemplate, loadDashboard, loadRows,
  uploadRegister, type Dashboard, type Filters, type RegisterRow,
} from './api';
import {
  DepartmentBars, Frame, HeadcountTrend, HoursTrend, ShiftStarts,
} from './ManpowerCharts';

const n0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const n1 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
const hrs = (v: number) => `${n1.format(v)} hrs`;
const day = (iso: string | null) => (iso
  ? new Date(iso + 'T00:00:00').toLocaleDateString('en-IN',
      { day: '2-digit', month: 'short', year: 'numeric' })
  : '—');
const when = (iso: string | null) => (iso
  ? new Date(iso).toLocaleString('en-IN',
      { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
  : '');
const span = (mins: number | null) => (mins == null ? '—'
  : `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`);

/* ------------------------------------------------------------------ tiles */

function Tile({ label, value, sub, tone = 'slate', icon: Icon, onClick, active }: {
  label: string; value: string; sub?: string;
  tone?: 'slate' | 'teal' | 'amber' | 'violet' | 'rose';
  icon: React.ComponentType<{ className?: string }>;
  onClick?: () => void; active?: boolean;
}) {
  const tones = {
    slate:  'text-slate-700 bg-slate-50 ring-slate-200',
    teal:   'text-teal-700 bg-teal-50 ring-teal-200',
    amber:  'text-amber-700 bg-amber-50 ring-amber-200',
    violet: 'text-violet-700 bg-violet-50 ring-violet-200',
    rose:   'text-rose-700 bg-rose-50 ring-rose-200',
  }[tone];
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick}
      className={`text-left rounded-2xl bg-white ring-1 p-4 transition-all
                 ${active ? 'ring-2 ring-amber-400 shadow-sm' : 'ring-slate-200'}
                 ${onClick ? 'hover:ring-slate-300 hover:shadow-sm' : ''}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{label}</p>
        <span className={`w-7 h-7 grid place-items-center rounded-lg ring-1 ${tones}`}>
          <Icon className="w-3.5 h-3.5" />
        </span>
      </div>
      <p className="mt-2 text-2xl font-black text-slate-900 tabular-nums">{value}</p>
      {sub && <p className="text-[11px] text-slate-500 mt-0.5">{sub}</p>}
    </Tag>
  );
}

/* ------------------------------------------------------------------- page */

export function ManpowerPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [rows, setRows] = useState<RegisterRow[]>([]);
  const [rowInfo, setRowInfo] = useState({ total: 0, truncated: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const [filters, setFilters] = useState<Filters>({});
  /* Only the flagged rows. A toggle on the "Needs a look" tile, because
     that is the question the tile raises. */
  const [onlyFlagged, setOnlyFlagged] = useState(false);

  const [unit, setUnit] = useState('');
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const filePicker = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async (f: Filters, flagged: boolean) => {
    setLoading(true);
    setError('');
    try {
      const [dash, table] = await Promise.all([
        loadDashboard(f),
        loadRows({ ...f, flagged }),
      ]);
      setData(dash);
      setRows(table.rows);
      setRowInfo({ total: table.total, truncated: table.truncated });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the manpower figures.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(filters, onlyFlagged); }, [refresh, filters, onlyFlagged]);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setProblems([]);
    setError('');
    setNote('');
    try {
      const result = await uploadRegister(file, unit);
      setNote(result.flagged
        ? `${result.message} ${result.flagged} row${result.flagged === 1 ? '' : 's'} need a look.`
        : `${result.message} Every row adds up.`);
      await refresh(filters, onlyFlagged);
    } catch (e) {
      if (e instanceof ManpowerUploadError) {
        setError(e.message);
        setProblems(e.problems);
      } else {
        setError(e instanceof Error ? e.message : 'Upload failed.');
      }
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(id: number, name: string) {
    if (!window.confirm(`Remove “${name}” and all of its rows? This cannot be undone.`)) return;
    try {
      setNote(await deleteUpload(id));
      await refresh(filters, onlyFlagged);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not remove that upload.');
    }
  }

  const head = data?.headline;
  /* An empty panel reads as broken, so each one is hidden rather than
     rendered with nothing in it. */
  const hasData = !!data && !data.empty;

  return (
    <div className="space-y-5">
      {/* ------------------------------------------------------- header */}
      <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-5 text-white">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 grid place-items-center rounded-lg bg-amber-500/20 ring-1 ring-amber-400/30">
                <Factory className="w-4 h-4 text-amber-300" />
              </span>
              <h2 className="text-lg font-black">Plant Manpower</h2>
            </div>
            <p className="text-[12px] text-slate-300 mt-1.5 max-w-2xl">
              The daily manpower register, from every plant, in one place. Upload the day,
              the week or the month — hours, overtime, night shifts and weekly-off working
              are added up here. {head?.from && (
                <span className="text-amber-200 font-semibold">
                  Showing {day(head.from)} to {day(head.to)}.
                </span>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input value={unit} onChange={e => setUnit(e.target.value)} id="manpower-unit"
              placeholder="Plant / unit (optional)"
              className="w-44 px-3 py-2 rounded-lg bg-white/10 ring-1 ring-white/20 text-[12px]
                         placeholder:text-slate-400 focus:outline-none focus:ring-amber-400/60" />
            <button onClick={() => void downloadManpowerTemplate()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 ring-1
                         ring-white/20 text-[12px] font-bold hover:bg-white/20 transition">
              <Download className="w-3.5 h-3.5" />Template
            </button>
            <button onClick={() => filePicker.current?.click()} disabled={busy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500
                         text-[12px] font-bold text-slate-900 hover:bg-amber-400 transition
                         disabled:opacity-60">
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    : <UploadCloud className="w-3.5 h-3.5" />}
              {busy ? 'Reading…' : 'Upload register'}
            </button>
            <input ref={filePicker} type="file" accept=".xlsx,.csv" className="hidden"
              onChange={e => void onFile(e)} id="manpower-file" />
          </div>
        </div>
      </div>

      {/* ------------------------------------------------- messages */}
      {note && (
        <div className="flex items-start gap-2 rounded-xl bg-teal-50 ring-1 ring-teal-200 px-4 py-3">
          <CheckCircle2 className="w-4 h-4 text-teal-600 mt-0.5 flex-shrink-0" />
          <p className="text-[12px] font-semibold text-teal-900 flex-1">{note}</p>
          <button onClick={() => setNote('')} className="text-teal-700 hover:text-teal-900">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-rose-50 ring-1 ring-rose-200 px-4 py-3">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 mt-0.5 flex-shrink-0" />
            <p className="text-[12px] font-semibold text-rose-900 flex-1">{error}</p>
            <button onClick={() => { setError(''); setProblems([]); }}
              className="text-rose-700 hover:text-rose-900"><X className="w-3.5 h-3.5" /></button>
          </div>
          {problems.length > 0 && (
            <ul className="mt-2 pl-6 space-y-0.5 max-h-48 overflow-y-auto">
              {problems.map((p, i) => (
                <li key={i} className="text-[11px] text-rose-800 list-disc">{p}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* --------------------------------------------------- filters */}
      {hasData && (
        <div className="rounded-2xl bg-white ring-1 ring-slate-200 p-3 flex flex-wrap items-end gap-3">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-500
                           uppercase tracking-wider pb-2">
            <Filter className="w-3.5 h-3.5" />Filters
          </span>
          <Field label="From">
            <input type="date" id="manpower-from" value={filters.from || ''}
              onChange={e => setFilters(f => ({ ...f, from: e.target.value }))} className={INPUT} />
          </Field>
          <Field label="To">
            <input type="date" id="manpower-to" value={filters.to || ''}
              onChange={e => setFilters(f => ({ ...f, to: e.target.value }))} className={INPUT} />
          </Field>
          {data!.filters.departments.length > 0 && (
            <Field label="Department">
              <select id="manpower-dept" value={filters.department || ''}
                onChange={e => setFilters(f => ({ ...f, department: e.target.value }))}
                className={INPUT}>
                <option value="">All departments</option>
                {data!.filters.departments.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </Field>
          )}
          {data!.filters.units.length > 0 && (
            <Field label="Plant">
              <select id="manpower-plant" value={filters.unit || ''}
                onChange={e => setFilters(f => ({ ...f, unit: e.target.value }))} className={INPUT}>
                <option value="">All plants</option>
                {data!.filters.units.map(u => <option key={u} value={u}>{u}</option>)}
              </select>
            </Field>
          )}
          {(filters.from || filters.to || filters.department || filters.unit || onlyFlagged) && (
            <button onClick={() => { setFilters({}); setOnlyFlagged(false); }}
              className="px-3 py-2 rounded-lg text-[11px] font-bold text-slate-600 bg-slate-100
                         hover:bg-slate-200 transition">Clear</button>
          )}
          {loading && <Loader2 className="w-4 h-4 animate-spin text-slate-400 mb-2" />}
        </div>
      )}

      {/* --------------------------------------------------- nothing yet */}
      {!loading && data?.empty && (
        <div className="rounded-2xl bg-white ring-1 ring-slate-200 p-10 text-center">
          <FileSpreadsheet className="w-9 h-9 mx-auto text-slate-300" />
          <h3 className="mt-3 text-[15px] font-black text-slate-800">No register loaded yet</h3>
          <p className="mt-1.5 text-[12px] text-slate-500 max-w-md mx-auto">
            Download the template, or upload the register the plant already keeps — an .xlsx
            or a .csv with one row per person per day. The column headings are matched
            loosely, so the plant's own sheet usually uploads as it is.
          </p>
          <button onClick={() => void downloadManpowerTemplate()}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900
                       text-white text-[12px] font-bold hover:bg-slate-800 transition">
            <Download className="w-3.5 h-3.5" />Download the template
          </button>
        </div>
      )}

      {/* ------------------------------------------------------ figures */}
      {hasData && head && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            <Tile label="People" value={n0.format(head.people)} icon={Users}
              sub={`${n0.format(head.rows)} rows over ${head.days} day${head.days === 1 ? '' : 's'}`} />
            <Tile label="Hours worked" value={n0.format(head.totalHours)} icon={CalendarDays}
              tone="teal" sub={`${n1.format(head.avgHoursPerDay)} hrs a day on average`} />
            <Tile label="Beyond the shift" value={`${n1.format(head.extraShare)}%`} icon={TriangleAlert}
              tone="amber" sub={`${hrs(head.extraHours)} of overtime`} />
            <Tile label="Worked on a weekly off" value={n0.format(head.weekOffRows)} icon={CalendarDays}
              tone="rose" sub={`${hrs(head.weekOffHours)} on off days`} />
            <Tile label="Night shifts" value={n0.format(data!.shifts.night)} icon={Moon}
              tone="violet" sub={`${n0.format(data!.shifts.day)} day shifts`} />
            <Tile label="Needs a look" value={n0.format(head.flagged)} icon={AlertTriangle}
              tone={head.flagged ? 'amber' : 'teal'} active={onlyFlagged}
              onClick={head.flagged ? () => setOnlyFlagged(v => !v) : undefined}
              sub={head.flagged ? (onlyFlagged ? 'Showing these only — click to clear'
                                               : 'Click to show only these rows')
                                : 'Every row adds up'} />
          </div>

          <p className="text-[11px] text-slate-500 px-1">
            <strong className="text-slate-700">How the hours add up.</strong> On a working day
            the total is the rostered shift plus the extra hours. On a weekly off it is the extra
            hours alone, because the person was not on shift at all. The weekly off is per
            person, not per date, and is taken from what the plant wrote in the Remark column —
            on 01-11-2026, itself a Sunday, one department marked its rows "Sunday" and another
            worked a normal day.
          </p>

          {/* ------------------------------------------------- charts */}
          <div className="grid lg:grid-cols-2 gap-4">
            <Frame title="Hours day by day"
              note="On shift and beyond shift, stacked. Both are hours, so they share one axis.">
              <HoursTrend data={data!.byDate} />
            </Frame>
            <Frame title="People on the register each day"
              note="A head-count, so it has its own chart rather than a second axis.">
              <HeadcountTrend data={data!.byDate} />
            </Frame>
            <Frame title="Hours per person, by department"
              note="Amber where more than a third of the department's hours were beyond the shift.">
              <DepartmentBars data={data!.byDepartment} />
            </Frame>
            <Frame title="When shifts start"
              note={data!.shifts.unknown
                ? `Violet is a night start. ${data!.shifts.unknown} row${data!.shifts.unknown === 1 ? '' : 's'} had a shift time that could not be read and are not plotted.`
                : 'Violet is a night start (18:00 onwards, or before 06:00).'}>
              <ShiftStarts shifts={data!.shifts} />
            </Frame>
          </div>

          {/* ---------------------------------------- what needs a look */}
          {data!.issues.length > 0 && (
            <div className="rounded-2xl bg-white ring-1 ring-amber-200 p-4">
              <h3 className="text-[13px] font-bold text-slate-800 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-500" />What needs a look
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Nothing here was rejected — the register is a record of what the plant filed, and
                a row that disagrees with itself is the most useful thing on this page.
              </p>
              <div className="mt-3 grid md:grid-cols-2 gap-2">
                {data!.issues.map(i => (
                  <div key={i.key} className="flex items-start gap-3 rounded-xl bg-amber-50/60
                                              ring-1 ring-amber-100 px-3 py-2.5">
                    <span className="text-[15px] font-black text-amber-700 tabular-nums min-w-[2.5rem]">
                      {n0.format(i.rows)}
                    </span>
                    <div>
                      <p className="text-[12px] font-bold text-slate-800">{i.label}</p>
                      <p className="text-[11px] text-slate-500">{i.why}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ------------------------------------------- by department */}
          <Table title="By department" cols={['Department', 'People', 'Rows', 'Hours',
                                              'Beyond shift', 'Per person', 'Off-day shifts']}>
            {data!.byDepartment.map(d => (
              <tr key={d.department} className="border-t border-slate-100 hover:bg-slate-50">
                <Td bold>{d.department}</Td>
                <Td num>{n0.format(d.people)}</Td>
                <Td num>{n0.format(d.rows)}</Td>
                <Td num>{n1.format(d.totalHours)}</Td>
                <Td num>
                  {n1.format(d.extraHours)}
                  <span className={`ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded
                    ${d.extraShare > 33 ? 'bg-amber-100 text-amber-700'
                                        : 'bg-slate-100 text-slate-500'}`}>
                    {n1.format(d.extraShare)}%
                  </span>
                </Td>
                <Td num>{n1.format(d.hoursPerPerson)}</Td>
                <Td num>{d.weekOffRows ? n0.format(d.weekOffRows) : '—'}</Td>
              </tr>
            ))}
          </Table>

          {/* ----------------------------------------------- by person */}
          <Table title="Most overtime, by person"
            note="Sorted by hours beyond the shift. Off days are days they came in on their weekly off."
            cols={['Name', 'Emp No', 'Department', 'Days', 'Hours', 'Beyond shift',
                   'Off days', 'Nights', 'Longest day']}>
            {data!.byPerson.slice(0, 40).map((p, i) => (
              <tr key={`${p.code}-${p.name}-${i}`} className="border-t border-slate-100 hover:bg-slate-50">
                <Td bold>{p.name || '—'}</Td>
                <Td>{p.code || <span className="text-amber-600 font-semibold">not given</span>}</Td>
                <Td>{p.department}</Td>
                <Td num>{p.days}</Td>
                <Td num>{n1.format(p.totalHours)}</Td>
                <Td num>{n1.format(p.extraHours)}</Td>
                <Td num>{p.weekOffDays ? <span className="text-rose-600 font-bold">{p.weekOffDays}</span> : '—'}</Td>
                <Td num>{p.nights || '—'}</Td>
                <Td num>{n1.format(p.longestDay)}</Td>
              </tr>
            ))}
          </Table>

          {/* ------------------------------------------- the register */}
          <Table
            title={onlyFlagged ? 'The rows that need a look' : 'The register'}
            note={`${n0.format(rowInfo.total)} row${rowInfo.total === 1 ? '' : 's'}`
                  + (rowInfo.truncated ? `, showing the first ${n0.format(rows.length)}. Narrow the dates to see the rest.` : '.')}
            cols={['Date', 'Name', 'Emp No', 'Department', 'Designation', 'Shift',
                   'On site', 'Shift hrs', 'Extra', 'Total', 'Remark']}>
            {rows.map(r => (
              <tr key={r.id}
                className={`border-t border-slate-100 hover:bg-slate-50
                           ${r.issues.length ? 'bg-amber-50/40' : ''}`}>
                <Td>{day(r.date)}</Td>
                <Td bold>
                  {r.name}
                  {r.issues.length > 0 && (
                    <span className="block text-[10px] text-amber-700 font-semibold mt-0.5">
                      {r.issues.join(' ')}
                    </span>
                  )}
                </Td>
                <Td>{r.code || <span className="text-amber-600 font-semibold">—</span>}</Td>
                <Td>{r.department || '—'}</Td>
                <Td>{r.designation || '—'}</Td>
                <Td>{r.shiftText || '—'}</Td>
                <Td num>{span(r.spanMinutes)}</Td>
                <Td num>{n1.format(r.shiftHours)}</Td>
                <Td num>{n1.format(r.extraHours)}</Td>
                <Td num bold>{n1.format(r.totalHours)}</Td>
                <Td>
                  {r.weekOff
                    ? <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100
                                       text-rose-700">{r.remark || 'Weekly off'}</span>
                    : (r.remark || '—')}
                </Td>
              </tr>
            ))}
          </Table>
        </>
      )}

      {/* ------------------------------------------------------ uploads */}
      {!!data?.uploads.length && (
        <Table title="Uploads" cols={['File', 'Plant', 'Covers', 'Rows', 'Uploaded by', 'When', '']}>
          {data.uploads.map(u => (
            <tr key={u.id} className="border-t border-slate-100 hover:bg-slate-50">
              <Td bold>{u.fileName || 'register'}</Td>
              <Td>{u.unit || '—'}</Td>
              <Td>{u.firstDate === u.lastDate ? day(u.firstDate)
                                              : `${day(u.firstDate)} – ${day(u.lastDate)}`}</Td>
              <Td num>{n0.format(u.rowCount)}</Td>
              <Td>{u.uploadedBy || '—'}</Td>
              <Td>{when(u.uploadedAt)}</Td>
              <Td>
                {u.canDelete && (
                  <button onClick={() => void onDelete(u.id, u.fileName || 'register')}
                    title="Remove this upload and all of its rows"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px]
                               font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 transition">
                    <Trash2 className="w-3 h-3" />Remove
                  </button>
                )}
              </Td>
            </tr>
          ))}
        </Table>
      )}

      {loading && !data && (
        <div className="py-16 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-slate-400 mx-auto" />
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------- small pieces */

const INPUT = 'px-2.5 py-2 rounded-lg ring-1 ring-slate-200 text-[12px] text-slate-700 '
            + 'focus:outline-none focus:ring-2 focus:ring-amber-400/60 bg-white';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</span>
      {children}
    </label>
  );
}

/* The horizontal scroller is paired with overflow-y-hidden: per the CSS
   spec a non-visible overflow-x forces overflow-y to auto, which paints a
   second vertical scrollbar beside the shell's own. */
function Table({ title, note, cols, children }: {
  title: string; note?: string; cols: string[]; children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl bg-white ring-1 ring-slate-200 overflow-hidden">
      <div className="px-4 pt-4 pb-2">
        <h3 className="text-[13px] font-bold text-slate-800">{title}</h3>
        {note && <p className="text-[11px] text-slate-500 mt-0.5">{note}</p>}
      </div>
      <div className="overflow-x-auto overflow-y-hidden">
        <table className="w-full text-[12px]">
          <thead>
            <tr className="bg-slate-50">
              {cols.map((c, i) => (
                <th key={c + i}
                  className="px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wider
                             text-slate-500 whitespace-nowrap">{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </div>
  );
}

function Td({ children, num, bold }: { children: React.ReactNode; num?: boolean; bold?: boolean }) {
  return (
    <td className={`px-3 py-2 align-top whitespace-nowrap
                   ${num ? 'text-right tabular-nums' : ''}
                   ${bold ? 'font-bold text-slate-800' : 'text-slate-600'}`}>{children}</td>
  );
}
