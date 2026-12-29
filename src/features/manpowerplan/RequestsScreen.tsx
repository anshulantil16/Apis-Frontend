/* Requests for people above the sanctioned number.
 *
 * **The list is a list and the detail is a drawer.** Every request used to
 * render as a tall card carrying its justification, its four rungs, every
 * note left on it and up to four action controls — so twelve open requests
 * was a page nobody scrolled to the bottom of, and the one waiting on you
 * looked exactly like the eleven that were not. A row now says who, how
 * many, where it is and how long it has been there; opening it gives the
 * whole thing, including the actions.
 *
 * The ladder shows all four rungs from the moment a request is raised, with
 * the current one marked. A `skipped` rung — the raiser's own — renders as a
 * dash and never a tick: they did not approve it, they were simply not
 * asked, and the trail has to be able to say which of the two happened.
 *
 * Dates are built with the local `iso()` helper, never `toISOString()`: in
 * IST that returns yesterday for anything before 05:30. */
import { useMemo, useState } from 'react';
import {
  BellRing, CalendarX2, Check, CheckCircle2, ClipboardList, Clock, Download, Plus,
  Timer, UserCheck, X, Zap,
} from 'lucide-react';
import {
  actOnRequisition, fillRequisition, raiseRequisition, remindRequisition, withdrawRequisition,
} from './api';
import type { DepartmentRow, Me, Requisition, RequisitionList, Step } from './api';
import {
  Banner, Card, Chip, Drawer, Empty, HUE, iso, KeyRow, Modal, Picker, SearchBox, since,
  SortHead, Tile, Toolbar, useSort,
} from './ui';

const STATUS_TONE: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-800 ring-amber-200',
  approved: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  rejected: 'bg-rose-50 text-rose-800 ring-rose-200',
  withdrawn: 'bg-slate-100 text-slate-600 ring-slate-200',
};

type Filter = 'all' | 'waiting' | 'mine' | 'pending' | 'approved' | 'urgent' | 'expired';
type Col = 'department' | 'count' | 'waiting' | 'from' | 'status';

const FILTER_LABEL: Record<Filter, string> = {
  all: 'Everything', waiting: 'Waiting on me', mine: 'Mine', pending: 'Open',
  approved: 'Approved', urgent: 'Urgent', expired: 'Ran out',
};

const ALL = '__all__';

export default function RequestsScreen({
  data, me, departments, filter, onFilter, onReload, onExport, onToast,
}: {
  data: RequisitionList; me: Me; departments: DepartmentRow[];
  filter: Filter; onFilter: (f: Filter) => void; onReload: () => void;
  onExport?: () => void; onToast: (text: string, kind?: 'ok' | 'error') => void;
}) {
  const [raising, setRaising] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [dept, setDept] = useState(ALL);
  const { by, dir, onSort, sign } = useSort<Col>('waiting');

  const counts = useMemo(() => ({
    pending: data.requisitions.filter((r) => r.status === 'pending').length,
    approved: data.requisitions.filter((r) => r.status === 'approved').length,
    people: data.requisitions.filter((r) => r.status === 'approved')
      .reduce((n, r) => n + r.count, 0),
  }), [data.requisitions]);

  const depts = useMemo(() => {
    const seen = new Map<string, number>();
    for (const r of data.requisitions) seen.set(r.department, (seen.get(r.department) ?? 0) + 1);
    return [...seen.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [data.requisitions]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = data.requisitions.filter((r) => {
      if (dept !== ALL && r.department !== dept) return false;
      if (!q) return true;
      return `${r.number} ${r.department} ${r.subDept} ${r.raisedBy} ${r.justification}`
        .toLowerCase().includes(q);
    });
    const key = (r: Requisition): string | number => {
      switch (by) {
        case 'count': return r.count;
        case 'from': return r.fromDate;
        case 'status': return r.statusLabel;
        /* A decided request has no waiting time; it sorts to the far end
           rather than alongside the ones raised this morning. */
        case 'waiting': return r.waitingHours ?? -1;
        default: return r.department;
      }
    };
    return [...list].sort((a, b) => {
      const x = key(a); const y = key(b);
      if (typeof x === 'number' && typeof y === 'number') return sign * (x - y);
      return sign * String(x).localeCompare(String(y));
    });
  }, [data.requisitions, search, dept, by, sign]);

  const open = data.requisitions.find((r) => r.id === openId);
  const index = open ? rows.findIndex((r) => r.id === open.id) : -1;
  const narrowed = rows.length !== data.requisitions.length;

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
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px]
              font-bold ring-1 transition-all
              ${filter === f ? 'bg-slate-900 text-white ring-slate-900'
                : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50 hover:ring-slate-300'}`}>
            {f === 'urgent' && <Zap className="w-3 h-3" />}
            {f === 'expired' && <CalendarX2 className="w-3 h-3" />}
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
          <button type="button" onClick={() => setRaising(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5
              text-[12px] font-bold text-white hover:bg-slate-800">
            <Plus className="w-3.5 h-3.5" />Raise a request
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

      {data.requisitions.length > 0 && (
        <Toolbar count={rows.length} of={data.requisitions.length}
          onClear={() => { setSearch(''); setDept(ALL); }}>
          <SearchBox value={search} onChange={setSearch}
            placeholder="Number, department or reason" wide />
          <Picker value={dept} onChange={setDept} label="Filter by department"
            options={[
              { value: ALL, label: `All departments (${data.requisitions.length})` },
              ...depts.map(([k, n]) => ({ value: k, label: `${k} (${n})` })),
            ]} />
        </Toolbar>
      )}

      {data.requisitions.length === 0 ? (
        <Empty>
          {filter === 'all'
            ? 'No request has been raised for any department you can see.'
            : 'Nothing matches that filter.'}
        </Empty>
      ) : rows.length === 0 ? (
        <Empty>Nothing matches that search.</Empty>
      ) : (
        <Card
          title={narrowed ? `${rows.length} of ${data.requisitions.length} requests`
            : `${rows.length} request${rows.length === 1 ? '' : 's'}`}
          subtitle="Press a row to read it in full, and to approve, reject, withdraw or record joiners.">
          <div className="overflow-x-auto overflow-y-hidden">
            <table className="w-full text-[12.5px]">
              <thead>
                <tr>
                  <SortHead col="department" by={by} dir={dir} onSort={onSort}>
                    Department</SortHead>
                  <SortHead col="count" by={by} dir={dir} onSort={onSort} right>People</SortHead>
                  <SortHead col="from" by={by} dir={dir} onSort={onSort}>Needed</SortHead>
                  <SortHead col="status" by={by} dir={dir} onSort={onSort}>Where it is</SortHead>
                  <SortHead col="waiting" by={by} dir={dir} onSort={onSort} right>
                    Waiting</SortHead>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <tr key={r.id} onClick={() => setOpenId(r.id)} tabIndex={0}
                    onKeyDown={(e) => { if (e.key === 'Enter') setOpenId(r.id); }}
                    aria-label={`Open ${r.number}`}
                    className={`cursor-pointer outline-none transition-colors hover:bg-slate-50
                      focus:bg-slate-50 ${r.canAct ? 'bg-amber-50/40' : ''}`}>
                    <td className="py-2.5 pr-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-slate-800">{r.department}</span>
                        {r.subDept && (
                          <span className="text-[11px] text-slate-500">· {r.subDept}</span>
                        )}
                        {r.priority === 'urgent' && (
                          <Chip tone="bg-rose-50 text-rose-700 ring-rose-200">
                            <Zap className="w-3 h-3" />urgent</Chip>
                        )}
                        {r.canAct && (
                          <Chip tone="bg-amber-500 text-white ring-amber-500">yours to sign</Chip>
                        )}
                      </div>
                      <p className="text-[10.5px] text-slate-400 tabular-nums">
                        {r.number} · {r.kindLabel} · raised by {r.raisedBy || 'somebody since removed'}
                      </p>
                    </td>
                    <td className="py-2.5 px-2 text-right">
                      <span className="text-[15px] font-black tabular-nums text-slate-900">
                        {r.count}
                      </span>
                      {r.status === 'approved' && (
                        <p className="text-[10.5px] tabular-nums text-slate-500">
                          {r.filled} joined
                        </p>
                      )}
                    </td>
                    <td className="py-2.5 px-2 tabular-nums text-slate-600">
                      {r.fromDate} <span className="text-slate-300">→</span> {r.toDate}
                      <p className="text-[10.5px] text-slate-400">{r.days} days</p>
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="flex flex-wrap items-center gap-1">
                        <Chip tone={STATUS_TONE[r.status]}>{r.statusLabel}</Chip>
                        {r.live && <Chip tone="bg-teal-50 text-teal-700 ring-teal-200">live</Chip>}
                        {r.expired && (
                          <Chip tone="bg-slate-800 text-white ring-slate-800">
                            <CalendarX2 className="w-3 h-3" />ran out</Chip>
                        )}
                      </div>
                      {r.status === 'pending' && (
                        <p className="text-[10.5px] text-slate-500 mt-0.5">
                          with the {r.stageLabel}
                        </p>
                      )}
                    </td>
                    <td className="py-2.5 pl-2 text-right tabular-nums">
                      {r.status === 'pending' && r.waitingHours != null ? (
                        <span className={`font-bold ${r.waitingHours > 14 * 24 ? 'text-rose-700'
                          : r.waitingHours > 7 * 24 ? 'text-amber-700' : 'text-slate-600'}`}>
                          {since(r.waitingHours)}
                        </span>
                      ) : <span className="text-slate-300">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {open && (
        <RequestDrawer r={open} ladder={data.ladder} cooldown={data.remindCooldownHours}
          onClose={() => setOpenId(null)} onReload={onReload} onToast={onToast}
          step={(n) => { const next = rows[index + n]; if (next) setOpenId(next.id); }}
          hasPrev={index > 0} hasNext={index >= 0 && index < rows.length - 1}
          position={index >= 0 ? `${index + 1} of ${rows.length}` : ''} />
      )}

      {raising && (
        <RaiseModal data={data} departments={departments} onClose={() => setRaising(false)}
          onDone={(n) => { setRaising(false); onReload(); onToast(`Request ${n} is on its way up the ladder.`); }} />
      )}
    </div>
  );
}

/* The ladder as a vertical trail rather than a row of pills.
 *
 * Four rungs read left to right fitted on one line only by dropping the note
 * each approver left, which is the part worth reading. Down the page each
 * rung gets its name, who holds it, when they signed and what they said. */
function Trail({ steps, stage }: { steps: Step[]; stage: string }) {
  return (
    <ol className="space-y-0">
      {steps.map((s, i) => {
        const last = i === steps.length - 1;
        const here = s.role === stage;
        const tone = s.decision === 'approved' ? 'bg-emerald-500 text-white'
          : s.decision === 'rejected' ? 'bg-rose-600 text-white'
            : s.decision === 'skipped' ? 'bg-slate-200 text-slate-500'
              : here ? 'bg-amber-500 text-white' : 'bg-white text-slate-400 ring-1 ring-slate-300';
        return (
          <li key={s.order} className="grid grid-cols-[22px_minmax(0,1fr)] gap-x-2.5">
            <div className="flex flex-col items-center">
              <span className={`w-[22px] h-[22px] rounded-full grid place-items-center shrink-0
                ${tone} ${here ? 'animate-pulse-ring' : ''}`}>
                {s.decision === 'approved' ? <Check className="w-3 h-3" />
                  : s.decision === 'rejected' ? <X className="w-3 h-3" />
                    : s.decision === 'skipped' ? <span aria-hidden className="text-[11px]">—</span>
                      : <span className="text-[10px] font-black tabular-nums">{s.order}</span>}
              </span>
              {!last && <span className="w-px flex-1 min-h-[18px] bg-slate-200" aria-hidden />}
            </div>
            <div className={last ? 'pb-0' : 'pb-3'}>
              <p className="text-[12.5px] font-bold text-slate-800">
                {s.roleLabel}
                {here && (
                  <span className="ml-1.5 text-[10.5px] font-black uppercase tracking-wide
                    text-amber-700">holding it now</span>
                )}
              </p>
              <p className="text-[11px] text-slate-500">
                {s.decision === 'skipped' ? 'Not asked — this is the rung they hold themselves'
                  : s.by ? `${s.by}${s.at ? ` · ${s.at}` : ''}`
                    : s.decision === 'waiting' ? 'Not yet reached' : '—'}
              </p>
              {s.note && (
                <p className="mt-1 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11.5px]
                  text-slate-700">{s.note}</p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function RequestDrawer({
  r, ladder, cooldown, onClose, onReload, onToast, step, hasPrev, hasNext, position,
}: {
  r: Requisition; ladder: { role: string; label: string }[]; cooldown: number;
  onClose: () => void; onReload: () => void;
  onToast: (t: string, k?: 'ok' | 'error') => void;
  step: (n: number) => void; hasPrev: boolean; hasNext: boolean; position: string;
}) {
  const [note, setNote] = useState('');
  const [filled, setFilled] = useState(String(r.filled));
  const [busy, setBusy] = useState(false);
  const [showFill, setShowFill] = useState(false);
  const [confirm, setConfirm] = useState<'reject' | 'withdraw' | null>(null);

  async function run(fn: () => Promise<unknown>, said: string) {
    setBusy(true);
    try { await fn(); onToast(said); onReload(); } catch (e) {
      onToast(e instanceof Error ? e.message : 'That did not work.', 'error');
    } finally { setBusy(false); }
  }

  return (
    <>
      <Drawer open onClose={onClose}
        title={`${r.count} ${r.count === 1 ? 'person' : 'people'} · ${r.department}`}
        subtitle={`${r.number}${position ? ` · ${position} in this list` : ''}`}
        chips={(
          <>
            <Chip tone={STATUS_TONE[r.status]}>{r.statusLabel}</Chip>
            {r.priority === 'urgent' && (
              <Chip tone="bg-rose-50 text-rose-700 ring-rose-200">
                <Zap className="w-3 h-3" />urgent</Chip>
            )}
            {r.live && <Chip tone="bg-teal-50 text-teal-700 ring-teal-200">live today</Chip>}
            {r.expired && (
              <Chip tone="bg-slate-800 text-white ring-slate-800">
                <CalendarX2 className="w-3 h-3" />ran out</Chip>
            )}
            {r.status === 'pending' && r.waitingHours != null && (
              <Chip tone="bg-amber-50 text-amber-800 ring-amber-200">
                <Timer className="w-3 h-3" />{since(r.waitingHours)} with the {r.stageLabel}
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
          </>
        )}>

        <p className="rounded-xl bg-slate-50 ring-1 ring-slate-200 px-3.5 py-3
          text-[12.5px] leading-relaxed text-slate-700">
          {r.justification}
        </p>

        <dl>
          <KeyRow k="Kind">{r.kindLabel}</KeyRow>
          <KeyRow k="Sub-department">{r.subDept}</KeyRow>
          <KeyRow k="Shift">{r.shift === 'any' ? 'Any shift' : r.shiftLabel}</KeyRow>
          <KeyRow k="Needed">{`${r.fromDate} to ${r.toDate} · ${r.days} days`}</KeyRow>
          <KeyRow k="Raised by">{r.raisedBy || 'Somebody since removed'}</KeyRow>
          <KeyRow k="Raised on">{r.createdAt}</KeyRow>
          {r.status === 'approved' && (
            <KeyRow k="Joined">
              {`${r.filled} of ${r.count}`}
              {r.outstanding > 0 && (
                <span className="text-amber-700 font-bold"> · {r.outstanding} to go</span>
              )}
              {r.filledAt && <span className="text-slate-400"> · last recorded {r.filledAt}</span>}
            </KeyRow>
          )}
          {r.closedAt && <KeyRow k="Closed">{r.closedAt}</KeyRow>}
        </dl>

        {r.expired && r.outstanding > 0 && (
          <Banner kind="warn">
            This approval covered {r.fromDate} to {r.toDate} and {r.outstanding} of the {r.count}{' '}
            approved {r.outstanding === 1 ? 'person was' : 'people were'} never recorded as
            joined. The approval has lapsed — raise a fresh request if the people are still
            needed.
          </Banner>
        )}

        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400 mb-2.5">
            The ladder
          </p>
          <Trail steps={r.steps} stage={r.stage} />
        </div>

        {(r.canAct || r.canWithdraw || r.canFill || r.canRemind) && (
          <div className="rounded-xl ring-1 ring-slate-200 p-3.5 space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
              What you can do
            </p>

            {r.canAct && (
              <>
                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2}
                  placeholder="A note — required if you are rejecting it"
                  className="w-full rounded-lg ring-1 ring-slate-200 px-2.5 py-2
                    text-[12.5px] font-medium text-slate-800 outline-none
                    focus:ring-2 focus:ring-slate-400" />
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={busy}
                    onClick={() => run(() => actOnRequisition(r.id, 'approved', note),
                      `${r.number} approved as ${r.stageLabel}. The next rung has been mailed.`)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600
                      px-3 py-1.5 text-[12px] font-bold text-white hover:bg-emerald-700
                      disabled:opacity-40">
                    <Check className="w-3.5 h-3.5" />Approve as {r.stageLabel}
                  </button>
                  <button type="button" disabled={busy || note.trim().length < 3}
                    onClick={() => setConfirm('reject')}
                    className="inline-flex items-center gap-1.5 rounded-lg ring-1 ring-rose-200
                      bg-rose-50 px-3 py-1.5 text-[12px] font-bold text-rose-700
                      hover:bg-rose-100 disabled:opacity-40">
                    <X className="w-3.5 h-3.5" />Reject
                  </button>
                </div>
                {note.trim().length < 3 && (
                  <p className="text-[11px] text-slate-400">
                    Rejecting needs a note. Approving does not — but the next rung reads whatever
                    you write here.
                  </p>
                )}
              </>
            )}

            {r.canRemind && (
              <button type="button" disabled={busy}
                onClick={() => run(async () => {
                  const out = await remindRequisition(r.id);
                  onToast(`Reminder mailed to ${out.reminded.join(', ') || 'nobody — no address on file'}.`);
                }, '')}
                className="inline-flex items-center gap-1.5 rounded-lg ring-1 ring-amber-200
                  bg-amber-50 px-3 py-1.5 text-[12px] font-bold text-amber-800
                  hover:bg-amber-100 disabled:opacity-40">
                <BellRing className="w-3.5 h-3.5" />Remind the {r.stageLabel}
              </button>
            )}

            {r.status === 'pending' && r.remindedAt && !r.canRemind && (
              <p className="text-[11.5px] text-slate-500">
                A reminder has already gone to the {r.stageLabel}. Another can be sent {cooldown}{' '}
                hours after the last one.
              </p>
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
                    onClick={() => run(() => fillRequisition(r.id, Number(filled)),
                      `Recorded ${filled} of ${r.count} as joined. ${r.raisedBy || 'The raiser'} has been told.`)}
                    className="rounded-lg bg-slate-900 px-3 py-1.5 text-[12px] font-bold
                      text-white disabled:opacity-40">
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

            {r.canWithdraw && (
              <button type="button" disabled={busy} onClick={() => setConfirm('withdraw')}
                className="rounded-lg ring-1 ring-slate-200 px-3 py-1.5 text-[12px]
                  font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40">
                Withdraw this request
              </button>
            )}
          </div>
        )}

        {r.status === 'pending' && !r.canAct && !r.canWithdraw && (
          <p className="text-[11.5px] text-slate-500">
            Waiting with the {r.stageLabel}
            {ladder.length ? ` — ${ladder.map((l) => l.label).join(' → ')}` : ''}.
          </p>
        )}
      </Drawer>

      {/* Both of these end something other people are waiting on, and both
          were a single unguarded press before. */}
      <Modal open={confirm === 'reject'} size="sm" tone={HUE.rose}
        onClose={() => setConfirm(null)} title={`Reject ${r.number}?`}
        subtitle={`${r.raisedBy || 'The raiser'} is told straight away, and the request stops here.`}
        footer={(
          <>
            <button type="button" disabled={busy}
              onClick={() => { setConfirm(null); run(() => actOnRequisition(r.id, 'rejected', note), `${r.number} rejected. ${r.raisedBy || 'The raiser'} has been told.`); }}
              className="rounded-lg bg-rose-600 px-3.5 py-2 text-[12.5px] font-bold text-white
                hover:bg-rose-700 disabled:opacity-40">
              Yes, reject it
            </button>
            <button type="button" onClick={() => setConfirm(null)}
              className="rounded-lg ring-1 ring-slate-200 bg-white px-3.5 py-2 text-[12.5px]
                font-bold text-slate-600 hover:bg-slate-50">Keep it open</button>
          </>
        )}>
        <p className="text-[12.5px] text-slate-700">
          They asked for {r.count} {r.count === 1 ? 'person' : 'people'} in {r.department}. Your
          note goes with it:
        </p>
        <p className="mt-2 rounded-lg bg-slate-50 ring-1 ring-slate-200 px-3 py-2
          text-[12.5px] text-slate-700">{note || '(nothing written)'}</p>
      </Modal>

      <Modal open={confirm === 'withdraw'} size="sm" onClose={() => setConfirm(null)}
        title={`Withdraw ${r.number}?`}
        subtitle="Everyone who was holding it is told it has gone. It cannot be put back."
        footer={(
          <>
            <button type="button" disabled={busy}
              onClick={() => { setConfirm(null); run(() => withdrawRequisition(r.id), `${r.number} withdrawn. Whoever was holding it has been told.`); }}
              className="rounded-lg bg-slate-900 px-3.5 py-2 text-[12.5px] font-bold text-white
                hover:bg-slate-800 disabled:opacity-40">
              Yes, withdraw it
            </button>
            <button type="button" onClick={() => setConfirm(null)}
              className="rounded-lg ring-1 ring-slate-200 bg-white px-3.5 py-2 text-[12.5px]
                font-bold text-slate-600 hover:bg-slate-50">Leave it running</button>
          </>
        )}>
        <p className="text-[12.5px] text-slate-700">
          It is currently with the {r.stageLabel}. Raising it again later starts at the bottom
          of the ladder.
        </p>
      </Modal>
    </>
  );
}

/* Raising, as a dialog. It is a decision with eight fields and a signature
   trail behind it — an inline panel that pushed the list down the page made
   it feel like an edit box. */
function RaiseModal({ data, departments, onClose, onDone }: {
  data: RequisitionList; departments: DepartmentRow[];
  onClose: () => void; onDone: (number: string) => void;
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
  const short = form.justification.trim().length < 10;
  const backwards = form.toDate < form.fromDate;
  const ready = !busy && !short && !backwards && Number(form.count) >= 1;

  async function submit() {
    setBusy(true); setError('');
    try {
      const out = await raiseRequisition({ ...form, count: Number(form.count) });
      onDone(out.number);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'It could not be raised.');
    } finally { setBusy(false); }
  }

  if (!departments.length) {
    return (
      <Modal open size="sm" onClose={onClose} title="Nothing to raise against"
        tone={HUE.amber}
        footer={(
          <button type="button" onClick={onClose}
            className="rounded-lg bg-slate-900 px-3.5 py-2 text-[12.5px] font-bold text-white">
            Close
          </button>
        )}>
        <p className="text-[12.5px] text-slate-700">
          There is no department in your scope to raise a request for. An administrator sets
          that under Setup › What people may do.
        </p>
      </Modal>
    );
  }

  return (
    <Modal open size="lg" onClose={onClose} title="Raise a manpower request"
      subtitle="It goes to the Reporting Manager, then the HOD, then the Plant Head, then HR. Each of them is mailed as it reaches them."
      footer={(
        <>
          <button type="button" onClick={submit} disabled={!ready}
            className="rounded-lg bg-slate-900 px-4 py-2 text-[12.5px] font-bold text-white
              hover:bg-slate-800 disabled:opacity-40">
            {busy ? 'Sending…' : 'Send it up the ladder'}
          </button>
          <button type="button" onClick={onClose}
            className="rounded-lg ring-1 ring-slate-200 bg-white px-3.5 py-2 text-[12.5px]
              font-bold text-slate-600 hover:bg-slate-50">Cancel</button>
          {short && (
            <span className="text-[11.5px] text-slate-400">
              The reason is what the four approvers read — at least ten characters.
            </span>
          )}
          {!short && backwards && (
            <span className="text-[11.5px] font-semibold text-rose-700">
              The end date is before the start date.
            </span>
          )}
        </>
      )}>
      <div className="space-y-3">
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
              <select value={form.subDept}
                onChange={(e) => setForm({ ...form, subDept: e.target.value })} className={input}>
                <option value="">Not specified</option>
                {dept.subDepartments.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            ) : (
              <input value={form.subDept}
                onChange={(e) => setForm({ ...form, subDept: e.target.value })}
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
            <select value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })} className={input}>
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

        {form.priority === 'urgent' && (
          <Banner kind="warn">
            Urgent puts the request at the top of everybody's list and marks the mail. It is
            worth keeping rare — a queue where everything is urgent sorts by nothing.
          </Banner>
        )}

        <Field label="Why are the extra people needed?">
          <textarea rows={3} value={form.justification}
            onChange={(e) => setForm({ ...form, justification: e.target.value })}
            placeholder="e.g. Festive season volumes on the filling line; two shifts from 1 January."
            className={input} />
        </Field>

        {error && (
          <p className="rounded-lg bg-rose-50 ring-1 ring-rose-200 px-3 py-2 text-[12px]
            font-semibold text-rose-700">{error}</p>
        )}
      </div>
    </Modal>
  );
}

const input = 'w-full rounded-lg ring-1 ring-slate-200 px-2.5 py-1.5 text-[12.5px] '
  + 'font-medium text-slate-800 outline-none focus:ring-2 focus:ring-slate-400';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
      {label}
      <span className="block mt-0.5 font-normal normal-case tracking-normal">{children}</span>
    </label>
  );
}
