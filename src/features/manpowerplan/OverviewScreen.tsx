/* The plan: what was sanctioned, what is approved on top of it, and who is
 * actually here today.
 *
 * **Nothing on this screen computes a headcount.** Every figure arrives from
 * `/overview/`, so a tile, a table row and a total cannot disagree — the same
 * rule the Plant Manpower dashboard keeps. The one thing added here is
 * `composition`, which only re-adds columns the server already sent.
 *
 * **The two warning panels are the product, not noise.** `headcount.partial`
 * means the punch feed could not be read and the actual column counts only
 * people with an intranet account; `unmatched` lists the department spellings
 * nobody could be filed under. Removing either turns a data-source problem
 * into what looks like a department under strength, and the fix is in HRMS.
 *
 * **A department opens in a drawer, not in the table.** The old inline row
 * pushed everything below it down the page, so comparing two departments
 * meant losing your place twice. The drawer keeps the table still, and
 * previous/next step through the filtered list so reading twenty departments
 * is twenty presses rather than forty. */
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight, BadgeCheck, CircleGauge, ClipboardList, Download, Hourglass, Info, LayoutGrid,
  PieChart, Pencil, RefreshCw, Rows3, ShieldCheck, Sparkles, TriangleAlert, UserPlus, Users,
} from 'lucide-react';
import { getRoster, saveBudgetLine } from './api';
import type { DeptRow, Me, Overview, Roster, RosterDept, SubDeptLine } from './api';
import {
  Banner, Card, Chip, Donut, Drawer, Empty, Gauge, Hero, HUE, MiniBar, Modal, PeopleMeter, Picker,
  PlanBar, SearchBox, Segmented, SortHead, Stack, Tile, Toggle, Toolbar, useSort,
} from './ui';

type Col = 'name' | 'sanctioned' | 'extra' | 'actual' | 'gap' | 'pending' | 'fill';
type View = 'table' | 'cards';
type Shape = 'all' | 'short' | 'over' | 'exact' | 'pending';

export default function OverviewScreen({
  data, me, onRefresh, onReload, busy, onExport, onSeePeople,
}: {
  data: Overview; me: Me; onRefresh: () => void; onReload: () => void;
  busy: boolean; onExport?: () => void;
  /* Jump to the workforce board with this department already searched for.
     Absent where the person may not see named people. */
  onSeePeople?: (d: DeptRow) => void;
}) {
  const [openId, setOpenId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [shape, setShape] = useState<Shape>('all');
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  const [view, setView] = useState<View>('cards');
  const { by, dir, onSort, sign } = useSort<Col>('gap');
  const mayEdit = me.rights.includes('manage_budget');
  const maySeePeople = me.rights.includes('view_people');

  /* The named roster, fetched once and only when somebody actually opens a
     department — it is four hundred rows of people and nobody reading the
     twenty-row table needs it. A failure is silent on purpose: the drawer
     still answers the question it was opened for, and the names are an
     addition to it rather than the point of it. */
  const [roster, setRoster] = useState<Roster | null>(null);
  const [rosterTried, setRosterTried] = useState(false);
  useEffect(() => {
    if (openId === null || rosterTried || !maySeePeople) return;
    setRosterTried(true);
    getRoster().then(setRoster).catch(() => setRoster(null));
  }, [openId, rosterTried, maySeePeople]);

  /* A department whose signed columns do not add to its signed total. Worth
     isolating: it is a transcription job, and the only thing on this screen
     somebody can actually fix from here. */
  const flagged = useMemo(
    () => new Set(data.departments
      .filter((d) => d.subDepartments.some((s) => !s.addsUp))
      .map((d) => d.id)),
    [data.departments]);

  const counts = useMemo(() => ({
    short: data.departments.filter((d) => d.vacancies > 0).length,
    over: data.departments.filter((d) => d.vacancies < 0).length,
    exact: data.departments.filter((d) => d.vacancies === 0).length,
    pending: data.departments.filter((d) => d.pendingRequests > 0).length,
  }), [data.departments]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = data.departments.filter((d) => {
      if (q && !(`${d.name} ${d.code}`.toLowerCase().includes(q)
        || d.subDepartments.some((s) => s.subDept.toLowerCase().includes(q)))) return false;
      if (onlyFlagged && !flagged.has(d.id)) return false;
      if (shape === 'short' && d.vacancies <= 0) return false;
      if (shape === 'over' && d.vacancies >= 0) return false;
      if (shape === 'exact' && d.vacancies !== 0) return false;
      if (shape === 'pending' && d.pendingRequests === 0) return false;
      return true;
    });
    const key = (d: DeptRow) => {
      switch (by) {
        case 'sanctioned': return d.sanctioned;
        case 'extra': return d.approvedExtra;
        case 'actual': return d.actual;
        case 'pending': return d.pendingRequests;
        case 'fill': return d.fillRate ?? -1;
        case 'gap': return d.vacancies;
        default: return 0;
      }
    };
    list.sort((a, b) => (by === 'name'
      ? sign * a.name.localeCompare(b.name)
      : sign * (key(a) - key(b)) || a.name.localeCompare(b.name)));
    return list;
  }, [data.departments, search, shape, onlyFlagged, flagged, by, sign]);

  const max = useMemo(
    () => Math.max(1, ...data.departments.map((d) => Math.max(d.effective, d.actual))),
    [data.departments]);

  /* The five signed columns, folded into the three groups a plant talks in.
     Of the scope, like everything else here, and never of the plant. */
  const composition = useMemo(() => {
    const z = { onRoll: 0, contract: 0, upcoming: 0 };
    for (const d of data.departments) {
      z.onRoll += d.onRoll.staff + d.onRoll.worker;
      z.contract += d.onRoll.contractWorker + d.onRoll.contractStaff;
      z.upcoming += d.onRoll.upcomingStaff;
    }
    return z;
  }, [data.departments]);

  const allowed = data.totals.sanctioned + data.totals.approvedExtra;
  const fillRate = data.totals.sanctioned + data.totals.approvedExtra > 0
    ? Math.round((100 * data.totals.actual) / (data.totals.sanctioned + data.totals.approvedExtra))
    : null;

  const narrowed = rows.length !== data.departments.length;
  const open = data.departments.find((d) => d.id === openId);
  const index = open ? rows.findIndex((d) => d.id === open.id) : -1;
  const clear = () => { setSearch(''); setShape('all'); setOnlyFlagged(false); };

  return (
    <div className="space-y-4">
      <Hero
        figure={data.totals.actual}
        unit={`of ${allowed} allowed`}
        label={`On the roll today · ${data.fy}`}
        tone={data.totals.vacancies < 0 ? HUE.rose : HUE.teal}
        mood={data.headcount.partial
          ? { icon: Info, text: 'Read this as a floor — the punch feed is incomplete today' }
          : data.totals.vacancies > 0
            ? { icon: UserPlus, text: `There is room for ${data.totals.vacancies} more ${data.totals.vacancies === 1 ? 'person' : 'people'}` }
            : data.totals.vacancies < 0
              ? { icon: TriangleAlert, text: `${Math.abs(data.totals.vacancies)} more than the plan allows` }
              : { icon: BadgeCheck, text: 'Exactly on the number — nicely done' }}
        note={data.headcount.source === 'api'
          ? 'Counted from the punch feed this morning, against the headcount the HODs signed '
            + 'plus every approved request covering today.'
          : 'Counted from the intranet directory — the punch feed could not be read, so most '
            + 'contract workers are missing from this figure.'}
        stats={[
          { label: 'Sanctioned', value: data.totals.sanctioned, hint: 'as signed',
            icon: ShieldCheck, tone: 'slate' },
          { label: 'Approved extra', value: data.totals.approvedExtra, hint: 'live today',
            icon: Sparkles, tone: 'violet' },
          {
            label: data.totals.vacancies < 0 ? 'Over the number' : 'Room to hire',
            value: Math.abs(data.totals.vacancies),
            hint: `across ${data.totals.departments} department${data.totals.departments === 1 ? '' : 's'}`,
            icon: data.totals.vacancies < 0 ? TriangleAlert : UserPlus,
            tone: data.totals.vacancies < 0 ? 'rose' : 'amber',
          },
          { label: 'Pending', value: data.totals.pendingRequests, hint: 'people asked for',
            icon: Hourglass, tone: 'amber' },
        ]}
      >
        <PeopleMeter here={data.totals.actual} allowed={allowed} />
      </Hero>

      {/* The four shapes a department can be in, as big buttons: the same
          filter as the dropdown below, for somebody who would rather press a
          picture than read a list. Counts are of every department in scope,
          so pressing one never zeroes the others. */}
      <div className="flex flex-wrap gap-3">
        <Tile icon={UserPlus} label="Need people" value={counts.short}
          hint="under their number" tone="border-l-amber-500"
          active={shape === 'short'} onClick={() => setShape(shape === 'short' ? 'all' : 'short')} />
        <Tile icon={TriangleAlert} label="Over the number" value={counts.over}
          hint="more than signed for" tone="border-l-rose-500"
          active={shape === 'over'} onClick={() => setShape(shape === 'over' ? 'all' : 'over')} />
        <Tile icon={BadgeCheck} label="Right on the number" value={counts.exact}
          hint="exactly as planned" tone="border-l-teal-600"
          active={shape === 'exact'} onClick={() => setShape(shape === 'exact' ? 'all' : 'exact')} />
        <Tile icon={ClipboardList} label="Request open" value={counts.pending}
          hint="waiting for a decision" tone="border-l-violet-500"
          active={shape === 'pending'} onClick={() => setShape(shape === 'pending' ? 'all' : 'pending')} />
      </div>

      {!data.scopeIsPlant && (
        <Banner kind="info">
          You are seeing {me.scopeDepartments.length || 'no'} department
          {me.scopeDepartments.length === 1 ? '' : 's'}
          {me.scopeDepartments.length ? `: ${me.scopeDepartments.join(', ')}` : ''}. Every figure
          on this screen is of those alone, not of the plant.
        </Banner>
      )}

      {data.headcount.partial && (
        <Banner kind="warn">
          The actual column is incomplete. The punch feed could not be read, so these numbers
          count only people with an intranet account — most contract workers have none. Treat
          the gap as unknown rather than as vacancies.
        </Banner>
      )}

      {data.headcount.unmatched.length > 0 && (
        <Banner kind="warn">
          <p>
            {data.headcount.unmatched.reduce((n, u) => n + u.people, 0)} people are filed under a
            department name that matches nothing in the master, so they are counted in no
            department below. Correcting the spelling in HRMS fixes every tool at once.
          </p>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {data.headcount.unmatched.map((u) => (
              <li key={u.department}>
                <Chip tone="bg-white text-amber-900 ring-amber-300">
                  {u.department} · {u.people}
                </Chip>
              </li>
            ))}
          </ul>
        </Banner>
      )}

      <Toolbar count={rows.length} of={data.departments.length} onClear={clear}
        extra={(
          <div className="flex items-center gap-2">
            <Segmented<View> value={view} onChange={setView} label="How to lay the departments out"
              options={[
                { value: 'table', label: 'Table', icon: Rows3 },
                { value: 'cards', label: 'Cards', icon: LayoutGrid },
              ]} />
            {onExport && <IconButton onClick={onExport} icon={Download}>CSV</IconButton>}
            <IconButton onClick={onRefresh} icon={RefreshCw} spinning={busy} disabled={busy}>
              Refresh
            </IconButton>
          </div>
        )}>
        <SearchBox value={search} onChange={setSearch}
          placeholder="Department or sub-department" />
        <Picker<Shape> value={shape} onChange={setShape} label="Filter by shape"
          options={[
            { value: 'all', label: 'Every department' },
            { value: 'short', label: `Under the number (${counts.short})` },
            { value: 'over', label: `Over the number (${counts.over})` },
            { value: 'exact', label: `Exactly on the number (${counts.exact})` },
            { value: 'pending', label: `With a request open (${counts.pending})` },
          ]} />
        <Toggle on={onlyFlagged} onClick={() => setOnlyFlagged(!onlyFlagged)}
          count={flagged.size} tone="amber">
          <TriangleAlert className="w-3.5 h-3.5" />Sheet does not add up
        </Toggle>
      </Toolbar>

      <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
        <Card icon={LayoutGrid} tone="teal"
          title={narrowed ? `${rows.length} of ${data.totals.departments} departments`
            : 'Department by department'}
          subtitle="Grey is the sanctioned figure, violet the approved extra, teal who is on the roll today. Press a row to open it."
        >
          {rows.length === 0 ? (
            <Empty>
              {narrowed ? 'No department matches those filters.'
                : 'No department in your scope has a budget row or an open request.'}
            </Empty>
          ) : view === 'cards' ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 stagger">
              {rows.map((d) => (
                <DeptCard key={d.id} d={d} max={max} flagged={flagged.has(d.id)}
                  onOpen={() => setOpenId(d.id)} />
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto overflow-y-hidden">
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr>
                    <SortHead col="name" by={by} dir={dir} onSort={onSort}>Department</SortHead>
                    <th scope="col" className="pb-2 px-2 w-[22%] text-left text-[10.5px]
                      font-bold uppercase tracking-wide text-slate-500">Plan against actual</th>
                    <SortHead col="sanctioned" by={by} dir={dir} onSort={onSort} right>
                      Sanctioned</SortHead>
                    <SortHead col="extra" by={by} dir={dir} onSort={onSort} right>Extra</SortHead>
                    <SortHead col="actual" by={by} dir={dir} onSort={onSort} right>On roll</SortHead>
                    <SortHead col="gap" by={by} dir={dir} onSort={onSort} right>Gap</SortHead>
                    <SortHead col="fill" by={by} dir={dir} onSort={onSort} right>Filled</SortHead>
                    <SortHead col="pending" by={by} dir={dir} onSort={onSort} right>Pending</SortHead>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((d) => (
                    <tr key={d.id} onClick={() => setOpenId(d.id)} tabIndex={0}
                      onKeyDown={(e) => { if (e.key === 'Enter') setOpenId(d.id); }}
                      aria-label={`Open ${d.name}`}
                      className={`cursor-pointer outline-none transition-colors
                        hover:bg-slate-50 focus:bg-slate-50
                        ${openId === d.id ? 'bg-slate-50' : ''}`}>
                      <td className="py-2 pr-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-800">{d.name}</span>
                          <span className="text-[10.5px] text-slate-400 tabular-nums">{d.code}</span>
                          {!d.inHrms && <Chip>not in HRMS</Chip>}
                          {flagged.has(d.id) && (
                            <Chip tone="bg-amber-50 text-amber-800 ring-amber-200">
                              <TriangleAlert className="w-3 h-3" />sheet
                            </Chip>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-2">
                        <PlanBar sanctioned={d.sanctioned} extra={d.approvedExtra}
                          actual={d.actual} max={max} />
                      </td>
                      <td className="py-2 px-2 text-right tabular-nums font-semibold">
                        {d.sanctioned}</td>
                      <td className="py-2 px-2 text-right tabular-nums">
                        {d.approvedExtra ? <span className="font-bold text-violet-700">
                          +{d.approvedExtra}</span> : <span className="text-slate-300">—</span>}
                      </td>
                      <td className="py-2 px-2 text-right tabular-nums font-semibold">{d.actual}</td>
                      <td className={`py-2 px-2 text-right tabular-nums font-black
                        ${d.vacancies > 0 ? 'text-amber-700'
                          : d.vacancies < 0 ? 'text-rose-700' : 'text-slate-400'}`}>
                        {d.vacancies > 0 ? `+${d.vacancies}` : d.vacancies}
                      </td>
                      <td className="py-2 px-2 text-right tabular-nums">
                        {d.fillRate == null ? <span className="text-slate-300">—</span> : (
                          <span className={`font-semibold
                            ${d.fillRate > 100 ? 'text-rose-700' : 'text-slate-700'}`}>
                            {d.fillRate}%
                          </span>
                        )}
                      </td>
                      <td className="py-2 pl-2 text-right tabular-nums">
                        {d.pendingRequests ? d.pendingRequests
                          : <span className="text-slate-300">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className="lg:w-[270px] space-y-4">
          <Card icon={CircleGauge} tone="teal" title="How full the plan is"
            subtitle="on the roll ÷ sanctioned + approved">
            <div className="flex justify-center">
              <Gauge value={fillRate} label="of the plan"
                hue={fillRate != null && fillRate > 100 ? HUE.rose : HUE.teal} />
            </div>
            <p className="mt-3 text-[11px] text-slate-500 leading-relaxed">
              {data.headcount.partial
                ? 'Read this as a floor — the actual column is incomplete today.'
                : `${data.totals.departments} departments, ${data.totals.pendingRequests} people asked for and not yet decided.`}
            </p>
          </Card>

          <Card icon={PieChart} tone="violet" title="What the plan is made of"
            subtitle="The signed headcount by the kind of person it is for.">
            <Stack parts={[
              { label: 'On roll', value: composition.onRoll, hue: HUE.teal },
              { label: 'Contract', value: composition.contract, hue: HUE.violet },
              { label: 'Upcoming', value: composition.upcoming, hue: HUE.amber },
            ]} />
            <p className="mt-3 text-[11px] text-slate-500 leading-relaxed">
              Three groups, not the five columns on the sheet: a fifth colour cannot be drawn so
              that everybody can tell it apart. Open a department for its own five figures.
            </p>
          </Card>
        </div>
      </div>

      {open && (
        <DepartmentDrawer
          d={open} mayEdit={mayEdit} onReload={onReload} onClose={() => setOpenId(null)}
          roster={roster} rosterPending={maySeePeople && !roster}
          onSeePeople={onSeePeople ? () => { onSeePeople(open); setOpenId(null); } : undefined}
          step={(n: number) => { const next = rows[index + n]; if (next) setOpenId(next.id); }}
          hasPrev={index > 0} hasNext={index >= 0 && index < rows.length - 1}
          position={index >= 0 ? `${index + 1} of ${rows.length}` : ''} />
      )}
    </div>
  );
}

function IconButton({ onClick, icon: Icon, children, spinning, disabled }: {
  onClick: () => void; icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode; spinning?: boolean; disabled?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className="inline-flex items-center gap-1.5 rounded-lg bg-white ring-1 ring-slate-200
        px-2.5 py-1.5 text-[11.5px] font-bold text-slate-600 hover:bg-slate-50
        hover:ring-slate-300 disabled:opacity-50 transition-all">
      <Icon className={`w-3.5 h-3.5 ${spinning ? 'animate-spin' : ''}`} />{children}
    </button>
  );
}

/* A department as a card. The same figures as its table row — the point of
   the view is scanning twenty at once for shape rather than reading one. */
function DeptCard({ d, max, flagged, onOpen }: {
  d: DeptRow; max: number; flagged: boolean; onOpen: () => void;
}) {
  const tone = d.vacancies < 0 ? HUE.rose : d.vacancies > 0 ? HUE.amber : HUE.teal;
  const status = d.vacancies > 0
    ? { text: `needs ${d.vacancies}`, cls: 'bg-amber-50 text-amber-800 ring-amber-200', icon: UserPlus }
    : d.vacancies < 0
      ? { text: `${Math.abs(d.vacancies)} over`, cls: 'bg-rose-50 text-rose-700 ring-rose-200', icon: TriangleAlert }
      : { text: 'on the number', cls: 'bg-teal-50 text-teal-700 ring-teal-200', icon: BadgeCheck };
  const pct = d.fillRate == null ? null : Math.max(0, Math.min(100, d.fillRate));
  const r = 17; const c = 2 * Math.PI * r;
  return (
    <button type="button" onClick={onOpen}
      className="group relative overflow-hidden text-left rounded-2xl ring-1 ring-slate-200
        bg-white p-3.5 shadow-sm hover-lift">
      <span className="absolute inset-x-0 top-0 h-1" style={{ background: tone }} aria-hidden />
      <div className="flex items-start gap-3">
        {/* how full it is, as a small ring; the exact % is printed in it */}
        <span className="relative w-11 h-11 shrink-0" aria-hidden>
          <svg viewBox="0 0 42 42" className="w-11 h-11 -rotate-90">
            <circle cx="21" cy="21" r={r} fill="none" stroke="#f1f5f9" strokeWidth="5" />
            {pct != null && pct > 0 && (
              <circle cx="21" cy="21" r={r} fill="none" stroke={tone} strokeWidth="5"
                strokeLinecap="round" strokeDasharray={`${(pct / 100) * c} ${c}`} />
            )}
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-[10px]
            font-black tabular-nums text-slate-700">
            {d.fillRate == null ? '—' : `${d.fillRate}%`}
          </span>
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-black text-slate-900 truncate group-hover:text-teal-700
            transition-colors">{d.name}</p>
          <p className="text-[10.5px] text-slate-400 tabular-nums">{d.code}
            {!d.inHrms && ' · not in HRMS'}</p>
          <span className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5
            text-[10.5px] font-black ring-1 ${status.cls}`}>
            <status.icon className="w-3 h-3" />{status.text}
          </span>
        </div>
        <ArrowUpRight className="w-4 h-4 text-slate-300 shrink-0 transition-all
          group-hover:text-slate-700 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      </div>
      <div className="mt-3">
        <PlanBar sanctioned={d.sanctioned} extra={d.approvedExtra} actual={d.actual} max={max} />
      </div>
      <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
        <span className="rounded-lg bg-slate-50 py-1">
          <span className="block text-[14px] font-black tabular-nums text-slate-900">{d.actual}</span>
          <span className="block text-[9.5px] font-bold uppercase tracking-wide text-slate-400">on roll</span>
        </span>
        <span className="rounded-lg bg-slate-50 py-1">
          <span className="block text-[14px] font-black tabular-nums text-slate-900">{d.sanctioned}</span>
          <span className="block text-[9.5px] font-bold uppercase tracking-wide text-slate-400">signed</span>
        </span>
        <span className="rounded-lg bg-slate-50 py-1">
          <span className={`block text-[14px] font-black tabular-nums
            ${d.approvedExtra ? 'text-violet-700' : 'text-slate-300'}`}>
            {d.approvedExtra ? `+${d.approvedExtra}` : '—'}</span>
          <span className="block text-[9.5px] font-bold uppercase tracking-wide text-slate-400">extra</span>
        </span>
      </div>
      {(d.pendingRequests > 0 || flagged) && (
        <div className="mt-2 flex flex-wrap gap-1.5 text-[10.5px]">
          {d.pendingRequests > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5
              font-bold text-amber-800 ring-1 ring-amber-200">
              <Hourglass className="w-3 h-3" />{d.pendingRequests} pending</span>
          )}
          {flagged && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5
              font-bold text-amber-800 ring-1 ring-amber-200">
              <TriangleAlert className="w-3 h-3" />sheet does not add up</span>
          )}
        </div>
      )}
    </button>
  );
}

/* ───────── The department drawer ─────────
 *
 * Everything known about one department, including what the table had no room
 * for: the five signed columns, the composition as a share, and the way out
 * to the people themselves. Previous/next step through the *filtered* list,
 * so stepping stays inside whatever the toolbar narrowed to. */
function DepartmentDrawer({
  d, mayEdit, onReload, onClose, onSeePeople, step, hasPrev, hasNext, position,
  roster, rosterPending,
}: {
  d: DeptRow; mayEdit: boolean; onReload: () => void; onClose: () => void;
  onSeePeople?: () => void; step: (n: number) => void;
  hasPrev: boolean; hasNext: boolean; position: string;
  roster: Roster | null; rosterPending: boolean;
}) {
  const [editing, setEditing] = useState<SubDeptLine | null>(null);
  const columnMax = Math.max(1, ...d.subDepartments.map((s) => s.sanctioned));
  const named = roster?.departments.find((r) => r.id === d.id) ?? null;

  return (
    <>
      <Drawer open onClose={onClose} title={d.name}
        subtitle={`${d.code}${position ? ` · ${position} in this list` : ''}`}
        chips={(
          <>
            <Chip tone={d.vacancies > 0 ? 'bg-amber-50 text-amber-800 ring-amber-200'
              : d.vacancies < 0 ? 'bg-rose-50 text-rose-700 ring-rose-200'
                : 'bg-teal-50 text-teal-700 ring-teal-200'}>
              {d.vacancies > 0 ? `${d.vacancies} room to hire`
                : d.vacancies < 0 ? `${Math.abs(d.vacancies)} over the number`
                  : 'exactly on the number'}
            </Chip>
            {!d.inHrms && <Chip>not in HRMS</Chip>}
            {d.pendingRequests > 0 && (
              <Chip tone="bg-amber-50 text-amber-800 ring-amber-200">
                {d.pendingRequests} pending
              </Chip>
            )}
            {d.joinedAgainstRequests > 0 && (
              <Chip tone="bg-violet-50 text-violet-700 ring-violet-200">
                {d.joinedAgainstRequests} joined against a request
              </Chip>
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
            {onSeePeople && (
              <button type="button" onClick={onSeePeople}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5
                  text-[12px] font-bold text-white hover:bg-slate-800">
                <Users className="w-3.5 h-3.5" />See the people
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </>
        )}>

        <div className="grid grid-cols-3 gap-2">
          <Figure label="Sanctioned" value={d.sanctioned} />
          <Figure label="Approved extra" value={d.approvedExtra ? `+${d.approvedExtra}` : 0}
            tone={d.approvedExtra ? 'text-violet-700' : undefined} />
          <Figure label="On the roll" value={d.actual} />
        </div>

        <div className="rounded-xl ring-1 ring-slate-200 p-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400 mb-2">
            What the signed sheet is made of
          </p>
          <Donut
            centre={d.sanctioned} caption="signed"
            parts={[
              { label: 'On roll', value: d.onRoll.staff + d.onRoll.worker, hue: HUE.teal },
              { label: 'Contract',
                value: d.onRoll.contractWorker + d.onRoll.contractStaff, hue: HUE.violet },
              { label: 'Upcoming', value: d.onRoll.upcomingStaff, hue: HUE.amber },
            ]} />
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-[11.5px]">
            {([
              ['On-roll staff', d.onRoll.staff], ['On-roll worker', d.onRoll.worker],
              ['Contract worker', d.onRoll.contractWorker],
              ['Contract staff', d.onRoll.contractStaff],
              ['Upcoming staff', d.onRoll.upcomingStaff],
            ] as const).map(([label, n]) => (
              <div key={label} className="flex justify-between gap-2">
                <dt className="text-slate-500 truncate">{label}</dt>
                <dd className="font-black tabular-nums text-slate-800">{n}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400 mb-2">
            Sub-departments
          </p>
          {d.subDepartments.length === 0 ? (
            <Empty>
              No budget row was signed for {d.name}. It appears in the plan because of a request.
            </Empty>
          ) : (
            <ul className="space-y-1.5">
              {d.subDepartments.map((s) => (
                <li key={s.id} className="rounded-lg ring-1 ring-slate-200 px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[12.5px] font-bold text-slate-800 truncate flex-1">
                      {s.subDept}
                    </span>
                    {!s.addsUp && (
                      <Chip tone="bg-amber-50 text-amber-800 ring-amber-200">
                        does not add up
                      </Chip>
                    )}
                    <span className="text-[13px] font-black tabular-nums text-slate-900">
                      {s.sanctioned}
                    </span>
                    {mayEdit && (
                      <button type="button" onClick={() => setEditing(s)} title="Correct this row"
                        className="p-1 rounded text-slate-400 hover:text-slate-800
                          hover:bg-slate-100">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="mt-1.5"><MiniBar value={s.sanctioned} max={columnMax} /></div>
                  <p className="mt-1.5 text-[10.5px] text-slate-500 tabular-nums">
                    {s.onRollStaff} staff · {s.onRollWorker} worker · {s.contractWorker} contract
                    worker · {s.contractStaff} contract staff · {s.upcomingStaff} upcoming
                  </p>
                  {s.note && <p className="mt-1 text-[11px] italic text-slate-500">{s.note}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>

        <RosterPanel d={d} roster={roster} named={named} pending={rosterPending} />
      </Drawer>

      {editing && (
        <BudgetModal line={editing} onClose={() => setEditing(null)}
          onDone={() => { setEditing(null); onReload(); }} />
      )}
    </>
  );
}

/* ───────── Who the number is actually made of ─────────
 *
 * The signed row says a sub-department is allowed nine contract workers; this
 * says which nine and which of them swiped in. Two caveats are printed rather
 * than hidden, and both are the product:
 *
 * - **`sheetLoaded` false means the signed workbook has not been loaded**, so
 *   the names here are the intranet directory alone — the on-roll population,
 *   missing most of the ~400 contract workers the budget covers. A short list
 *   presented as the plant is the exact failure this panel exists to prevent.
 * - **`punchFeedPartial` true means nobody may be called absent.** Every
 *   `present` arrives as null and the panel says the feed could not be read,
 *   rather than drawing a department that did not open.
 *
 * `allowed − named` is a real gap and is printed as one: it is the difference
 * between what was signed for and the people anybody can name today. */
function RosterPanel({ d, roster, named, pending }: {
  d: DeptRow; roster: Roster | null; named: RosterDept | null; pending: boolean;
}) {
  if (pending && !roster) {
    return (
      <div className="rounded-xl ring-1 ring-slate-200 p-3">
        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
          Who these people are
        </p>
        <p className="mt-2 text-[11.5px] text-slate-400">Reading the roster…</p>
      </div>
    );
  }
  if (!roster) return null;

  const gap = d.sanctioned - (named?.named ?? 0);
  return (
    <div className="rounded-xl ring-1 ring-slate-200 p-3">
      <div className="flex items-center gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400 flex-1">
          Who these people are
        </p>
        {!roster.sheetLoaded && (
          <Chip tone="bg-amber-50 text-amber-800 ring-amber-200">directory only</Chip>
        )}
      </div>

      {!roster.sheetLoaded && (
        <p className="mt-2 text-[11.5px] text-amber-800 leading-relaxed">
          The signed workbook has not been loaded yet, so these names are the intranet
          directory — the on-roll population. Most contract workers have no account, so
          this list is a floor and not the plant.
        </p>
      )}
      {roster.punchFeedPartial && (
        <p className="mt-2 text-[11.5px] text-slate-500 leading-relaxed">
          The punch feed could not be read, so who is on the floor today is not shown.
        </p>
      )}

      {!named || named.named === 0 ? (
        <p className="mt-2 text-[11.5px] text-slate-500">
          Nobody on the roster is filed under {d.name} yet.
        </p>
      ) : (
        <>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-slate-50 py-1.5">
              <p className="text-[15px] font-black tabular-nums text-slate-900">{d.sanctioned}</p>
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                allowed</p>
            </div>
            <div className="rounded-lg bg-slate-50 py-1.5">
              <p className="text-[15px] font-black tabular-nums text-slate-900">{named.named}</p>
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                named</p>
            </div>
            <div className="rounded-lg bg-slate-50 py-1.5">
              <p className="text-[15px] font-black tabular-nums text-slate-900">
                {named.present === null ? '—' : named.present}
              </p>
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                swiped in</p>
            </div>
          </div>

          <p className="mt-2 text-[11px] text-slate-500 tabular-nums">
            {named.onRoll} on roll · {named.contract} contract
            {named.noCode > 0 && ` · ${named.noCode} with no employee code`}
            {gap > 0 && ` · ${gap} allowed but not named`}
          </p>

          <ul className="mt-2 space-y-1">
            {named.subDepartments.map((s) => (
              <li key={s.subDept || '—'}
                className="flex items-center gap-2 text-[11.5px]">
                <span className="truncate flex-1 text-slate-700">
                  {s.subDept || 'Not filed under a sub-department'}
                </span>
                <span className="tabular-nums text-slate-500 shrink-0">
                  {s.named} named
                  {s.present !== null && ` · ${s.present} in`}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Figure({ label, value, tone }: {
  label: string; value: string | number; tone?: string;
}) {
  return (
    <div className="rounded-xl ring-1 ring-slate-200 px-3 py-2.5">
      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</p>
      <p className={`mt-0.5 text-[21px] font-black tabular-nums leading-none
        ${tone ?? 'text-slate-900'}`}>{value}</p>
    </div>
  );
}

const COLUMNS: { key: keyof SubDeptLine; label: string }[] = [
  { key: 'onRollStaff', label: 'On-roll staff' },
  { key: 'onRollWorker', label: 'On-roll worker' },
  { key: 'contractWorker', label: 'Contract worker' },
  { key: 'contractStaff', label: 'Contract staff' },
  { key: 'upcomingStaff', label: 'Upcoming staff' },
];

/* Correcting a signed figure. It asks for a reason because that reason is
   written to the activity log beside the old and new values — this is a
   transcription fix, not the way extra people are granted, and a modal is
   the right shell for it precisely because it interrupts. Each field that
   has moved says what it was, so a slip is visible before it is saved. */
function BudgetModal({ line, onDone, onClose }: {
  line: SubDeptLine; onDone: () => void; onClose: () => void;
}) {
  const [values, setValues] = useState<Record<string, number>>({
    onRollStaff: line.onRollStaff, onRollWorker: line.onRollWorker,
    contractWorker: line.contractWorker, contractStaff: line.contractStaff,
    upcomingStaff: line.upcomingStaff, sanctioned: line.sanctioned,
  });
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const columnTotal = COLUMNS.reduce((n, c) => n + (values[c.key as string] || 0), 0);
  const changed = COLUMNS.some((c) => values[c.key as string] !== (line[c.key] as number))
    || values.sanctioned !== line.sanctioned;

  async function save() {
    setSaving(true); setError('');
    try {
      await saveBudgetLine({ id: line.id, reason, ...values });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'It could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open size="md" tone={HUE.amber} onClose={onClose}
      title={`Correct the signed figure — ${line.subDept}`}
      subtitle="For a transcription error against the signed sheet. Granting extra people is a request, not an edit here."
      footer={(
        <>
          <button type="button" onClick={save}
            disabled={saving || reason.trim().length < 5 || !changed}
            className="rounded-lg bg-slate-900 px-3.5 py-2 text-[12.5px] font-bold text-white
              hover:bg-slate-800 disabled:opacity-40">
            {saving ? 'Saving…' : 'Save the correction'}
          </button>
          <button type="button" onClick={onClose}
            className="rounded-lg ring-1 ring-slate-200 bg-white px-3.5 py-2 text-[12.5px]
              font-bold text-slate-600 hover:bg-slate-50">
            Cancel
          </button>
          {!changed && (
            <span className="text-[11.5px] text-slate-400">Nothing has been changed yet.</span>
          )}
        </>
      )}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {[...COLUMNS, { key: 'sanctioned' as const, label: 'Sanctioned total' }].map((c) => {
            const was = line[c.key] as number;
            const now = values[c.key as string];
            return (
              <label key={c.key}
                className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                {c.label}
                <input type="number" min={0} value={now}
                  onChange={(e) => setValues({ ...values, [c.key]: Number(e.target.value) })}
                  className={`block w-full mt-0.5 rounded-lg ring-1 px-2.5 py-1.5
                    text-[13px] font-semibold tabular-nums text-slate-800 outline-none
                    focus:ring-2 focus:ring-slate-400
                    ${now !== was ? 'ring-amber-400 bg-amber-50/60' : 'ring-slate-200'}`} />
                {now !== was && (
                  <span className="block mt-0.5 text-[10px] font-bold text-amber-700 normal-case">
                    was {was}
                  </span>
                )}
              </label>
            );
          })}
        </div>

        {columnTotal !== values.sanctioned && (
          <p className="rounded-lg bg-amber-50 ring-1 ring-amber-200 px-3 py-2
            text-[11.5px] font-semibold text-amber-900">
            The columns add to {columnTotal} and the sanctioned total says {values.sanctioned}.
            That is allowed — the sheet is signed per column — and the row will be flagged as
            not adding up.
          </p>
        )}

        <label className="block text-[10px] font-bold uppercase tracking-wide text-slate-500">
          Why is the signed figure changing?
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2}
            placeholder="e.g. Transcription error against the signed sheet, page 4."
            className="block w-full mt-0.5 rounded-lg ring-1 ring-slate-200 px-2.5 py-2
              text-[12.5px] font-medium text-slate-800 outline-none focus:ring-2
              focus:ring-slate-400 normal-case" />
          <span className="block mt-1 text-[10.5px] font-semibold text-slate-400 normal-case">
            Written to the activity log beside the old and new values. At least five characters.
          </span>
        </label>

        {error && (
          <p className="rounded-lg bg-rose-50 ring-1 ring-rose-200 px-3 py-2 text-[12px]
            font-semibold text-rose-700">{error}</p>
        )}
      </div>
    </Modal>
  );
}
