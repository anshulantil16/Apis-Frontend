/* Step 2 — the resolution.
 *
 * A **separate activity** from the nominations, and the screen has to say so
 * before anything else. It ran as a box at the foot of the nomination form
 * once, and that was wrong twice over: it read as a field on somebody else's
 * form, and it hid the fact that this step has its own winner, decided a
 * completely different way. Step 1 is counted — most nominations for a
 * value, most in an office. Step 2 is named by people at the March town
 * hall, because nothing in the data can rank one colleague's personal
 * promise above another's.
 *
 * Three states, in the order somebody meets them:
 *
 *   waiting  — the nominations are not in yet. **The server refuses this
 *              step until they are**, so the screen explains rather than
 *              offering a box that would be rejected.
 *   asking   — the yes/no question. Saying no is recorded, so the page
 *              stops asking; it is not a one-way door and the screen says
 *              you can come back.
 *   written  — sent, read-only. Sending is once, like the nominations.
 *
 * Motion is the shared vocabulary from `index.css` only (`animate-pop`,
 * `animate-rise`, `animate-glow`, `animate-aurora`, `animate-sparkle`,
 * `animate-grow-x`, `Confetti`), where `prefers-reduced-motion` switches
 * every one of them off. Nothing here defines a keyframe.
 */
import { useState } from 'react';
import {
  Check, Loader2, Lock, PartyPopper, Send, Sparkles, Target, TriangleAlert, Undo2,
} from 'lucide-react';

import { forPeriod, saveResolution } from './api';
import type { Form, ResolutionState } from './api';
import { Confetti, Modal } from './ui';

export function ResolutionScreen({ form, onSaved, onBack }: {
  form: Form;
  onSaved: (r: ResolutionState) => void;
  /** Back to step 1 — every full screen here owes one. */
  onBack: () => void;
}) {
  const r = form.resolution;
  const [text, setText] = useState(r.text);
  const [busy, setBusy] = useState<'yes' | 'no' | null>(null);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  /* 'asking' until they answer; once they have said yes we show the box even
     before it is sent, so a change of mind does not lose what they typed. */
  const [writing, setWriting] = useState(r.answered && r.joined && !r.locked);
  const [cheer, setCheer] = useState(false);

  const shut = form.cycle.exists && !form.cycle.isOpen;
  const left = r.max - text.trim().length;

  const answer = async (join: boolean, confirmed = false) => {
    if (join && !confirmed) { setConfirming(true); return; }
    setBusy(join ? 'yes' : 'no'); setError(''); setConfirming(false);
    try {
      const next = await saveResolution(join, text.trim());
      onSaved(next);
      if (join) { setCheer(true); setTimeout(() => setCheer(false), 1800); }
      else setWriting(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save your resolution.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <Confetti run={cheer} />

      <button type="button" onClick={onBack}
        className="inline-flex items-center gap-1.5 text-[12.5px] font-black text-amber-800 hover:text-amber-900">
        <Undo2 className="w-3.5 h-3.5" />Back to my nominations
      </button>

      {/* What this step is, and that it is not the other one. */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-teal-50 via-emerald-50/70 to-cyan-50
                      ring-1 ring-teal-200 px-6 py-6 animate-rise">
        <span aria-hidden className="absolute -right-12 -top-16 w-56 h-56 rounded-full bg-teal-200/50 blur-2xl animate-aurora" />
        <span aria-hidden className="absolute -left-14 -bottom-20 w-52 h-52 rounded-full bg-emerald-200/50 blur-2xl animate-aurora-slow" />
        {[['14%', '20%', '0s'], ['82%', '30%', '-1.3s'], ['52%', '78%', '-2.4s']].map(([l, t, d]) => (
          <Sparkles key={l} aria-hidden className="absolute w-3.5 h-3.5 text-teal-400/70 animate-sparkle"
            style={{ left: l, top: t, animationDelay: d }} />
        ))}
        <div className="relative flex flex-wrap items-center gap-x-5 gap-y-3">
          <span className="w-14 h-14 rounded-2xl bg-gradient-to-br from-teal-400 to-emerald-500 text-white
                           shadow-xl shadow-emerald-500/30 flex items-center justify-center flex-shrink-0 animate-glow">
            <Target className="w-7 h-7" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-black uppercase tracking-[0.18em] text-teal-700/80">Step two · your own promise</p>
            <h2 className="text-[22px] sm:text-[25px] font-black leading-tight
                           bg-gradient-to-r from-teal-600 via-emerald-500 to-teal-600 bg-[length:200%_auto]
                           bg-clip-text text-transparent animate-gradient">
              One resolution for the year ahead
            </h2>
            <p className="mt-0.5 text-[13px] font-semibold text-teal-900/80 max-w-prose">
              The nominations were about your colleagues. This one is about you — personal or
              professional, whichever you mean it.
            </p>
          </div>
        </div>
        <p className="relative mt-4 rounded-2xl bg-white/70 ring-1 ring-teal-200 px-4 py-3 text-[12.5px] text-teal-900/90 leading-relaxed">
          <span className="font-black">This is a separate award.</span> The value winners and the
          Sales, Head Office and Plant Stars are counted from the nominations. The resolution gift
          is decided by people at the March town hall — so taking one is its own thing, and it is
          your choice.
        </p>
      </div>

      {error && <p className="rounded-xl bg-rose-50 ring-1 ring-rose-200 px-4 py-3 text-sm font-semibold text-rose-700">{error}</p>}

      {/* ── waiting ─────────────────────────────────────────────────────── */}
      {!r.eligible ? (
        <div className="rounded-2xl bg-slate-50 ring-1 ring-slate-200 px-5 py-4 flex items-start gap-3 animate-rise">
          <Lock className="w-5 h-5 text-slate-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-[14px] font-black text-slate-800">Send your nominations first.</p>
            <p className="mt-0.5 text-[12.5px] text-slate-500 leading-relaxed">
              The resolution is the second step. Once your nominations are in, this opens on its own —
              nothing is lost in the meantime.
            </p>
            <button type="button" onClick={onBack}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500
                         px-4 py-2 text-[12.5px] font-black text-white shadow-md shadow-orange-500/25">
              Go to step one
            </button>
          </div>
        </div>
      ) : r.locked ? (
        /* ── written and sent ──────────────────────────────────────────── */
        <div className="rounded-2xl bg-gradient-to-br from-teal-50 to-emerald-50/60 ring-1 ring-teal-200 px-5 py-5 animate-pop">
          <div className="flex items-start gap-3">
            <PartyPopper className="w-6 h-6 text-teal-600 flex-shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-[15px] font-black text-teal-900">
                Your resolution{forPeriod(form.monthLabel)} is in.
              </p>
              <p className="mt-0.5 text-[12.5px] text-teal-800/90 leading-relaxed">
                Sent once, like the nominations, so it cannot be changed now. Nothing here tracks
                whether you keep it — the gift is decided at the town hall, by people.
              </p>
            </div>
          </div>
          <p className="mt-4 rounded-2xl bg-white ring-1 ring-teal-200 px-4 py-3.5
                        text-[14px] font-semibold text-teal-900 leading-relaxed italic">
            “{r.text}”
          </p>
        </div>
      ) : shut ? (
        <div className="rounded-2xl bg-slate-50 ring-1 ring-slate-200 px-5 py-4 flex items-start gap-3">
          <Lock className="w-5 h-5 text-slate-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-[14px] font-black text-slate-800">{form.cycle.whyShut}</p>
            <p className="mt-0.5 text-[12.5px] text-slate-500">Your nominations still count.</p>
          </div>
        </div>
      ) : writing ? (
        /* ── writing it ────────────────────────────────────────────────── */
        <div className="rounded-2xl bg-white ring-1 ring-teal-200 px-5 py-5 animate-rise">
          <label htmlFor="the-resolution" className="text-[14px] font-black text-teal-900">
            What is your resolution for the year?
          </label>
          <p className="mt-0.5 text-[12.5px] text-slate-500 leading-relaxed">
            One line is plenty. Write it the way you would say it out loud.
          </p>
          <textarea id="the-resolution" value={text} rows={3} maxLength={r.max} autoFocus
            onChange={e => { setText(e.target.value); setError(''); }}
            placeholder="e.g. Close every customer complaint the same week it arrives."
            className={`mt-3 w-full resize-none rounded-2xl bg-white px-4 py-3 text-[14px] leading-relaxed
                        outline-none ring-1 focus:ring-2 placeholder:text-slate-400 transition-shadow
                        ${text.trim() ? 'ring-teal-300 focus:ring-teal-500' : 'ring-rose-300 focus:ring-rose-400'}`} />
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <span aria-hidden className="h-[3px] flex-1 min-w-[6rem] rounded-full bg-teal-100 overflow-hidden">
              <span className="block h-full rounded-full bg-gradient-to-r from-teal-400 to-emerald-500 transition-all duration-500"
                style={{ width: `${Math.min(100, (text.trim().length / 60) * 100)}%` }} />
            </span>
            <span className={`text-[11px] font-black tabular-nums ${left < 60 ? 'text-rose-600' : 'text-slate-400'}`}>
              {left} left
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => void answer(true)}
              disabled={!!busy || !text.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500
                         px-5 py-2.5 text-[13px] font-black text-white shadow-lg shadow-emerald-500/25
                         disabled:opacity-50 disabled:shadow-none">
              {busy === 'yes' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Send my resolution
            </button>
            <button type="button" onClick={() => setWriting(false)} disabled={!!busy}
              className="text-[12.5px] font-black text-slate-500 hover:text-slate-700">
              Not this year
            </button>
            {!text.trim() && (
              <span className="text-[12px] font-semibold text-slate-400">Write it first — it is sent once.</span>
            )}
          </div>
        </div>
      ) : (
        /* ── the yes/no question ───────────────────────────────────────── */
        <div className="rounded-2xl bg-white ring-1 ring-slate-200 px-5 py-5 animate-rise">
          <p className="text-[15px] font-black text-slate-900">
            Would you like to take a resolution this year?
          </p>
          <p className="mt-1 text-[13px] text-slate-600 leading-relaxed max-w-prose">
            Everyone who takes one writes a single promise for the year ahead. At the March town
            hall, one of them is chosen for a surprise gift. It is entirely your choice, and your
            nominations count either way.
          </p>

          {r.answered && !r.joined && (
            <p className="mt-3 rounded-xl bg-slate-50 ring-1 ring-slate-200 px-4 py-2.5 text-[12.5px] text-slate-600">
              You said no earlier. That is recorded — and you can still change your mind while the
              round is open.
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" onClick={() => setWriting(true)} disabled={!!busy}
              className="group inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500
                         px-5 py-2.5 text-[13px] font-black text-white shadow-lg shadow-emerald-500/25
                         hover:scale-[1.02] transition-transform disabled:opacity-50">
              <Target className="w-4 h-4" />Yes, I'll take one
            </button>
            <button type="button" onClick={() => void answer(false)} disabled={!!busy}
              className="inline-flex items-center gap-2 rounded-xl bg-white ring-1 ring-slate-300 px-5 py-2.5
                         text-[13px] font-black text-slate-700 hover:bg-slate-50 disabled:opacity-50">
              {busy === 'no' ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              Not this year
            </button>
          </div>
        </div>
      )}

      <Modal open={confirming} onClose={() => setConfirming(false)}
        title="Send this resolution?"
        art={<span className="w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-400 to-emerald-500 text-white
                              flex items-center justify-center shadow-lg"><Target className="w-6 h-6" /></span>}
        subtitle="Sent once, like your nominations."
        footer={
          <div className="flex flex-wrap gap-2 justify-end">
            <button type="button" onClick={() => setConfirming(false)}
              className="rounded-xl bg-white ring-1 ring-slate-300 px-4 py-2 text-[13px] font-black text-slate-700">
              Keep editing
            </button>
            <button type="button" onClick={() => void answer(true, true)} disabled={!!busy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500
                         px-5 py-2 text-[13px] font-black text-white disabled:opacity-50">
              {busy === 'yes' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              Yes, send it
            </button>
          </div>
        }>
        <div className="rounded-xl bg-amber-50 ring-1 ring-amber-200 px-4 py-3 flex items-start gap-3">
          <TriangleAlert className="w-5 h-5 text-amber-700 flex-shrink-0 mt-0.5" />
          <p className="text-[13px] text-amber-900 leading-relaxed">
            <span className="font-black">You can only send this once.</span> Read it over — it
            cannot be changed afterwards.
          </p>
        </div>
        <p className="mt-4 rounded-xl bg-teal-50 ring-1 ring-teal-200 px-4 py-3
                      text-[13.5px] font-semibold text-teal-900 leading-relaxed italic">
          “{text.trim()}”
        </p>
      </Modal>
    </div>
  );
}
