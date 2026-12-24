/* Manpower Planning — sanctioned headcount, and the requests to go past it.
 *
 * Three screens behind one header: Overview (the budget against today's
 * actual), Requests (raise one, and act on the ones waiting on you) and Setup
 * (the department master and the approval ladder, super admin only).
 *
 * Two rules this page keeps that are easy to lose:
 *
 * - **Nothing here computes a headcount.** Sanctioned, approved extras,
 *   actual and the gap all arrive from `/overview/`, so a tile, a table row
 *   and a total cannot disagree. Same reason the Plant Manpower dashboard
 *   does it that way.
 * - **The actual column says when it is incomplete.** The punch feed spells
 *   some departments differently from the master, and anybody it cannot place
 *   is reported in a panel rather than quietly missing — a department short
 *   forty contract workers reads exactly like one that is under strength.
 */
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowLeft, Building2, Check, ChevronDown, ChevronRight, ClipboardList,
  Clock, Loader2, Plus, RefreshCw, Search, Settings, ShieldCheck, Trash2, TrendingUp,
  UserPlus, Users, X,
} from 'lucide-react';
import {
  actOnRequisition, addRole, getDepartments, getOverview, getRequisitions, getRoles,
  raiseRequisition, removeRole, searchPeople, withdrawRequisition,
} from './api';
import type {
  DepartmentRow, Departments, Overview, Person, Requisition, RequisitionList, Role, RoleRow,
} from './api';

type Tab = 'overview' | 'requests' | 'setup';

/* Local date as yyyy-mm-dd. Never toISOString(): in IST that returns
   yesterday for anything before 05:30. */
function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dmy(value: string) {
  if (!value) return '';
  const [y, m, d] = value.split('-');
  return `${d}-${m}-${y}`;
}

const STATUS_TONE: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-800 ring-amber-200',
  approved: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  rejected: 'bg-rose-50 text-rose-800 ring-rose-200',
  withdrawn: 'bg-slate-100 text-slate-600 ring-slate-200',
};

const STEP_TONE: Record<string, string> = {
  waiting: 'bg-white text-slate-500 ring-slate-200',
  approved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  rejected: 'bg-rose-50 text-rose-700 ring-rose-200',
  skipped: 'bg-slate-50 text-slate-500 ring-slate-200',
};

function Tile({ icon: Icon, label, value, hint, tone }: {
  icon: typeof Users; label: string; value: string | number; hint?: string; tone: string;
}) {
  return (
    <div className={`flex-1 min-w-[160px] bg-white rounded-xl ring-1 ring-slate-200 border-l-4 ${tone} px-4 py-3`}>
      <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
        <Icon className="w-3.5 h-3.5" />{label}
      </div>
      <p className="mt-1 text-2xl font-black text-slate-900 tabular-nums">{value}</p>
      {hint && <p className="text-[11px] text-slate-500 mt-0.5">{hint}</p>}
    </div>
  );
}

function Banner({ kind, children }: { kind: 'warn' | 'error' | 'ok'; children: React.ReactNode }) {
  const tone = kind === 'error' ? 'bg-rose-50 ring-rose-200 text-rose-800'
    : kind === 'ok' ? 'bg-emerald-50 ring-emerald-200 text-emerald-800'
      : 'bg-amber-50 ring-amber-200 text-amber-900';
  return (
    <div className={`rounded-xl ring-1 px-4 py-3 text-[12.5px] font-semibold ${tone}`}>
      <div className="flex gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}

/* ───────────────────────── Overview ───────────────────────── */

function OverviewScreen({ data, onRefresh, busy }: {
  data: Overview; onRefresh: () => void; busy: boolean;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const rows = useMemo(
    () => [...data.departments].sort((a, b) => b.sanctioned - a.sanctioned),
    [data.departments]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <Tile icon={ClipboardList} label={`Sanctioned ${data.fy}`} value={data.totals.sanctioned}
          hint="as signed by the HODs" tone="border-l-slate-400" />
        <Tile icon={TrendingUp} label="Approved extra" value={data.totals.approvedExtra}
          hint="requests live today" tone="border-l-violet-500" />
        <Tile icon={Users} label="On the roll today" value={data.totals.actual}
          hint={data.headcount.source === 'api' ? 'from the punch feed' : 'from the directory'}
          tone="border-l-teal-600" />
        <Tile icon={UserPlus} label="Room to hire" value={data.totals.vacancies}
          hint="sanctioned + approved − actual" tone="border-l-amber-500" />
      </div>

      {data.headcount.partial && (
        <Banner kind="warn">
          The actual column is incomplete. The punch feed could not be read, so these
          numbers count only people with an intranet account — most contract workers
          have none. Treat the gap as unknown rather than as vacancies.
        </Banner>
      )}

      {data.headcount.unmatched.length > 0 && (
        <Banner kind="warn">
          <p>
            {data.headcount.unmatched.reduce((n, u) => n + u.people, 0)} people are filed
            under a department this tool does not know, so they are counted against nobody.
            Fixing the spelling in HRMS fixes it everywhere:
          </p>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {data.headcount.unmatched.map(u => (
              <li key={u.department}
                className="rounded-lg bg-white/70 ring-1 ring-amber-200 px-2 py-0.5 text-[11.5px]">
                {u.department} · {u.people}
              </li>
            ))}
          </ul>
        </Banner>
      )}

      {data.headcount.noDepartment > 0 && (
        <p className="text-[11.5px] text-slate-500">
          {data.headcount.noDepartment} people have no department recorded at all and are
          counted in the company total but against no department.
        </p>
      )}

      <div className="bg-white rounded-xl ring-1 ring-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
          <h3 className="text-[13px] font-black text-slate-800">Department by department</h3>
          <button onClick={onRefresh} disabled={busy}
            className="flex items-center gap-1.5 text-[11.5px] font-bold text-slate-600 hover:text-slate-900 disabled:opacity-50">
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            Refresh headcount
          </button>
        </div>
        <div className="max-lg:overflow-x-auto max-lg:overflow-y-hidden">
          <table className="w-full text-[12.5px]">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="text-left font-bold px-4 py-2">Department</th>
                <th className="text-right font-bold px-3 py-2">Sanctioned</th>
                <th className="text-right font-bold px-3 py-2">Approved extra</th>
                <th className="text-right font-bold px-3 py-2">On roll</th>
                <th className="text-right font-bold px-3 py-2">Room to hire</th>
                <th className="text-right font-bold px-4 py-2">Pending</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(d => (
                <Fragment key={d.id}>
                  <tr onClick={() => setOpen(open === d.id ? null : d.id)}
                    className="border-t border-slate-100 hover:bg-slate-50 cursor-pointer">
                    <td className="px-4 py-2.5">
                      <span className="flex items-center gap-1.5 font-bold text-slate-800">
                        {open === d.id ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                          : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                        {d.name}
                        <span className="text-[10.5px] font-bold text-slate-400">{d.code}</span>
                        {!d.inHrms && (
                          <span title="On the budget sheet but not in the HRMS department master"
                            className="rounded bg-amber-50 text-amber-700 ring-1 ring-amber-200 px-1.5 text-[10px] font-bold">
                            not in HRMS
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums font-semibold">{d.sanctioned}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {d.approvedExtra ? <span className="text-violet-700 font-bold">+{d.approvedExtra}</span>
                        : <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums font-semibold">{d.actual}</td>
                    <td className={`px-3 py-2.5 text-right tabular-nums font-bold
                                   ${d.vacancies < 0 ? 'text-rose-700' : 'text-slate-700'}`}>
                      {d.vacancies}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {d.pendingRequests ? <span className="text-amber-700 font-bold">{d.pendingRequests}</span>
                        : <span className="text-slate-300">—</span>}
                    </td>
                  </tr>
                  {open === d.id && (
                    <tr className="bg-slate-50/60">
                      <td colSpan={6} className="px-4 py-3">
                        <table className="w-full text-[11.5px]">
                          <thead className="text-[10px] uppercase tracking-wide text-slate-500">
                            <tr>
                              <th className="text-left font-bold py-1">Sub-department</th>
                              <th className="text-right font-bold px-2">On-roll staff</th>
                              <th className="text-right font-bold px-2">On-roll W</th>
                              <th className="text-right font-bold px-2">Contract W</th>
                              <th className="text-right font-bold px-2">Contract staff</th>
                              <th className="text-right font-bold px-2">Upcoming</th>
                              <th className="text-right font-bold px-2">Sanctioned</th>
                            </tr>
                          </thead>
                          <tbody>
                            {d.subDepartments.map(s => (
                              <tr key={s.subDept} className="border-t border-slate-200/70">
                                <td className="py-1.5 font-semibold text-slate-700">
                                  {s.subDept}
                                  {!s.addsUp && (
                                    <span title={s.note || 'The signed Total is not the sum of its columns'}
                                      className="ml-1.5 rounded bg-rose-50 text-rose-700 ring-1 ring-rose-200 px-1 text-[10px] font-bold">
                                      does not add up
                                    </span>
                                  )}
                                  {s.note && <p className="text-[10.5px] font-normal text-slate-500 mt-0.5">{s.note}</p>}
                                </td>
                                <td className="text-right px-2 tabular-nums">{s.onRollStaff || '—'}</td>
                                <td className="text-right px-2 tabular-nums">{s.onRollWorker || '—'}</td>
                                <td className="text-right px-2 tabular-nums">{s.contractWorker || '—'}</td>
                                <td className="text-right px-2 tabular-nums">{s.contractStaff || '—'}</td>
                                <td className="text-right px-2 tabular-nums">{s.upcomingStaff || '—'}</td>
                                <td className="text-right px-2 tabular-nums font-bold">{s.sanctioned}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── Requests ───────────────────────── */

function Ladder({ req }: { req: Requisition }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {req.steps.map(s => (
        <span key={s.order}
          title={s.note || (s.by ? `${s.by}` : 'Not yet decided')}
          className={`rounded-lg ring-1 px-2 py-0.5 text-[10.5px] font-bold ${STEP_TONE[s.decision]}
                     ${req.stage === s.role ? 'ring-2 ring-amber-400' : ''}`}>
          {s.roleLabel}
          {s.decision === 'approved' && ' ✓'}
          {s.decision === 'rejected' && ' ✕'}
          {s.decision === 'skipped' && ' —'}
          {s.by && <span className="font-normal"> · {s.by}</span>}
        </span>
      ))}
    </div>
  );
}

function RequestCard({ req, onAct, onWithdraw, busy }: {
  req: Requisition;
  onAct: (id: number, decision: 'approved' | 'rejected', note: string) => void;
  onWithdraw: (id: number) => void;
  busy: boolean;
}) {
  const [note, setNote] = useState('');
  const [rejecting, setRejecting] = useState(false);

  return (
    <div className="bg-white rounded-xl ring-1 ring-slate-200 p-4 space-y-2.5">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-black text-slate-900">
            {req.count} × {req.kindLabel.toLowerCase()} · {req.department}
            {req.subDept && <span className="text-slate-500 font-bold"> / {req.subDept}</span>}
          </p>
          <p className="text-[11.5px] text-slate-500 font-semibold">
            {req.number} · raised by {req.raisedBy} · {dmy(req.fromDate)} to {dmy(req.toDate)} ({req.days} days)
          </p>
        </div>
        <span className={`rounded-lg ring-1 px-2 py-0.5 text-[11px] font-bold ${STATUS_TONE[req.status]}`}>
          {req.status === 'pending' ? `With ${req.stageLabel}` : req.statusLabel}
        </span>
      </div>

      <p className="text-[12.5px] text-slate-700 whitespace-pre-wrap">{req.justification}</p>
      <Ladder req={req} />

      {req.steps.filter(s => s.note && s.decision !== 'skipped').map(s => (
        <p key={s.order} className="text-[11.5px] text-slate-600">
          <span className="font-bold">{s.roleLabel}:</span> {s.note}
        </p>
      ))}

      {(req.canAct || req.canWithdraw) && (
        <div className="pt-1 border-t border-slate-100 space-y-2">
          {req.canAct && (
            <>
              {rejecting && (
                <input value={note} onChange={e => setNote(e.target.value)}
                  placeholder="Why is it being rejected? The person who raised it will read this."
                  className="w-full rounded-lg ring-1 ring-slate-200 px-3 py-2 text-[12.5px]
                             focus:outline-none focus:ring-2 focus:ring-slate-400" />
              )}
              <div className="flex flex-wrap gap-2">
                <button disabled={busy} onClick={() => onAct(req.id, 'approved', note)}
                  className="flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700
                             text-white font-bold px-3 py-1.5 text-[12px] disabled:opacity-50">
                  <Check className="w-3.5 h-3.5" />Approve
                </button>
                {rejecting ? (
                  <>
                    <button disabled={busy || note.trim().length < 3}
                      onClick={() => onAct(req.id, 'rejected', note)}
                      className="flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700
                                 text-white font-bold px-3 py-1.5 text-[12px] disabled:opacity-40">
                      <X className="w-3.5 h-3.5" />Confirm reject
                    </button>
                    <button onClick={() => { setRejecting(false); setNote(''); }}
                      className="rounded-lg ring-1 ring-slate-200 font-bold px-3 py-1.5 text-[12px] text-slate-600">
                      Cancel
                    </button>
                  </>
                ) : (
                  <button onClick={() => setRejecting(true)}
                    className="flex items-center gap-1.5 rounded-lg ring-1 ring-rose-200 text-rose-700
                               font-bold px-3 py-1.5 text-[12px] hover:bg-rose-50">
                    <X className="w-3.5 h-3.5" />Reject
                  </button>
                )}
              </div>
            </>
          )}
          {req.canWithdraw && (
            <button disabled={busy} onClick={() => onWithdraw(req.id)}
              className="text-[11.5px] font-bold text-slate-500 hover:text-slate-800 disabled:opacity-50">
              Withdraw this request
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function RaiseForm({ departments, kinds, onDone, onCancel }: {
  departments: DepartmentRow[];
  kinds: { value: string; label: string }[];
  onDone: () => void; onCancel: () => void;
}) {
  const today = iso(new Date());
  const [departmentId, setDepartmentId] = useState<number | ''>('');
  const [subDept, setSubDept] = useState('');
  const [kind, setKind] = useState(kinds[0]?.value || 'additional');
  const [count, setCount] = useState('1');
  const [fromDate, setFrom] = useState(today);
  const [toDate, setTo] = useState(today);
  const [justification, setWhy] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const dept = departments.find(d => d.id === departmentId);

  async function submit() {
    setBusy(true); setError('');
    try {
      await raiseRequisition({
        departmentId: Number(departmentId), subDept, kind,
        count: Number(count), fromDate, toDate, justification,
      });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not raise it.');
    } finally {
      setBusy(false);
    }
  }

  const ready = departmentId !== '' && Number(count) > 0 && justification.trim().length >= 10
    && fromDate && toDate && toDate >= fromDate;

  return (
    <div className="bg-white rounded-xl ring-1 ring-slate-200 p-4 space-y-3">
      <h3 className="text-[13px] font-black text-slate-800">Request extra manpower</h3>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Department</span>
          <select value={departmentId} onChange={e => { setDepartmentId(Number(e.target.value) || ''); setSubDept(''); }}
            className="mt-1 w-full rounded-lg ring-1 ring-slate-200 px-3 py-2 text-[12.5px] bg-white">
            <option value="">Pick a department…</option>
            {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>

        <label className="block">
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Sub-department</span>
          <select value={subDept} onChange={e => setSubDept(e.target.value)} disabled={!dept}
            className="mt-1 w-full rounded-lg ring-1 ring-slate-200 px-3 py-2 text-[12.5px] bg-white disabled:bg-slate-50">
            <option value="">Whole department</option>
            {dept?.subDepartments.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>

        <label className="block">
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">How many people</span>
          <input type="number" min={1} value={count} onChange={e => setCount(e.target.value)}
            className="mt-1 w-full rounded-lg ring-1 ring-slate-200 px-3 py-2 text-[12.5px] tabular-nums" />
        </label>

        <label className="block">
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Kind</span>
          <select value={kind} onChange={e => setKind(e.target.value)}
            className="mt-1 w-full rounded-lg ring-1 ring-slate-200 px-3 py-2 text-[12.5px] bg-white">
            {kinds.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}
          </select>
        </label>

        <label className="block">
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Needed from</span>
          <input type="date" value={fromDate} onChange={e => setFrom(e.target.value)}
            className="mt-1 w-full rounded-lg ring-1 ring-slate-200 px-3 py-2 text-[12.5px]" />
        </label>

        <label className="block">
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Needed to</span>
          <input type="date" value={toDate} min={fromDate} onChange={e => setTo(e.target.value)}
            className="mt-1 w-full rounded-lg ring-1 ring-slate-200 px-3 py-2 text-[12.5px]" />
        </label>
      </div>

      <label className="block">
        <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
          Justification — every approver reads this
        </span>
        <textarea rows={3} value={justification} onChange={e => setWhy(e.target.value)}
          placeholder="What the extra people are for, and what happens without them."
          className="mt-1 w-full rounded-lg ring-1 ring-slate-200 px-3 py-2 text-[12.5px]" />
      </label>

      {dept && (
        <p className="text-[11.5px] text-slate-500">
          {dept.name} is sanctioned {dept.sanctioned} for the year. This request goes to{' '}
          {dept.rm.length ? dept.rm.map(p => p.name).join(' / ') : 'its Reporting Manager'}, then the HOD,
          then the Plant Head, then HR.
        </p>
      )}

      {error && <Banner kind="error">{error}</Banner>}

      <div className="flex gap-2">
        <button disabled={!ready || busy} onClick={submit}
          className="flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white
                     font-bold px-4 py-2 text-[12.5px] disabled:opacity-40">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          Raise request
        </button>
        <button onClick={onCancel}
          className="rounded-lg ring-1 ring-slate-200 font-bold px-4 py-2 text-[12.5px] text-slate-600">
          Cancel
        </button>
      </div>
    </div>
  );
}

function RequestsScreen({ list, departments, reload }: {
  list: RequisitionList; departments: DepartmentRow[]; reload: () => void;
}) {
  const [raising, setRaising] = useState(false);
  const [filter, setFilter] = useState<'all' | 'mine' | 'waiting'>('all');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function act(id: number, decision: 'approved' | 'rejected', note: string) {
    setBusy(true); setError('');
    try { await actOnRequisition(id, decision, note); reload(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not record that.'); }
    finally { setBusy(false); }
  }

  async function withdraw(id: number) {
    setBusy(true); setError('');
    try { await withdrawRequisition(id); reload(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not withdraw it.'); }
    finally { setBusy(false); }
  }

  const rows = list.requisitions.filter(r =>
    filter === 'all' ? true : filter === 'waiting' ? r.canAct : r.canWithdraw || r.raisedById != null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {([['all', 'Everything I can see'], ['waiting', `Waiting on me (${list.myPending})`],
           ['mine', 'Mine']] as const).map(([value, label]) => (
          <button key={value} onClick={() => setFilter(value)}
            className={`rounded-lg px-3 py-1.5 text-[12px] font-bold ring-1
                       ${filter === value ? 'bg-slate-900 text-white ring-slate-900'
                                          : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50'}`}>
            {label}
          </button>
        ))}
        <button onClick={() => setRaising(v => !v)}
          className="ml-auto flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800
                     text-white font-bold px-3 py-1.5 text-[12px]">
          <Plus className="w-3.5 h-3.5" />New request
        </button>
      </div>

      {raising && (
        <RaiseForm departments={departments} kinds={list.kinds}
          onDone={() => { setRaising(false); reload(); }} onCancel={() => setRaising(false)} />
      )}

      {error && <Banner kind="error">{error}</Banner>}

      {rows.length === 0 ? (
        <p className="text-[12.5px] text-slate-500 py-8 text-center">
          {filter === 'waiting' ? 'Nothing is waiting on you.' : 'No requests yet.'}
        </p>
      ) : (
        <div className="space-y-3">
          {rows.map(r => (
            <RequestCard key={r.id} req={r} onAct={act} onWithdraw={withdraw} busy={busy} />
          ))}
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── Setup ───────────────────────── */

function PersonPicker({ onPick }: { onPick: (p: Person) => void }) {
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<Person[]>([]);

  useEffect(() => {
    if (search.trim().length < 2) { setRows([]); return; }
    const t = setTimeout(() => { searchPeople(search).then(setRows).catch(() => setRows([])); }, 300);
    return () => clearTimeout(t);
  }, [search]);

  return (
    <div className="relative">
      <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
      <input value={search} onChange={e => setSearch(e.target.value)}
        placeholder="Search the directory by name or code…"
        className="w-full rounded-lg ring-1 ring-slate-200 pl-8 pr-3 py-2 text-[12.5px]" />
      {rows.length > 0 && (
        <ul className="absolute z-20 mt-1 w-full max-h-56 overflow-y-auto bg-white rounded-lg
                       ring-1 ring-slate-200 shadow-lg">
          {rows.map(p => (
            <li key={p.id}>
              <button onClick={() => { onPick(p); setSearch(''); setRows([]); }}
                className="w-full text-left px-3 py-2 text-[12.5px] hover:bg-slate-50">
                <span className="font-bold text-slate-800">{p.name}</span>
                <span className="text-slate-500"> · {p.code}{p.department ? ` · ${p.department}` : ''}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SetupScreen({ departments, reload }: { departments: Departments; reload: () => void }) {
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [role, setRole] = useState<Role>('hod');
  const [deptId, setDeptId] = useState<number | ''>('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    getRoles().then(r => { setRoles(r.roles); setCanManage(r.canManage); }).catch(() => {});
  }, []);
  useEffect(load, [load]);

  const plantWide = role === 'plant_head' || role === 'hr';

  async function add(p: Person) {
    setBusy(true); setError('');
    try {
      const r = await addRole(role, p.id, plantWide ? null : (deptId === '' ? null : Number(deptId)));
      setRoles(r.roles); reload();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not add that.'); }
    finally { setBusy(false); }
  }

  async function drop(id: number) {
    setBusy(true); setError('');
    try { const r = await removeRole(id); setRoles(r.roles); reload(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not remove that.'); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl ring-1 ring-slate-200 p-4 space-y-3">
        <h3 className="flex items-center gap-2 text-[13px] font-black text-slate-800">
          <ShieldCheck className="w-4 h-4 text-slate-500" />The approval ladder
        </h3>
        <p className="text-[11.5px] text-slate-500">
          Every request climbs Reporting Manager → HOD → Plant Head → HR. A rung the person
          raising it holds is skipped. A rung with nobody on it blocks the request, so the
          form refuses to raise one until all four are filled.
        </p>

        {canManage ? (
          <div className="grid gap-2 sm:grid-cols-[150px_200px_1fr] items-start">
            <select value={role} onChange={e => setRole(e.target.value as Role)}
              className="rounded-lg ring-1 ring-slate-200 px-3 py-2 text-[12.5px] bg-white">
              <option value="rm">Reporting Manager</option>
              <option value="hod">HOD</option>
              <option value="plant_head">Plant Head</option>
              <option value="hr">HR</option>
            </select>
            <select value={plantWide ? '' : deptId} disabled={plantWide}
              onChange={e => setDeptId(Number(e.target.value) || '')}
              className="rounded-lg ring-1 ring-slate-200 px-3 py-2 text-[12.5px] bg-white disabled:bg-slate-50">
              <option value="">{plantWide ? 'Whole plant' : 'Pick a department…'}</option>
              {departments.departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <PersonPicker onPick={add} />
          </div>
        ) : (
          <p className="text-[11.5px] text-slate-500">Only an administrator can change this.</p>
        )}

        {error && <Banner kind="error">{error}</Banner>}
        {busy && <p className="text-[11.5px] text-slate-500">Saving…</p>}

        <div className="grid gap-3 sm:grid-cols-2">
          {(['rm', 'hod', 'plant_head', 'hr'] as Role[]).map(r => (
            <div key={r} className="rounded-lg ring-1 ring-slate-200 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                {r === 'rm' ? 'Reporting Manager' : r === 'hod' ? 'HOD'
                  : r === 'plant_head' ? 'Plant Head' : 'HR'}
              </p>
              {roles.filter(x => x.role === r).length === 0 ? (
                <p className="text-[12px] text-rose-700 font-semibold mt-1">
                  Nobody named — requests cannot get past this rung.
                </p>
              ) : (
                <ul className="mt-1.5 space-y-1">
                  {roles.filter(x => x.role === r).map(x => (
                    <li key={x.id} className="flex items-center gap-2 text-[12px]">
                      <span className="font-bold text-slate-800">{x.user.name}</span>
                      {x.department && <span className="text-slate-500">· {x.department}</span>}
                      {canManage && (
                        <button onClick={() => drop(x.id)} title="Remove"
                          className="ml-auto text-slate-400 hover:text-rose-600">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-xl ring-1 ring-slate-200 overflow-hidden">
        <h3 className="flex items-center gap-2 text-[13px] font-black text-slate-800 px-4 py-3 border-b border-slate-100">
          <Building2 className="w-4 h-4 text-slate-500" />Departments ({departments.fy})
        </h3>
        <div className="max-lg:overflow-x-auto max-lg:overflow-y-hidden">
          <table className="w-full text-[12.5px]">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="text-left font-bold px-4 py-2">Code</th>
                <th className="text-left font-bold px-3 py-2">Department</th>
                <th className="text-left font-bold px-3 py-2">HRMS reporting officer</th>
                <th className="text-left font-bold px-3 py-2">Sub-departments</th>
                <th className="text-right font-bold px-4 py-2">Sanctioned</th>
              </tr>
            </thead>
            <tbody>
              {departments.departments.map(d => (
                <tr key={d.id} className="border-t border-slate-100">
                  <td className="px-4 py-2 font-bold text-slate-500">{d.code}</td>
                  <td className="px-3 py-2 font-bold text-slate-800">
                    {d.name}
                    {!d.inHrms && (
                      <span className="ml-1.5 rounded bg-amber-50 text-amber-700 ring-1 ring-amber-200
                                       px-1.5 text-[10px] font-bold">not in HRMS</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-slate-600">{d.roName || <span className="text-slate-300">—</span>}</td>
                  <td className="px-3 py-2 text-slate-600">
                    {d.subDepartments.length ? d.subDepartments.join(', ') : <span className="text-slate-300">no budget row</span>}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums font-bold">{d.sanctioned || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── Page ───────────────────────── */

export function ManpowerPlanPage({ onBack }: { onBack?: () => void }) {
  const [tab, setTab] = useState<Tab>('overview');
  const [overview, setOverview] = useState<Overview | null>(null);
  const [list, setList] = useState<RequisitionList | null>(null);
  const [departments, setDepartments] = useState<Departments | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (refresh = false) => {
    setBusy(true); setError('');
    try {
      const [o, l, d] = await Promise.all([
        getOverview(refresh), getRequisitions(''), getDepartments(),
      ]);
      setOverview(o); setList(l); setDepartments(d);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load Manpower Planning.');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (error && !overview) {
    return (
      <div className="max-w-2xl mx-auto py-16 space-y-4">
        <Banner kind="error">{error}</Banner>
        {onBack && (
          <button onClick={onBack}
            className="flex items-center gap-1.5 text-[12.5px] font-bold text-slate-600 hover:text-slate-900">
            <ArrowLeft className="w-4 h-4" />Back to the dashboard
          </button>
        )}
      </div>
    );
  }

  if (!overview || !list || !departments) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-400">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-10">
      <div className="flex flex-wrap items-center gap-3">
        {onBack && (
          <button onClick={onBack}
            className="flex items-center gap-1.5 rounded-lg ring-1 ring-slate-200 bg-white px-3 py-1.5
                       text-[12px] font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-50">
            <ArrowLeft className="w-3.5 h-3.5" />Dashboard
          </button>
        )}
        <div className="flex gap-1.5">
          {([['overview', 'Overview', ClipboardList], ['requests', 'Requests', Clock],
             ['setup', 'Setup', Settings]] as const).map(([value, label, Icon]) => (
            <button key={value} onClick={() => setTab(value)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-bold ring-1
                         ${tab === value ? 'bg-slate-900 text-white ring-slate-900'
                                         : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50'}`}>
              <Icon className="w-3.5 h-3.5" />{label}
              {value === 'requests' && list.myPending > 0 && (
                <span className="rounded-full bg-amber-400 text-slate-900 px-1.5 text-[10px] font-black">
                  {list.myPending}
                </span>
              )}
            </button>
          ))}
        </div>
        <p className="ml-auto text-[11.5px] text-slate-500 font-semibold">
          Financial year {overview.fy} · as at {dmy(overview.today)}
        </p>
      </div>

      {tab === 'overview' && (
        <OverviewScreen data={overview} busy={busy} onRefresh={() => load(true)} />
      )}
      {tab === 'requests' && (
        <RequestsScreen list={list} departments={departments.departments} reload={() => load()} />
      )}
      {tab === 'setup' && <SetupScreen departments={departments} reload={() => load()} />}
    </div>
  );
}

export default ManpowerPlanPage;
