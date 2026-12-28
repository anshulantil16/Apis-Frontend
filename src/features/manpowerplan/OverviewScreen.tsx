/* The plan: what was sanctioned, what is approved on top of it, and who is
 * actually here today.
 *
 * **Nothing on this screen computes a headcount.** Every figure arrives from
 * `/overview/`, so a tile, a table row and a total cannot disagree — the same
 * rule the Plant Manpower dashboard keeps.
 *
 * **The two warning panels are the product, not noise.** `headcount.partial`
 * means the punch feed could not be read and the actual column counts only
 * people with an intranet account; `unmatched` lists the department spellings
 * nobody could be filed under. Removing either turns a data-source problem
 * into what looks like a department under strength, and the fix is in HRMS. */
import { Fragment, useMemo, useState } from 'react';
import {
  ChevronDown, ChevronRight, Download, Pencil, RefreshCw,
} from 'lucide-react';
import { saveBudgetLine } from './api';
import type { DeptRow, Me, Overview, SubDeptLine } from './api';
import { Banner, Card, Chip, Empty, Gauge, Hero, HUE, PlanBar, Stack } from './ui';

type Sort = 'gap' | 'sanctioned' | 'name';

export default function OverviewScreen({ data, me, onRefresh, onReload, busy, onExport }: {
  data: Overview; me: Me; onRefresh: () => void; onReload: () => void;
  busy: boolean; onExport?: () => void;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const [sort, setSort] = useState<Sort>('gap');
  const mayEdit = me.rights.includes('manage_budget');

  const rows = useMemo(() => {
    const list = [...data.departments];
    if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === 'sanctioned') list.sort((a, b) => b.sanctioned - a.sanctioned);
    else list.sort((a, b) => b.vacancies - a.vacancies);
    return list;
  }, [data.departments, sort]);

  const max = useMemo(
    () => Math.max(1, ...data.departments.map((d) => Math.max(d.effective, d.actual))),
    [data.departments]);

  /* The five signed columns, folded into the three groups a plant talks in.
     Summed over the rows on screen, so it is of the scope like everything
     else here and never of the plant. */
  const composition = useMemo(() => {
    const z = { onRoll: 0, contract: 0, upcoming: 0 };
    for (const d of data.departments) {
      z.onRoll += d.onRoll.staff + d.onRoll.worker;
      z.contract += d.onRoll.contractWorker + d.onRoll.contractStaff;
      z.upcoming += d.onRoll.upcomingStaff;
    }
    return z;
  }, [data.departments]);

  const fillRate = data.totals.sanctioned + data.totals.approvedExtra > 0
    ? Math.round((100 * data.totals.actual) / (data.totals.sanctioned + data.totals.approvedExtra))
    : null;

  return (
    <div className="space-y-4">
      {/* One band instead of four tiles. The question this screen exists to
          answer is "are we under our number or over it", and four equal cards
          in a row give it no more weight than the three figures that qualify
          it. */}
      <Hero
        figure={data.totals.actual}
        unit={`of ${data.totals.sanctioned + data.totals.approvedExtra} allowed`}
        label={`On the roll today · ${data.fy}`}
        tone={data.totals.vacancies < 0 ? HUE.rose : HUE.teal}
        note={data.headcount.source === 'api'
          ? 'Counted from the punch feed this morning, against the headcount the HODs signed '
            + 'plus every approved request covering today.'
          : 'Counted from the intranet directory — the punch feed could not be read, so most '
            + 'contract workers are missing from this figure.'}
        stats={[
          { label: 'Sanctioned', value: data.totals.sanctioned, hint: 'as signed' },
          { label: 'Approved extra', value: data.totals.approvedExtra, hint: 'live today' },
          {
            label: data.totals.vacancies < 0 ? 'Over the number' : 'Room to hire',
            value: Math.abs(data.totals.vacancies),
            hint: `across ${data.totals.departments} department${data.totals.departments === 1 ? '' : 's'}`,
          },
          { label: 'Pending', value: data.totals.pendingRequests, hint: 'people asked for' },
        ]}
      />

      {!data.scopeIsPlant && (
        <Banner kind="info">
          You are seeing {me.scopeDepartments.length || 'no'} department
          {me.scopeDepartments.length === 1 ? '' : 's'}
          {me.scopeDepartments.length ? `: ${me.scopeDepartments.join(', ')}` : ''}. Every figure
          on this screen is of those alone, not of the plant.
        </Banner>
      )}

      {data.headcount.partial && (
        <Banner kind="warn">
          The actual column is incomplete. The punch feed could not be read, so these numbers
          count only people with an intranet account — most contract workers have none. Treat
          the gap as unknown rather than as vacancies.
        </Banner>
      )}

      {data.headcount.unmatched.length > 0 && (
        <Banner kind="warn">
          <p>
            {data.headcount.unmatched.reduce((n, u) => n + u.people, 0)} people are filed under a
            department name that matches nothing in the master, so they are counted in no
            department below. Correcting the spelling in HRMS fixes every tool at once.
          </p>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {data.headcount.unmatched.map((u) => (
              <li key={u.department}>
                <Chip tone="bg-white text-amber-900 ring-amber-300">
                  {u.department} · {u.people}
                </Chip>
              </li>
            ))}
          </ul>
        </Banner>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
        <Card
          title="Department by department"
          subtitle="Grey is the sanctioned figure, violet the approved extra, teal who is on the roll today."
          right={(
            <div className="flex items-center gap-2 shrink-0">
              <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}
                className="rounded-lg ring-1 ring-slate-200 text-[11.5px] font-semibold
                  text-slate-600 px-2 py-1.5">
                <option value="gap">Biggest gap first</option>
                <option value="sanctioned">Largest department first</option>
                <option value="name">By name</option>
              </select>
              {onExport && (
                <button type="button" onClick={onExport}
                  className="inline-flex items-center gap-1.5 rounded-lg ring-1 ring-slate-200
                    px-2.5 py-1.5 text-[11.5px] font-bold text-slate-600 hover:bg-slate-50">
                  <Download className="w-3.5 h-3.5" />CSV
                </button>
              )}
              <button type="button" onClick={onRefresh} disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg ring-1 ring-slate-200
                  px-2.5 py-1.5 text-[11.5px] font-bold text-slate-600 hover:bg-slate-50
                  disabled:opacity-50">
                <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />Refresh
              </button>
            </div>
          )}
        >
          {rows.length === 0 ? (
            <Empty>No department in your scope has a budget row or an open request.</Empty>
          ) : (
            <div className="overflow-x-auto overflow-y-hidden">
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr className="text-left text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
                    <th className="pb-2 pr-2">Department</th>
                    <th className="pb-2 px-2 w-[26%]">Plan against actual</th>
                    <th className="pb-2 px-2 text-right">Sanctioned</th>
                    <th className="pb-2 px-2 text-right">Extra</th>
                    <th className="pb-2 px-2 text-right">On roll</th>
                    <th className="pb-2 px-2 text-right">Gap</th>
                    <th className="pb-2 pl-2 text-right">Pending</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((d) => (
                    <Fragment key={d.id}>
                      <tr className="hover:bg-slate-50/70">
                        <td className="py-2 pr-2">
                          <button type="button"
                            onClick={() => setOpen(open === d.id ? null : d.id)}
                            className="flex items-center gap-1.5 text-left">
                            {open === d.id
                              ? <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              : <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                            <span className="font-bold text-slate-800">{d.name}</span>
                            <span className="text-[10.5px] text-slate-400 tabular-nums">{d.code}</span>
                            {!d.inHrms && <Chip>not in HRMS</Chip>}
                          </button>
                        </td>
                        <td className="py-2 px-2">
                          <PlanBar sanctioned={d.sanctioned} extra={d.approvedExtra}
                            actual={d.actual} max={max} />
                        </td>
                        <td className="py-2 px-2 text-right tabular-nums font-semibold">{d.sanctioned}</td>
                        <td className="py-2 px-2 text-right tabular-nums">
                          {d.approvedExtra ? <span className="font-bold text-violet-700">
                            +{d.approvedExtra}</span> : <span className="text-slate-300">—</span>}
                        </td>
                        <td className="py-2 px-2 text-right tabular-nums font-semibold">{d.actual}</td>
                        <td className={`py-2 px-2 text-right tabular-nums font-black
                          ${d.vacancies > 0 ? 'text-amber-700' : d.vacancies < 0 ? 'text-rose-700' : 'text-slate-400'}`}>
                          {d.vacancies > 0 ? `+${d.vacancies}` : d.vacancies}
                        </td>
                        <td className="py-2 pl-2 text-right tabular-nums">
                          {d.pendingRequests ? d.pendingRequests
                            : <span className="text-slate-300">—</span>}
                        </td>
                      </tr>
                      {open === d.id && (
                        <tr>
                          <td colSpan={7} className="bg-slate-50/70 px-3 py-3">
                            <SubDepartments dept={d} mayEdit={mayEdit} onSaved={onReload} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className="lg:w-[220px] space-y-4">
          <Card title="How full the plan is" subtitle="on the roll ÷ sanctioned + approved">
            <div className="flex justify-center">
              <Gauge value={fillRate} label="of the plan"
                hue={fillRate != null && fillRate > 100 ? HUE.rose : HUE.teal} />
            </div>
            <p className="mt-3 text-[11px] text-slate-500 leading-relaxed">
              {data.headcount.partial
                ? 'Read this as a floor — the actual column is incomplete today.'
                : `${data.totals.departments} departments, ${data.totals.pendingRequests} people asked for and not yet decided.`}
            </p>
          </Card>

          <Card title="What the plan is made of"
            subtitle="The signed headcount by the kind of person it is for.">
            <Stack parts={[
              { label: 'On roll', value: composition.onRoll, hue: HUE.teal },
              { label: 'Contract', value: composition.contract, hue: HUE.violet },
              { label: 'Upcoming', value: composition.upcoming, hue: HUE.amber },
            ]} />
            <p className="mt-3 text-[11px] text-slate-500 leading-relaxed">
              Three groups, not the five columns on the sheet: a fifth colour cannot be drawn so
              that everybody can tell it apart. Open a department for its own five figures.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}

const COLUMNS: { key: keyof SubDeptLine; label: string }[] = [
  { key: 'onRollStaff', label: 'On-roll staff' },
  { key: 'onRollWorker', label: 'On-roll worker' },
  { key: 'contractWorker', label: 'Contract worker' },
  { key: 'contractStaff', label: 'Contract staff' },
  { key: 'upcomingStaff', label: 'Upcoming staff' },
];

function SubDepartments({ dept, mayEdit, onSaved }: {
  dept: DeptRow; mayEdit: boolean; onSaved: () => void;
}) {
  const [editing, setEditing] = useState<number | null>(null);
  return (
    <div className="space-y-2">
      <table className="w-full text-[12px]">
        <thead>
          <tr className="text-left text-[10px] font-bold uppercase tracking-wide text-slate-500">
            <th className="pb-1.5 pr-2">Sub-department</th>
            {COLUMNS.map((c) => <th key={c.key} className="pb-1.5 px-2 text-right">{c.label}</th>)}
            <th className="pb-1.5 px-2 text-right">Sanctioned</th>
            {mayEdit && <th className="pb-1.5 pl-2" />}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200/70">
          {dept.subDepartments.map((s) => (
            <Fragment key={s.id}>
              <tr>
                <td className="py-1.5 pr-2 font-semibold text-slate-700">
                  {s.subDept}
                  {!s.addsUp && <Chip tone="bg-amber-50 text-amber-800 ring-amber-200">
                    does not add up</Chip>}
                </td>
                {COLUMNS.map((c) => (
                  <td key={c.key} className="py-1.5 px-2 text-right tabular-nums text-slate-600">
                    {(s[c.key] as number) || <span className="text-slate-300">—</span>}
                  </td>
                ))}
                <td className="py-1.5 px-2 text-right tabular-nums font-black text-slate-900">
                  {s.sanctioned}
                </td>
                {mayEdit && (
                  <td className="py-1.5 pl-2 text-right">
                    <button type="button" onClick={() => setEditing(editing === s.id ? null : s.id)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500
                        hover:text-slate-800">
                      <Pencil className="w-3 h-3" />Correct
                    </button>
                  </td>
                )}
              </tr>
              {s.note && (
                <tr>
                  <td colSpan={COLUMNS.length + (mayEdit ? 3 : 2)}
                    className="pb-2 text-[11px] text-slate-500 italic">
                    {s.note}
                  </td>
                </tr>
              )}
              {editing === s.id && (
                <tr>
                  <td colSpan={COLUMNS.length + 3} className="py-2">
                    <BudgetEditor line={s} onDone={() => { setEditing(null); onSaved(); }}
                      onCancel={() => setEditing(null)} />
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
      {dept.subDepartments.length === 0 && (
        <p className="text-[12px] text-slate-500">
          This department has no budget row for {dept.name} — it appears here because of a request.
        </p>
      )}
    </div>
  );
}

/* Correcting a signed figure. It asks for a reason because that reason is
   written to the activity log beside the old and new values — this is a
   transcription fix, not the way extra people are granted. */
function BudgetEditor({ line, onDone, onCancel }: {
  line: SubDeptLine; onDone: () => void; onCancel: () => void;
}) {
  const [values, setValues] = useState<Record<string, number>>({
    onRollStaff: line.onRollStaff, onRollWorker: line.onRollWorker,
    contractWorker: line.contractWorker, contractStaff: line.contractStaff,
    upcomingStaff: line.upcomingStaff, sanctioned: line.sanctioned,
  });
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const columnTotal = COLUMNS.reduce((n, c) => n + (values[c.key as string] || 0), 0);

  async function save() {
    setSaving(true); setError('');
    try {
      await saveBudgetLine({ id: line.id, reason, ...values });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'It could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-xl ring-1 ring-slate-200 bg-white p-3 space-y-3">
      <p className="text-[11.5px] font-bold text-slate-700">
        Correcting the signed figure for {line.subDept}
      </p>
      <div className="flex flex-wrap gap-2">
        {[...COLUMNS, { key: 'sanctioned' as const, label: 'Sanctioned total' }].map((c) => (
          <label key={c.key} className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
            {c.label}
            <input type="number" min={0} value={values[c.key as string]}
              onChange={(e) => setValues({ ...values, [c.key]: Number(e.target.value) })}
              className="block w-[96px] mt-0.5 rounded-lg ring-1 ring-slate-200 px-2 py-1
                text-[13px] font-semibold tabular-nums text-slate-800" />
          </label>
        ))}
      </div>
      {columnTotal !== values.sanctioned && (
        <p className="text-[11.5px] font-semibold text-amber-800">
          The columns add to {columnTotal} and the sanctioned total says {values.sanctioned}. That
          is allowed — the sheet is signed per column — and the row will be flagged as not adding up.
        </p>
      )}
      <label className="block text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
        Why is the signed figure changing?
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2}
          placeholder="e.g. Transcription error against the signed sheet, page 4."
          className="block w-full mt-0.5 rounded-lg ring-1 ring-slate-200 px-2.5 py-1.5
            text-[12.5px] font-medium text-slate-800" />
      </label>
      {error && <p className="text-[12px] font-semibold text-rose-700">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={save} disabled={saving || reason.trim().length < 5}
          className="rounded-lg bg-slate-900 px-3 py-1.5 text-[12px] font-bold text-white
            disabled:opacity-40">
          {saving ? 'Saving…' : 'Save the correction'}
        </button>
        <button type="button" onClick={onCancel}
          className="rounded-lg ring-1 ring-slate-200 px-3 py-1.5 text-[12px] font-bold text-slate-600">
          Cancel
        </button>
      </div>
    </div>
  );
}
