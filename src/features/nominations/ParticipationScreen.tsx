/* How many people actually joined in - which the results cannot answer.

   Somebody who nominated nobody leaves no row behind, so a share read off
   the results screen counts only the people who took part and always says
   100%. This screen is the other question, and for a company-wide activity
   it is the one P&C ask on day two. */
import { useCallback, useEffect, useState } from 'react';
import { Loader2, MailWarning, Users } from 'lucide-react';

import { getParticipation } from './api';
import type { PartData } from './api';
import { Avatar, Counter, Modal, Skeleton, Tile } from './ui';

export function ParticipationScreen({ month: thisMonth }: { month: string }) {
  const [month, setMonth] = useState(thisMonth);
  const [data, setData] = useState<PartData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [listing, setListing] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    getParticipation(month)
      .then(d => { setData(d); setError(''); })
      .catch(e => setError(e instanceof Error ? e.message : 'Could not load who has taken part.'))
      .finally(() => setLoading(false));
  }, [month]);
  useEffect(load, [load]);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-white ring-1 ring-slate-200 px-4 py-3 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-[12px] font-bold text-slate-500">Month
          <select value={month} onChange={e => setMonth(e.target.value)}
            className="rounded-lg ring-1 ring-slate-200 px-2.5 py-1.5 text-[12.5px] font-semibold text-slate-800 bg-white">
            {(data?.months ?? [{ key: thisMonth, label: thisMonth }]).map(m =>
              <option key={m.key} value={m.key}>{m.label}</option>)}
          </select>
        </label>
        {loading && <Loader2 className="w-4 h-4 animate-spin text-amber-500" />}
        {data && (
          <button type="button" onClick={() => setListing(true)} disabled={!data.yetTo.length}
            className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-white ring-1 ring-amber-300 px-3.5 py-2
                       text-[12.5px] font-black text-amber-800 hover:bg-amber-50 disabled:opacity-50">
            <Users className="w-3.5 h-3.5" />Who has not yet ({data.counts.yetToNominate})
          </button>
        )}
      </div>

      {error && <p className="rounded-xl bg-rose-50 ring-1 ring-rose-200 px-4 py-3 text-sm font-semibold text-rose-700">{error}</p>}
      {loading && !data && <Skeleton rows={4} />}

      {data && (
        <>
          <div className="rounded-2xl bg-white ring-1 ring-slate-200 px-5 py-5">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <p className="text-[11.5px] font-bold uppercase tracking-wide text-slate-500">Taken part, {data.monthLabel}</p>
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 stagger">
            <Tile label="Have nominated" value={data.counts.nominated} tone="teal" />
            <Tile label="Yet to nominate" value={data.counts.yetToNominate} tone="amber" />
            <Tile label="Cannot sign in" value={data.counts.noEmail} tone="rose"
              hint="No email address in HRMS" />
          </div>

          {/* The one caveat that has to stay on screen. */}
          {data.counts.noEmail > 0 && (
            <div className="rounded-2xl bg-amber-50 ring-1 ring-amber-200 px-4 py-3 flex items-start gap-3">
              <MailWarning className="w-5 h-5 text-amber-700 flex-shrink-0 mt-0.5" />
              <p className="text-[12.5px] text-amber-900 leading-relaxed">
                <span className="font-black">{data.counts.noEmail} colleagues have no email address in HRMS</span>, so
                they cannot sign in to the intranet and cannot nominate anybody. They are left out of the share above
                and out of the list of people yet to nominate — chasing them would name colleagues nobody can reach.
                They can still <span className="font-bold">be</span> nominated. Adding their addresses in HRMS is the fix.
              </p>
            </div>
          )}

          <div className="rounded-2xl bg-white ring-1 ring-slate-200 overflow-hidden">
            <p className="px-5 py-3.5 text-[14px] font-black text-slate-900 border-b border-slate-100">
              By department
            </p>
            <div className="divide-y divide-slate-100">
              {data.departments.map(d => (
                <div key={d.department} className="px-5 py-2.5 flex items-center gap-3">
                  <span className="min-w-0 flex-1 text-[12.5px] font-bold text-slate-700 truncate">{d.department}</span>
                  <span className="w-28 sm:w-40 h-2.5 rounded-full bg-slate-100 overflow-hidden flex-shrink-0">
                    <span className="block h-full rounded-full bg-gradient-to-r from-teal-400 to-emerald-500"
                      style={{ width: `${d.share}%` }} />
                  </span>
                  <span className="w-11 text-right text-[12px] font-black text-slate-800 tabular-nums">{d.share}%</span>
                  <span className="w-16 text-right text-[11.5px] text-slate-500 tabular-nums">
                    {d.nominated}/{d.people}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      <Modal open={listing} onClose={() => setListing(false)} wide
        title="Yet to nominate"
        subtitle={`${data?.counts.yetToNominate ?? 0} colleagues who can sign in and have not nominated anybody for ${data?.monthLabel ?? ''}.`}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {(data?.yetTo ?? []).map(p => (
            <div key={p.id} className="rounded-xl ring-1 ring-slate-200 px-3 py-2.5 flex items-center gap-2.5">
              <Avatar name={p.name} seed={p.employeeCode} size="sm" />
              <div className="min-w-0">
                <p className="text-[12.5px] font-black text-slate-900 truncate">{p.name}</p>
                <p className="text-[11px] text-slate-500 truncate">
                  {[p.employeeCode, p.department].filter(Boolean).join(' · ')}
                </p>
              </div>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
