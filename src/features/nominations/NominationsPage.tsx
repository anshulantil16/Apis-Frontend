/* UPLIFT Stars - every employee nominates colleagues for the company values,
   and then decides whether to take a resolution of their own.

   **It is TWO activities, not one form**, and this shell is where that is
   made visible: `Stepper` in the hero carries step 1 (nominate) and step 2
   (the resolution), each with its own send and its own winner. Step 1's
   winners are counted from the nominations; step 2's is named by people at
   the March town hall. Running them as one form made the second look like a
   field on the first.

   Open to everyone signed in (no grant), like Wishes. The rules are the
   server's (/api/nominations/me/): 2 to 8 colleagues a round, 1 to 4 of the
   8 values each, nobody twice, never yourself. This file is the shell, the
   hero and the tabs; each screen is its own file beside it.

   Results and Taking part show only for a superadmin or somebody granted
   "Nominations - results" - `canSeeResults` on the form's own answer, never
   inferred here. */
import { useEffect, useState } from 'react';
import { ArrowRight, Award, Loader2, Settings2, Sparkles, Target, Trophy, UserCheck } from 'lucide-react';

import { getForm } from './api';
import type { Form, ResolutionState } from './api';
import { NominateScreen } from './NominateScreen';
import { ParticipationScreen } from './ParticipationScreen';
import { PulseBand } from './PulseBand';
import { ResolutionScreen } from './ResolutionScreen';
import { ResultsScreen } from './ResultsScreen';
import { SetupScreen } from './SetupScreen';
import { Backdrop, Confetti, Skeleton, Stepper } from './ui';
import type { StepState } from './ui';

type Tab = 'mine' | 'resolution' | 'results' | 'participation' | 'setup';

/* `shown` reads the server's own three answers and never infers one from
   another. Results is the interesting case: the grant sees it always, and
   everybody else sees it only once the month has been announced. */
const TABS: { key: Tab; label: string; icon: React.ReactNode; shown: (f: Form) => boolean }[] = [
  { key: 'mine', label: 'My nominations', icon: <Award className="w-3.5 h-3.5" />, shown: () => true },
  // Step 2 is a tab as well as a step, so somebody can come back to it later
  // without re-reading the nomination deck to get there.
  { key: 'resolution', label: 'My resolution', icon: <Target className="w-3.5 h-3.5" />, shown: () => true },
  { key: 'results', label: 'Results', icon: <Trophy className="w-3.5 h-3.5" />,
    shown: f => f.canSeeResults || f.resultsPublic },
  { key: 'participation', label: 'Taking part', icon: <UserCheck className="w-3.5 h-3.5" />,
    shown: f => f.canSeeResults },
  { key: 'setup', label: 'Setup', icon: <Settings2 className="w-3.5 h-3.5" />, shown: f => f.canManage },
];

/* Days left in the month, which is the deadline the whole activity runs to.
   Built from the 'YYYY-MM' string and local dates - never `new Date(month)`,
   which parses as UTC midnight and in IST lands in the month before. */
/** Days until the round actually closes, or null if it has no closing date.
 *
 *  **It counts to `cycle.closesOn`, never to the end of the calendar
 *  month.** It did the latter once, and on 29 December it read "2 days
 *  left" directly above "Last date to nominate: 03 January 2027" -- two
 *  numbers for one deadline, one of them invented. A round is open until a
 *  super admin says it shuts and the end of December means nothing to it.
 *
 *  The date is parsed field by field, never `new Date('YYYY-MM-DD')`, which
 *  parses as UTC midnight and in IST is the day before. */
function daysLeft(closesOn: string | null) {
  if (!closesOn) return null;
  const y = Number(closesOn.slice(0, 4)), m = Number(closesOn.slice(5, 7)), d = Number(closesOn.slice(8, 10));
  if (!y || !m || !d) return null;
  const end = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((end.getTime() - today.getTime()) / 86400000);
  return diff >= 0 ? diff : null;
}

export function NominationsPage() {
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('mine');
  // The nomination screen opens behind an Enter button; pressing it flashes
  // everything in. Somebody who has already sent goes straight in.
  const [entered, setEntered] = useState(false);
  // When Enter was pressed: blocks on screen within the next few seconds flash in.
  const [revealAt, setRevealAt] = useState<number | null>(null);
  const enter = () => { setEntered(true); setRevealAt(Date.now()); setTab('mine'); };

  useEffect(() => {
    let live = true;
    getForm()
      .then(d => { if (live) setForm(d); })
      .catch(e => { if (live) setError(e instanceof Error ? e.message : 'Could not load the nominations.'); });
    return () => { live = false; };
  }, []);

  const tabs = form ? TABS.filter(t => t.shown(form)) : [];
  const left = form ? daysLeft(form.cycle.closesOn) : null;

  /* The two steps, as the stepper reads them. Step 2 is 'waiting' until the
     nominations are in, because the server genuinely refuses it until then
     and a rung that leads to a refusal is worse than one that is plainly
     not ready yet. Answering 'no' finishes the step as much as writing one
     does -- they were asked and they decided. */
  const steps: { key: string; label: string; hint: string; state: StepState }[] = form ? [
    { key: 'mine', label: 'Nominate colleagues', state: form.locked ? 'done' : 'live',
      hint: form.locked ? `${form.nominations.length} sent` : `${form.min}–${form.max} colleagues` },
    { key: 'resolution', label: 'Your resolution',
      state: !form.resolution.eligible ? 'waiting'
        : form.resolution.answered ? 'done' : 'live',
      hint: !form.resolution.eligible ? 'after step one'
        : form.resolution.locked ? 'sent'
          : form.resolution.answered ? 'not this year' : 'your choice' },
  ] : [];

  /* One place the step-2 block is written back, so `me/` and `resolution/`
     cannot drift apart in the page's head. */
  const onResolution = (r: ResolutionState) =>
    setForm(f => (f ? { ...f, resolution: r } : f));

  return (
    <div className="relative p-4 sm:p-6 space-y-5 max-w-[1500px] mx-auto">
      <Backdrop />

      {/* ── Hero ────────────────────────────────────────────────────── */}
      <div className="relative overflow-hidden rounded-3xl ring-1 ring-amber-200/80 shadow-sm
                      bg-gradient-to-br from-amber-100 via-amber-50 to-orange-50 px-6 py-6 sm:px-8 sm:py-7">
        {/* Two slow washes and a handful of sparks, inside the hero's own
            rounded box so nothing escapes its corners. */}
        <span aria-hidden className="absolute -right-10 -top-16 w-56 h-56 rounded-full bg-orange-200/50 blur-2xl animate-aurora" />
        <span aria-hidden className="absolute -left-16 -bottom-20 w-56 h-56 rounded-full bg-amber-200/50 blur-2xl animate-aurora-slow" />
        {[['12%', '18%', '0s'], ['78%', '26%', '-1.1s'], ['44%', '76%', '-2.2s'], ['90%', '66%', '-0.6s']].map(([l, t, d]) => (
          <Sparkles key={l} aria-hidden
            className="absolute w-3.5 h-3.5 text-amber-400/70 animate-sparkle"
            style={{ left: l, top: t, animationDelay: d }} />
        ))}

        <div className="relative flex flex-wrap items-center gap-x-5 gap-y-4">
          <span className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white
                           shadow-xl shadow-orange-500/30 flex items-center justify-center flex-shrink-0 animate-glow">
            <Award className="w-8 h-8" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-black uppercase tracking-[0.18em] text-amber-700/80">
              APIS India · our values
            </p>
            <h1 className="text-[26px] sm:text-[30px] font-black leading-tight
                           bg-gradient-to-r from-amber-600 via-orange-500 to-amber-600 bg-[length:200%_auto]
                           bg-clip-text text-transparent animate-gradient">
              UPLIFT Stars{form?.monthLabel ? ` · ${form.monthLabel}` : ''}
            </h1>
            <p className="mt-0.5 text-[13.5px] font-semibold text-amber-900/80">
              Please name who lifted you in 2026. Two steps: nominate colleagues, then take a
              resolution of your own if you want to.
              {left !== null && (
                <span className="ml-1.5 inline-block rounded-full bg-white/70 ring-1 ring-amber-300 px-2 py-0.5
                                 text-[11.5px] font-black text-amber-800">
                  {left === 0 ? 'Last day' : `${left} day${left === 1 ? '' : 's'} left`}
                </span>
              )}
            </p>
          </div>

          {tabs.length > 1 && (
            <div className="ml-auto flex rounded-xl bg-white/70 ring-1 ring-amber-200 p-1 backdrop-blur-sm">
              {tabs.map(t => (
                <button key={t.key} type="button" onClick={() => setTab(t.key)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[12.5px] font-black transition-all
                              ${tab === t.key ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-md scale-[1.03]'
                                : 'text-amber-800 hover:bg-white'}`}>
                  {t.icon}{t.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* The two steps, before the values ribbon: what somebody has to do
            comes above what they are choosing between. */}
        {form && (
          <div className="relative mt-5 rounded-2xl bg-white/50 ring-1 ring-amber-200/70 px-2 py-1.5 backdrop-blur-sm">
            <Stepper steps={steps} onGo={k => setTab(k as Tab)} />
          </div>
        )}

      </div>

      {error && <p className="rounded-xl bg-rose-50 ring-1 ring-rose-200 px-4 py-3 text-sm font-semibold text-rose-700">{error}</p>}
      {!form && !error && (
        <>
          <p className="flex items-center justify-center gap-2 py-6 text-[13px] font-semibold text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-amber-500" />Opening UPLIFT Stars…
          </p>
          <Skeleton rows={3} />
        </>
      )}

      {/* How the round is going. On the nomination step only -- Results and
          Taking part answer the same question in far more detail, and
          repeating it above them would be two sets of figures about one
          thing. It sits OUTSIDE the Enter gate on purpose: it is the reason
          to press Enter, so it has to be readable before pressing it. */}
      {form && tab === 'mine' && <PulseBand form={form} />}

      {form && tab === 'mine' && (entered || form.locked) && (
        <>
          <Confetti run={revealAt !== null} />
          <NominateScreen form={form} onSaved={setForm} onStepTwo={() => setTab('resolution')} reveal={revealAt} />
        </>
      )}
      {form && tab === 'mine' && !entered && !form.locked && (
        <div className="rounded-3xl border-2 border-dashed border-amber-300 bg-amber-50/40 px-6 py-12 text-center">
          <Award className="w-10 h-10 mx-auto text-amber-500 animate-float" />
          {/* The way in: a real-looking green key - glossy top, a darker edge
              underneath it, presses down when clicked - with a green flash pulsing round it. */}
          <div className="mt-6 flex justify-center animate-float motion-reduce:animate-none">
            <span className="relative inline-flex">
            {/* the flash: a green glow pulsing out from behind the key */}
            <span aria-hidden className="absolute inset-0 rounded-2xl bg-emerald-400/70 blur-md animate-ping motion-reduce:animate-none" />
            <button type="button" onClick={enter} autoFocus
              className="group relative inline-flex items-center gap-3 rounded-2xl px-12 py-4
                         bg-gradient-to-b from-emerald-400 via-emerald-500 to-green-600
                         text-white text-[19px] font-black tracking-wide
                         [text-shadow:0_1px_1px_rgba(0,0,0,0.25)]
                         shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_6px_0_#047857,0_14px_24px_-6px_rgba(4,120,87,0.55)]
                         hover:brightness-105 hover:-translate-y-0.5
                         hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_8px_0_#047857,0_18px_28px_-6px_rgba(4,120,87,0.6)]
                         active:translate-y-[5px] active:shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_1px_0_#047857,0_4px_10px_-4px_rgba(4,120,87,0.5)]
                         focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200 transition-all duration-150">
              {/* gloss on the upper half */}
              <span aria-hidden className="pointer-events-none absolute inset-x-1 top-1 h-1/2 rounded-t-xl bg-gradient-to-b from-white/45 to-white/0" />
              <span className="relative">Enter</span>
              <ArrowRight className="relative w-5 h-5 transition-transform group-hover:translate-x-1" />
            </button>
            </span>
          </div>
        </div>
      )}
      {form && tab === 'resolution' && (
        <ResolutionScreen form={form} onSaved={onResolution} onBack={() => setTab('mine')} />
      )}
      {form && tab === 'results' && (form.canSeeResults || form.resultsPublic) && <ResultsScreen month={form.month} />}
      {form && tab === 'participation' && form.canSeeResults && <ParticipationScreen month={form.month} values={form.values} canManage={form.canManage} />}
      {form && tab === 'setup' && form.canManage && <SetupScreen />}
    </div>
  );
}
