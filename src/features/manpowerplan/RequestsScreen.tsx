/* Requests for people above the sanctioned number.
 *
 * The ladder chips show all four rungs from the moment a request is raised,
 * with the current one ringed. A `skipped` rung — the raiser's own — renders
 * as a dash and never a tick: they did not approve it, they were simply not
 * asked, and the trail has to be able to say which of the two happened.
 *
 * Dates are built with the local `iso()` helper, never `toISOString()`: in IST
 * that returns yesterday for anything before 05:30. */
import { useMemo, useState } from 'react';
import {
  ArrowRight, BellRing, CalendarX2, Check, CheckCircle2, ClipboardList, Clock, Download,
  Plus, Timer, UserCheck, X,
} from 'lucide-react';
import {
  actOnRequisition, fillRequisition, raiseRequisition, remindRequisition, withdrawRequisition,
} from './api';
import type {
  DepartmentRow, Me, Requisition, RequisitionList, Step,
} from './api';
import { Banner, Card, Chip, Empty, iso, since, Tile } from './ui';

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
  skipped: 'bg-slate-50 text-slate-400 ring-slate-200',
};

type Filter = 'all' | 'waiting' | 'mine' | 'pending' | 'approved' | 'urgent' | 'expired';

const FILTER_LABEL: Record<Filter, string> = {
  all: 'Everything', waiting: 'Waiting on me', mine: 'Mine', pending: 'Open',
  approved: 'Approved', urgent: 'Urgent', expired: 'Ran out',
};

export default function RequestsScreen({ data, me, departments, filter, onFilter, onReload, onExport }: {
  data: RequisitionList; me: Me; departments: DepartmentRow[];
  filter: Filter; onFilter: (f: Filter) => void; onReload: () => void; onExport?: () => void;
}) {
  const [raising, setRaising] = useState(false);

  const counts = useMemo(() => ({
    pending: data.requisitions.filter((r) => r.status === 'pending').length,
    approved: data.requisitions.filter((r) => r.status === 'approved').length,
    people: data.requisitions.filter((r) => r.status === 'approved').reduce((n, r) => n + r.count, 0),
  }), [data.requisitions]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <Tile icon={Clock} label="Waiting on you" value={data.myPending}
          hint={data.myPending ? 'your signature is the next one' : 'nothing to sign'}
          tone="border-l-amber-500" onClick={() => onFilter('waiting')}
          active={filter === 'waiting'} />
        <Tile icon={ClipboardList} label="Open requests" value={counts.pending}
          hint="somewhere on the ladder" tone="border-l-slate-400"
          onClick={() => onFilter('pending')} active={filter === 'pending'} />
        <Tile icon={CheckCircle2} label="Approved" value={counts.approved}
          hint={`${counts.people} people signed off`} tone="border-l-teal-600"
          onClick={() => onFilter('approved')} active={filter === 'approved'} />
        <Tile icon={UserCheck} label="Raised by you" value={me.myOpen}
          hint="still open" tone="border-l-violet-500"
          onClick={() => onFilter('mine')} active={filter === 'mine'} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(FILTER_LABEL) as Filter[]).map((f) => (
          <button key={f} type="button" onClick={() => onFilter(f)}
            className={`rounded-lg px-2.5 py-1.5 text-[11.5px] font-bold ring-1
              ${filter === f ? 'bg-slate-900 text-white ring-slate-900'
                : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50'}`}>
            {FILTER_LABEL[f]}
          </button>
        ))}
        <div className="flex-1" />
        {onExport && (
          <button type="button" onClick={onExport}
            className="inline-flex items-center gap-1.5 rounded-lg ring-1 ring-slate-200 bg-white
              px-2.5 py-1.5 text-[11.5px] font-bold text-slate-600 hover:bg-slate-50">
            <Download className="w-3.5 h-3.5" />CSV
          </button>
        )}
        {data.canRaise && (
          <button type="button" onClick={() => setRaising(!raising)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5
              text-[12px] font-bold text-white hover:bg-slate-800">
            {raising ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            {raising ? 'Close' : 'Raise a request'}
          </button>
        )}
      </div>

      {!data.canRaise && (
        <Banner kind="info">
          You can read requests but not raise one. Raising needs the "Raise a request" right,
          which an administrator grants under Access — or comes with being named on the
          approval ladder for a department.
        </Banner>
      )}

      {raising && (
        <RaiseForm data={data} departments={departments}
          onDone={() => { setRaising(false); onReload(); }} />
      )}

      {data.requisitions.length === 0 ? (
        <Empty>
          {filter === 'all'
            ? 'No request has been raised for any department you can see.'
            : 'Nothing matches that filter.'}
        </Empty>
      ) : (
        <div className="space-y-3">
          {data.requisitions.map((r) => (
            <RequestCard key={r.id} r={r} ladder={data.ladder} onReload={onReload}
              cooldown={data.remindCooldownHours} />
          ))}
        </div>
      )}
    </div>
  );
}

function Ladder({ steps, stage }: { steps: Step[]; stage: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {steps.map((s, i) => (
        <span key={s.order} className="flex items-center gap-1">
          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px]
            font-bold ring-1 ${STEP_TONE[s.decision]}
            ${s.role === stage ? 'ring-2 ring-amber-400' : ''}`}
            title={s.note || s.by || ''}>
            {s.decision === 'approved' && <Check className="w-3 h-3" />}
            {s.decision === 'rejected' && <X className="w-3 h-3" />}
            {s.decision === 'skipped' && <span aria-hidden>—</span>}
            {s.roleLabel}
            {s.by && <span className="font-medium opacity-70">· {s.by}</span>}
          </span>
          {i < steps.length - 1 && <ArrowRight className="w-3 h-3 text-slate-300" />}
        </span>
      ))}
    </div>
  );
}

function RequestCard({ r, ladder, onReload, cooldown }: {
  r: Requisition; ladder: { role: string; label: string }[]; onReload: () => void;
  cooldown: number;
}) {
  const [note, setNote] = useState('');
  const [filled, setFilled] = useState(String(r.filled));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showFill, setShowFill] = useState(false);
  const [sent, setSent] = useState('');

  async function run(fn: () => Promise<unknown>) {
    setBusy(true); setError('');
    try { await fn(); onReload(); } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work.');
    } finally { setBusy(false); }
  }

  return (
    <section className="bg-white rounded-xl ring-1 ring-slate-200 p-4 space-y-3">
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[13.5px] font-black text-slate-900">
              {r.count} {r.count === 1 ? 'person' : 'people'} · {r.department}
            </h3>
            <Chip tone={STATUS_TONE[r.status]}>{r.statusLabel}</Chip>
            {r.priority === 'urgent' && (
              <Chip tone="bg-rose-50 text-rose-700 ring-rose-200">urgent</Chip>
            )}
            {r.live && <Chip tone="bg-teal-50 text-teal-700 ring-teal-200">live today</Chip>}
            {/* Approved and past the date it was needed to. It is still
                "Approved" because expiry is a fact about today, not a status
                — without this chip it reads identically to a live one. */}
            {r.expired && (
              <Chip tone="bg-slate-800 text-white ring-slate-800">
                <CalendarX2 className="w-3 h-3" />ran out
              </Chip>
            )}
          </div>
          <p className="mt-0.5 text-[11.5px] text-slate-500 tabular-nums">
            {r.number} · {r.kindLabel}{r.subDept ? ` · ${r.subDept}` : ''}
            {r.shift !== 'any' ? ` · ${r.shiftLabel}` : ''} · {r.fromDate} to {r.toDate} ({r.days} days)
          </p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-[11px] text-slate-500">Raised by {r.raisedBy || 'somebody since removed'}</p>
          {r.status === 'pending' && r.waitingHours != null && (
            <p className="text-[11px] font-bold text-amber-700 flex items-center gap-1 justify-end">
              <Timer className="w-3 h-3" />
              {since(r.waitingHours)} with the {r.stageLabel}
            </p>
          )}
          {r.status === 'approved' && (
            <p className="text-[11px] font-semibold text-slate-600 tabular-nums">
              {r.filled} of {r.count} joined
              {r.outstanding > 0 && <span className="text-amber-700"> · {r.outstanding} to go</span>}
            </p>
          )}
        </div>
      </div>

      <p className="text-[12.5px] text-slate-700 bg-slate-50 rounded-lg px-3 py-2">
        {r.justification}
      </p>

      <Ladder steps={r.steps} stage={r.stage} />

      {r.steps.filter((s) => s.note).map((s) => (
        <p key={s.order} className="text-[11.5px] text-slate-500">
          <span className="font-bold text-slate-600">{s.roleLabel}</span>
          {s.by ? ` (${s.by})` : ''}: {s.note}
        </p>
      ))}

      {error && <p className="text-[12px] font-semibold text-rose-700">{error}</p>}

      {r.expired && r.outstanding > 0 && (
        <p className="text-[11.5px] font-semibold text-slate-600 bg-slate-100 rounded-lg px-3 py-2">
          This approval covered {r.fromDate} to {r.toDate} and {r.outstanding} of the {r.count}{' '}
          approved {r.outstanding === 1 ? 'person was' : 'people were'} never recorded as joined.
          The approval has lapsed — raise a fresh request if the people are still needed.
        </p>
      )}

      {(r.canAct || r.canWithdraw || r.canFill || r.canRemind) && (
        <div className="space-y-2 border-t border-slate-100 pt-3">
          {r.canAct && (
            <>
              <input value={note} onChange={(e) => setNote(e.target.value)}
                placeholder="A note — required if you are rejecting it"
                className="w-full rounded-lg ring-1 ring-slate-200 px-2.5 py-1.5
                  text-[12.5px] font-medium text-slate-800" />
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy}
                  onClick={() => run(() => actOnRequisition(r.id, 'approved', note))}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5
                    text-[12px] font-bold text-white hover:bg-emerald-700 disabled:opacity-40">
                  <Check className="w-3.5 h-3.5" />Approve as {r.stageLabel}
                </button>
                <button type="button" disabled={busy || note.trim().length < 3}
                  onClick={() => run(() => actOnRequisition(r.id, 'rejected', note))}
                  className="inline-flex items-center gap-1.5 rounded-lg ring-1 ring-rose-200
                    bg-rose-50 px-3 py-1.5 text-[12px] font-bold text-rose-700
                    hover:bg-rose-100 disabled:opacity-40">
                  <X className="w-3.5 h-3.5" />Reject
                </button>
              </div>
            </>
          )}
          {r.canRemind && (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" disabled={busy}
                onClick={() => run(async () => {
                  const out = await remindRequisition(r.id);
                  setSent(out.reminded.join(', '));
                })}
                className="inline-flex items-center gap-1.5 rounded-lg ring-1 ring-amber-200
                  bg-amber-50 px-3 py-1.5 text-[12px] font-bold text-amber-800
                  hover:bg-amber-100 disabled:opacity-40">
                <BellRing className="w-3.5 h-3.5" />Remind the {r.stageLabel}
              </button>
            </div>
          )}
          {r.canWithdraw && (
            <button type="button" disabled={busy}
              onClick={() => run(() => withdrawRequisition(r.id))}
              className="rounded-lg ring-1 ring-slate-200 px-3 py-1.5 text-[12px]
                font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40">
              Withdraw this request
            </button>
          )}
          {r.canFill && (
            showFill ? (
              <div className="flex flex-wrap items-end gap-2">
                <label className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
                  How many have joined?
                  <input type="number" min={0} max={r.count} value={filled}
                    onChange={(e) => setFilled(e.target.value)}
                    className="block w-24 mt-0.5 rounded-lg ring-1 ring-slate-200 px-2 py-1.5
                      text-[13px] font-semibold tabular-nums text-slate-800" />
                </label>
                <button type="button" disabled={busy}
                  onClick={() => run(() => fillRequisition(r.id, Number(filled)))}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-[12px] font-bold text-white
                    disabled:opacity-40">
                  Record it
                </button>
                <button type="button" onClick={() => setShowFill(false)}
                  className="rounded-lg ring-1 ring-slate-200 px-3 py-1.5 text-[12px]
                    font-bold text-slate-600">Cancel</button>
                <p className="w-full text-[11px] text-slate-500">
                  Up to the {r.count} that were approved. More than that needs another request.
                </p>
              </div>
            ) : (
              <button type="button" onClick={() => setShowFill(true)}
                className="rounded-lg ring-1 ring-slate-200 px-3 py-1.5 text-[12px]
                  font-bold text-slate-600 hover:bg-slate-50">
                Record who has joined
              </button>
            )
          )}
        </div>
      )}

      {/* Outside the action block on purpose: the button it came from
          disappears the moment the reminder lands (the server starts a
          cooldown), and a confirmation that vanishes with the button reads
          as nothing having happened. */}
      {sent && (
        <p className="text-[11.5px] font-semibold text-emerald-700">
          Reminder mailed to {sent}.
        </p>
      )}

      {!sent && r.status === 'pending' && r.remindedAt && !r.canRemind && (
        <p className="text-[11.5px] text-slate-500">
          A reminder has already gone to the {r.stageLabel}. Another can be sent {cooldown} hours
          after the last one.
        </p>
      )}

      {r.status === 'pending' && !r.canAct && !r.canWithdraw && (
        <p className="text-[11.5px] text-slate-500">
          Waiting with the {r.stageLabel}
          {ladder.length ? ` — ${ladder.map((l) => l.label).join(' → ')}` : ''}.
        </p>
      )}
    </section>
  );
}

function RaiseForm({ data, departments, onDone }: {
  data: RequisitionList; departments: DepartmentRow[]; onDone: () => void;
}) {
  const today = iso(new Date());
  const [form, setForm] = useState({
    departmentId: departments[0]?.id ?? 0,
    subDept: '', kind: data.kinds[0]?.value ?? 'additional',
    shift: 'any', priority: 'normal',
    count: 1, fromDate: today, toDate: today, justification: '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const dept = departments.find((d) => d.id === form.departmentId);

  async function submit() {
    setBusy(true); setError('');
    try {
      await raiseRequisition({ ...form, count: Number(form.count) });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'It could not be raised.');
    } finally { setBusy(false); }
  }

  if (!departments.length) {
    return (
      <Banner kind="warn">
        There is no department in your scope to raise a request for. An administrator sets that
        under Access.
      </Banner>
    );
  }

  return (
    <Card title="Raise a manpower request"
      subtitle="It goes to the Reporting Manager, then the HOD, then the Plant Head, then HR.">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Department">
          <select value={form.departmentId}
            onChange={(e) => setForm({ ...form, departmentId: Number(e.target.value), subDept: '' })}
            className={input}>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </Field>
        <Field label="Sub-department (optional)">
          {dept && dept.subDepartments.length ? (
            <select value={form.subDept} onChange={(e) => setForm({ ...form, subDept: e.target.value })}
              className={input}>
              <option value="">Not specified</option>
              {dept.subDepartments.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          ) : (
            <input value={form.subDept} onChange={(e) => setForm({ ...form, subDept: e.target.value })}
              className={input} placeholder="e.g. Filling line 2" />
          )}
        </Field>
        <Field label="How many people">
          <input type="number" min={1} value={form.count}
            onChange={(e) => setForm({ ...form, count: Number(e.target.value) })}
            className={`${input} tabular-nums`} />
        </Field>
        <Field label="Kind">
          <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}
            className={input}>
            {data.kinds.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
          </select>
        </Field>
        <Field label="Shift">
          <select value={form.shift} onChange={(e) => setForm({ ...form, shift: e.target.value })}
            className={input}>
            {data.shifts.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </Field>
        <Field label="Priority">
          <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}
            className={input}>
            {data.priorities.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </Field>
        <Field label="Needed from">
          <input type="date" value={form.fromDate}
            onChange={(e) => setForm({ ...form, fromDate: e.target.value })} className={input} />
        </Field>
        <Field label="Needed to">
          <input type="date" value={form.toDate} min={form.fromDate}
            onChange={(e) => setForm({ ...form, toDate: e.target.value })} className={input} />
        </Field>
      </div>
      <Field label="Why are the extra people needed?">
        <textarea rows={3} value={form.justification}
          onChange={(e) => setForm({ ...form, justification: e.target.value })}
          placeholder="e.g. Festive season volumes on the filling line; two shifts from 1 January."
          className={input} />
      </Field>
      {error && <p className="mt-2 text-[12px] font-semibold text-rose-700">{error}</p>}
      <button type="button" onClick={submit}
        disabled={busy || form.justification.trim().length < 10 || Number(form.count) < 1}
        className="mt-3 rounded-lg bg-slate-900 px-4 py-2 text-[12.5px] font-bold text-white
          hover:bg-slate-800 disabled:opacity-40">
        {busy ? 'Sending…' : 'Send it up the ladder'}
      </button>
    </Card>
  );
}

const input = 'w-full rounded-lg ring-1 ring-slate-200 px-2.5 py-1.5 text-[12.5px] font-medium text-slate-800';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
      {label}
      <span className="block mt-0.5 font-normal normal-case tracking-normal">{children}</span>
    </label>
  );
}
