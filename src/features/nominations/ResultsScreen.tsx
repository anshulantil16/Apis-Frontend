/* The results. **Two screens, not one**, and which you get is the server's
   answer, not a toggle here.

   An employee opening an announced month wants to know who won. They were
   being handed three stat tiles, a bar chart of how often each value was
   ticked and a leaderboard of everybody nominated — a dataset, with the
   answer somewhere inside it. The public view is now winners and nothing
   else. The full breakdown stays for whoever holds the results grant, who
   is reading it to run the activity rather than to find out who won.

   `data.withBy` is the discriminator and it is the server's: it is true only
   where the `by` lists were sent, which is exactly the grant. */
import { useCallback, useEffect, useState } from 'react';
import {
  Crown, Download, Loader2, Lock, Medal, Megaphone, Star, Target, Trophy,
} from 'lucide-react';

import { downloadResults, getResults, inPeriod } from './api';
import type {
  ResolutionAwardRow, ResolutionRow, ResultData, ResultRow, Star as StarRow, Winner,
} from './api';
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

  const full = !!data?.withBy;
  const label: Record<string, string> =
    Object.fromEntries((data?.values ?? []).map(v => [v.key, v.name]));

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-white/90 backdrop-blur ring-1 ring-slate-200 px-4 py-3 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-[12px] font-bold text-slate-500">Month
          <select value={month} onChange={e => setMonth(e.target.value)} id="res-month"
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
        {full && (
          <button type="button" onClick={() => void download()} disabled={saving || !data || !data.rows.length}
            className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-white ring-1 ring-amber-300 px-3.5 py-2
                       text-[12.5px] font-black text-amber-800 hover:bg-amber-50 disabled:opacity-50">
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            Download Excel
          </button>
        )}
      </div>

      {error && <p className="rounded-xl bg-rose-50 ring-1 ring-rose-200 px-4 py-3 text-sm font-semibold text-rose-700">{error}</p>}
      {loading && !data && <Skeleton rows={5} />}

      {data && !data.rows.length && !loading && (
        <div className="rounded-2xl bg-white ring-1 ring-slate-200 px-6 py-16 text-center">
          <Trophy className="w-10 h-10 mx-auto text-amber-400 animate-float" />
          <p className="mt-3 text-[15px] font-black text-slate-800">No nominations{inPeriod(data.monthLabel)} yet</p>
          <p className="mt-1 text-[12.5px] text-slate-500">They appear here as colleagues send them in.</p>
        </div>
      )}

      {data && !!data.rows.length && (
        <>
          {/* Everybody sees this, and for most people it is the whole page. */}
          {/* ── Step 1 ─────────────────────────────────────────────────
              Counted from the nominations: most nominated overall, most in
              each office, most for each value. Labelled as step one because
              step two's award sits below it and is decided a completely
              different way -- an unlabelled pair would read as one board. */}
          <StepHead n={1} title="Nominated by your colleagues"
            note="Counted from every nomination sent. A tie is shown as a tie, never broken here." />
          <Champion rows={data.rows} monthLabel={data.monthLabel} />
          <StarsBoard stars={data.stars} />
          <WinnersBoard winners={data.winners} />

          {/* ── Step 2 ───────────────────────────────────────────────────
              The award is public on an announced round even though the
              promises are not: being named a winner IS the announcement,
              and their own words are the reason. */}
          <StepHead n={2} title="The resolution award" tone="teal"
            note="A separate activity, decided by people at the March town hall — nothing here ranks one promise above another." />
          <AwardBoard awards={data.resolutionStep.awards}
            decided={data.resolutionStep.decided}
            took={data.resolutionStep.counts.took} />

          {/* Only the grant. Running the activity is a different job from
              finding out who won, and the second one does not need a chart. */}
          {full && (
            <>
              <div className="pt-1">
                <p className="text-[15px] font-black text-slate-900">The detail</p>
                <p className="text-[12.5px] text-slate-500">
                  Only people with the results grant see anything below this line.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 stagger">
                <Tile label="Colleagues who nominated" value={data.counts.nominators} tone="teal" />
                <Tile label="People nominated" value={data.counts.nominees} tone="amber" />
                <Tile label="Nominations in all" value={data.counts.nominations} tone="violet" />
              </div>

              <div className="rounded-2xl bg-white ring-1 ring-slate-200 px-5 py-4">
                <p className="text-[14px] font-black text-slate-900">Values ticked{data.monthLabel ? `, ${data.monthLabel}` : ''}</p>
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

              <div className="rounded-2xl bg-white ring-1 ring-slate-200 overflow-hidden">
                <p className="px-5 py-3.5 text-[14px] font-black text-slate-900 border-b border-slate-100">
                  Everybody nominated, most first
                </p>
                <div className="divide-y divide-slate-100 max-h-[34rem] overflow-y-auto">
                  {data.rows.map((r, i) => (
                    <button key={r.person.id} type="button" onClick={() => setOpen(r)}
                      className="w-full text-left px-5 py-2.5 flex items-center gap-3 hover:bg-amber-50/50 transition-colors">
                      <span className="w-7 text-[12px] font-black text-slate-400 tabular-nums">{i + 1}</span>
                      <Avatar name={r.person.name} seed={r.person.employeeCode} size="md" />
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

              <ResolutionsPanel rows={data.resolutionStep.people}
                declined={data.resolutionStep.counts.declined} />
            </>
          )}

          {!full && (
            <p className="flex items-center justify-center gap-1.5 pt-1 text-[11.5px] text-slate-400">
              <Lock className="w-3.5 h-3.5" />Who nominated whom is not published.
            </p>
          )}
        </>
      )}

      <Modal open={!!open} onClose={() => setOpen(null)} wide
        title={open?.person.name ?? ''}
        art={open ? <Avatar name={open.person.name} seed={open.person.employeeCode} size="lg" ring /> : undefined}
        subtitle={open ? [open.person.designation, open.person.department, open.person.employeeCode]
          .filter(Boolean).join(' · ') : ''}>
        {open && (
          <>
            <p className="text-[13px] font-bold text-slate-600">
              <span className="text-[20px] font-black text-slate-900 tabular-nums">{open.count}</span>{' '}
              {open.count === 1 ? 'nomination' : 'nominations'} this month
            </p>
            {!open.by ? (
              <p className="mt-4 rounded-xl bg-slate-50 ring-1 ring-slate-200 px-4 py-3 text-[12.5px] text-slate-500">
                Who nominated this colleague is not part of the announcement.
              </p>
            ) : (
              <>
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
                        {b.reason && (
                          <p className="mt-1 text-[11.5px] text-slate-600 leading-relaxed italic">“{b.reason}”</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </Modal>
    </div>
  );
}

/* ── Most nominated overall ────────────────────────────────────────────── */

/* One figure, big. A tie is shown as a tie — the server does not break one
   and neither does this. Second and third follow it, small, because they are
   context for the first rather than three equal results. */
function Champion({ rows, monthLabel }: { rows: ResultRow[]; monthLabel: string }) {
  if (!rows.length) return null;
  const top = rows[0].count;
  const first = rows.filter(r => r.count === top);
  const runners = rows.filter(r => r.count < top).slice(0, 2);

  return (
    <div className="relative overflow-hidden rounded-3xl ring-1 ring-amber-200 bg-gradient-to-br
                    from-amber-50 via-white to-orange-50 px-6 py-7 sheen">
      <span aria-hidden className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-amber-200/40 blur-2xl animate-aurora" />
      <div className="relative text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500
                         px-3 py-1 text-[11px] font-black uppercase tracking-wider text-white shadow">
          <Crown className="w-3.5 h-3.5" />Most nominated{monthLabel ? ` · ${monthLabel}` : ''}
        </span>

        <div className={`mt-5 flex flex-wrap items-end justify-center ${first.length > 1 ? 'gap-8' : 'gap-4'}`}>
          {first.map(r => (
            <div key={r.person.id} className="animate-pop">
              <span className="inline-block animate-float"><Avatar name={r.person.name} seed={r.person.employeeCode} size="xl" ring /></span>
              <p className="mt-3 text-[22px] font-black text-slate-900 leading-tight">{r.person.name}</p>
              <p className="text-[12.5px] text-slate-500">{r.person.department || '—'}</p>
              <p className="mt-2 text-[34px] font-black leading-none tabular-nums
                            bg-gradient-to-r from-amber-600 to-orange-500 bg-clip-text text-transparent">
                <Counter to={r.count} />
              </p>
              <p className="text-[11px] font-black uppercase tracking-wide text-amber-700">
                {r.count === 1 ? 'nomination' : 'nominations'}
              </p>
            </div>
          ))}
        </div>
        {first.length > 1 && (
          <p className="mt-3 text-[12px] font-bold text-amber-800">
            {first.length} colleagues tied at the top.
          </p>
        )}

        {!!runners.length && (
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {runners.map((r, i) => (
              <div key={r.person.id}
                className="flex items-center gap-2.5 rounded-2xl bg-white/80 ring-1 ring-slate-200 px-3.5 py-2">
                <Medal className={`w-4 h-4 ${i === 0 ? 'text-slate-400' : 'text-orange-400'}`} />
                <Avatar name={r.person.name} seed={r.person.employeeCode} size="sm" />
                <span className="text-left">
                  <span className="block text-[12.5px] font-black text-slate-900">{r.person.name}</span>
                  <span className="block text-[10.5px] text-slate-500">{r.person.department || '—'}</span>
                </span>
                <span className="ml-1 text-[15px] font-black text-slate-800 tabular-nums">{r.count}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ── The eight value winners ───────────────────────────────────────────── */

/* The headline of the activity: who carried each value. A tie shows
   everybody tied rather than picking one. */
/* Sales, Head Office and Plant — the three the launch plan announces
   beside the value winners. Which group somebody is in comes from their
   employee code on the server; nothing here works it out, because the code
   prefixes are a company fact and not a display rule.

   One hue, not three: these are three answers to the same question and
   colouring them differently would imply a ranking between the offices. */
function StarsBoard({ stars }: { stars: StarRow[] }) {
  if (!stars?.length) return null;
  return (
    <div>
      <div className="text-center">
        <p className="text-[18px] font-black text-slate-900">Sales, Head Office and Plant Stars</p>
        <p className="text-[12.5px] text-slate-500">
          The colleague thanked most often in each. Where two people tie, both are shown.
        </p>
      </div>
      <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4 stagger">
        {stars.map(g => (
          <div key={g.group.key}
            className="relative overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200 p-5 text-center hover-lift">
            <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-400 to-orange-500" />
            <span aria-hidden
              className="absolute -right-10 -top-10 w-32 h-32 rounded-full bg-gradient-to-br
                         from-amber-400 to-orange-500 opacity-[0.10]" />
            <div className="relative flex flex-col items-center gap-1.5">
              <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white
                               flex items-center justify-center shadow-md">
                <Star className="w-5 h-5" />
              </span>
              <p className="text-[14.5px] font-black text-slate-900 leading-tight">{g.group.name}</p>
              {g.tied && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-slate-500">
                  tie
                </span>
              )}
              {g.people.length ? (
                <div className="mt-1.5 w-full space-y-2">
                  {g.people.map(w => (
                    <div key={w.person.id} className="flex flex-col items-center gap-1">
                      <Avatar name={w.person.name} seed={w.person.employeeCode} size="lg" ring />
                      <p className="text-[13.5px] font-black text-slate-900 leading-tight">{w.person.name}</p>
                      <p className="text-[11px] text-slate-500">{w.person.department || '—'}</p>
                      <p className="text-[11.5px] font-black text-amber-700 tabular-nums">
                        {w.count} {w.count === 1 ? 'nomination' : 'nominations'}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-[12px] text-slate-400">Nobody nominated here yet</p>
              )}
              <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                {g.nominated} {g.nominated === 1 ? 'person' : 'people'} nominated in this group
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* Which of the two activities a board belongs to.

   The screen carries two sets of winners decided two different ways and
   nothing on it said so: the Stars and the value winners are counted, the
   resolution award is a decision somebody wrote down. Side by side without
   a label they read as one board with an odd extra card on the end. */
function StepHead({ n, title, note, tone = 'amber' }: {
  n: number; title: string; note: string; tone?: 'amber' | 'teal';
}) {
  const teal = tone === 'teal';
  return (
    <div className="flex items-start gap-3 pt-2">
      <span className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 text-white
                        text-[12.5px] font-black shadow-md
                        ${teal ? 'bg-gradient-to-br from-teal-400 to-emerald-500 shadow-emerald-500/25'
                          : 'bg-gradient-to-br from-amber-400 to-orange-500 shadow-orange-500/25'}`}>
        {n}
      </span>
      <div className="min-w-0">
        <p className="text-[15px] font-black text-slate-900 leading-tight">{title}</p>
        <p className="text-[12px] text-slate-500 leading-relaxed">{note}</p>
      </div>
    </div>
  );
}

/* Step 2's winner.

   **Recorded, never computed**, and the board says so out loud: no figure
   in the data can rank one colleague's personal promise above another's,
   so this is whatever the town hall decided, with the person who wrote it
   down named on the card. An empty board says "not decided yet" rather
   than drawing nothing, which would read as nobody having taken part. */
function AwardBoard({ awards, decided, took }: {
  awards: ResolutionAwardRow[]; decided: boolean; took: number;
}) {
  if (!decided) {
    return (
      <div className="rounded-2xl bg-gradient-to-br from-teal-50 to-emerald-50/60 ring-1 ring-teal-200 px-5 py-5
                      flex items-start gap-3 animate-rise">
        <Target className="w-6 h-6 text-teal-600 flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-[14.5px] font-black text-teal-900">Not decided yet.</p>
          <p className="mt-0.5 text-[12.5px] text-teal-800/80 leading-relaxed">
            {took === 0
              ? 'Nobody has taken a resolution in this round so far.'
              : `${took} ${took === 1 ? 'colleague has' : 'colleagues have'} taken a resolution. The gift is
                 decided at the March town hall and recorded here afterwards.`}
          </p>
        </div>
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 stagger">
      {awards.map(a => (
        <div key={a.employeeCode + a.name}
          className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-teal-50 via-emerald-50/70 to-cyan-50
                     ring-1 ring-teal-200 px-5 py-5 animate-pop">
          <span aria-hidden className="absolute -right-10 -top-12 w-40 h-40 rounded-full bg-teal-200/40 blur-2xl animate-aurora" />
          <div className="relative flex items-center gap-3.5">
            <Avatar name={a.name} seed={a.employeeCode} size="lg" ring />
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-[0.16em] text-teal-700/80">Resolution award</p>
              <p className="text-[17px] font-black text-teal-900 leading-tight truncate">{a.name}</p>
              <p className="text-[11.5px] text-teal-800/70 truncate">
                {[a.employeeCode, a.department].filter(Boolean).join(' · ')}
              </p>
            </div>
          </div>
          {a.text && (
            <p className="relative mt-3.5 rounded-xl bg-white/80 ring-1 ring-teal-200 px-4 py-3
                          text-[13.5px] font-semibold text-teal-900 leading-relaxed italic">
              “{a.text}”
            </p>
          )}
          {a.note && <p className="relative mt-2 text-[12.5px] text-teal-900/80 leading-relaxed">{a.note}</p>}
          {a.decidedBy && (
            <p className="relative mt-2.5 text-[11px] font-semibold text-teal-700/70">
              Recorded by {a.decidedBy}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

/* Everybody's promise for the year ahead.

   It was reaching the browser and going nowhere: the server sends it to the
   grant, `api.ts` types it and the .xlsx has a whole sheet of it, but no
   screen drew it -- so the only way to read the list the March gift is
   decided from was to download the workbook. It is grant-only for the same
   reason `by` is: a resolution is a personal promise, not part of what gets
   announced, and the server drops it from an employee's payload. */
function ResolutionsPanel({ rows, declined }: { rows: ResolutionRow[]; declined: number }) {
  return (
    <div className="rounded-2xl bg-white ring-1 ring-slate-200 overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-100">
        <p className="text-[14px] font-black text-slate-900">
          Step two · every resolution
          {rows.length > 0 && <span className="ml-2 text-[12px] font-bold text-slate-400 tabular-nums">{rows.length}</span>}
        </p>
        <p className="text-[11.5px] text-slate-500 leading-relaxed">
          The list the town hall chooses from{declined > 0 ? `. ${declined} ${declined === 1 ? 'colleague was' : 'colleagues were'} asked and chose not to take one` : ''} —
          nothing here records whether anybody kept theirs.
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="px-5 py-4 text-[12.5px] text-slate-400">Nobody has written one yet.</p>
      ) : (
        <div className="divide-y divide-slate-100 max-h-[30rem] overflow-y-auto">
          {rows.map((r, i) => (
            <div key={`${r.employeeCode}-${i}`} className="px-5 py-3 flex items-start gap-3">
              <Avatar name={r.name} seed={r.employeeCode} size="md" />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-black text-slate-900 truncate">{r.name}</p>
                <p className="text-[11px] text-slate-500 truncate">
                  {[r.employeeCode, r.department].filter(Boolean).join(' · ')}
                </p>
                <p className="mt-1 text-[12.5px] text-teal-900 leading-relaxed italic">“{r.text}”</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function WinnersBoard({ winners }: { winners: Winner[] }) {
  if (!winners?.length) return null;
  return (
    <div>
      <div className="text-center">
        <p className="text-[18px] font-black text-slate-900">Winner of each value</p>
        <p className="text-[12.5px] text-slate-500">
          The colleague named most often for that value. Where two people tie, both are shown.
        </p>
      </div>
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 stagger">
        {winners.map(w => (
          <div key={w.value.key}
            className="relative overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200 p-5 text-center hover-lift">
            <span aria-hidden
              className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${artFor(w.value.key).grad}`} />
            <span aria-hidden
              className={`absolute -right-10 -top-10 w-32 h-32 rounded-full bg-gradient-to-br ${artFor(w.value.key).grad} opacity-[0.10]`} />

            <div className="relative flex flex-col items-center gap-1.5">
              <ValueIcon v={w.value} size="lg" />
              <p className="text-[14.5px] font-black text-slate-900 leading-tight">{w.value.name}</p>
              {w.tied && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-slate-500">
                  tied
                </span>
              )}
            </div>

            <div className="relative mt-4 space-y-3">
              {!w.people.length ? (
                <p className="py-3 text-[12.5px] text-slate-400">Nobody nominated for this yet.</p>
              ) : w.people.slice(0, 3).map(p => (
                <div key={p.person.id} className="flex flex-col items-center gap-1.5">
                  <Avatar name={p.person.name} seed={p.person.employeeCode} size="lg" ring />
                  <p className="text-[14px] font-black text-slate-900 leading-tight">{p.person.name}</p>
                  <p className="text-[11px] text-slate-500 leading-tight">{p.person.department || '—'}</p>
                  <span className={`mt-0.5 rounded-full px-3 py-1 text-[11.5px] font-black text-white tabular-nums
                                    bg-gradient-to-r ${artFor(w.value.key).grad}`}>
                    {p.count} {p.count === 1 ? 'vote' : 'votes'}
                  </span>
                </div>
              ))}
              {w.people.length > 3 && (
                <p className="text-[11.5px] font-bold text-slate-400">
                  and {w.people.length - 3} more tied
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
