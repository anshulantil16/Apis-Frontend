/* Plant Manpower — the plants' daily manpower register, as a dashboard.

   The register already exists: one row per person per day, kept by hand in
   a workbook per plant per month. Nobody could see it across plants or
   across a week, so the sheet stays the input — upload a day, a week or a
   month and every figure here is worked out from it by the `manpower`
   Django app (manpower/summary.py). **Nothing on this page re-derives a
   number the server already answered**: a figure on a tile, the same
   figure in a chart and the same figure in a table cannot be allowed to
   disagree.

   It is six screens behind one filter rail rather than one long scroll.
   Each screen answers one question — how much work, which departments,
   which people, which shifts, what is wrong with the sheet, and the rows
   themselves — and the filters apply to all of them at once, so a plant
   head picks their department once and reads every screen scoped to it.

   The one rule worth knowing before reading the code: the register adds up
   two different ways, and both are right.

       working day    Total = shift hours (8.5) + extra hours
       weekly off     Total = extra hours alone

   The weekly off is per person, not per date — a continuous plant rosters
   its off days across the week — and the plant states it in the Remark
   column. See the backend's sheet.py for why the calendar must not decide
   it. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, BadgeCheck, CalendarDays, CheckCircle2, ClipboardList, Download,
  Factory, FileSpreadsheet, Flame, Gauge, Layers, Loader2, Moon, Search, Sun,
  Timer, Trash2, UploadCloud, Users, X,
} from 'lucide-react';

import {
  ManpowerUploadError, deleteUpload, downloadManpowerTemplate, loadDashboard, loadRows,
  uploadRegister, type Dashboard, type Filters, type RegisterRow,
} from './api';
import {
  DepartmentBars, HeadcountTrend, HoursTrend, OvertimeShare, ShiftStarts,
} from './ManpowerCharts';
import {
  Chart, Meter, Nothing, Panel, Pill, Table, Td, Tile, Tr,
  day, hrs, n0, n1, shortDay, span, when,
} from './ManpowerShell';

type TabId = 'overview' | 'departments' | 'people' | 'shifts' | 'quality' | 'register' | 'uploads';

const TABS: { id: TabId; label: string; icon: typeof Gauge; hint: string }[] = [
  { id: 'overview',    label: 'Overview',     icon: Gauge,           hint: 'How much work, day by day' },
  { id: 'departments', label: 'Departments',  icon: Layers,          hint: 'Which departments carry it' },
  { id: 'people',      label: 'People',       icon: Users,           hint: 'Who is doing the overtime' },
  { id: 'shifts',      label: 'Shifts',       icon: Moon,            hint: 'Day, night and when they start' },
  { id: 'quality',     label: 'Needs a look', icon: AlertTriangle,   hint: 'Rows that do not add up' },
  { id: 'register',    label: 'Register',     icon: ClipboardList,   hint: 'Every row as filed' },
  { id: 'uploads',     label: 'Uploads',      icon: FileSpreadsheet, hint: 'What has been loaded' },
];

type PresetKey = 'all' | '7' | '30' | 'month' | 'last';

type Span = { first: string | null; last: string | null };

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
                       + `-${String(d.getDate()).padStart(2, '0')}`;
/* Parsed as local midnight. `new Date('2026-11-01')` is UTC midnight, which
   in IST is still the 1st but one hour of arithmetic away from it. */
const at = (ymd: string) => new Date(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1,
                                     Number(ymd.slice(8, 10)));

/* The windows people actually ask for, measured against the REGISTER rather
   than against today. A register is uploaded after the period it covers, so
   "the last 7 days" read off today's clock answers nothing at all the moment
   the sheet is a month old — which is the ordinary case, and an empty screen
   is indistinguishable from a plant that filed nothing. Anchored on the last
   day the register holds, every window offered has rows in it. */
function preset(which: PresetKey, span: Span): Filters {
  if (which === 'all' || !span.first || !span.last) return { from: '', to: '' };
  const last = at(span.last), first = at(span.first);
  const clamp = (d: Date) => iso(d < first ? first : d);
  if (which === 'month') {
    return { from: clamp(new Date(last.getFullYear(), last.getMonth(), 1)), to: span.last };
  }
  if (which === 'last') {
    return { from: clamp(new Date(last.getFullYear(), last.getMonth() - 1, 1)),
             to: iso(new Date(last.getFullYear(), last.getMonth(), 0)) };
  }
  const back = new Date(last);
  back.setDate(back.getDate() - (Number(which) - 1));
  return { from: clamp(back), to: span.last };
}

/* Only the windows that actually land on rows. A register covering one week
   has no "last 30 days" worth offering — it would be the All button under a
   second name — and one covering a single month has no month before it. */
function presetOptions(span: Span): { k: PresetKey; label: string }[] {
  const options: { k: PresetKey; label: string }[] = [{ k: 'all', label: 'All' }];
  if (!span.first || !span.last) return options;
  const days = Math.round((at(span.last).getTime() - at(span.first).getTime()) / 86400000) + 1;
  for (const k of ['7', '30'] as PresetKey[]) {
    if (days > Number(k)) options.push({ k, label: `Last ${k}d` });
  }
  for (const k of ['month', 'last'] as PresetKey[]) {
    const p = preset(k, span);
    // A month is offered under its own name, so the button says which one it
    // is rather than "this month" about a month that is not this one.
    const sameAsAll = p.from === span.first && p.to === span.last;
    if (!sameAsAll && p.from && p.to && p.from <= p.to
        && p.from <= span.last && p.to >= span.first) {
      options.push({ k, label: at(p.from).toLocaleDateString('en-IN',
                                  { month: 'short', year: 'numeric' }) });
    }
  }
  return options;
}

export function ManpowerPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [rows, setRows] = useState<RegisterRow[]>([]);
  const [rowInfo, setRowInfo] = useState({ total: 0, truncated: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const [tab, setTab] = useState<TabId>('overview');
  const [filters, setFilters] = useState<Filters>({});
  /* Typed into the box; applied to the query a beat later, so the server is
     not asked once per keystroke. */
  const [typed, setTyped] = useState('');

  const [unit, setUnit] = useState('');
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const filePicker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setFilters(f => (f.q === typed ? f : { ...f, q: typed })), 350);
    return () => clearTimeout(t);
  }, [typed]);

  /* The Needs-a-look screen asks the server for the flagged rows only; the
     Register screen asks for all of them. One flag rather than two separate
     requests, so the two screens can never disagree about a total. */
  const onlyFlagged = tab === 'quality';

  const refresh = useCallback(async (f: Filters, flagged: boolean) => {
    setLoading(true);
    setError('');
    try {
      const [dash, table] = await Promise.all([loadDashboard(f), loadRows({ ...f, flagged })]);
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
    setBusy(true); setProblems([]); setError(''); setNote('');
    try {
      const result = await uploadRegister(file, unit);
      setNote(result.flagged
        ? `${result.message} ${result.flagged} row${result.flagged === 1 ? '' : 's'} need a look.`
        : `${result.message} Every row adds up.`);
      await refresh(filters, onlyFlagged);
    } catch (e) {
      if (e instanceof ManpowerUploadError) { setError(e.message); setProblems(e.problems); }
      else setError(e instanceof Error ? e.message : 'Upload failed.');
    } finally { setBusy(false); }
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
  const hasData = !!data && !data.empty;
  const active = useMemo(
    () => Object.values(filters).filter(v => v !== '' && v != null && v !== false).length,
    [filters]);

  /* The dates the loaded registers cover. Empty where the server is older
     than this field, which leaves the rail behaving exactly as it did. */
  const cover: Span = data?.filters?.span ?? { first: null, last: null };

  const set = (patch: Filters) => setFilters(f => ({ ...f, ...patch }));
  const clear = () => { setFilters({}); setTyped(''); };

  return (
    <div className="space-y-4">

        {/* ================================================== masthead */}
        <header className="rounded-xl bg-white ring-1 ring-slate-200/80 px-5 py-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 grid place-items-center rounded-xl bg-amber-50
                                 ring-1 ring-amber-200">
                  <Factory className="w-4 h-4 text-amber-600" />
                </span>
                <div>
                  <h2 className="text-[17px] font-black text-slate-900 leading-tight">Plant Manpower</h2>
                  <p className="text-[11px] text-slate-500">
                    The daily register, from every plant, in one place
                  </p>
                </div>
              </div>
              {head?.from && (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <Pill tone="amber">{day(head.from)} → {day(head.to)}</Pill>
                  <Pill tone="cyan">{n0.format(head.days)} day{head.days === 1 ? '' : 's'}</Pill>
                  <Pill tone="slate">{n0.format(head.rows)} rows</Pill>
                  {active > 0 && <Pill tone="violet">{active} filter{active === 1 ? '' : 's'} on</Pill>}
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input value={unit} onChange={e => setUnit(e.target.value)} id="manpower-unit"
                placeholder="Plant / unit (optional)"
                className="w-40 px-3 py-2 rounded-lg bg-white ring-1 ring-slate-200 text-[12px]
                           text-slate-700 placeholder:text-slate-400 focus:outline-none
                           focus:ring-2 focus:ring-amber-400" />
              <button onClick={() => void downloadManpowerTemplate()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white
                           ring-1 ring-slate-200 text-[12px] font-bold text-slate-700
                           hover:bg-slate-50 transition">
                <Download className="w-3.5 h-3.5" />Template
              </button>
              <button onClick={() => filePicker.current?.click()} disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[12px]
                           font-black text-white bg-amber-500 hover:bg-amber-600 transition
                           disabled:opacity-60 shadow-sm">
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      : <UploadCloud className="w-3.5 h-3.5" />}
                {busy ? 'Reading…' : 'Upload register'}
              </button>
              <input ref={filePicker} type="file" accept=".xlsx,.csv" className="hidden"
                onChange={e => void onFile(e)} id="manpower-file" />
            </div>
          </div>
        </header>

        {/* ================================================== messages */}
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

        {/* ============================================== nothing yet */}
        {!loading && data?.empty && active === 0 && (
          <Panel>
            <div className="px-6 py-14 text-center">
              <FileSpreadsheet className="w-10 h-10 mx-auto text-slate-300" />
              <h3 className="mt-3 text-[15px] font-black text-slate-800">No register loaded yet</h3>
              <p className="mt-2 text-[12px] text-slate-500 max-w-md mx-auto leading-relaxed">
                Upload the register the plant already keeps — an .xlsx or a .csv with one row per
                person per day. The column headings are matched loosely, so the plant's own sheet
                usually uploads as it is. Only a row with no date or no name is ever refused.
              </p>
              <button onClick={() => void downloadManpowerTemplate()}
                className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900
                           text-white text-[12px] font-bold hover:bg-slate-800 transition">
                <Download className="w-3.5 h-3.5" />Download the template
              </button>
            </div>
          </Panel>
        )}

        {(hasData || active > 0) && data && (
          <>
            {/* ========================================== filter rail */}
            <div className="sticky top-0 z-20 rounded-xl ring-1 ring-slate-200/80 bg-white/95
                            backdrop-blur px-3 py-2.5 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                  <input value={typed} onChange={e => setTyped(e.target.value)} id="manpower-q"
                    placeholder="Name or employee number"
                    className="w-56 pl-8 pr-3 py-2 rounded-lg bg-white ring-1 ring-slate-200
                               text-[12px] text-slate-700 placeholder:text-slate-400
                               focus:outline-none focus:ring-2 focus:ring-amber-400" />
                </div>

                <Segmented value={presetOf(filters, cover)} options={presetOptions(cover)}
                  onChange={k => set(preset(k, cover))} />

                {/* Clamped to the register. A date box that will accept any
                    day of any year invites a window the sheet cannot answer,
                    and the blank screen that follows reads as a broken page. */}
                <input type="date" id="manpower-from" value={filters.from || ''} title="From"
                  min={cover.first || undefined} max={cover.last || undefined}
                  onChange={e => set({ from: e.target.value })} className={INPUT} />
                <span className="text-slate-400 text-[11px]">→</span>
                <input type="date" id="manpower-to" value={filters.to || ''} title="To"
                  min={cover.first || undefined} max={cover.last || undefined}
                  onChange={e => set({ to: e.target.value })} className={INPUT} />

                {/* What is loaded, said plainly. Without it the only way to
                    learn the register stops on the 30th is to pick the 31st
                    and read an empty screen. */}
                {cover.first && cover.last && (
                  <span className="text-[11px] text-slate-500 px-1">
                    {day(cover.first)} – {day(cover.last)}
                  </span>
                )}

                {data.filters.units.length > 0 && (
                  <select id="manpower-plant" value={filters.unit || ''}
                    onChange={e => set({ unit: e.target.value })} className={INPUT}>
                    <option value="">All plants</option>
                    {data.filters.units.map(u => <option key={u} value={u}>{u}</option>)}
                  </select>
                )}
                {data.filters.departments.length > 0 && (
                  <select id="manpower-dept" value={filters.department || ''}
                    onChange={e => set({ department: e.target.value })} className={INPUT}>
                    <option value="">All departments</option>
                    {data.filters.departments.map(d => <option key={d} value={d}>{d}</option>)}
                  </select>
                )}
                {data.filters.designations.length > 0 && (
                  <select id="manpower-desig" value={filters.designation || ''}
                    onChange={e => set({ designation: e.target.value })} className={INPUT}>
                    <option value="">All designations</option>
                    {data.filters.designations.map(d => <option key={d} value={d}>{d}</option>)}
                  </select>
                )}
                {/* Both of these are fixed vocabularies, so they are offered
                    by what the register holds rather than in full: a plant
                    that runs no night shift should not have a Night option
                    whose only answer is nothing. A dropdown left with one
                    real choice is not a filter, so it is dropped entirely. */}
                {Object.values(data.filters.shifts ?? {}).filter(Boolean).length > 1 && (
                  <select id="manpower-shift" value={filters.shift || ''}
                    onChange={e => set({ shift: e.target.value })} className={INPUT}>
                    <option value="">Day &amp; night</option>
                    {data.filters.shifts?.day && <option value="day">Day shifts</option>}
                    {data.filters.shifts?.night && <option value="night">Night shifts</option>}
                    {data.filters.shifts?.unknown
                      && <option value="unknown">Shift not readable</option>}
                  </select>
                )}
                {data.filters.daytypes?.working && data.filters.daytypes?.off && (
                  <select id="manpower-daytype" value={filters.daytype || ''}
                    onChange={e => set({ daytype: e.target.value })} className={INPUT}>
                    <option value="">Every day</option>
                    <option value="working">Working days</option>
                    <option value="off">Marked as a weekly off</option>
                    <option value="offworked">Off days actually worked</option>
                  </select>
                )}

                {active > 0 && (
                  <button onClick={clear}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-[11px]
                               font-bold text-amber-700 bg-amber-50 ring-1 ring-amber-200
                               hover:bg-amber-100 transition">
                    <X className="w-3 h-3" />Clear
                  </button>
                )}
                {loading && <Loader2 className="w-4 h-4 animate-spin text-amber-500" />}
              </div>
            </div>

            {/* ================================================= tabs */}
            <nav className="flex flex-wrap gap-1.5">
              {TABS.map(t => {
                const on = tab === t.id;
                const count = t.id === 'quality' ? head?.flagged
                            : t.id === 'uploads' ? data.uploads.length : undefined;
                return (
                  <button key={t.id} onClick={() => setTab(t.id)} title={t.hint}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12px]
                               font-bold transition-all ring-1
                               ${on ? 'bg-amber-500 text-white ring-amber-500 shadow-sm'
                                    : 'bg-white text-slate-600 ring-slate-200 hover:text-slate-900 hover:bg-slate-50'}`}>
                    <t.icon className="w-3.5 h-3.5" />{t.label}
                    {!!count && (
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-black
                        ${on ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-600'}`}>
                        {n0.format(count)}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* ============================================ the screens */}
            {!hasData && !loading ? (
              <Panel>
                <div className="px-6 py-12 text-center">
                  <Search className="w-8 h-8 mx-auto text-slate-300" />
                  <p className="mt-3 text-[13px] font-bold text-slate-800">
                    Nothing matches these filters
                  </p>
                  <p className="mt-1 text-[12px] text-slate-500">
                    The register is loaded — this combination just has no rows in it.
                  </p>
                  <button onClick={clear}
                    className="mt-4 px-3.5 py-2 rounded-lg text-[11px] font-bold text-amber-700
                               bg-amber-50 ring-1 ring-amber-200 hover:bg-amber-100">
                    Clear the filters
                  </button>
                </div>
              </Panel>
            ) : head && (
              <>
                {tab === 'overview' && <Overview data={data} head={head} />}
                {tab === 'departments' && (
                  <Departments data={data}
                    onPick={d => { set({ department: d }); setTab('people'); }} />
                )}
                {tab === 'people' && <People data={data} />}
                {tab === 'shifts' && <ShiftsScreen data={data} head={head} />}
                {tab === 'quality' && <Quality data={data} head={head} rows={rows} info={rowInfo} />}
                {tab === 'register' && (
                  <RowTable rows={rows} info={rowInfo} title="The register, as filed" />
                )}
                {tab === 'uploads' && <Uploads data={data} onDelete={onDelete} />}
              </>
            )}
          </>
        )}

      {loading && !data && (
        <div className="py-20 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-amber-500 mx-auto" />
        </div>
      )}
    </div>
  );
}

/* ======================================================= the screens */

function Overview({ data, head }: { data: Dashboard; head: Dashboard['headline'] }) {
  const top = data.byDepartment.slice(0, 5);
  const most = top[0]?.totalHours || 1;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <Tile label="People" value={n0.format(head.people)} icon={Users} tone="cyan"
          sub={`${n0.format(head.rows)} rows filed`} />
        <Tile label="Hours worked" value={n0.format(head.totalHours)} icon={Timer} tone="teal"
          sub={`${n1.format(head.avgHoursPerDay)} hrs on an average shift worked`} />
        <Tile label="Beyond the shift" value={n1.format(head.extraShare)} unit="%" icon={Flame}
          tone="amber" sub={`${hrs(head.extraHours)} of overtime`} />
        <Tile label="Came in on an off day" value={n0.format(head.weekOffRows)}
          icon={CalendarDays} tone="rose" sub={`${hrs(head.weekOffHours)} on those days`} />
        <Tile label="Night shifts" value={n0.format(data.shifts.night)} icon={Moon} tone="violet"
          sub={`${n0.format(data.shifts.day)} day shifts`} />
        <Tile label="Needs a look" value={n0.format(head.flagged)} icon={AlertTriangle}
          tone={head.flagged ? 'amber' : 'teal'}
          sub={head.flagged ? 'Open the Needs a look tab' : 'Every row adds up'} />
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Chart title="Hours day by day"
          note="On shift and beyond shift, stacked. Both are hours, so they share one axis.">
          <HoursTrend data={data.byDate} />
        </Chart>
        <Chart title="People on the register each day"
          note="A head-count, so it gets its own chart rather than a second axis. Dashed lines are Sundays.">
          <HeadcountTrend data={data.byDate} />
        </Chart>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Panel title="Busiest departments" note="By total hours over the window.">
          <div className="px-4 pb-4 space-y-2.5">
            {top.map(d => (
              <div key={d.department}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[12px] font-bold text-slate-800 truncate">{d.department}</span>
                  <span className="text-[11px] text-slate-500 tabular-nums flex-shrink-0">
                    {n0.format(d.totalHours)} hrs
                  </span>
                </div>
                <div className="mt-1">
                  <Meter value={d.totalHours} max={most} tone={d.extraShare > 33 ? 'amber' : 'teal'} />
                </div>
              </div>
            ))}
            {!top.length && <Nothing message="No departments in this scope." />}
          </div>
        </Panel>

        <Panel title="How the hours add up"
          note="The one thing to know before reading any figure on this page."
          className="lg:col-span-2">
          <div className="px-4 pb-4 grid sm:grid-cols-2 gap-3">
            <Rule icon={Sun} tone="teal" title="A working day"
              formula="Total = shift (8.5) + extra"
              body="The person was rostered, so the shift counts and anything past it is overtime." />
            <Rule icon={Moon} tone="rose" title="A weekly off"
              formula="Total = extra alone"
              body="The person was not on shift at all, so every hour worked is extra. There is no 8.5 to add." />
            <p className="sm:col-span-2 text-[11px] text-slate-500 leading-relaxed">
              The weekly off is <strong className="text-slate-700">per person, not per date</strong>,
              and comes from what the plant wrote in the Remark column — a continuous plant rosters
              its off days across the week. On 01-11-2026, itself a Sunday, one department marked
              its rows "Sunday" and another worked a normal day, and both were filled in correctly.
            </p>
          </div>
        </Panel>
      </div>
    </div>
  );
}

function Rule({ icon: Icon, tone, title, formula, body }: {
  icon: typeof Sun; tone: 'teal' | 'rose'; title: string; formula: string; body: string;
}) {
  const t = tone === 'teal' ? 'text-teal-600 ring-teal-200 bg-teal-50/70'
                            : 'text-rose-600 ring-rose-200 bg-rose-50/70';
  return (
    <div className={`rounded-xl ring-1 p-3 ${t}`}>
      <p className="flex items-center gap-1.5 text-[12px] font-black text-slate-900">
        <Icon className="w-3.5 h-3.5" />{title}
      </p>
      <p className="mt-1.5 font-mono text-[11px] text-slate-700">{formula}</p>
      <p className="mt-1.5 text-[11px] text-slate-500 leading-relaxed">{body}</p>
    </div>
  );
}

function Departments({ data, onPick }: { data: Dashboard; onPick: (d: string) => void }) {
  const max = Math.max(...data.byDepartment.map(d => d.hoursPerPerson), 1);
  return (
    <div className="space-y-4">
      <div className="grid lg:grid-cols-2 gap-4">
        <Chart title="Hours per person"
          note="So a department of 40 and one of 4 are comparable. Amber where more than a third of its hours were beyond the shift.">
          <DepartmentBars data={data.byDepartment} onPick={onPick} />
        </Chart>
        <Chart title="Overtime as a share of its own hours"
          note="A different question from the chart beside it: a small department can be the most stretched.">
          <OvertimeShare data={data.byDepartment} />
        </Chart>
      </div>
      <Panel title="Every department" note="Click a row to see that department's people.">
        {data.byDepartment.length ? (
          <Table cols={['Department', 'People', 'Rows', 'Hours', 'Per person', 'Beyond shift',
                        'Offs worked', 'Needs a look']}>
            {data.byDepartment.map(d => (
              <Tr key={d.department} onClick={() => onPick(d.department)}>
                <Td bold>{d.department}</Td>
                <Td num>{n0.format(d.people)}</Td>
                <Td num>{n0.format(d.rows)}</Td>
                <Td num>{n1.format(d.totalHours)}</Td>
                <Td>
                  <span className="flex items-center gap-2">
                    <span className="tabular-nums text-right w-12">{n1.format(d.hoursPerPerson)}</span>
                    <Meter value={d.hoursPerPerson} max={max}
                      tone={d.extraShare > 33 ? 'amber' : 'teal'} />
                  </span>
                </Td>
                <Td num>
                  {n1.format(d.extraHours)}{' '}
                  <Pill tone={d.extraShare > 33 ? 'amber' : 'slate'}>{n1.format(d.extraShare)}%</Pill>
                </Td>
                <Td num>
                  {d.weekOffRows
                    ? <span className="text-rose-600 font-bold">{d.weekOffRows}</span> : '—'}
                </Td>
                <Td num>{d.flagged ? <Pill tone="amber">{d.flagged}</Pill> : '—'}</Td>
              </Tr>
            ))}
          </Table>
        ) : <Nothing message="No departments in this scope." />}
      </Panel>
    </div>
  );
}

function People({ data }: { data: Dashboard }) {
  const people = data.byPerson;
  const max = Math.max(...people.map(p => p.extraHours), 1);
  const noCode = people.filter(p => !p.code).length;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Tile label="People in scope" value={n0.format(people.length)} icon={Users} tone="cyan" />
        <Tile label="Most overtime" value={people[0] ? n1.format(people[0].extraHours) : '0'}
          unit="hrs" icon={Flame} tone="amber" sub={people[0]?.name || '—'} />
        <Tile label="Worked an off day"
          value={n0.format(people.filter(p => p.weekOffDays).length)} icon={CalendarDays}
          tone="rose" sub="people, at least once" />
        <Tile label="No employee number" value={n0.format(noCode)} icon={AlertTriangle}
          tone={noCode ? 'amber' : 'teal'}
          sub={noCode ? 'Cannot join to HRMS or Saviour' : 'Every row can be matched'} />
      </div>
      <Panel title="Person by person"
        note="Sorted by hours beyond the shift. Offs are days they came in on their own weekly off.">
        {people.length ? (
          <>
            <Table cols={['Name', 'Emp No', 'Department', 'Designation', 'Days', 'Hours',
                          'Beyond shift', 'Offs', 'Nights', 'Longest day']}>
              {people.slice(0, 200).map((p, i) => (
                <Tr key={`${p.code}-${p.name}-${i}`} flagged={!!p.flagged}>
                  <Td bold>{p.name || '—'}</Td>
                  <Td>{p.code || <Pill tone="amber">not given</Pill>}</Td>
                  <Td>{p.department}</Td>
                  <Td muted>{p.designation || '—'}</Td>
                  <Td num>{p.days}</Td>
                  <Td num>{n1.format(p.totalHours)}</Td>
                  <Td>
                    <span className="flex items-center gap-2">
                      <span className="tabular-nums text-right w-12">{n1.format(p.extraHours)}</span>
                      <Meter value={p.extraHours} max={max} tone="amber" />
                    </span>
                  </Td>
                  <Td num>
                    {p.weekOffDays
                      ? <span className="text-rose-600 font-bold">{p.weekOffDays}</span> : '—'}
                  </Td>
                  <Td num>{p.nights ? <span className="text-violet-600">{p.nights}</span> : '—'}</Td>
                  <Td num>{n1.format(p.longestDay)}</Td>
                </Tr>
              ))}
            </Table>
            {people.length > 200 && (
              <p className="px-4 py-2.5 text-[11px] text-slate-500 border-t border-slate-100">
                Showing the 200 with the most overtime. Narrow by department, or search a name,
                for the rest.
              </p>
            )}
          </>
        ) : <Nothing message="Nobody matches these filters." />}
      </Panel>
    </div>
  );
}

function ShiftsScreen({ data, head }: { data: Dashboard; head: Dashboard['headline'] }) {
  const s = data.shifts;
  const known = s.day + s.night;
  const nightShare = known ? Math.round((s.night / known) * 100) : 0;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Tile label="Night shifts" value={n0.format(s.night)} icon={Moon} tone="violet"
          sub={`${nightShare}% of readable shifts`} />
        <Tile label="Day shifts" value={n0.format(s.day)} icon={Sun} tone="teal" />
        <Tile label="Hours on nights" value={n0.format(s.nightHours)} icon={Timer} tone="violet" />
        <Tile label="Longest span" value={s.longestSpan ? span(s.longestSpan) : '—'} icon={Gauge}
          tone="amber" sub="Between the two times typed" />
      </div>

      <Chart title="When shifts start" height={300}
        note={s.unknown
          ? `Violet is a night start (18:00 onwards, or before 06:00). ${n0.format(s.unknown)} row${s.unknown === 1 ? '' : 's'} had a shift time that could not be read and are not plotted — they count as neither day nor night.`
          : 'Violet is a night start — 18:00 onwards, or before 06:00.'}>
        <ShiftStarts shifts={s} />
      </Chart>

      {(data.unreadShifts?.length ?? 0) > 0 && (
        <Panel title="Shift times the page could not read"
          note="Printed exactly as the register has them, commonest first. These rows count
                no shift time and are neither day nor night — nothing is guessed at, because a
                guessed shift produces an on-site span nobody can check. Send this list over
                and the page can be taught to read them.">
          <div className="px-4 pb-4 flex flex-wrap gap-2">
            {data.unreadShifts!.map(u => (
              <span key={u.text}
                className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg
                           bg-amber-50 ring-1 ring-amber-200 text-[12px] text-slate-700">
                <code className="font-mono">{u.text}</code>
                <span className="text-[11px] font-bold text-amber-700 tabular-nums">
                  {n0.format(u.rows)}
                </span>
              </span>
            ))}
          </div>
        </Panel>
      )}

      <Panel title="Weekly offs worked"
        note="Days somebody came in on their own off day — the row is marked as an off day and
              has hours against it. An off day actually taken is counted apart from these and is
              not a cost to anybody.">
        <div className="px-4 pb-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Figure value={n0.format(head.weekOffRows)} label="shifts worked on an off day" />
          <Figure value={hrs(head.weekOffHours)} label="hours on those days" />
          <Figure value={head.rows ? `${Math.round((head.weekOffRows / head.rows) * 100)}%` : '0%'}
            label="of all rows filed" />
          {head.restDays != null && (
            <Figure value={n0.format(head.restDays)} label="off days taken, not worked" />
          )}
        </div>
      </Panel>
    </div>
  );
}

function Figure({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-xl bg-rose-50/60 ring-1 ring-rose-200 px-3 py-3">
      <p className="text-[22px] font-black tabular-nums text-rose-600">{value}</p>
      <p className="text-[11px] text-slate-500 mt-0.5">{label}</p>
    </div>
  );
}

function Quality({ data, head, rows, info }: {
  data: Dashboard; head: Dashboard['headline'];
  rows: RegisterRow[]; info: { total: number; truncated: boolean };
}) {
  const clean = head.rows - head.flagged;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <Tile label="Rows that add up" value={n0.format(clean)} icon={BadgeCheck} tone="teal"
          sub={head.rows ? `${Math.round((clean / head.rows) * 100)}% of the register` : undefined} />
        <Tile label="Need a look" value={n0.format(head.flagged)} icon={AlertTriangle}
          tone={head.flagged ? 'amber' : 'teal'} sub="Loaded, not rejected" />
        <Tile label="Kinds of problem" value={n0.format(data.issues.length)} icon={Layers}
          tone="slate" sub="Each one acted on by somebody different" />
      </div>

      <Panel title="What needs a look"
        note="Nothing here was rejected. The register is a record of what the plant filed, and a row that disagrees with itself is the most useful thing on this page.">
        {data.issues.length ? (
          <div className="px-4 pb-4 grid md:grid-cols-2 gap-2.5">
            {data.issues.map(i => (
              <div key={i.key} className="flex items-start gap-3 rounded-xl bg-amber-50/70
                                          ring-1 ring-amber-200 px-3 py-3">
                <span className="text-[17px] font-black text-amber-600 tabular-nums min-w-[2.75rem]">
                  {n0.format(i.rows)}
                </span>
                <div>
                  <p className="text-[12px] font-bold text-slate-800">{i.label}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{i.why}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="px-4 pb-6 pt-2 text-center">
            <BadgeCheck className="w-8 h-8 mx-auto text-teal-500" />
            <p className="mt-2 text-[13px] font-bold text-slate-800">Every row adds up</p>
            <p className="text-[11px] text-slate-500">Nothing in this scope disagrees with itself.</p>
          </div>
        )}
      </Panel>

      {!!rows.length && <RowTable rows={rows} info={info} title="The rows themselves" />}
    </div>
  );
}

function RowTable({ rows, info, title }: {
  rows: RegisterRow[]; info: { total: number; truncated: boolean }; title: string;
}) {
  return (
    <Panel title={title}
      note={`${n0.format(info.total)} row${info.total === 1 ? '' : 's'}`
            + (info.truncated
               ? `, showing the first ${n0.format(rows.length)}. Narrow the dates or pick a department for the rest.`
               : '.')}>
      {rows.length ? (
        <Table cols={['Date', 'Name', 'Emp No', 'Department', 'Designation', 'Shift',
                      'On site', 'Shift hrs', 'Extra', 'Total', 'Day type']}>
          {rows.map(r => (
            <Tr key={r.id} flagged={!!r.issues.length}>
              <Td>{shortDay(r.date)}</Td>
              <Td bold>
                {r.name}
                {r.issues.length > 0 && (
                  <span className="block text-[10px] text-amber-700 font-semibold mt-1
                                   whitespace-normal max-w-md leading-snug">
                    {r.issues.join(' ')}
                  </span>
                )}
              </Td>
              <Td>{r.code || <Pill tone="amber">—</Pill>}</Td>
              <Td>{r.department || '—'}</Td>
              <Td muted>{r.designation || '—'}</Td>
              <Td muted>
                {r.shiftText || '—'}
                {r.night && <span className="ml-1.5"><Pill tone="violet">night</Pill></span>}
              </Td>
              <Td num muted>{span(r.spanMinutes)}</Td>
              <Td num>{n1.format(r.shiftHours)}</Td>
              <Td num>{n1.format(r.extraHours)}</Td>
              <Td num bold>{n1.format(r.totalHours)}</Td>
              <Td>
                {r.weekOff ? <Pill tone="rose">{r.remark || 'Weekly off'}</Pill>
                           : (r.remark || <span className="text-slate-400">Working day</span>)}
              </Td>
            </Tr>
          ))}
        </Table>
      ) : <Nothing message="No rows match these filters." />}
    </Panel>
  );
}

function Uploads({ data, onDelete }: {
  data: Dashboard; onDelete: (id: number, name: string) => void;
}) {
  return (
    <Panel title="What has been loaded"
      note="Re-uploading the same day does not replace it — both are kept and both are counted. Remove the one you do not want.">
      {data.uploads.length ? (
        <Table cols={['File', 'Plant', 'Covers', 'Rows', 'Uploaded by', 'When', '']}>
          {data.uploads.map(u => (
            <Tr key={u.id}>
              <Td bold>{u.fileName || 'register'}</Td>
              <Td>{u.unit || '—'}</Td>
              <Td>
                {u.firstDate === u.lastDate ? day(u.firstDate)
                                            : `${day(u.firstDate)} → ${day(u.lastDate)}`}
              </Td>
              <Td num>{n0.format(u.rowCount)}</Td>
              <Td>{u.uploadedBy || '—'}</Td>
              <Td muted>{when(u.uploadedAt)}</Td>
              <Td>
                {u.canDelete && (
                  <button onClick={() => onDelete(u.id, u.fileName || 'register')}
                    title="Remove this upload and all of its rows"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px]
                               font-bold text-rose-700 bg-rose-50 ring-1 ring-rose-200
                               hover:bg-rose-100 transition">
                    <Trash2 className="w-3 h-3" />Remove
                  </button>
                )}
              </Td>
            </Tr>
          ))}
        </Table>
      ) : <Nothing message="Nothing uploaded yet." />}
    </Panel>
  );
}

/* ----------------------------------------------------------- small pieces */

const INPUT = 'px-2.5 py-2 rounded-lg bg-white ring-1 ring-slate-200 text-[12px] '
            + 'text-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-400';

/* Which preset the current dates correspond to, so the strip highlights the
   one that is on rather than nothing once a date is typed by hand. */
function presetOf(f: Filters, span: Span): PresetKey | '' {
  if (!f.from && !f.to) return 'all';
  for (const k of ['7', '30', 'month', 'last'] as PresetKey[]) {
    const p = preset(k, span);
    if (p.from === f.from && p.to === f.to) return k;
  }
  return '';
}

function Segmented({ value, onChange, options }: {
  value: string; onChange: (k: PresetKey) => void;
  options: { k: PresetKey; label: string }[];
}) {
  return (
    <div className="inline-flex rounded-lg bg-slate-100 ring-1 ring-slate-200 p-0.5">
      {options.map(o => (
        <button key={o.k} onClick={() => onChange(o.k)}
          className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold transition
                     ${value === o.k ? 'bg-white text-amber-700 shadow-sm ring-1 ring-amber-200'
                                     : 'text-slate-500 hover:text-slate-800'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
