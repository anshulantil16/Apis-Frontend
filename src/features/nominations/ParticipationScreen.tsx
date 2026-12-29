/* Who has taken part, and what each of them sent.

   Two questions the results cannot answer. **Participation**: somebody who
   nominated nobody leaves no row behind, so a share computed from the
   results counts only the people who took part and always reads 100%. And
   **what did this person actually send** — a tick in a column is enough to
   chase somebody, not enough to answer a query about their submission.

   Everything is filtered from one payload rather than re-asked, so a search
   can never disagree with the counts above it — the same contract the
   attendance dashboards keep. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Eraser, Loader2, MailWarning, Search, TriangleAlert, Users, X } from 'lucide-react';

import { clearPerson, getParticipation, inPeriod } from './api';
import type { PartData, PartPerson, Value } from './api';
import { artFor, Avatar, Counter, Modal, Skeleton, Tile } from './ui';

type Status = 'all' | 'yes' | 'no';

const when = (s: string | null) =>
  (s ? new Date(s).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

export function ParticipationScreen({ month: thisMonth, values, canManage }: {
  month: string; values: Value[]; canManage: boolean;
}) {
  const [month, setMonth] = useState(thisMonth);
  const [data, setData] = useState<PartData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<PartPerson | null>(null);
  const [clearing, setClearing] = useState<PartPerson | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const [q, setQ] = useState('');
  const [dept, setDept] = useState('');
  const [status, setStatus] = useState<Status>('all');

  const load = useCallback(() => {
    setLoading(true);
    getParticipation(month)
      .then(d => { setData(d); setError(''); })
      .catch(e => setError(e instanceof Error ? e.message : 'Could not load who has taken part.'))
      .finally(() => setLoading(false));
  }, [month]);
  useEffect(load, [load]);

  /* Facets are built from the rows actually present, never from a master
     list — a dropdown offering departments the payload does not hold is a
     list that mostly answers "nobody". */
  const depts = useMemo(() => {
    const set = new Set((data?.people ?? []).map(p => p.department).filter(Boolean));
    return [...set].sort();
  }, [data]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (data?.people ?? []).filter(p => {
      if (status === 'yes' && !p.submitted) return false;
      if (status === 'no' && p.submitted) return false;
      if (dept && p.department !== dept) return false;
      if (!term) return true;
      return `${p.name} ${p.employeeCode} ${p.designation} ${p.department}`.toLowerCase().includes(term);
    });
  }, [data, q, dept, status]);

  /* The payload carries value keys; the readable names live on the form
     answer, which the shell already has. */
  const label = useMemo(
    () => Object.fromEntries(values.map(v => [v.key, v.name])) as Record<string, string>,
    [values]);

  const undo = async (p: PartPerson) => {
    setBusy(true);
    try {
      const r = await clearPerson(month, p.id);
      setNote(`Cleared ${r.cleared} nominations from ${p.name}. They can send again.`);
      setClearing(null); setOpen(null);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not clear that submission.');
      setClearing(null);
    } finally {
      setBusy(false);
    }
  };

  const narrowed = !!q.trim() || !!dept || status !== 'all';
  const total = data?.people.length ?? 0;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-white/90 backdrop-blur ring-1 ring-slate-200 px-4 py-3 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-[12px] font-bold text-slate-500">Month
          <select value={month} onChange={e => setMonth(e.target.value)} id="part-month"
            className="rounded-lg ring-1 ring-slate-200 px-2.5 py-1.5 text-[12.5px] font-semibold text-slate-800 bg-white">
            {(data?.months ?? [{ key: thisMonth, label: thisMonth }]).map(m =>
              <option key={m.key} value={m.key}>{m.label}</option>)}
          </select>
        </label>
        {loading && <Loader2 className="w-4 h-4 animate-spin text-amber-500" />}
      </div>

      {note && (
        <p className="rounded-xl bg-teal-50 ring-1 ring-teal-200 px-4 py-3 text-[13px] font-semibold text-teal-800">
          {note}
        </p>
      )}
      {error && <p className="rounded-xl bg-rose-50 ring-1 ring-rose-200 px-4 py-3 text-sm font-semibold text-rose-700">{error}</p>}
      {loading && !data && <Skeleton rows={4} />}

      {data && (
        <>
          <div className="rounded-2xl bg-white ring-1 ring-slate-200 px-5 py-5">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <p className="text-[11.5px] font-bold uppercase tracking-wide text-slate-500">
                  Taken part{data.monthLabel ? `, ${data.monthLabel}` : ''}
                </p>
                <p className="mt-1 text-[40px] font-black text-slate-900 leading-none tabular-nums">
                  <Counter to={data.counts.share} />%
                </p>
              </div>
              <p className="pb-1.5 text-[13px] font-semibold text-slate-600">
                <span className="font-black text-slate-900">{data.counts.nominated.toLocaleString('en-IN')}</span> of{' '}
                {data.counts.eligible.toLocaleString('en-IN')} colleagues who can sign in have nominated somebody.
              </p>
            </div>
            <div className="mt-4 h-3 rounded-full bg-slate-100 overflow-hidden">
              <div className="h-full rounded-full bg-gradient-to-r from-teal-400 to-emerald-500 animate-grow-x"
                style={{ width: `${data.counts.share}%` }} />
            </div>
          </div>

          {/* Step 1 and step 2 are counted on separate rows, because they
              are separate activities and one row of mixed tiles invited the
              reading that a missing resolution is a missing submission. */}
          <p className="pt-1 text-[11px] font-black uppercase tracking-[0.16em] text-slate-400">Step one · nominations</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 stagger">
            <Tile label="Have submitted" value={data.counts.nominated} tone="teal" />
            <Tile label="Not submitted yet" value={data.counts.yetToNominate} tone="amber" />
            <Tile label="Cannot sign in" value={data.counts.noEmail} tone="rose"
              hint="No email address in HRMS" />
          </div>

          {/* Three states, not two. "Yet to answer" is the useful one: those
              are people who finished step 1 and have not been asked, or have
              not decided -- which is a nudge, where a decline is settled. */}
          <p className="pt-1 text-[11px] font-black uppercase tracking-[0.16em] text-slate-400">Step two · resolutions</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 stagger">
            <Tile label="Took one" value={data.counts.resolutions} tone="teal"
              hint="The list the town hall chooses from" />
            <Tile label="Chose not to" value={data.counts.resolutionDeclined} tone="violet"
              hint="Asked and decided — their nominations still count" />
            <Tile label="Yet to answer" value={Math.max(0, data.counts.nominated - data.counts.resolutionAnswered)}
              tone="amber" hint="Submitted step one, not yet answered step two" />
          </div>

          {data.counts.noEmail > 0 && (
            <div className="rounded-2xl bg-amber-50 ring-1 ring-amber-200 px-4 py-3 flex items-start gap-3">
              <MailWarning className="w-5 h-5 text-amber-700 flex-shrink-0 mt-0.5" />
              <p className="text-[12.5px] text-amber-900 leading-relaxed">
                <span className="font-black">{data.counts.noEmail} colleagues have no email address in HRMS</span>, so
                they cannot sign in to the intranet and cannot nominate anybody. They are left out of the share above
                and out of the list below — chasing them would name colleagues nobody can reach.
                They can still <span className="font-bold">be</span> nominated. Adding their addresses in HRMS is the fix.
              </p>
            </div>
          )}

          {/* ── Everybody, filtered ──────────────────────────────────── */}
          <div className="rounded-2xl bg-white ring-1 ring-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center gap-2.5">
              <label className="flex items-center gap-2 rounded-xl ring-1 ring-slate-300 focus-within:ring-2 focus-within:ring-amber-400 px-3 py-2 bg-white flex-1 min-w-[14rem]">
                <Search className="w-4 h-4 text-slate-400" />
                <input value={q} onChange={e => setQ(e.target.value)} id="part-search"
                  placeholder="Name, employee code, designation…"
                  className="flex-1 min-w-0 text-[13px] outline-none bg-transparent" />
              </label>

              <div className="flex rounded-xl bg-slate-100 p-1">
                {([['all', 'Everyone'], ['yes', 'Submitted'], ['no', 'Not yet']] as const).map(([k, label]) => (
                  <button key={k} type="button" onClick={() => setStatus(k)}
                    className={`rounded-lg px-3 py-1.5 text-[12px] font-black transition-colors
                                ${status === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                    {label}
                  </button>
                ))}
              </div>

              <select value={dept} onChange={e => setDept(e.target.value)} id="part-dept"
                className="rounded-xl ring-1 ring-slate-300 px-3 py-2 text-[12.5px] font-semibold text-slate-700 bg-white">
                <option value="">All departments</option>
                {depts.map(d => <option key={d} value={d}>{d}</option>)}
              </select>

              {narrowed && (
                <button type="button" onClick={() => { setQ(''); setDept(''); setStatus('all'); }}
                  className="inline-flex items-center gap-1 rounded-xl ring-1 ring-slate-300 px-3 py-2 text-[12px] font-black text-slate-600 hover:bg-slate-50">
                  <X className="w-3.5 h-3.5" />Clear
                </button>
              )}

              <span className="text-[12px] font-black text-slate-500 tabular-nums whitespace-nowrap">
                {shown.length} of {total} shown
              </span>
            </div>

            {!shown.length ? (
              <p className="px-5 py-14 text-center text-[13px] text-slate-500">
                Nobody matches those filters.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[40rem] overflow-y-auto">
                {shown.map(p => (
                  <div key={p.id} className="px-4 py-2.5 flex items-center gap-3 hover:bg-slate-50/70">
                    <Avatar name={p.name} seed={p.employeeCode} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-black text-slate-900 truncate">{p.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {[p.employeeCode, p.department, p.designation].filter(Boolean).join(' · ')}
                      </p>
                    </div>

                    <span className={`flex-shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 ring-1
                                      text-[11px] font-black
                                      ${p.submitted ? 'bg-teal-50 ring-teal-200 text-teal-700'
                                        : 'bg-slate-50 ring-slate-200 text-slate-400'}`}>
                      {p.submitted ? <><Check className="w-3.5 h-3.5" strokeWidth={3} />Submitted</> : 'Not yet'}
                    </span>

                    {p.submitted ? (
                      <span className="flex-shrink-0 flex items-center gap-1.5">
                        <button type="button" onClick={() => setOpen(p)}
                          className="rounded-lg ring-1 ring-slate-300 px-3 py-1.5 text-[11.5px] font-black
                                     text-slate-700 hover:bg-amber-50 hover:ring-amber-400">
                          {p.picks.length} nominated
                        </button>
                        {canManage && (
                          <button type="button" onClick={() => setClearing(p)} title={`Clear ${p.name}'s submission`}
                            aria-label={`Clear ${p.name}'s submission`}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400
                                       hover:bg-rose-50 hover:text-rose-600">
                            <Eraser className="w-4 h-4" />
                          </button>
                        )}
                      </span>
                    ) : <span className="w-[7.5rem]" />}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white ring-1 ring-slate-200 overflow-hidden">
            <p className="px-5 py-3.5 text-[14px] font-black text-slate-900 border-b border-slate-100">
              By department
            </p>
            <div className="divide-y divide-slate-100">
              {data.departments.map(d => (
                <button key={d.department} type="button"
                  onClick={() => { setDept(d.department); setStatus('all'); setQ(''); }}
                  className="w-full px-5 py-2.5 flex items-center gap-3 text-left hover:bg-slate-50/70">
                  <span className="min-w-0 flex-1 text-[12.5px] font-bold text-slate-700 truncate">{d.department}</span>
                  <span className="w-28 sm:w-40 h-2.5 rounded-full bg-slate-100 overflow-hidden flex-shrink-0">
                    <span className="block h-full rounded-full bg-gradient-to-r from-teal-400 to-emerald-500"
                      style={{ width: `${d.share}%` }} />
                  </span>
                  <span className="w-11 text-right text-[12px] font-black text-slate-800 tabular-nums">{d.share}%</span>
                  <span className="w-16 text-right text-[11.5px] text-slate-500 tabular-nums">
                    {d.nominated}/{d.people}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      <Modal open={!!open} onClose={() => setOpen(null)} wide
        title={open?.name ?? ''}
        subtitle={open ? `${[open.employeeCode, open.department, open.designation].filter(Boolean).join(' · ')}` : ''}
        art={open ? <Avatar name={open.name} seed={open.employeeCode} size="lg" ring /> : undefined}>
        {open && (
          <>
            <p className="text-[12.5px] text-slate-500">
              Sent {when(open.sentAt)} · {open.picks.length} {open.picks.length === 1 ? 'colleague' : 'colleagues'}
            </p>
            <div className="mt-3 space-y-2">
              {open.picks.map((k, i) => (
                <div key={i} className="rounded-xl ring-1 ring-slate-200 px-3.5 py-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={k.person.name} seed={k.person.employeeCode} size="md" ring />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13.5px] font-black text-slate-900 truncate">{k.person.name}</p>
                      <p className="text-[11.5px] text-slate-500 truncate">
                        {[k.person.employeeCode, k.person.department].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1 justify-end max-w-[55%]">
                      {k.values.map(v => (
                        <span key={v} className={`rounded-lg px-2 py-1 text-[11px] font-black text-white
                                                  bg-gradient-to-r ${artFor(v).grad}`}>
                          {label[v] ?? v}
                        </span>
                      ))}
                    </div>
                  </div>
                  {k.reason && (
                    <p className="mt-2 pl-[3.25rem] text-[12px] text-slate-600 leading-relaxed italic">
                      “{k.reason}”
                    </p>
                  )}
                </div>
              ))}
            </div>
            {/* Step 2, as its own block with all three answers spelled out.
                Rendering only the text made "asked and said no" look exactly
                like "never asked", and the second is the only one worth
                chasing. */}
            <div className={`mt-4 rounded-xl px-4 py-3 ring-1
                             ${open.resolution ? 'bg-teal-50 ring-teal-200'
                               : 'bg-slate-50 ring-slate-200'}`}>
              <p className={`text-[11px] font-black uppercase tracking-wide
                             ${open.resolution ? 'text-teal-700' : 'text-slate-500'}`}>
                Step two · their resolution
              </p>
              {open.resolution ? (
                <p className="mt-1 text-[13px] font-semibold text-teal-900 leading-relaxed italic">
                  “{open.resolution}”
                </p>
              ) : (
                <p className="mt-1 text-[12.5px] text-slate-500 leading-relaxed">
                  {open.resolutionAnswered
                    ? 'Asked, and chose not to take one this year. Their nominations still count.'
                    : 'Has not answered the resolution question yet.'}
                </p>
              )}
            </div>
          </>
        )}
      </Modal>

      <Modal open={!!clearing} onClose={() => setClearing(null)}
        title={`Clear ${clearing?.name ?? ''}'s round?`}
        art={<span className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center">
               <Eraser className="w-6 h-6" /></span>}
        footer={
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setClearing(null)}
              className="rounded-xl bg-white ring-1 ring-slate-300 px-4 py-2 text-[13px] font-black text-slate-700">
              Cancel
            </button>
            <button type="button" disabled={busy} onClick={() => clearing && void undo(clearing)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-[13px] font-black text-white disabled:opacity-50">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eraser className="w-4 h-4" />}
              Clear it
            </button>
          </div>
        }>
        <div className="rounded-xl bg-amber-50 ring-1 ring-amber-200 px-4 py-3 flex items-start gap-3">
          <TriangleAlert className="w-5 h-5 text-amber-700 flex-shrink-0 mt-0.5" />
          <p className="text-[13px] text-amber-900 leading-relaxed">
            Their {clearing?.picks.length ?? 0} nominations{inPeriod(data?.monthLabel)}
            {clearing?.resolution ? ' and their resolution' : ''} will be deleted and
            <span className="font-black"> they will be able to take part again</span>. Nobody else is
            affected. This is the fix for a mis-click; neither can be brought back.
          </p>
        </div>
      </Modal>

      {!loading && data && !data.people.length && (
        <p className="flex items-center justify-center gap-2 py-10 text-[13px] text-slate-500">
          <Users className="w-4 h-4" />Nobody on the directory can sign in this month.
        </p>
      )}
    </div>
  );
}
