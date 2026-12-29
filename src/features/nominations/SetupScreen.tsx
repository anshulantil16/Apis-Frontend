/* Superadmin only: when each month's nominations open and close, and when
   its results stop being private.

   **Announcing is the consequential button on this page.** Until it is
   pressed a month's standings are visible only to the results grant; after
   it, every signed-in employee can read them. So it asks first, says plainly
   who will be able to see what, and can be taken back — the commonest reason
   to announce is a mistake about which month. */
import { useCallback, useEffect, useState } from 'react';
import {
  CalendarClock, Check, Loader2, Lock, Megaphone, Pencil, Trash2, TriangleAlert, Users,
} from 'lucide-react';

import { announceMonth, getCycles, resetCycle, saveCycle } from './api';
import type { CycleRow } from './api';
import { Modal, Skeleton } from './ui';

const day = (s: string | null) =>
  (s ? new Date(`${s}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '');

export function SetupScreen() {
  const [rows, setRows] = useState<CycleRow[] | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<CycleRow | null>(null);
  const [asking, setAsking] = useState<CycleRow | null>(null);
  const [wiping, setWiping] = useState<CycleRow | null>(null);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const load = useCallback(() => {
    getCycles()
      .then(d => { setRows(d.cycles); setError(''); })
      .catch(e => setError(e instanceof Error ? e.message : 'Could not load the cycles.'));
  }, []);
  useEffect(load, [load]);

  const announce = async (c: CycleRow, on: boolean) => {
    setBusy(true); setError('');
    try {
      await announceMonth(c.month, on);
      setNote(on
        ? `${c.monthLabel} results are now visible to every employee.`
        : `${c.monthLabel} results are private again — only the results grant can read them.`);
      setAsking(null);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not change the announcement.');
    } finally {
      setBusy(false);
    }
  };

  const wipe = async () => {
    if (!wiping) return;
    setBusy(true); setError('');
    try {
      const r = await resetCycle(wiping.month, typed);
      setNote(`Deleted ${r.deleted} nominations from ${r.people} colleagues in ${wiping.monthLabel}. `
              + 'The cycle and its dates are untouched.');
      setWiping(null); setTyped('');
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not reset the month.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-white/90 backdrop-blur ring-1 ring-slate-200 px-5 py-4">
        <p className="text-[15px] font-black text-slate-900">Nomination cycles</p>
        <p className="mt-0.5 text-[12.5px] text-slate-500 max-w-3xl leading-relaxed">
          Each month is its own cycle. Set the last date and nobody can nominate after it —
          the server refuses, so a tab left open overnight cannot slip one through.
          <span className="font-bold text-slate-700"> A month with no dates stays open all month</span>,
          which is how it behaves until you set one.
        </p>
      </div>

      {note && (
        <p className="rounded-xl bg-teal-50 ring-1 ring-teal-200 px-4 py-3 text-[13px] font-semibold text-teal-800">
          {note}
        </p>
      )}
      {error && <p className="rounded-xl bg-rose-50 ring-1 ring-rose-200 px-4 py-3 text-sm font-semibold text-rose-700">{error}</p>}
      {!rows && !error && <Skeleton rows={3} />}

      <div className="space-y-3 stagger">
        {(rows ?? []).map(c => (
          <div key={c.month}
            className="rounded-2xl bg-white ring-1 ring-slate-200 px-5 py-4 flex flex-wrap items-center gap-4 hover-lift">
            <div className="min-w-[11rem]">
              <p className="text-[15px] font-black text-slate-900">{c.monthLabel}</p>
              {c.title && <p className="text-[12px] text-slate-500">{c.title}</p>}
            </div>

            <div className="flex items-center gap-2 text-[12px]">
              <CalendarClock className="w-4 h-4 text-slate-400" />
              {c.opensOn || c.closesOn ? (
                <span className="font-semibold text-slate-600">
                  {c.opensOn ? day(c.opensOn) : 'any time'} → {c.closesOn ? day(c.closesOn) : 'no end'}
                </span>
              ) : <span className="text-slate-400">open all month</span>}
            </div>

            <span className={`rounded-full px-2.5 py-1 text-[11px] font-black ring-1
                              ${c.isOpen ? 'bg-teal-50 ring-teal-200 text-teal-700'
                                : 'bg-slate-100 ring-slate-200 text-slate-500'}`}>
              {c.isOpen ? 'Open' : 'Closed'}
            </span>

            <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-slate-500">
              <Users className="w-3.5 h-3.5" />{c.nominations.toLocaleString('en-IN')} nominations
            </span>

            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-black ring-1
                              ${c.announced ? 'bg-amber-50 ring-amber-200 text-amber-800'
                                : 'bg-slate-50 ring-slate-200 text-slate-500'}`}>
              {c.announced ? <Megaphone className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              {c.announced ? 'Announced to everyone' : 'Results private'}
            </span>

            <div className="ml-auto flex items-center gap-2">
              <button type="button" onClick={() => setEditing(c)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white ring-1 ring-slate-300 px-3 py-1.5
                           text-[12px] font-black text-slate-700 hover:bg-slate-50">
                <Pencil className="w-3.5 h-3.5" />Dates
              </button>
              <button type="button" onClick={() => { setWiping(c); setTyped(''); }}
                disabled={busy || !c.nominations || c.announced}
                title={c.announced ? 'Take the announcement back first'
                  : c.nominations ? 'Delete every nomination in this month' : 'Nothing to delete'}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white ring-1 ring-rose-300 px-3 py-1.5
                           text-[12px] font-black text-rose-700 hover:bg-rose-50 disabled:opacity-40">
                <Trash2 className="w-3.5 h-3.5" />Reset
              </button>
              <button type="button" onClick={() => setAsking(c)} disabled={busy}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[12px] font-black disabled:opacity-50
                            ${c.announced ? 'bg-white ring-1 ring-slate-300 text-slate-700 hover:bg-slate-50'
                              : 'bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-sm'}`}>
                <Megaphone className="w-3.5 h-3.5" />{c.announced ? 'Take back' : 'Announce results'}
              </button>
            </div>

            {c.announced && (
              <p className="w-full text-[11.5px] font-semibold text-amber-700">
                Announced, so nominations in this month cannot be cleared or reset — take the
                announcement back first.
              </p>
            )}
            {c.announced && c.announcedBy && (
              <p className="w-full text-[11.5px] text-slate-400">
                Announced by {c.announcedBy}
                {c.announcedAt ? ` on ${new Date(c.announcedAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}.
              </p>
            )}
          </div>
        ))}
      </div>

      <Modal open={!!wiping} onClose={() => { setWiping(null); setTyped(''); }}
        title={`Reset ${wiping?.monthLabel ?? ''}?`}
        art={<span className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center">
               <Trash2 className="w-6 h-6" /></span>}
        footer={
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => { setWiping(null); setTyped(''); }}
              className="rounded-xl bg-white ring-1 ring-slate-300 px-4 py-2 text-[13px] font-black text-slate-700">
              Cancel
            </button>
            <button type="button" onClick={() => void wipe()} disabled={busy || typed !== 'RESET'}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-[13px] font-black
                         text-white disabled:opacity-40">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
              Delete them all
            </button>
          </div>
        }>
        <div className="space-y-4">
          <div className="rounded-xl bg-rose-50 ring-1 ring-rose-200 px-4 py-3 flex items-start gap-3">
            <TriangleAlert className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
            <p className="text-[13px] text-rose-900 leading-relaxed">
              <span className="font-black">
                Every one of the {wiping?.nominations.toLocaleString('en-IN')} nominations in {wiping?.monthLabel} will
                be deleted.
              </span>{' '}
              This cannot be undone. Everyone who had sent theirs will be able to send again.
            </p>
          </div>
          <p className="text-[13px] text-slate-600 leading-relaxed">
            The cycle itself is kept — its name and its dates are not what you are throwing away.
            To undo one person's send instead, use the eraser beside their name on
            <span className="font-bold"> Taking part</span>.
          </p>
          <label className="block">
            <span className="text-[12px] font-black uppercase tracking-wide text-slate-500">
              Type RESET to confirm
            </span>
            <input value={typed} onChange={e => setTyped(e.target.value)} id="cycle-reset-confirm"
              autoComplete="off" placeholder="RESET"
              className="mt-1.5 w-full rounded-xl ring-1 ring-slate-300 focus:ring-2 focus:ring-rose-400
                         px-3 py-2.5 text-[14px] font-black tracking-widest outline-none" />
          </label>
        </div>
      </Modal>

      <DatesModal row={editing} onClose={() => setEditing(null)}
        onSaved={() => { setEditing(null); load(); }} onError={setError} />

      <Modal open={!!asking} onClose={() => setAsking(null)}
        title={asking?.announced ? `Take back ${asking.monthLabel}?` : `Announce ${asking?.monthLabel ?? ''}?`}
        art={<span className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white
                              flex items-center justify-center shadow-lg"><Megaphone className="w-6 h-6" /></span>}
        footer={
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setAsking(null)}
              className="rounded-xl bg-white ring-1 ring-slate-300 px-4 py-2 text-[13px] font-black text-slate-700">
              Cancel
            </button>
            <button type="button" disabled={busy}
              onClick={() => asking && void announce(asking, !asking.announced)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500
                         px-4 py-2 text-[13px] font-black text-white disabled:opacity-50">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              {asking?.announced ? 'Make private again' : 'Announce to everyone'}
            </button>
          </div>
        }>
        {asking && (asking.announced ? (
          <p className="text-[14px] text-slate-700 leading-relaxed">
            The {asking.monthLabel} results will go back to being visible only to people with the
            <span className="font-bold"> Nominations — results</span> grant. Anyone who has already seen
            them has seen them; this only closes the page.
          </p>
        ) : (
          <div className="space-y-3 text-[14px] text-slate-700 leading-relaxed">
            <p>
              Every signed-in employee will be able to open the {asking.monthLabel} results —
              the winner of each value, who was nominated and how many times.
            </p>
            <p className="rounded-xl bg-amber-50 ring-1 ring-amber-200 px-4 py-3 text-[13px] text-amber-900">
              <span className="font-black">Who nominated whom stays private.</span> The names behind each
              nomination are not sent to anybody without the results grant, so announcing publishes the
              outcome and not the ballot.
            </p>
            <p className="text-[13px] text-slate-500">
              {asking.nominations.toLocaleString('en-IN')} nominations are in this month.
              You can take the announcement back at any time.
            </p>
          </div>
        ))}
      </Modal>
    </div>
  );
}

function DatesModal({ row, onClose, onSaved, onError }: {
  row: CycleRow | null; onClose: () => void; onSaved: () => void; onError: (s: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [opens, setOpens] = useState('');
  const [closes, setCloses] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!row) return;
    setTitle(row.title ?? '');
    setOpens(row.opensOn ?? '');
    setCloses(row.closesOn ?? '');
  }, [row]);

  const save = async () => {
    if (!row) return;
    setBusy(true);
    try {
      await saveCycle({ month: row.month, title, opensOn: opens || null, closesOn: closes || null });
      onSaved();
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Could not save the cycle.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={!!row} onClose={onClose} title={`${row?.monthLabel ?? ''} — the window`}
      subtitle="Leave a date empty for no bound on that side. Both empty means open all month."
      footer={
        <div className="flex gap-2 justify-end">
          <button type="button" onClick={onClose}
            className="rounded-xl bg-white ring-1 ring-slate-300 px-4 py-2 text-[13px] font-black text-slate-700">
            Cancel
          </button>
          <button type="button" onClick={() => void save()} disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500
                       px-4 py-2 text-[13px] font-black text-white disabled:opacity-50">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}Save
          </button>
        </div>
      }>
      <div className="space-y-4">
        <label className="block">
          <span className="text-[12px] font-black uppercase tracking-wide text-slate-500">Name (optional)</span>
          <input value={title} onChange={e => setTitle(e.target.value)} id="cycle-title"
            placeholder="e.g. December values drive"
            className="mt-1.5 w-full rounded-xl ring-1 ring-slate-300 focus:ring-amber-400 px-3 py-2.5 text-[13px] outline-none" />
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-[12px] font-black uppercase tracking-wide text-slate-500">Opens on</span>
            <input type="date" value={opens} onChange={e => setOpens(e.target.value)} id="cycle-opens"
              className="mt-1.5 w-full rounded-xl ring-1 ring-slate-300 focus:ring-amber-400 px-3 py-2.5 text-[13px] outline-none" />
          </label>
          <label className="block">
            <span className="text-[12px] font-black uppercase tracking-wide text-slate-500">Last date to nominate</span>
            <input type="date" value={closes} onChange={e => setCloses(e.target.value)} id="cycle-closes"
              className="mt-1.5 w-full rounded-xl ring-1 ring-slate-300 focus:ring-amber-400 px-3 py-2.5 text-[13px] outline-none" />
          </label>
        </div>
        <p className="text-[12.5px] text-slate-500 leading-relaxed">
          The last date is inclusive — somebody can still nominate on it. After it the server refuses,
          whatever the page in front of them says.
        </p>
      </div>
    </Modal>
  );
}
