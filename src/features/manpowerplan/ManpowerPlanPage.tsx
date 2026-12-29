/* Manpower Planning — the sanctioned headcount, who is actually on the floor,
 * and the requests to go past the plan.
 *
 * **The tabs are drawn from `/me/`, never guessed.** The server answers with
 * the rights this person holds and this page shows the screens those rights
 * reach. A tab shown by mistake would be a 403 the user reads as a broken
 * page; a screen hidden by mistake is a support call. Neither is the security
 * boundary — the server checks the same right again on every call — so when in
 * doubt, hide the tab and let the person ask.
 *
 * **Every screen fetches its own data, when it is opened.** The workforce
 * board is a few thousand rows and the analytics walks every request's ladder;
 * loading all of it to draw the Overview made opening the tool slow for the
 * people who only ever read the Overview.
 *
 * Back button: the shell has no router, so this is the only way out. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft, BarChart3, ClipboardList, LayoutDashboard, Loader2, Settings,
  TrendingUp, Users,
} from 'lucide-react';
import {
  downloadCsv, getAccess, getAnalytics, getDepartments, getMe, getMovement, getOverview,
  getRequisitions, getRoles, getWorkforce,
} from './api';
import type {
  AccessList, Analytics, Departments, Me, Movement, Overview, RequisitionList, Right, Role,
  RoleRow, WorkforceBoard,
} from './api';
import { Banner, Chip, iso, Skeleton, Toasts, useToasts } from './ui';
import OverviewScreen from './OverviewScreen';
import WorkforceScreen from './WorkforceScreen';
import RequestsScreen from './RequestsScreen';
import AnalyticsScreen from './AnalyticsScreen';
import MovementScreen from './MovementScreen';
import SetupScreen from './SetupScreen';

type Tab = 'plan' | 'workforce' | 'requests' | 'analytics' | 'movement' | 'setup';
type Filter = 'all' | 'waiting' | 'mine' | 'pending' | 'approved' | 'urgent' | 'expired';

interface TabDef {
  key: Tab; label: string;
  icon: React.ComponentType<{ className?: string }>;
  needs: Right | null;
}

const TABS: TabDef[] = [
  { key: 'plan', label: 'The plan', icon: LayoutDashboard, needs: 'view_plan' },
  { key: 'requests', label: 'Requests', icon: ClipboardList, needs: 'view_plan' },
  { key: 'workforce', label: 'Workforce', icon: Users, needs: 'view_people' },
  { key: 'analytics', label: 'Analytics', icon: BarChart3, needs: 'view_analytics' },
  { key: 'movement', label: 'People flow', icon: TrendingUp, needs: 'view_analytics' },
  { key: 'setup', label: 'Setup', icon: Settings, needs: null },
];

const FILTER_QUERY: Record<Filter, string> = {
  all: '', waiting: '?waitingOnMe=1', mine: '?mine=1',
  pending: '?status=pending', approved: '?status=approved',
  urgent: '?status=urgent',
  /* Not a stored status: the server reads it off today's date against the
     period the request covers, and counts only the ones with people still
     unhired. */
  expired: '?status=expired',
};

type Roles = {
  roles: RoleRow[]; canManage: boolean;
  roleChoices: { value: Role; label: string }[];
  plantWide: Role[];
};

export default function ManpowerPlanPage({ onBack }: { onBack: () => void }) {
  const { toasts, push, drop } = useToasts();
  const [me, setMe] = useState<Me | null>(null);
  const [tab, setTab] = useState<Tab>('plan');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [overview, setOverview] = useState<Overview | null>(null);
  const [board, setBoard] = useState<WorkforceBoard | null>(null);
  const [requests, setRequests] = useState<RequisitionList | null>(null);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [movement, setMovement] = useState<Movement | null>(null);
  const [departments, setDepartments] = useState<Departments | null>(null);
  const [roles, setRoles] = useState<Roles | null>(null);
  const [access, setAccess] = useState<AccessList | null>(null);

  const [day, setDay] = useState(iso(new Date()));
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  const fail = useCallback((e: unknown) => {
    setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
  }, []);

  useEffect(() => { getMe().then(setMe).catch(fail); }, [fail]);

  const tabs = useMemo(
    () => (me ? TABS.filter((t) => t.needs === null || me.rights.includes(t.needs)) : []),
    [me]);

  /* A right can be taken away while the page is open, and the tab it drew
     would then 403 on every refresh. */
  useEffect(() => {
    if (tabs.length && !tabs.some((t) => t.key === tab)) setTab(tabs[0].key);
  }, [tabs, tab]);

  const loadPlan = useCallback(async (refresh = false) => {
    setBusy(true);
    try {
      const [o, d] = await Promise.all([getOverview(refresh), getDepartments()]);
      setOverview(o); setDepartments(d); setError('');
    } catch (e) { fail(e); } finally { setBusy(false); }
  }, [fail]);

  const loadBoard = useCallback(async (refresh = false) => {
    setBusy(true);
    try {
      const q = new URLSearchParams({ date: day });
      if (debounced) q.set('search', debounced);
      if (refresh) q.set('refresh', '1');
      setBoard(await getWorkforce(`?${q.toString()}`));
      setError('');
    } catch (e) { fail(e); } finally { setBusy(false); }
  }, [day, debounced, fail]);

  const loadRequests = useCallback(async () => {
    setBusy(true);
    try {
      const [list, d] = await Promise.all([getRequisitions(FILTER_QUERY[filter]), getDepartments()]);
      setRequests(list); setDepartments(d); setError('');
    } catch (e) { fail(e); } finally { setBusy(false); }
  }, [filter, fail]);

  const loadSetup = useCallback(async () => {
    setBusy(true);
    try {
      const [d, r, a] = await Promise.all([getDepartments(), getRoles(), getAccess()]);
      setDepartments(d); setRoles(r); setAccess(a); setError('');
    } catch (e) { fail(e); } finally { setBusy(false); }
  }, [fail]);

  useEffect(() => {
    if (!me) return;
    if (tab === 'plan') loadPlan();
    else if (tab === 'workforce') loadBoard();
    else if (tab === 'requests') loadRequests();
    else if (tab === 'analytics') getAnalytics().then(setAnalytics).catch(fail);
    else if (tab === 'movement') getMovement().then(setMovement).catch(fail);
    else if (tab === 'setup') loadSetup();
  }, [me, tab, loadPlan, loadBoard, loadRequests, loadSetup, fail]);

  const refreshMe = useCallback(() => { getMe().then(setMe).catch(fail); }, [fail]);

  /* The plan answers "which department is short"; the board answers "who is
     actually in it". They were two tabs with no road between them, so the
     department drawer now carries one: it switches tab and seeds the search
     the board already debounces, rather than inventing a second filter the
     server would have to learn. */
  const seePeople = useCallback((d: { name: string }) => {
    setSearch(d.name);
    setDebounced(d.name);
    setTab('workforce');
  }, []);

  if (!me) {
    return (
      <div className="p-6">
        {error ? <Banner kind="error">{error}</Banner> : (
          <p className="flex items-center gap-2 text-[13px] text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />Opening Manpower Planning…
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 space-y-4 max-w-[1500px] mx-auto">
      <header className="space-y-3">
        <button type="button" onClick={onBack}
          className="inline-flex items-center gap-1.5 text-[12px] font-bold text-slate-500
            hover:text-slate-900">
          <ArrowLeft className="w-3.5 h-3.5" />Back to the dashboard
        </button>

        <div className="rounded-xl bg-gradient-to-r from-slate-50 via-white to-teal-50/60
          ring-1 ring-slate-200 px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="min-w-0">
            <h1 className="text-[17px] font-black text-slate-900 tracking-tight">
              Manpower Planning
            </h1>
            <p className="text-[11.5px] text-slate-500">
              Sanctioned headcount for {me.fy}, who is on the floor, and the requests to go past it
            </p>
          </div>
          <div className="flex-1" />
          <div className="flex flex-wrap items-center gap-1.5">
            <Chip tone="bg-slate-900 text-white ring-slate-900">{me.levelLabel}</Chip>
            <Chip>
              {me.plantWide ? 'whole plant'
                : me.scopeDepartments.length ? me.scopeDepartments.join(', ')
                  : 'no department matched'}
            </Chip>
            {me.rungs.map((r) => (
              <Chip key={`${r.role}-${r.department}`}
                tone="bg-violet-50 text-violet-700 ring-violet-200">
                {r.roleLabel} · {r.department}
              </Chip>
            ))}
            {me.waitingOnMe > 0 && (
              <Chip tone="bg-amber-50 text-amber-800 ring-amber-200">
                {me.waitingOnMe} waiting on you
              </Chip>
            )}
          </div>
        </div>

        <nav className="flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button key={t.key} type="button" onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px]
                font-bold ring-1 transition-colors
                ${tab === t.key ? 'bg-slate-900 text-white ring-slate-900'
                  : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50'}`}>
              <t.icon className="w-3.5 h-3.5" />{t.label}
              {t.key === 'requests' && me.waitingOnMe > 0 && (
                <span className={`rounded-full px-1.5 text-[10px] font-black
                  ${tab === t.key ? 'bg-white/20' : 'bg-amber-100 text-amber-800'}`}>
                  {me.waitingOnMe}
                </span>
              )}
            </button>
          ))}
        </nav>
      </header>

      {error && <Banner kind="error">{error}</Banner>}

      {me.source === 'default' && (
        <Banner kind="info">
          Nobody has set what you may do in here yet, so you can read the plan for your own
          department and nothing else. An administrator widens that under Setup › What people
          may do.
        </Banner>
      )}

      {tab === 'plan' && (overview
        ? (
          <OverviewScreen data={overview} me={me} busy={busy}
            onRefresh={() => loadPlan(true)} onReload={() => loadPlan()}
            onExport={me.rights.includes('export')
              ? () => { downloadCsv('plan').catch(fail); } : undefined}
            onSeePeople={me.rights.includes('view_people') ? seePeople : undefined} />
        ) : <Loading />)}

      {tab === 'workforce' && (board
        ? (
          <WorkforceScreen data={board} me={me} day={day} onDay={setDay}
            search={search} onSearch={setSearch} busy={busy}
            onRefresh={() => loadBoard(true)}
            onExport={me.rights.includes('export')
              ? () => { downloadCsv('workforce').catch(fail); } : undefined} />
        ) : <Loading />)}

      {tab === 'requests' && (requests
        ? (
          <RequestsScreen data={requests} me={me}
            departments={departments?.departments ?? []}
            filter={filter} onFilter={setFilter}
            onReload={() => { loadRequests(); refreshMe(); }}
            onExport={me.rights.includes('export')
              ? () => { downloadCsv('requests').catch(fail); } : undefined}
            onToast={push} />
        ) : <Loading />)}

      {tab === 'analytics' && (analytics ? <AnalyticsScreen data={analytics} />
        : <Loading tiles={4} rows={8} />)}

      {tab === 'movement' && (movement ? <MovementScreen data={movement} />
        : <Loading tiles={0} rows={8} />)}

      {tab === 'setup' && (departments && roles && access
        ? (
          <SetupScreen me={me} departments={departments} roles={roles} access={access}
            onReload={() => { loadSetup(); refreshMe(); }} />
        ) : <Loading tiles={0} rows={8} />)}

      <Toasts toasts={toasts} onDrop={drop} />
    </div>
  );
}

/* The shape of what is coming rather than a spinner: every one of these
   screens is a row of tiles over a table, and showing that while it loads is
   the difference between waiting and wondering whether anything is
   happening. */
function Loading({ tiles = 4, rows = 6 }: { tiles?: number; rows?: number }) {
  return <Skeleton tiles={tiles} rows={rows} />;
}
