/* The form: who you are nominating this round, and for which values.

   It was a table - one row per colleague, the eight values as tick columns -
   which is the right shape for entering data about strangers and the wrong
   one for this. The thing being filled in is a short list of colleagues, so
   it is a deck of cards: each one a person, big enough to recognise, with the
   eight values as chips you press. The rules still come from the server and
   are only mirrored here so the button can say what is missing. */
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, Award, Check, CheckCircle2, Loader2, Lock, Search, Sparkles, Target,
  TriangleAlert, Trash2, UserPlus, Users, X,
} from 'lucide-react';

import { forPeriod, getEveryone, saveForm } from './api';
import type { Form, Person, ResolutionState, Value } from './api';
import { artFor, Avatar, Confetti, Modal, Ring, ValueFlash, ValueIcon, ValueScene } from './ui';

interface Row { uid: number; person: Person; values: string[]; reason: string }

let nextUid = 1;
const rowsFrom = (f: Form): Row[] =>
  f.nominations.map(n => ({ uid: nextUid++, person: n.person, values: n.values, reason: n.reason }));

const when = (s: string | null) =>
  (s ? new Date(s).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

export function NominateScreen({ form, onSaved, onStepTwo, reveal = null }: {
  form: Form; onSaved: (f: Form) => void;
  /** Just entered with the Enter button: every block flashes in, one by one. */
  reveal?: number | null;
  /** Hand off to step 2 — a separate activity, not a field on this form. */
  onStepTwo: () => void;
}) {
  const [rows, setRows] = useState<Row[]>(() => rowsFrom(form));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [picking, setPicking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState<Row[] | null>(null);
  /* The value whose scene is playing, and a counter that restarts its timer
     when the same one is ticked again. See `ValueFlash` in ui.tsx. */
  const [flash, setFlash] = useState<Value | null>(null);
  const [flashN, setFlashN] = useState(0);

  const change = (uid: number, values: string[]) => {
    setRows(rs => rs.map(r => (r.uid === uid ? { ...r, values } : r)));
    setError('');
  };
  const say = (uid: number, reason: string) => {
    setRows(rs => rs.map(r => (r.uid === uid ? { ...r, reason } : r)));
  };
  const toggle = (row: Row, key: string) => {
    const on = row.values.includes(key);
    if (!on && row.values.length >= form.maxValues) return;
    change(row.uid, on ? row.values.filter(k => k !== key) : [...row.values, key]);
    /* The scene plays on PICKING a value, never on un-picking one and never on
       a pick the card refused (both return above). Un-ticking is a correction
       and has nothing to say; reading the meaning out at somebody taking a
       value BACK would be the tool arguing with them. The nonce restarts the
       clock when the same value is ticked again on another card. */
    if (!on) {
      const picked = form.values.find(v => v.key === key) ?? null;
      if (picked) { setFlash(picked); setFlashN(n => n + 1); }
    }
  };
  const add = (p: Person) => {
    setRows(rs => (rs.length >= form.max ? rs : [...rs, { uid: nextUid++, person: p, values: [], reason: '' }]));
    setError('');
  };
  const remove = (uid: number) => {
    setRows(rs => rs.filter(r => r.uid !== uid)); setError('');
  };

  /* What stops a save, in the order somebody would fix it. The window comes
     first: there is no point telling somebody to tick another value when the
     round closed last week. The server refuses either way — this is only so
     the page can say which it is. */
  const shut = form.cycle.exists && !form.cycle.isOpen;
  const sent = form.locked;
  const readOnly = sent || shut;
  const blank = rows.filter(r => !r.values.length);
  const problem =
    sent ? 'Your nominations are in. Thank you.'
    : shut ? (form.cycle.whyShut || 'Nominations are closed just now.')
    : rows.length < form.min ? `Nominate at least ${form.min} colleagues — ${rows.length} so far.`
    : blank.length ? `Tick at least one value for ${blank[0].person.name}.`
    : '';

  const save = async () => {
    setSaving(true); setError('');
    setConfirming(false);
    try {
      const chosen = rows;
      const next = await saveForm(
        chosen.map(r => ({ id: r.person.id, values: r.values, reason: r.reason.trim() })));
      onSaved(next);
      setRows(rowsFrom(next));
      setDone(chosen);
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

      {sent ? (
        <div className="rounded-2xl bg-teal-50 ring-1 ring-teal-200 px-5 py-4 flex items-start gap-3 animate-pop">
          <CheckCircle2 className="w-6 h-6 text-teal-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-[15px] font-black text-teal-900">
              Your nominations{forPeriod(form.monthLabel)} are in. Thank you.
            </p>
            <p className="mt-0.5 text-[12.5px] text-teal-800/90">
              Nominations are sent once, so these cannot be changed now. The results are published
              once they are announced.
            </p>
          </div>
        </div>
      ) : shut ? (
        <div className="rounded-2xl bg-slate-50 ring-1 ring-slate-200 px-5 py-4 flex items-start gap-3">
          <Lock className="w-5 h-5 text-slate-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-[14px] font-black text-slate-800">{form.cycle.whyShut}</p>
            <p className="mt-0.5 text-[12.5px] text-slate-500">Nothing was sent from you.</p>
          </div>
        </div>
      ) : null}

      <Flash on={reveal} at={0}>
      <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-white/90 backdrop-blur ring-1 ring-slate-200 px-5 py-4">
        <Ring done={rows.length} need={form.min} max={form.max} />
        <div className="min-w-0">
          <p className="text-[16px] font-black text-slate-900">Your nominations{forPeriod(form.monthLabel)}</p>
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
      </Flash>

      {/* The "Your nominations" bar first, then the values, then the colleague cards. */}
      <ValueGallery values={form.values} reveal={reveal} />

      <div className={`grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4 ${reveal !== null ? '' : 'stagger'}`}>
        {rows.map((r, i) => (
          <Flash key={r.uid} on={reveal} at={2 + form.values.length + i}>
          <Card row={r} values={form.values} maxValues={form.maxValues} locked={readOnly}
            maxReason={form.maxReason}
            onToggle={k => toggle(r, k)} onRemove={() => remove(r.uid)}
            onReason={t => say(r.uid, t)} />
          </Flash>
        ))}
        {rows.length < form.max && !readOnly && (
          <Flash on={reveal} at={2 + form.values.length + rows.length}>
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
          </Flash>
        )}
      </div>

      {/* ── Step 2, as a door and not a field ───────────────────────────
          The resolution used to be a box at the foot of this form, which
          read as the last question on somebody else's page and hid the fact
          that it is a separate activity with a separate winner. It is its
          own screen now; this is the hand-off, and it appears only once the
          nominations are actually in — the server refuses step 2 before
          that, so offering it earlier would be offering a refusal. */}
      {sent && (
        <StepTwoDoor state={form.resolution} onGo={onStepTwo} monthLabel={form.monthLabel} />
      )}

      {error && <p className="rounded-xl bg-rose-50 ring-1 ring-rose-200 px-4 py-3 text-sm font-semibold text-rose-700">{error}</p>}

      {/* The save bar follows you down the deck - with a deck this long the
          button was below the fold exactly when somebody had finished. */}
      <div className="sticky bottom-3 z-20 rounded-2xl bg-white/95 backdrop-blur ring-1 ring-slate-200 shadow-lg
                      px-5 py-3.5 flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[14rem] text-[12.5px]">
          {sent ? <p className="font-bold text-teal-700">Sent {when(form.savedAt)}.</p>
            : problem ? <p className="font-semibold text-slate-500">{problem}</p>
            : <p className="font-bold text-teal-700">Ready to send — this cannot be undone.</p>}
        </div>
        {!readOnly && (
          <button type="button" onClick={() => setConfirming(true)} disabled={saving || !!problem}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500
                       px-5 py-2.5 text-[13px] font-black text-white shadow-lg shadow-orange-500/25
                       disabled:opacity-50 disabled:shadow-none">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Award className="w-4 h-4" />}
            Send my nominations
          </button>
        )}
      </div>

      <Modal open={confirming} onClose={() => setConfirming(false)}
        title="Send these nominations?"
        art={<span className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white
                              flex items-center justify-center shadow-lg"><Award className="w-6 h-6" /></span>}
        subtitle={`${rows.length} colleagues${forPeriod(form.monthLabel)}.`}
        footer={
          <div className="flex flex-wrap gap-2 justify-end">
            <button type="button" onClick={() => setConfirming(false)}
              className="rounded-xl bg-white ring-1 ring-slate-300 px-4 py-2 text-[13px] font-black text-slate-700">
              Keep editing
            </button>
            <button type="button" onClick={() => void save()} disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500
                         px-5 py-2 text-[13px] font-black text-white disabled:opacity-50">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              Yes, send them
            </button>
          </div>
        }>
        <div className="rounded-xl bg-amber-50 ring-1 ring-amber-200 px-4 py-3 flex items-start gap-3">
          <TriangleAlert className="w-5 h-5 text-amber-700 flex-shrink-0 mt-0.5" />
          <p className="text-[13px] text-amber-900 leading-relaxed">
            <span className="font-black">You can only send once.</span> Check the names, the
            values and what you wrote below — none of it can be changed afterwards.
          </p>
        </div>
        <div className="mt-4 space-y-2">
          {rows.map(r => (
            <div key={r.uid} className="rounded-xl ring-1 ring-slate-200 px-3.5 py-3">
              <div className="flex items-center gap-3">
                <Avatar name={r.person.name} seed={r.person.employeeCode} size="md" ring />
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] font-black text-slate-900 truncate">{r.person.name}</p>
                  <p className="text-[11.5px] text-slate-500 truncate">
                    {[r.person.employeeCode, r.person.department].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1 justify-end max-w-[55%]">
                  {r.values.map(k => {
                    const v = form.values.find(x => x.key === k);
                    return v ? (
                      <span key={k} className={`rounded-lg px-2 py-1 text-[11px] font-black text-white
                                                bg-gradient-to-r ${artFor(k).grad}`}>{v.name}</span>
                    ) : null;
                  })}
                </div>
              </div>
              {r.reason.trim() && (
                <p className="mt-2 pl-[3.25rem] text-[12px] text-slate-600 leading-relaxed italic">
                  “{r.reason.trim()}”
                </p>
              )}
            </div>
          ))}
        </div>
        {/* No resolution here: step 2 has its own confirmation, because it
            is its own send. */}
      </Modal>

      <PickerModal open={picking} onClose={() => setPicking(false)} exclude={taken}
        remaining={form.max - rows.length} onPick={add} />

      <Modal open={!!done} onClose={() => setDone(null)} title="Thank you"
        subtitle={`Your nominations${forPeriod(form.monthLabel)} are in.`}
        footer={
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => { setDone(null); onStepTwo(); }}
              className="flex-1 min-w-[10rem] inline-flex items-center justify-center gap-1.5 rounded-xl
                         bg-gradient-to-r from-teal-500 to-emerald-500 px-4 py-2.5 text-[13px] font-black text-white
                         shadow-lg shadow-emerald-500/25">
              <Target className="w-4 h-4" />Go to step two
            </button>
            <button type="button" onClick={() => setDone(null)}
              className="rounded-xl bg-white ring-1 ring-slate-300 px-4 py-2.5 text-[13px] font-black text-slate-700">
              Not now
            </button>
          </div>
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
            That is your one send{forPeriod(form.monthLabel)}. The results are published once
            they are announced.
          </p>
          {/* Step 2 opens the moment step 1 locks, so the thank-you is where
              somebody is told it exists -- otherwise the only sign is a rung
              in the hero they have already scrolled past. */}
          <p className="mt-3 rounded-xl bg-teal-50 ring-1 ring-teal-200 px-4 py-3 text-[12.5px] text-teal-900 leading-relaxed">
            <span className="font-black">Step two is open now.</span> Would you like to take a
            resolution of your own for the year? It is a separate award, decided at the March town
            hall, and it is your choice.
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

      {/* The value's scene, on ticking it on a card. Portalled and
          non-blocking, so the next chip stays pressable. */}
      <ValueFlash v={flash} nonce={flashN} onDone={() => setFlash(null)} />
    </div>
  );
}

/* ── The door to step 2 ────────────────────────────────────────────────── *
 * Shown once the nominations are sent, and it reads as a doorway rather
 * than a form: the resolution is a separate activity with its own winner,
 * and the whole reason it was moved off this page is that a box at the foot
 * of a long form reads as the last field of somebody else's question.
 *
 * It says which of the three things has happened — not asked yet, said no,
 * or sent — because "you have a second step" is only useful once, and after
 * that what somebody wants is to see what they did.
 */
function StepTwoDoor({ state, onGo, monthLabel }: {
  state: ResolutionState; onGo: () => void; monthLabel: string;
}) {
  const sent = state.locked;
  const declined = state.answered && !state.joined;
  return (
    <button type="button" onClick={onGo}
      className="group relative w-full overflow-hidden rounded-2xl text-left ring-1 ring-teal-200
                 bg-gradient-to-br from-teal-50 via-emerald-50/70 to-cyan-50 px-5 py-4
                 hover:ring-teal-400 hover:shadow-lg hover:shadow-emerald-500/10 transition-all animate-rise">
      <span aria-hidden className="absolute -right-10 -top-14 w-44 h-44 rounded-full bg-teal-200/40 blur-2xl animate-aurora" />
      <span className="relative flex items-center gap-4">
        <span className={`w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 text-white shadow-md
                          ${sent ? 'bg-gradient-to-br from-teal-500 to-emerald-600 shadow-emerald-500/25'
                            : 'bg-gradient-to-br from-teal-400 to-emerald-500 shadow-emerald-500/30 animate-glow'}`}>
          {sent ? <Check className="w-6 h-6" /> : <Target className="w-6 h-6" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-black uppercase tracking-[0.16em] text-teal-700/80">Step two</span>
          <span className="block text-[15px] font-black text-teal-900 leading-tight">
            {sent ? `Your resolution${forPeriod(monthLabel)} is in`
              : declined ? 'You are not taking a resolution this year'
                : 'Take a resolution of your own'}
          </span>
          <span className="block mt-0.5 text-[12.5px] text-teal-800/80 leading-relaxed">
            {sent ? `“${state.text}”`
              : declined ? 'Recorded — and you can still change your mind while the round is open.'
                : 'A separate award, decided at the March town hall. Entirely your choice.'}
          </span>
        </span>
        <ArrowRight className="w-5 h-5 text-teal-600 flex-shrink-0 group-hover:translate-x-1 transition-transform" />
      </span>
    </button>
  );
}

/* ── The Enter flash ───────────────────────────────────────────────────── */

const FLASH_STEP = 0.14;   // seconds between one block and the next

/* One block of the screen popping in at its turn, with a bright yellow flash
   that fades off it. Only the shared keyframes (pop, fade) are used, so
   reduced motion in index.css still switches it all off. Off: just the child. */
function Flash({ on, at, flat, children }: { on: number | null; at: number; flat?: boolean; children: React.ReactNode }) {
  // Decided once, when the block appears: only what is there as Enter is
  // pressed flashes. A card added later just appears, and nothing replays.
  const [play] = useState(() => on !== null && Date.now() - on < 3000);
  if (on === null) return <>{children}</>;
  const delay = { animationDelay: `${at * FLASH_STEP}s` };
  return (
    <div className={`relative h-full [&>:first-child]:h-full [&>:first-child]:w-full ${play ? 'animate-pop' : ''}`} style={play ? delay : undefined}>
      {children}
      {play && !flat && (
        <span aria-hidden style={delay}
          className="pointer-events-none absolute inset-0 rounded-2xl bg-gradient-to-br from-yellow-200 via-amber-200 to-orange-300
                     shadow-[0_0_40px_8px_rgba(251,191,36,0.55)] animate-[fade_0.75s_ease-out_reverse_both]" />
      )}
    </div>
  );
}

/* ── The eight values ──────────────────────────────────────────────────── */

function ValueGallery({ values, reveal = null }: { values: Value[]; reveal?: number | null }) {
  const [open, setOpen] = useState<Value | null>(null);
  return (
    <>
      <Flash on={reveal} at={1} flat>
      <div>
        <p className="text-[15px] font-black text-slate-900">The eight values</p>
        <p className="text-[12.5px] text-slate-500">
          Six make up UPLIFT; Commitment and Creativity sit beside them. Open any one to read what it means.
        </p>
      </div>
      </Flash>
      <div className={`grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 ${reveal !== null ? '' : 'stagger'}`}>
        {values.map((v, i) => (
          <Flash key={v.key} on={reveal} at={2 + i}>
          <button type="button" onClick={() => setOpen(v)}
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
          </Flash>
        ))}
      </div>

      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.name ?? ''}
        art={open ? <ValueIcon v={open} size="lg" /> : undefined}
        subtitle={open ? (open.in_uplift ? `“${open.letter}” in UPLIFT` : 'One of the two values beside UPLIFT') : ''}>
        {open && (
          <ValueScene v={open} />
        )}
      </Modal>
    </>
  );
}

/* ── One nominated colleague ───────────────────────────────────────────── */

function Card({ row, values, maxValues, locked, maxReason, onToggle, onRemove, onReason }: {
  row: Row; values: Value[]; maxValues: number; locked?: boolean; maxReason: number;
  onToggle: (key: string) => void; onRemove: () => void; onReason: (t: string) => void;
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

        {/* "Add one line on what they did." Optional — a nomination with no
            reason is still a nomination — but it is the thing worth reading
            out at the review, so it is asked for on every card. Read-only
            cards show it only if there is one, rather than an empty box. */}
        {(!locked || row.reason) && (
          <div className="mt-3 pt-3 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <label htmlFor={`why-${row.uid}`}
                className="text-[11px] font-black uppercase tracking-wide text-slate-500">
                What they did <span className="font-bold normal-case tracking-normal text-slate-400">(optional)</span>
              </label>
              {!locked && row.reason.length > maxReason - 60 && (
                <span className="text-[11px] font-black tabular-nums text-slate-400">
                  {row.reason.length}/{maxReason}
                </span>
              )}
            </div>
            {locked ? (
              <p className="mt-1.5 text-[12.5px] text-slate-700 leading-relaxed italic">“{row.reason}”</p>
            ) : (
              <textarea id={`why-${row.uid}`} value={row.reason} rows={2} maxLength={maxReason}
                onChange={e => onReason(e.target.value)}
                placeholder={`One line — what did ${p.name.split(' ')[0]} actually do?`}
                className="mt-1.5 w-full resize-none rounded-xl ring-1 ring-slate-300 focus:ring-2 focus:ring-amber-400
                           px-3 py-2 text-[12.5px] leading-relaxed outline-none placeholder:text-slate-400" />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ── The picker ────────────────────────────────────────────────────────── */

/* **Names, not departments.** It browsed one department at a time and that
   was the wrong handle: people think of a colleague by their name, and the
   HRMS department column is blank on enough records that browsing it simply
   hid people. It is now the whole directory in alphabetical order with an
   A-Z rail, fetched once and filtered in the browser so typing is instant.

   The department is still printed under each name as a disambiguator - two
   people do answer to the same name here - but nothing is organised by it. */
function PickerModal({ open, onClose, exclude, remaining, onPick }: {
  open: boolean; onClose: () => void; exclude: number[]; remaining: number; onPick: (p: Person) => void;
}) {
  const [all, setAll] = useState<Person[] | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [letter, setLetter] = useState('');

  useEffect(() => {
    if (!open || all) return;
    getEveryone()
      .then(d => { setAll(d); setError(''); })
      .catch(e => { setAll([]); setError(e instanceof Error ? e.message : 'Could not load the directory.'); });
  }, [open, all]);

  /* Which initials actually exist, so the rail never offers a letter that
     answers nothing — the same rule the filter rails elsewhere here keep. */
  const letters = useMemo(() => {
    const set = new Set((all ?? []).map(p => (p.name || '?').trim()[0]?.toUpperCase()).filter(Boolean));
    return 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').filter(c => set.has(c));
  }, [all]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (all ?? []).filter(p => {
      if (exclude.includes(p.id)) return false;
      if (letter && (p.name || '?').trim()[0]?.toUpperCase() !== letter) return false;
      if (!term) return true;
      return `${p.name} ${p.employeeCode} ${p.designation}`.toLowerCase().includes(term);
    });
  }, [all, exclude, letter, q]);

  /* Grouped under their initial, so a long list reads as a directory rather
     than as six hundred identical rows. */
  const groups = useMemo(() => {
    const out: { letter: string; people: Person[] }[] = [];
    for (const p of shown) {
      const c = (p.name || '?').trim()[0]?.toUpperCase() || '?';
      if (out.length && out[out.length - 1].letter === c) out[out.length - 1].people.push(p);
      else out.push({ letter: c, people: [p] });
    }
    return out;
  }, [shown]);

  return (
    <Modal open={open} onClose={onClose} wide title="Choose a colleague"
      subtitle={`Type a name, or jump to a letter. ${remaining} more can be added.`}>
      <div className="sticky -top-5 z-10 -mx-6 -mt-5 px-6 pt-5 pb-3 bg-white/95 backdrop-blur border-b border-slate-100">
        <label className="flex items-center gap-2 rounded-xl ring-1 ring-slate-300 focus-within:ring-2 focus-within:ring-amber-400 px-3.5 py-3 bg-white">
          <Search className="w-4.5 h-4.5 text-slate-400 flex-shrink-0" />
          <input value={q} onChange={e => { setQ(e.target.value); setLetter(''); }} autoFocus
            id="nom-person-search" placeholder="Start typing a name…"
            className="flex-1 min-w-0 text-[14px] outline-none bg-transparent" />
          {!all && <Loader2 className="w-4 h-4 text-amber-500 animate-spin" />}
          {q && (
            <button type="button" onClick={() => setQ('')} title="Clear"
              className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
          )}
        </label>

        <div className="mt-2.5 flex flex-wrap items-center gap-1">
          <button type="button" onClick={() => { setLetter(''); setQ(''); }}
            className={`rounded-md px-2 py-1 text-[11.5px] font-black transition-colors
                        ${!letter && !q ? 'bg-amber-500 text-white' : 'text-slate-500 hover:bg-slate-100'}`}>
            All
          </button>
          {letters.map(c => (
            <button key={c} type="button" onClick={() => { setLetter(letter === c ? '' : c); setQ(''); }}
              className={`w-7 h-7 rounded-md text-[12px] font-black transition-colors
                          ${letter === c ? 'bg-amber-500 text-white' : 'text-slate-600 hover:bg-amber-50'}`}>
              {c}
            </button>
          ))}
          <span className="ml-auto text-[11.5px] font-bold text-slate-400 tabular-nums">
            {shown.length} {shown.length === 1 ? 'colleague' : 'colleagues'}
          </span>
        </div>
      </div>

      {error && <p className="mt-3 rounded-lg bg-rose-50 ring-1 ring-rose-200 px-3 py-2 text-[12px] font-semibold text-rose-700">{error}</p>}

      {all && !shown.length ? (
        <p className="py-14 text-center text-[13px] text-slate-500">
          {all.length ? 'Nobody matches that. Try another spelling.' : 'The directory is empty.'}
        </p>
      ) : (
        <div className="mt-4 space-y-5">
          {groups.map(g => (
            <div key={g.letter}>
              <p className="text-[11px] font-black uppercase tracking-widest text-slate-400 px-1">{g.letter}</p>
              <div className="mt-1.5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                {g.people.map(p => (
                  <button key={p.id} type="button" disabled={remaining <= 0}
                    onClick={() => { onPick(p); onClose(); }}
                    className="text-left rounded-xl ring-1 ring-slate-200 px-3 py-2.5 flex items-center gap-2.5
                               hover:ring-2 hover:ring-amber-400 hover:bg-amber-50 transition-all disabled:opacity-40">
                    <Avatar name={p.name} seed={p.employeeCode} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13.5px] font-black text-slate-900 truncate">{p.name}</span>
                      <span className="block text-[11px] text-slate-500 truncate">
                        {p.designation || p.department || p.employeeCode}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
