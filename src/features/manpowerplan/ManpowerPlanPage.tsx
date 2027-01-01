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
  ArrowLeft, ArrowRight, BarChart3, BellRing, ClipboardList, LayoutDashboard, Loader2, Moon,
  Settings, Sun, Sunrise, TrendingUp, Users,
} from 'lucide-react';
import {
  downloadCsv, getAccess, getAnalytics, getDepartments, getMe, getMovement, getOverview,
  getRequisitions, getRoles, getWorkforce,
} from './api';
import type {
  AccessList, Analytics, Departments, Me, Movement, Overview, RequisitionList, Right, Role,
  RoleRow, WorkforceBoard,
} from './api';
import { Banner, Chip, iso, lookOf, Skeleton, Toasts, useToasts } from './ui';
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
  /* A few plain words under the name, so somebody new can tell the screens
     apart without opening each one. */
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
  needs: Right | null;
}

const TABS: TabDef[] = [
  { key: 'plan', label: 'The plan', hint: 'Allowed vs. here', icon: LayoutDashboard, tone: 'teal', needs: 'view_plan' },
  { key: 'requests', label: 'Requests', hint: 'Ask for more people', icon: ClipboardList, tone: 'amber', needs: 'view_plan' },
  { key: 'workforce', label: 'Workforce', hint: 'Who is here today', icon: Users, tone: 'teal', needs: 'view_people' },
  { key: 'analytics', label: 'Analytics', hint: 'How requests move', icon: BarChart3, tone: 'violet', needs: 'view_analytics' },
  { key: 'movement', label: 'People flow', hint: 'Who joined, and when', icon: TrendingUp, tone: 'violet', needs: 'view_analytics' },
  { key: 'setup', label: 'Setup', hint: 'Approvers and access', icon: Settings, tone: 'slate', needs: null },
];

/* "RAINY CHAUDHARY" → "Rainy". HRMS sends many names in capitals. */
function firstName(name: string) {
  const w = (name || '').trim().split(/\s+/)[0] ?? '';
  return w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : '';
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return { text: 'Good morning', icon: Sunrise };
  if (h < 17) return { text: 'Good afternoon', icon: Sun };
  return { text: 'Good evening', icon: Moon };
}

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
      <header className="space-y-4">
        <button type="button" onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-full bg-white ring-1 ring-slate-200
            px-3 py-1.5 text-[12px] font-bold text-slate-600 shadow-sm hover:text-slate-900
            hover:ring-slate-300 hover:-translate-x-0.5 transition-all">
          <ArrowLeft className="w-3.5 h-3.5" />Back to the dashboard
        </button>

        <Welcome me={me} onWaiting={() => { setFilter('waiting'); setTab('requests'); }} />

        <nav className="grid gap-2 grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 stagger"
          aria-label="Manpower Planning screens">
          {tabs.map((t) => {
            const on = tab === t.key;
            const look = lookOf(t.tone);
            return (
              <button key={t.key} type="button" onClick={() => setTab(t.key)}
                aria-current={on ? 'page' : undefined}
                className={`group relative flex items-center gap-2.5 rounded-2xl px-3 py-2.5
                  text-left transition-all duration-300
                  ${on ? 'bg-slate-900 text-white shadow-lg shadow-slate-900/25 -translate-y-0.5'
                    : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:ring-slate-300 hover:shadow-md hover:-translate-y-0.5'}`}>
                <span className={`w-9 h-9 shrink-0 rounded-xl inline-flex items-center justify-center
                  bg-gradient-to-br ${look.bubble} text-white shadow-md ${look.shadow}
                  transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6`}>
                  <t.icon className="w-4.5 h-4.5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[12.5px] font-black leading-tight">{t.label}</span>
                  <span className={`block text-[10.5px] leading-tight truncate
                    ${on ? 'text-white/65' : 'text-slate-400'}`}>{t.hint}</span>
                </span>
                {t.key === 'requests' && me.waitingOnMe > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[22px] h-[22px] px-1.5
                    rounded-full bg-rose-600 text-white text-[11px] font-black inline-flex
                    items-center justify-center ring-2 ring-white shadow animate-bounce-subtle">
                    {me.waitingOnMe}
                  </span>
                )}
              </button>
            );
          })}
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

/* The greeting band. Light ground with colour drifting in it, like the UPLIFT
   Stars hero, and a small drawing of the plant on the right — decoration
   only, hidden from screen readers. Everything it says is what the old header
   said: the year, the person's level and scope, their rungs, and what is
   waiting on them, which is now a button straight to those requests. */
function Welcome({ me, onWaiting }: { me: Me; onWaiting: () => void }) {
  const g = greeting();
  const name = firstName(me.me?.name ?? '');
  return (
    <section className="relative overflow-hidden rounded-3xl ring-1 ring-slate-200
      bg-gradient-to-br from-amber-50 via-white to-teal-50 shadow-sm animate-pop">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -top-20 left-1/3 w-72 h-72 rounded-full bg-amber-200/50
          blur-3xl animate-aurora" />
        <div className="absolute -bottom-24 -right-10 w-80 h-80 rounded-full bg-teal-200/50
          blur-3xl animate-aurora-slow" />
        <div className="absolute inset-0 dotfield opacity-50" />
      </div>
      <div className="relative flex flex-wrap items-center gap-x-6 gap-y-4 px-5 sm:px-7 py-5">
        <div className="min-w-0 flex-1 basis-[320px]">
          <p className="inline-flex items-center gap-1.5 text-[12px] font-bold text-amber-700">
            <g.icon className="w-4 h-4" />{g.text}{name ? `, ${name}` : ''}
          </p>
          <h1 className="mt-1 text-[26px] sm:text-[30px] font-black tracking-tight leading-tight
            text-slate-900">
            Manpower{' '}
            <span className="bg-gradient-to-r from-amber-500 to-teal-600 bg-clip-text text-transparent">
              Planning
            </span>
          </h1>
          <p className="mt-1 text-[12.5px] text-slate-600 max-w-[60ch]">
            Sanctioned headcount for <b className="text-slate-800">{me.fy}</b>, who is on the
            floor, and the requests to go past it
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <Chip tone="bg-slate-900 text-white ring-slate-900">{me.levelLabel}</Chip>
            <Chip tone="bg-white text-slate-700 ring-slate-200">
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
          </div>
          {me.waitingOnMe > 0 && (
            <button type="button" onClick={onWaiting}
              className="mt-4 group inline-flex items-center gap-2.5 rounded-2xl bg-gradient-to-r
                from-amber-400 to-amber-500 pl-2 pr-4 py-2 text-[13px] font-black text-amber-950
                shadow-lg shadow-amber-500/30 ring-1 ring-amber-300 animate-glow
                hover:-translate-y-0.5 transition-transform">
              <span className="w-8 h-8 rounded-xl bg-white/80 inline-flex items-center justify-center">
                <BellRing className="w-4 h-4 text-amber-600 animate-bounce-subtle" />
              </span>
              {me.waitingOnMe} {me.waitingOnMe === 1 ? 'request is' : 'requests are'} waiting on you
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </button>
          )}
        </div>
        <PlantArt />
      </div>
    </section>
  );
}

/* A plant, three people in hard hats and a clipboard: drawn, not a photo,
   and purely decorative. */
function PlantArt() {
  return (
    <svg viewBox="0 0 260 150" className="hidden md:block w-[250px] h-[144px] shrink-0 animate-float-slow"
      aria-hidden>
      <defs>
        <linearGradient id="mpp-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#e2e8f0" />
        </linearGradient>
        <linearGradient id="mpp-roof" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#14b8a6" /><stop offset="1" stopColor="#0d9488" />
        </linearGradient>
      </defs>
      <ellipse cx="130" cy="140" rx="118" ry="8" fill="#0f172a" opacity="0.07" />
      {/* chimney and smoke */}
      <rect x="40" y="30" width="14" height="50" rx="2" fill="#94a3b8" />
      <circle cx="47" cy="22" r="7" fill="#e2e8f0" className="animate-sparkle" />
      <circle cx="58" cy="12" r="5" fill="#f1f5f9" className="animate-sparkle" style={{ animationDelay: '0.8s' }} />
      {/* the building, saw-tooth roof */}
      <path d="M20 80 L20 135 L200 135 L200 80 L170 60 L170 80 L140 60 L140 80 L110 60 L110 80 L80 60 L80 80 Z"
        fill="url(#mpp-wall)" stroke="#cbd5e1" strokeWidth="1.5" />
      <path d="M80 80 L110 60 L110 80 L140 60 L140 80 L170 60 L170 80 L200 80" fill="none"
        stroke="url(#mpp-roof)" strokeWidth="5" strokeLinejoin="round" />
      {[34, 64, 94, 124, 154].map((x) => (
        <rect key={x} x={x} y="92" width="18" height="14" rx="2" fill="#fde68a" opacity="0.9" />
      ))}
      <rect x="168" y="108" width="22" height="27" rx="2" fill="#0d9488" opacity="0.85" />
      {/* three people in hard hats */}
      {[{ x: 214, c: '#f59e0b' }, { x: 236, c: '#0d9488' }, { x: 192, c: '#7c3aed' }].map((p, i) => (
        <g key={i} transform={`translate(${p.x} ${i === 2 ? 104 : 100})`}>
          <path d="M-9 35 C-9 22 -5 16 0 16 C5 16 9 22 9 35 Z" fill={p.c} />
          <circle cx="0" cy="9" r="6.5" fill="#fcd9b6" />
          <path d="M-7.5 7 A7.5 7.5 0 0 1 7.5 7 L8.5 8.5 L-8.5 8.5 Z" fill="#facc15" stroke="#ca8a04" strokeWidth="0.8" />
        </g>
      ))}
      {/* clipboard */}
      <g transform="translate(222 30) rotate(8)">
        <rect x="0" y="0" width="30" height="38" rx="4" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.5" />
        <rect x="9" y="-3" width="12" height="6" rx="2" fill="#94a3b8" />
        <path d="M6 13 l3 3 l5 -6" stroke="#0d9488" strokeWidth="2" fill="none" strokeLinecap="round" />
        <rect x="16" y="12" width="9" height="2.5" rx="1" fill="#e2e8f0" />
        <path d="M6 24 l3 3 l5 -6" stroke="#0d9488" strokeWidth="2" fill="none" strokeLinecap="round" />
        <rect x="16" y="23" width="9" height="2.5" rx="1" fill="#e2e8f0" />
      </g>
    </svg>
  );
}
