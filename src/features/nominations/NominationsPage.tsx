/* Nominations - every employee nominates colleagues for the company values.

   Open to everyone signed in (no grant), like Wishes. The rules are the
   server's (/api/nominations/me/): 2 to 6 colleagues a month, 1 to 4 of the
   8 values each, nobody twice, never yourself. This page mirrors them so the
   Save button can say what is missing, but the server is the authority.

   The Results tab shows only for a superadmin or someone granted
   "Nominations - results" (canSeeResults on the form's answer). */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award, Check, ChevronDown, ChevronUp, Download, Loader2, Plus, Search, Trophy, UserPlus, Users, X,
} from 'lucide-react';

import { apiFetch } from '../portal/session';
import { apiBase } from '../../apiBase';

const API = `${apiBase()}/api/nominations`;

interface Value { key: string; letter: string; name: string; meaning: string }
interface Person { id: number; name: string; employeeCode: string; department: string; designation: string; location?: string }
interface Form {
  month: string; monthLabel: string; values: Value[]; min: number; max: number; maxValues: number;
  nominations: { person: Person; values: string[] }[]; savedAt: string | null; canSeeResults: boolean;
}
interface Row { uid: number; person: Person | null; values: string[] }

const when = (s: string | null) => (s ? new Date(s).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

/* One badge per value: the UPLIFT letter, or "+" for the two Plus values. */
function Badge({ v, size = 'md' }: { v: Value; size?: 'sm' | 'md' }) {
  const plus = v.letter === 'Plus';
  const box = size === 'sm' ? 'w-6 h-6 text-[11px]' : 'w-9 h-9 text-[15px]';
  return (
    <span className={`${box} flex-shrink-0 rounded-lg flex items-center justify-center font-black
                      ${plus ? 'bg-white text-amber-700 ring-1 ring-amber-300' : 'bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm'}`}>
      {plus ? '+' : v.letter}
    </span>
  );
}

export function NominationsPage() {
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'mine' | 'results'>('mine');

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const r = await apiFetch(`${API}/me/`);
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || `Could not load the nominations (${r.status}).`);
        if (live) setForm(d);
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message : 'Could not load the nominations.');
      }
    })();
    return () => { live = false; };
  }, []);

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1500px] mx-auto">
      <div className="rounded-2xl ring-1 ring-amber-200 bg-gradient-to-r from-amber-100 via-amber-50 to-orange-50 px-6 py-5 flex flex-wrap items-center gap-4">
        <span className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm flex items-center justify-center"><Award className="w-7 h-7" /></span>
        <div className="min-w-0">
          <h1 className="text-[22px] font-black text-slate-900 leading-tight">Nominations{form ? ` · ${form.monthLabel}` : ''}</h1>
          <p className="text-[13px] font-semibold text-amber-900/80">
            Nominate {form ? `${form.min} to ${form.max}` : '2 to 6'} colleagues who live our values, and tick up to {form?.maxValues ?? 4} values for each.
          </p>
        </div>
        {form?.canSeeResults && (
          <div className="ml-auto flex rounded-xl bg-white/70 ring-1 ring-amber-200 p-1">
            {([['mine', 'My nominations'], ['results', 'Results']] as const).map(([k, label]) => (
              <button key={k} type="button" onClick={() => setTab(k)}
                className={`rounded-lg px-3.5 py-1.5 text-[12.5px] font-black transition-colors
                            ${tab === k ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-sm' : 'text-amber-800 hover:bg-white'}`}>
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && <p className="rounded-xl bg-rose-50 ring-1 ring-rose-200 px-4 py-3 text-sm font-semibold text-rose-700">{error}</p>}
      {!form && !error && <div className="py-20 text-center"><Loader2 className="w-7 h-7 animate-spin mx-auto text-amber-500" /></div>}

      {form && tab === 'mine' && <MyNominations form={form} onSaved={setForm} />}
      {form && tab === 'results' && form.canSeeResults && <Results values={form.values} month={form.month} />}
    </div>
  );
}

/* ── The form ──────────────────────────────────────────────────────────── */

let nextUid = 1;
const blank = (): Row => ({ uid: nextUid++, person: null, values: [] });

function rowsFrom(form: Form): Row[] {
  const rows: Row[] = form.nominations.map(n => ({ uid: nextUid++, person: n.person, values: n.values }));
  while (rows.length < form.min) rows.push(blank());
  return rows;
}

function MyNominations({ form, onSaved }: { form: Form; onSaved: (f: Form) => void }) {
  const [rows, setRows] = useState<Row[]>(() => rowsFrom(form));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [dirty, setDirty] = useState(false);

  const change = (uid: number, patch: Partial<Row>) => {
    setRows(rs => rs.map(r => (r.uid === uid ? { ...r, ...patch } : r)));
    setDirty(true); setMsg(null);
  };
  const toggle = (row: Row, key: string) => {
    const on = row.values.includes(key);
    if (!on && row.values.length >= form.maxValues) return;
    change(row.uid, { values: on ? row.values.filter(k => k !== key) : [...row.values, key] });
  };
  const remove = (uid: number) => { setRows(rs => rs.filter(r => r.uid !== uid)); setDirty(true); setMsg(null); };

  // What stops a save, in plain words - empty rows are simply left out.
  const used = rows.filter(r => r.person || r.values.length);
  const problems: string[] = [];
  used.forEach(r => {
    if (!r.person) problems.push(`Pick the colleague in row ${rows.indexOf(r) + 1}.`);
    else if (!r.values.length) problems.push(`Tick at least one value for ${r.person.name}.`);
  });
  const picked = used.filter(r => r.person).length;
  if (picked < form.min) problems.unshift(`Nominate at least ${form.min} colleagues (${picked} so far).`);

  const save = async () => {
    setSaving(true); setMsg(null);
    try {
      const body = { nominations: used.map(r => ({ id: r.person!.id, values: r.values })) };
      const r = await apiFetch(`${API}/me/`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || `Could not save (${r.status}).`);
      onSaved(d);
      setRows(rowsFrom(d)); setDirty(false);
      setMsg({ ok: true, text: `Saved. Thank you for nominating ${d.nominations.length} colleagues.` });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not save.' });
    } finally {
      setSaving(false);
    }
  };

  const takenIds = rows.map(r => r.person?.id).filter((x): x is number => !!x);

  return (
    <>
      {/* The eight values, as the brief gives them. */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {form.values.map(v => (
          <div key={v.key} className="rounded-2xl bg-white ring-1 ring-slate-200 px-4 py-3 flex gap-3 items-start">
            <Badge v={v} />
            <div className="min-w-0">
              <p className="text-[13.5px] font-black text-slate-900 leading-tight">
                {v.letter === 'Plus' && <span className="text-amber-700">Plus: </span>}{v.name}
              </p>
              <p className="mt-0.5 text-[12px] text-slate-500 leading-snug">{v.meaning}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-2xl bg-white ring-1 ring-slate-200">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center gap-3">
          <Users className="w-5 h-5 text-amber-600" />
          <div>
            <p className="text-[15px] font-black text-slate-900">Your nominations for {form.monthLabel}</p>
            <p className="text-[12px] text-slate-500">
              {form.min} to {form.max} colleagues · tick up to {form.maxValues} values in each row · you cannot nominate yourself
            </p>
          </div>
          <span className="ml-auto rounded-full bg-amber-50 ring-1 ring-amber-200 px-3 py-1 text-[12px] font-black text-amber-800 tabular-nums">
            {picked} / {form.max} colleagues
          </span>
        </div>

        {/* overflow-y-hidden beside overflow-x-auto: see CLAUDE.md, a lone
            overflow-x makes a second vertical scroller. */}
        <div className="overflow-x-auto overflow-y-hidden">
          <table className="w-full min-w-[1100px] border-collapse">
            <thead>
              <tr className="bg-amber-50/60 text-left">
                <th className="px-3 py-2.5 w-10 text-[11px] font-black uppercase tracking-wide text-slate-400">#</th>
                <th className="px-3 py-2.5 w-[19rem] text-[11px] font-black uppercase tracking-wide text-slate-500">Colleague</th>
                {form.values.map(v => (
                  <th key={v.key} title={v.meaning} className="px-1 py-2.5 text-center">
                    <div className="flex flex-col items-center gap-1">
                      <Badge v={v} size="sm" />
                      <span className="text-[10.5px] font-black text-slate-600 leading-tight">{v.name}</span>
                    </div>
                  </th>
                ))}
                <th className="px-3 py-2.5 w-16 text-center text-[11px] font-black uppercase tracking-wide text-slate-500">Ticked</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const full = r.values.length >= form.maxValues;
                return (
                  <tr key={r.uid} className="border-t border-slate-100 align-middle">
                    <td className="px-3 py-3 text-[12px] font-black text-slate-400">{i + 1}</td>
                    <td className="px-3 py-3">
                      <PersonPicker person={r.person} exclude={takenIds} onPick={p => change(r.uid, { person: p })} />
                    </td>
                    {form.values.map(v => {
                      const on = r.values.includes(v.key);
                      const off = !on && full;
                      return (
                        <td key={v.key} className="px-1 py-3 text-center">
                          <button type="button" onClick={() => toggle(r, v.key)} disabled={off}
                            title={off ? `Up to ${form.maxValues} values per colleague` : `${v.name}: ${v.meaning}`}
                            aria-pressed={on} aria-label={`${v.name} for ${r.person?.name || `row ${i + 1}`}`}
                            className={`w-9 h-9 rounded-lg inline-flex items-center justify-center transition-all
                                        ${on ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm'
                                          : off ? 'bg-slate-50 ring-1 ring-slate-200 text-slate-200 cursor-not-allowed'
                                          : 'bg-white ring-1 ring-slate-300 text-transparent hover:ring-amber-400 hover:bg-amber-50'}`}>
                            <Check className="w-5 h-5" strokeWidth={3} />
                          </button>
                        </td>
                      );
                    })}
                    <td className="px-3 py-3 text-center">
                      <span className={`text-[12.5px] font-black tabular-nums ${full ? 'text-amber-700' : r.values.length ? 'text-slate-700' : 'text-slate-300'}`}>
                        {r.values.length}/{form.maxValues}
                      </span>
                    </td>
                    <td className="pr-3 py-3 text-right">
                      {rows.length > form.min && (
                        <button type="button" onClick={() => remove(r.uid)} title="Remove this row"
                          className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => { setRows(rs => [...rs, blank()]); setMsg(null); }} disabled={rows.length >= form.max}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white ring-1 ring-amber-300 px-3.5 py-2 text-[12.5px] font-black text-amber-800 hover:bg-amber-50 disabled:opacity-40">
            <Plus className="w-4 h-4" />Add colleague{rows.length >= form.max ? ` (max ${form.max})` : ''}
          </button>
          <div className="flex-1 min-w-[14rem] text-[12.5px]">
            {msg ? <p className={`font-bold ${msg.ok ? 'text-teal-700' : 'text-rose-700'}`}>{msg.text}</p>
              : problems.length ? <p className="font-semibold text-slate-500">{problems[0]}</p>
              : form.savedAt && !dirty ? <p className="font-semibold text-slate-500">Saved {when(form.savedAt)}. You can change it until the end of {form.monthLabel}.</p>
              : <p className="font-semibold text-slate-500">Ready to save.</p>}
          </div>
          <button type="button" onClick={() => void save()} disabled={saving || problems.length > 0 || (!dirty && !!form.savedAt)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-5 py-2.5 text-[13px] font-black text-white shadow-lg shadow-orange-500/25 disabled:opacity-50 disabled:shadow-none">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Award className="w-4 h-4" />}
            {form.savedAt ? 'Save changes' : 'Submit nominations'}
          </button>
        </div>
      </div>
    </>
  );
}

function PersonPicker({ person, exclude, onPick }: { person: Person | null; exclude: number[]; onPick: (p: Person | null) => void }) {
  const [editing, setEditing] = useState(!person);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Person[]>([]);
  const [busy, setBusy] = useState(false);
  const asked = useRef(0);

  useEffect(() => {
    const term = q.trim();
    const me = ++asked.current;
    const t = window.setTimeout(() => {
      if (term.length < 2) { setHits([]); setBusy(false); return; }
      setBusy(true);
      void apiFetch(`${API}/people/?q=${encodeURIComponent(term)}`)
        .then(r => (r.ok ? r.json() : []))
        .then((d: Person[]) => { if (me === asked.current) setHits(d); })
        .catch(() => { if (me === asked.current) setHits([]); })
        .finally(() => { if (me === asked.current) setBusy(false); });
    }, 250);
    return () => window.clearTimeout(t);
  }, [q]);

  if (person && !editing) {
    return (
      <div className="flex items-center gap-2.5">
        <span className="w-9 h-9 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center text-[12px] font-black flex-shrink-0">
          {person.name.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-black text-slate-900 truncate">{person.name}</p>
          <p className="text-[11px] text-slate-500 truncate">{[person.employeeCode, person.department].filter(Boolean).join(' · ')}</p>
        </div>
        <button type="button" onClick={() => { setEditing(true); setQ(''); }}
          className="text-[11.5px] font-black text-amber-700 hover:underline">Change</button>
      </div>
    );
  }
  const shown = hits.filter(h => !exclude.includes(h.id));
  return (
    <div className="relative">
      <label className="flex items-center gap-2 rounded-lg ring-1 ring-slate-300 focus-within:ring-amber-400 px-2.5 py-2 bg-white">
        {busy ? <Loader2 className="w-4 h-4 text-amber-500 animate-spin" /> : <Search className="w-4 h-4 text-slate-400" />}
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Name, code or department…" autoFocus={!!person}
          className="flex-1 min-w-0 text-[12.5px] outline-none bg-transparent" />
        {person && (
          <button type="button" onClick={() => setEditing(false)} title="Keep the current colleague" className="text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
        )}
      </label>
      {q.trim().length >= 2 && !busy && (
        <div className="absolute z-20 left-0 right-0 mt-1 max-h-64 overflow-y-auto rounded-xl bg-white shadow-xl ring-1 ring-slate-200">
          {shown.length ? shown.map(h => (
            <button key={h.id} type="button" onClick={() => { onPick(h); setEditing(false); setQ(''); }}
              className="w-full text-left px-3 py-2 hover:bg-amber-50 flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <span className="min-w-0">
                <span className="block text-[12.5px] font-black text-slate-800 truncate">{h.name}</span>
                <span className="block text-[11px] text-slate-500 truncate">{[h.employeeCode, h.department, h.designation].filter(Boolean).join(' · ')}</span>
              </span>
            </button>
          )) : <p className="px-3 py-3 text-[12px] text-slate-500">Nobody matches. Try another spelling.</p>}
        </div>
      )}
    </div>
  );
}

/* ── Results (granted) ─────────────────────────────────────────────────── */

interface ResultRow {
  person: Person; count: number; values: Record<string, number>;
  by: { name: string; employeeCode: string; department: string; values: string[] }[];
}
interface ResultData {
  month: string; monthLabel: string; months: { key: string; label: string }[];
  counts: { nominators: number; nominees: number; nominations: number };
  valueTotals: Record<string, number>; rows: ResultRow[];
}

function Results({ values, month: thisMonth }: { values: Value[]; month: string }) {
  const [month, setMonth] = useState(thisMonth);
  const [data, setData] = useState<ResultData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await apiFetch(`${API}/results/?month=${month}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || `Could not load the results (${r.status}).`);
      setData(d); setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the results.');
    } finally {
      setLoading(false);
    }
  }, [month]);
  useEffect(() => { const t = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(t); }, [load]);

  const download = async () => {
    setSaving(true);
    try {
      const r = await apiFetch(`${API}/results/download/?month=${month}`);
      if (!r.ok) throw new Error(`Could not build the file (${r.status}).`);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(await r.blob());
      a.download = `Nominations_${month}.xlsx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not build the file.');
    } finally {
      setSaving(false);
    }
  };

  const top = useMemo(() => Math.max(1, ...Object.values(data?.valueTotals ?? {})), [data]);
  const label = Object.fromEntries(values.map(v => [v.key, v.name]));

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-white ring-1 ring-slate-200 px-4 py-3 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-[12px] font-bold text-slate-500">Month
          <select value={month} onChange={e => setMonth(e.target.value)}
            className="rounded-lg ring-1 ring-slate-200 px-2.5 py-1.5 text-[12.5px] font-semibold text-slate-800 bg-white">
            {(data?.months ?? [{ key: thisMonth, label: thisMonth }]).map(m => <option key={m.key} value={m.key}>{m.label}</option>)}
          </select>
        </label>
        {loading && <Loader2 className="w-4 h-4 animate-spin text-amber-500" />}
        <button type="button" onClick={() => void download()} disabled={saving || !data || data.rows.length === 0}
          className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-white ring-1 ring-amber-300 px-3.5 py-2 text-[12.5px] font-black text-amber-800 hover:bg-amber-50 disabled:opacity-50">
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}Download Excel
        </button>
      </div>

      {error && <p className="rounded-xl bg-rose-50 ring-1 ring-rose-200 px-4 py-3 text-sm font-semibold text-rose-700">{error}</p>}

      {data && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Tile label="Colleagues who nominated" value={data.counts.nominators} />
            <Tile label="People nominated" value={data.counts.nominees} />
            <Tile label="Nominations in all" value={data.counts.nominations} />
          </div>

          {/* How often each value was ticked: one amber bar each, the number beside it. */}
          <div className="rounded-2xl bg-white ring-1 ring-slate-200 px-5 py-4">
            <p className="text-[14px] font-black text-slate-900">Values ticked, {data.monthLabel}</p>
            <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2.5">
              {values.map(v => {
                const n = data.valueTotals[v.key] ?? 0;
                return (
                  <div key={v.key} className="flex items-center gap-3">
                    <Badge v={v} size="sm" />
                    <span className="w-36 text-[12.5px] font-bold text-slate-700 truncate">{v.name}</span>
                    <span className="flex-1 h-3 rounded-full bg-amber-50 overflow-hidden">
                      <span className="block h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500" style={{ width: `${(n / top) * 100}%` }} />
                    </span>
                    <span className="w-10 text-right text-[12.5px] font-black text-slate-800 tabular-nums">{n}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {data.rows.length === 0 ? (
            <div className="rounded-2xl bg-white ring-1 ring-slate-200 px-6 py-14 text-center">
              <Trophy className="w-9 h-9 mx-auto text-amber-500" />
              <p className="mt-3 text-[15px] font-black text-slate-800">No nominations for {data.monthLabel} yet</p>
            </div>
          ) : (
            <div className="rounded-2xl bg-white ring-1 ring-slate-200 overflow-x-auto overflow-y-hidden">
              <table className="w-full min-w-[1100px] border-collapse">
                <thead>
                  <tr className="bg-amber-50/60 text-left">
                    <th className="px-3 py-2.5 w-12 text-[11px] font-black uppercase tracking-wide text-slate-400">Rank</th>
                    <th className="px-3 py-2.5 text-[11px] font-black uppercase tracking-wide text-slate-500">Nominated</th>
                    <th className="px-3 py-2.5 w-24 text-center text-[11px] font-black uppercase tracking-wide text-slate-500">Times</th>
                    {values.map(v => (
                      <th key={v.key} title={v.meaning} className="px-1 py-2.5 text-center">
                        <div className="flex flex-col items-center gap-1"><Badge v={v} size="sm" />
                          <span className="text-[10.5px] font-black text-slate-600 leading-tight">{v.name}</span></div>
                      </th>
                    ))}
                    <th className="w-24" />
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r, i) => (
                    <FragmentRow key={r.person.id} r={r} i={i} values={values} label={label}
                      open={open === r.person.id} onToggle={() => setOpen(open === r.person.id ? null : r.person.id)} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function FragmentRow({ r, i, values, label, open, onToggle }: {
  r: ResultRow; i: number; values: Value[]; label: Record<string, string>; open: boolean; onToggle: () => void;
}) {
  return (
    <>
      <tr className="border-t border-slate-100">
        <td className="px-3 py-3">
          <span className={`w-7 h-7 rounded-full inline-flex items-center justify-center text-[12px] font-black
                            ${i < 3 ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-white' : 'bg-slate-100 text-slate-500'}`}>{i + 1}</span>
        </td>
        <td className="px-3 py-3">
          <p className="text-[13px] font-black text-slate-900">{r.person.name}</p>
          <p className="text-[11px] text-slate-500">{[r.person.employeeCode, r.person.department, r.person.designation].filter(Boolean).join(' · ')}</p>
        </td>
        <td className="px-3 py-3 text-center text-[15px] font-black text-slate-900 tabular-nums">{r.count}</td>
        {values.map(v => {
          const n = r.values[v.key] ?? 0;
          return (
            <td key={v.key} className="px-1 py-3 text-center">
              <span className={`inline-flex w-9 h-8 rounded-lg items-center justify-center text-[12.5px] font-black tabular-nums
                                ${n ? 'bg-amber-100 text-amber-900' : 'text-slate-300'}`}>{n || '–'}</span>
            </td>
          );
        })}
        <td className="pr-3 py-3 text-right">
          <button type="button" onClick={onToggle} className="inline-flex items-center gap-1 text-[11.5px] font-black text-amber-700 hover:underline">
            {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}By whom
          </button>
        </td>
      </tr>
      {open && (
        <tr className="bg-amber-50/40">
          <td />
          <td colSpan={values.length + 3} className="px-3 pb-3">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 pt-1">
              {r.by.map((b, k) => (
                <div key={k} className="rounded-xl bg-white ring-1 ring-amber-100 px-3 py-2">
                  <p className="text-[12.5px] font-black text-slate-800">{b.name} <span className="font-semibold text-slate-400">{b.employeeCode}{b.department ? ` · ${b.department}` : ''}</span></p>
                  <p className="text-[11.5px] text-amber-800">{b.values.map(k2 => label[k2] ?? k2).join(' · ')}</p>
                </div>
              ))}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl bg-white ring-1 ring-slate-200 border-l-4 border-l-amber-400 px-4 py-3.5">
      <p className="text-[11.5px] font-bold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1.5 text-[28px] font-black text-slate-900 leading-none tabular-nums">{value.toLocaleString('en-IN')}</p>
    </div>
  );
}
