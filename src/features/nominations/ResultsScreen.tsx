/* Who was nominated, how often, and by whom. Granted - these rows say who
   nominated whom, which the form itself never shows anybody.

   The podium is the point of the screen and the table is the record behind
   it. Three on the podium and the rest in rank order: a leaderboard with
   twenty equal rows answers "who stands out" with "read all of it". */
import { useCallback, useEffect, useState } from 'react';
import { Crown, Download, Loader2, Lock, Medal, Megaphone, Trophy } from 'lucide-react';

import { downloadResults, getResults } from './api';
import type { ResultData, ResultRow, Winner } from './api';
import { artFor, Avatar, Badge, Counter, Modal, Skeleton, Tile, ValueIcon } from './ui';

export function ResultsScreen({ month: thisMonth }: { month: string }) {
  const [month, setMonth] = useState(thisMonth);
  const [data, setData] = useState<ResultData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState<ResultRow | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    getResults(month)
      .then(d => { setData(d); setError(''); })
      .catch(e => setError(e instanceof Error ? e.message : 'Could not load the results.'))
      .finally(() => setLoading(false));
  }, [month]);
  useEffect(load, [load]);

  const download = async () => {
    setSaving(true);
    try { await downloadResults(month); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not build the file.'); }
    finally { setSaving(false); }
  };

  const label: Record<string, string> =
    Object.fromEntries((data?.values ?? []).map(v => [v.key, v.name]));
  const podium = (data?.rows ?? []).slice(0, 3);
  const rest = (data?.rows ?? []).slice(3);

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
        {data?.cycle.announced && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 ring-1 ring-amber-200
                           px-3 py-1 text-[11.5px] font-black text-amber-800">
            <Megaphone className="w-3.5 h-3.5" />Announced{data.cycle.announcedBy ? ` by ${data.cycle.announcedBy}` : ''}
          </span>
        )}
        {data && !data.withBy && (
          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-500">
            <Lock className="w-3.5 h-3.5" />Who nominated whom stays private
          </span>
        )}
        {data?.withBy && <button type="button" onClick={() => void download()} disabled={saving || !data || !data.rows.length}
          className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-white ring-1 ring-amber-300 px-3.5 py-2
                     text-[12.5px] font-black text-amber-800 hover:bg-amber-50 disabled:opacity-50">
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}Download Excel
        </button>}
      </div>

      {error && <p className="rounded-xl bg-rose-50 ring-1 ring-rose-200 px-4 py-3 text-sm font-semibold text-rose-700">{error}</p>}
      {loading && !data && <Skeleton rows={5} />}

      {data && !data.rows.length && !loading && (
        <div className="rounded-2xl bg-white ring-1 ring-slate-200 px-6 py-16 text-center">
          <Trophy className="w-10 h-10 mx-auto text-amber-400 animate-float" />
          <p className="mt-3 text-[15px] font-black text-slate-800">No nominations for {data.monthLabel} yet</p>
          <p className="mt-1 text-[12.5px] text-slate-500">They appear here as colleagues send them in.</p>
        </div>
      )}

      {data && !!data.rows.length && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 stagger">
            <Tile label="Colleagues who nominated" value={data.counts.nominators} tone="teal" />
            <Tile label="People nominated" value={data.counts.nominees} tone="amber" />
            <Tile label="Nominations in all" value={data.counts.nominations} tone="violet" />
          </div>

          <WinnersBoard winners={data.winners} />

          <Podium rows={podium} onOpen={setOpen} />

          <div className="rounded-2xl bg-white ring-1 ring-slate-200 px-5 py-4">
            <p className="text-[14px] font-black text-slate-900">Values ticked, {data.monthLabel}</p>
            <p className="text-[11.5px] text-slate-500">How often each value was named across every nomination.</p>
            <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2.5">
              {data.values.map(v => {
                const n = data.valueTotals[v.key] ?? 0;
                const top = Math.max(1, ...Object.values(data.valueTotals));
                return (
                  <div key={v.key} className="flex items-center gap-3">
                    <Badge v={v} size="sm" />
                    <span className="w-36 text-[12.5px] font-bold text-slate-700 truncate" title={v.meaning}>{v.name}</span>
                    <span className="flex-1 h-3 rounded-full bg-amber-50 overflow-hidden">
                      <span className="block h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 animate-grow-x"
                        style={{ width: `${(n / top) * 100}%` }} />
                    </span>
                    <Counter to={n} className="w-10 text-right text-[12.5px] font-black text-slate-800 tabular-nums" />
                  </div>
                );
              })}
            </div>
          </div>

          {!!rest.length && (
            <div className="rounded-2xl bg-white ring-1 ring-slate-200 overflow-hidden">
              <p className="px-5 py-3.5 text-[14px] font-black text-slate-900 border-b border-slate-100">
                Everybody else nominated
              </p>
              <div className="divide-y divide-slate-100">
                {rest.map((r, i) => (
                  <button key={r.person.id} type="button" onClick={() => setOpen(r)}
                    className="w-full text-left px-5 py-3 flex items-center gap-3 hover:bg-amber-50/50 transition-colors">
                    <span className="w-7 text-[12px] font-black text-slate-400 tabular-nums">{i + 4}</span>
                    <Avatar name={r.person.name} seed={r.person.employeeCode} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-black text-slate-900 truncate">{r.person.name}</span>
                      <span className="block text-[11px] text-slate-500 truncate">
                        {[r.person.employeeCode, r.person.department].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <span className="flex-shrink-0 rounded-full bg-amber-50 ring-1 ring-amber-200 px-3 py-1
                                     text-[12px] font-black text-amber-800 tabular-nums">
                      {r.count}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <Modal open={!!open} onClose={() => setOpen(null)} wide
        title={open?.person.name ?? ''}
        subtitle={open ? [open.person.designation, open.person.department, open.person.employeeCode]
          .filter(Boolean).join(' · ') : ''}>
        {open && (
          <>
            <div className="rounded-xl bg-amber-50/60 ring-1 ring-amber-100 px-4 py-3 flex items-center gap-3">
              <Avatar name={open.person.name} seed={open.person.employeeCode} size="lg" ring />
              <div>
                <p className="text-[22px] font-black text-slate-900 leading-none tabular-nums">{open.count}</p>
                <p className="text-[11.5px] font-bold text-amber-800">
                  {open.count === 1 ? 'nomination' : 'nominations'} this month
                </p>
              </div>
            </div>
            {!open.by ? (
              <p className="mt-4 rounded-xl bg-slate-50 ring-1 ring-slate-200 px-4 py-3 text-[12.5px] text-slate-500">
                Who nominated this colleague is not part of the announcement.
              </p>
            ) : (<>
            <p className="mt-4 text-[11px] font-black uppercase tracking-wide text-slate-400">Nominated by</p>
            <div className="mt-2 grid grid-cols-1 lg:grid-cols-2 gap-2">
              {open.by.map((b, k) => (
                <div key={k} className="rounded-xl ring-1 ring-slate-200 px-3 py-2.5 flex items-start gap-2.5">
                  <Avatar name={b.name} seed={b.employeeCode} size="sm" />
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-black text-slate-900 truncate">{b.name}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {[b.employeeCode, b.department].filter(Boolean).join(' · ')}
                    </p>
                    <p className="mt-0.5 text-[11.5px] font-semibold text-amber-800">
                      {b.values.map(k2 => label[k2] ?? k2).join(' · ')}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            </>)}
          </>
        )}
      </Modal>
    </div>
  );
}

/* ── The eight value winners ───────────────────────────────────────────── */

/* The headline of the whole activity: who carried each value. A tie shows
   everybody tied rather than picking one — the server does not break it and
   neither does this. */
function WinnersBoard({ winners }: { winners: Winner[] }) {
  if (!winners?.length) return null;
  return (
    <div>
      <p className="text-[15px] font-black text-slate-900">Winner of each value</p>
      <p className="text-[12.5px] text-slate-500">
        The colleague named most often for that value. Where two people tie, both are shown.
      </p>
      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 stagger">
        {winners.map(w => (
          <div key={w.value.key}
            className="relative overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200 p-4 hover-lift">
            <span aria-hidden
              className={`absolute -right-8 -top-8 w-28 h-28 rounded-full bg-gradient-to-br ${artFor(w.value.key).grad} opacity-[0.13]`} />
            <div className="relative flex items-center gap-2.5">
              <ValueIcon v={w.value} />
              <div className="min-w-0">
                <p className="text-[13.5px] font-black text-slate-900 leading-tight">{w.value.name}</p>
                <p className={`text-[10.5px] font-black uppercase tracking-wider ${artFor(w.value.key).ink}`}>
                  {w.value.letter}
                </p>
              </div>
              {w.tied && (
                <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-slate-500">
                  tie
                </span>
              )}
            </div>
            <div className="relative mt-3 space-y-2">
              {!w.people.length ? (
                <p className="text-[12.5px] text-slate-400">Nobody nominated for this value yet.</p>
              ) : w.people.map(p => (
                <div key={p.person.id} className="flex items-center gap-2.5">
                  <Avatar name={p.person.name} seed={p.person.employeeCode} size="md" ring />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] font-black text-slate-900 truncate">{p.person.name}</p>
                    <p className="text-[11px] text-slate-500 truncate">{p.person.department || '—'}</p>
                  </div>
                  <span className={`flex-shrink-0 rounded-full px-2.5 py-1 text-[12px] font-black tabular-nums
                                    bg-gradient-to-r ${artFor(w.value.key).grad} text-white`}>
                    {p.count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Podium ────────────────────────────────────────────────────────────── */

/* First in the middle and tallest, as a podium reads. The order of the three
   columns is therefore 2-1-3, and the rank number is printed on each - the
   position alone would be a second encoding of the same fact and the only one
   somebody reading quickly would see. */
function Podium({ rows, onOpen }: { rows: ResultRow[]; onOpen: (r: ResultRow) => void }) {
  if (!rows.length) return null;
  const order = [rows[1], rows[0], rows[2]].filter(Boolean);
  const place = (r: ResultRow) => rows.indexOf(r) + 1;
  const look = (n: number) => ({
    1: { pad: 'pt-5 pb-7', icon: <Crown className="w-5 h-5" />, chip: 'from-amber-400 to-orange-500', ring: 'ring-amber-300' },
    2: { pad: 'pt-5 pb-5', icon: <Medal className="w-4 h-4" />, chip: 'from-slate-300 to-slate-400', ring: 'ring-slate-300' },
    3: { pad: 'pt-5 pb-4', icon: <Medal className="w-4 h-4" />, chip: 'from-orange-300 to-amber-600', ring: 'ring-orange-300' },
  }[n] ?? { pad: 'pt-5 pb-4', icon: null, chip: 'from-slate-300 to-slate-400', ring: 'ring-slate-300' });

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end stagger">
      {order.map(r => {
        const n = place(r);
        const s = look(n);
        return (
          <button key={r.person.id} type="button" onClick={() => onOpen(r)}
            className={`rounded-2xl bg-white ring-1 ${s.ring} px-4 ${s.pad} text-center hover-lift
                        ${n === 1 ? 'sheen' : ''}`}>
            <span className={`inline-flex items-center gap-1 rounded-full bg-gradient-to-r ${s.chip}
                              px-2.5 py-1 text-[11px] font-black text-white`}>
              {s.icon}{n === 1 ? 'Most nominated' : `#${n}`}
            </span>
            <span className="mt-3 block"><span className="inline-block"><Avatar name={r.person.name} seed={r.person.employeeCode} size="xl" ring /></span></span>
            <p className="mt-2.5 text-[15px] font-black text-slate-900 leading-tight">{r.person.name}</p>
            <p className="text-[11.5px] text-slate-500 truncate">{r.person.department || '—'}</p>
            <p className="mt-2 text-[30px] font-black text-slate-900 leading-none tabular-nums">
              <Counter to={r.count} />
            </p>
            <p className="text-[11px] font-bold uppercase tracking-wide text-amber-700">
              {r.count === 1 ? 'nomination' : 'nominations'}
            </p>
          </button>
        );
      })}
    </div>
  );
}
