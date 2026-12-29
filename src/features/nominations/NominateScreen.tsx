/* The form: who you are nominating this month, and for which values.

   It was a table - one row per colleague, the eight values as tick columns -
   which is the right shape for entering data about strangers and the wrong
   one for this. The thing being filled in is a short list of colleagues, so
   it is a deck of cards: each one a person, big enough to recognise, with the
   eight values as chips you press. The rules still come from the server and
   are only mirrored here so the button can say what is missing. */
import { useEffect, useMemo, useState } from 'react';
import {
  Award, Check, Loader2, Lock, Search, Sparkles, Trash2, UserPlus, Users,
} from 'lucide-react';

import { findPeople, getDepartments, saveForm } from './api';
import type { Dept, Form, Person, Value } from './api';
import { artFor, Avatar, Confetti, Modal, Ring, ValueIcon } from './ui';

interface Row { uid: number; person: Person; values: string[] }

let nextUid = 1;
const rowsFrom = (f: Form): Row[] =>
  f.nominations.map(n => ({ uid: nextUid++, person: n.person, values: n.values }));

const when = (s: string | null) =>
  (s ? new Date(s).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

export function NominateScreen({ form, onSaved }: { form: Form; onSaved: (f: Form) => void }) {
  const [rows, setRows] = useState<Row[]>(() => rowsFrom(form));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [picking, setPicking] = useState(false);
  const [done, setDone] = useState<Row[] | null>(null);

  const change = (uid: number, values: string[]) => {
    setRows(rs => rs.map(r => (r.uid === uid ? { ...r, values } : r)));
    setDirty(true); setError('');
  };
  const toggle = (row: Row, key: string) => {
    const on = row.values.includes(key);
    if (!on && row.values.length >= form.maxValues) return;
    change(row.uid, on ? row.values.filter(k => k !== key) : [...row.values, key]);
  };
  const add = (p: Person) => {
    setRows(rs => (rs.length >= form.max ? rs : [...rs, { uid: nextUid++, person: p, values: [] }]));
    setDirty(true); setError('');
  };
  const remove = (uid: number) => {
    setRows(rs => rs.filter(r => r.uid !== uid)); setDirty(true); setError('');
  };

  /* What stops a save, in the order somebody would fix it. The window comes
     first: there is no point telling somebody to tick another value when the
     month closed last week. The server refuses either way — this is only so
     the page can say which it is. */
  const shut = form.cycle.exists && !form.cycle.isOpen;
  const blank = rows.filter(r => !r.values.length);
  const problem =
    shut ? (form.cycle.whyShut || 'Nominations are closed for this month.')
    : rows.length < form.min ? `Nominate at least ${form.min} colleagues — ${rows.length} so far.`
    : blank.length ? `Tick at least one value for ${blank[0].person.name}.`
    : '';

  const save = async () => {
    setSaving(true); setError('');
    try {
      const sent = rows;
      const next = await saveForm(sent.map(r => ({ id: r.person.id, values: r.values })));
      onSaved(next);
      setRows(rowsFrom(next));
      setDirty(false);
      setDone(sent);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save your nominations.');
    } finally {
      setSaving(false);
    }
  };

  const taken = rows.map(r => r.person.id);

  return (
    <div className="space-y-5">
      <Confetti run={!!done} />

      {shut && (
        <div className="rounded-2xl bg-slate-50 ring-1 ring-slate-200 px-5 py-4 flex items-start gap-3">
          <Lock className="w-5 h-5 text-slate-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-[14px] font-black text-slate-800">{form.cycle.whyShut}</p>
            <p className="mt-0.5 text-[12.5px] text-slate-500">
              {rows.length
                ? 'Your nominations are saved and still count — they just cannot be changed now.'
                : 'Nothing was sent from you this month.'}
            </p>
          </div>
        </div>
      )}

      <ValueGallery values={form.values} />

      <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-white/90 backdrop-blur ring-1 ring-slate-200 px-5 py-4">
        <Ring done={rows.length} need={form.min} max={form.max} />
        <div className="min-w-0">
          <p className="text-[16px] font-black text-slate-900">Your nominations for {form.monthLabel}</p>
          <p className="text-[12.5px] text-slate-500">
            {form.min} to {form.max} colleagues · up to {form.maxValues} values each · you cannot nominate yourself
          </p>
          {form.cycle.closesOn && !shut && (
            <p className="mt-1 text-[12px] font-bold text-amber-700">
              Last date to nominate: {new Date(`${form.cycle.closesOn}T00:00:00`)
                .toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })}
            </p>
          )}
        </div>
        <span className="ml-auto flex items-center gap-1.5 text-[12.5px] font-black text-slate-500">
          <Users className="w-4 h-4 text-amber-600" />{rows.length} chosen
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4 stagger">
        {rows.map(r => (
          <Card key={r.uid} row={r} values={form.values} maxValues={form.maxValues} locked={shut}
            onToggle={k => toggle(r, k)} onRemove={() => remove(r.uid)} />
        ))}
        {rows.length < form.max && !shut && (
          <button type="button" onClick={() => setPicking(true)}
            className="min-h-[17rem] rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/40
                       hover:bg-amber-50 hover:border-amber-400 transition-colors
                       flex flex-col items-center justify-center gap-2 text-amber-800 group">
            <span className="w-12 h-12 rounded-full bg-white ring-1 ring-amber-300 flex items-center justify-center
                             group-hover:animate-pulse-ring">
              <UserPlus className="w-5 h-5" />
            </span>
            <span className="text-[13.5px] font-black">Add a colleague</span>
            <span className="text-[11.5px] text-amber-700/80">
              {rows.length < form.min ? `At least ${form.min - rows.length} more to go` : `Up to ${form.max - rows.length} more`}
            </span>
          </button>
        )}
      </div>

      {error && <p className="rounded-xl bg-rose-50 ring-1 ring-rose-200 px-4 py-3 text-sm font-semibold text-rose-700">{error}</p>}

      {/* The save bar follows you down the deck - with six cards the button
          was below the fold exactly when somebody had finished filling it in. */}
      <div className="sticky bottom-3 z-20 rounded-2xl bg-white/95 backdrop-blur ring-1 ring-slate-200 shadow-lg
                      px-5 py-3.5 flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[14rem] text-[12.5px]">
          {problem ? <p className="font-semibold text-slate-500">{problem}</p>
            : form.savedAt && !dirty ? <p className="font-semibold text-slate-500">Saved {when(form.savedAt)}. You can change it until the end of {form.monthLabel}.</p>
            : <p className="font-bold text-teal-700">Ready to send.</p>}
        </div>
        <button type="button" onClick={() => void save()} disabled={saving || !!problem || shut || (!dirty && !!form.savedAt)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500
                     px-5 py-2.5 text-[13px] font-black text-white shadow-lg shadow-orange-500/25
                     disabled:opacity-50 disabled:shadow-none">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Award className="w-4 h-4" />}
          {form.savedAt ? 'Save changes' : 'Send my nominations'}
        </button>
      </div>

      <PickerModal open={picking} onClose={() => setPicking(false)} exclude={taken}
        remaining={form.max - rows.length} onPick={add} />

      <Modal open={!!done} onClose={() => setDone(null)} title="Thank you"
        subtitle={`Your nominations for ${form.monthLabel} are in.`}
        footer={
          <button type="button" onClick={() => setDone(null)}
            className="w-full rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-2.5 text-[13px] font-black text-white">
            Done
          </button>
        }>
        <div className="text-center">
          <span className="inline-flex w-16 h-16 rounded-full bg-gradient-to-br from-amber-400 to-orange-500
                           items-center justify-center text-white animate-pop">
            <Sparkles className="w-8 h-8" />
          </span>
          <p className="mt-3 text-[14px] font-black text-slate-900">
            You nominated {done?.length} {done?.length === 1 ? 'colleague' : 'colleagues'}
          </p>
          <p className="mt-1 text-[12.5px] text-slate-500">
            You can change this any time until the end of {form.monthLabel}.
          </p>
        </div>
        <div className="mt-4 space-y-2 stagger">
          {done?.map(r => (
            <div key={r.uid} className="rounded-xl bg-amber-50/60 ring-1 ring-amber-100 px-3 py-2.5 flex items-center gap-3">
              <Avatar name={r.person.name} seed={r.person.employeeCode} size="md" />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-black text-slate-900 truncate">{r.person.name}</p>
                <p className="text-[11.5px] text-amber-800 truncate">
                  {r.values.map(k => form.values.find(v => v.key === k)?.name ?? k).join(' · ')}
                </p>
              </div>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}

/* ── The eight values ──────────────────────────────────────────────────── */

function ValueGallery({ values }: { values: Value[] }) {
  const [open, setOpen] = useState<Value | null>(null);
  return (
    <>
      <div>
        <p className="text-[15px] font-black text-slate-900">The eight values</p>
        <p className="text-[12.5px] text-slate-500">
          Six make up UPLIFT; Commitment and Creativity sit beside them. Open any one to read what it means.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 stagger">
        {values.map(v => (
          <button key={v.key} type="button" onClick={() => setOpen(v)}
            className="group relative overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200 p-4 text-left
                       hover-lift hover:ring-slate-300">
            <span aria-hidden
              className={`absolute -right-6 -top-6 w-24 h-24 rounded-full bg-gradient-to-br ${artFor(v.key).grad}
                          opacity-[0.12] group-hover:opacity-20 transition-opacity`} />
            <div className="relative flex items-start gap-3">
              <ValueIcon v={v} size="lg" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className={`text-[10.5px] font-black uppercase tracking-wider ${artFor(v.key).ink}`}>
                    {v.letter}
                  </span>
                  {!v.in_uplift && (
                    <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-slate-500">
                      beside UPLIFT
                    </span>
                  )}
                </div>
                <p className="text-[15px] font-black text-slate-900 leading-tight">{v.name}</p>
                <p className="mt-1 text-[12px] text-slate-500 leading-snug">{v.meaning}</p>
              </div>
            </div>
          </button>
        ))}
      </div>

      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.name ?? ''}
        art={open ? <ValueIcon v={open} size="lg" /> : undefined}
        subtitle={open ? (open.in_uplift ? `“${open.letter}” in UPLIFT` : 'One of the two values beside UPLIFT') : ''}>
        {open && (
          <div className="space-y-4">
            <div className={`rounded-2xl ring-1 ${artFor(open.key).soft} px-5 py-6 text-center`}>
              <span className="inline-block animate-pop"><ValueIcon v={open} size="xl" /></span>
              <p className="mt-3 text-[17px] font-black text-slate-900 leading-snug max-w-md mx-auto">
                {open.meaning}
              </p>
            </div>
            <p className="text-[13px] text-slate-600 leading-relaxed">
              Tick {open.name} for a colleague when this is the thing you would say about them first. You can
              tick several values for the same person — up to four — so pick the ones that really fit rather
              than all of them.
            </p>
          </div>
        )}
      </Modal>
    </>
  );
}

/* ── One nominated colleague ───────────────────────────────────────────── */

function Card({ row, values, maxValues, locked, onToggle, onRemove }: {
  row: Row; values: Value[]; maxValues: number; locked?: boolean;
  onToggle: (key: string) => void; onRemove: () => void;
}) {
  const full = row.values.length >= maxValues;
  const p = row.person;
  return (
    <div className="rounded-2xl bg-white ring-1 ring-slate-200 overflow-hidden hover-lift">
      <div className="px-4 py-4 bg-gradient-to-r from-amber-50 to-orange-50/50 flex items-center gap-3.5">
        <Avatar name={p.name} seed={p.employeeCode} size="xl" ring />
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-black text-slate-900 truncate">{p.name}</p>
          <p className="text-[11.5px] text-slate-600 truncate">{p.designation || '—'}</p>
          <p className="text-[11px] text-slate-500 truncate">
            {[p.employeeCode, p.department].filter(Boolean).join(' · ')}
          </p>
        </div>
        {!locked && <button type="button" onClick={onRemove} title={`Remove ${p.name}`}
          aria-label={`Remove ${p.name}`}
          className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-rose-50 hover:text-rose-600">
          <Trash2 className="w-4 h-4" />
        </button>}
      </div>
      <div className="px-4 py-3">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-black uppercase tracking-wide text-slate-500">What they live</p>
          <span className={`text-[11.5px] font-black tabular-nums ${full ? 'text-amber-700' : row.values.length ? 'text-slate-600' : 'text-slate-300'}`}>
            {row.values.length}/{maxValues}
          </span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {values.map(v => {
            const on = row.values.includes(v.key);
            const off = !on && full;
            return (
              <button key={v.key} type="button" onClick={() => onToggle(v.key)} disabled={off || locked}
                aria-pressed={on} title={off ? `Up to ${maxValues} values each` : v.meaning}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[12px] font-black transition-all
                            ${on ? `bg-gradient-to-r ${artFor(v.key).grad} text-white shadow-sm scale-[1.03]`
                              : off ? 'bg-slate-50 ring-1 ring-slate-200 text-slate-300 cursor-not-allowed'
                              : `bg-white ring-1 ring-slate-300 text-slate-600 hover:ring-2 hover:${artFor(v.key).soft}`}`}>
                <span className={`w-3.5 h-3.5 flex-shrink-0 ${on ? 'text-white' : artFor(v.key).ink}`}>
                  {on ? <Check className="w-full h-full" strokeWidth={3.5} /> : artFor(v.key).icon}
                </span>
                {v.name}
              </button>
            );
          })}
        </div>
        {!row.values.length && !locked && (
          <p className="mt-2 text-[11.5px] font-semibold text-amber-700">Pick at least one value.</p>
        )}
      </div>
    </div>
  );
}

/* ── The picker ────────────────────────────────────────────────────────── */

/* Search *or* browse. A search box with nothing typed into it is the one
   thing that makes a directory of six hundred people feel empty, and most
   people cannot spell the name of a colleague two plants away - so the
   departments come down the side and a press lists everybody in one. */
function PickerModal({ open, onClose, exclude, remaining, onPick }: {
  open: boolean; onClose: () => void; exclude: number[]; remaining: number; onPick: (p: Person) => void;
}) {
  const [depts, setDepts] = useState<Dept[] | null>(null);
  const [dept, setDept] = useState('');
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Person[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || depts) return;
    getDepartments().then(setDepts).catch(() => setDepts([]));
  }, [open, depts]);

  useEffect(() => {
    if (!open) return;
    const term = q.trim();
    if (!dept && term.length < 2) { setHits([]); setBusy(false); setError(''); return; }
    setBusy(true);
    let live = true;
    const t = window.setTimeout(() => {
      findPeople(term, dept || undefined)
        .then(d => { if (live) { setHits(d); setError(''); } })
        .catch(e => { if (live) { setHits([]); setError(e instanceof Error ? e.message : 'Could not search.'); } })
        .finally(() => { if (live) setBusy(false); });
    }, 250);
    return () => { live = false; window.clearTimeout(t); };
  }, [q, dept, open]);

  const shown = useMemo(() => hits.filter(h => !exclude.includes(h.id)), [hits, exclude]);
  const idle = !dept && q.trim().length < 2;

  return (
    <Modal open={open} onClose={onClose} wide title="Choose a colleague"
      subtitle={`Search by name, code or designation, or open a department. ${remaining} more can be added.`}>
      <label className="flex items-center gap-2 rounded-xl ring-1 ring-slate-300 focus-within:ring-amber-400 px-3 py-2.5 bg-white">
        {busy ? <Loader2 className="w-4 h-4 text-amber-500 animate-spin" /> : <Search className="w-4 h-4 text-slate-400" />}
        <input value={q} onChange={e => setQ(e.target.value)} autoFocus
          placeholder={dept ? `Search within ${dept}…` : 'Name, employee code or designation…'}
          className="flex-1 min-w-0 text-[13px] outline-none bg-transparent" />
      </label>

      <div className="mt-3 grid grid-cols-1 md:grid-cols-[13rem_1fr] gap-4">
        <div className="md:max-h-[22rem] md:overflow-y-auto md:pr-1">
          <p className="text-[10.5px] font-black uppercase tracking-wide text-slate-400 px-1">Departments</p>
          <div className="mt-1.5 space-y-1">
            <button type="button" onClick={() => setDept('')}
              className={`w-full text-left rounded-lg px-2.5 py-1.5 text-[12px] font-bold transition-colors
                          ${!dept ? 'bg-amber-100 text-amber-900' : 'text-slate-600 hover:bg-slate-50'}`}>
              Search everyone
            </button>
            {(depts ?? []).map(d => (
              <button key={d.name} type="button" onClick={() => setDept(d.name)}
                className={`w-full text-left rounded-lg px-2.5 py-1.5 text-[12px] font-bold flex items-center gap-2 transition-colors
                            ${dept === d.name ? 'bg-amber-100 text-amber-900' : 'text-slate-600 hover:bg-slate-50'}`}>
                <span className="flex-1 min-w-0 truncate">{d.name}</span>
                <span className="text-[10.5px] font-black text-slate-400 tabular-nums">{d.count}</span>
              </button>
            ))}
            {depts === null && <p className="px-2.5 py-1.5 text-[12px] text-slate-400">Loading…</p>}
          </div>
        </div>

        <div className="md:max-h-[22rem] md:overflow-y-auto">
          {error && <p className="rounded-lg bg-rose-50 ring-1 ring-rose-200 px-3 py-2 text-[12px] font-semibold text-rose-700">{error}</p>}
          {idle ? (
            <div className="py-12 text-center">
              <Users className="w-8 h-8 mx-auto text-slate-300" />
              <p className="mt-2 text-[12.5px] font-semibold text-slate-500">
                Type two letters, or pick a department to see everyone in it.
              </p>
            </div>
          ) : !busy && !shown.length ? (
            <p className="py-12 text-center text-[12.5px] text-slate-500">
              {hits.length ? 'Everybody here is already on your list.' : 'Nobody matches. Try another spelling.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {shown.map(p => (
                <button key={p.id} type="button" disabled={remaining <= 0}
                  onClick={() => { onPick(p); onClose(); }}
                  className="text-left rounded-xl ring-1 ring-slate-200 px-3 py-2.5 flex items-center gap-2.5
                             hover:ring-amber-400 hover:bg-amber-50 transition-colors disabled:opacity-40">
                  <Avatar name={p.name} seed={p.employeeCode} size="md" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12.5px] font-black text-slate-900 truncate">{p.name}</span>
                    <span className="block text-[11px] text-slate-500 truncate">
                      {[p.employeeCode, p.designation || p.department].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
