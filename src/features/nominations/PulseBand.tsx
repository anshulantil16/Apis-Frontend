/* How the round is going -- on the page every employee opens.

   Asked for on 30-12-2026: show the department standings the admin console
   already has "so that it inspire EMP to fill ... everyone fill it early".

   **Everything here is an aggregate and that is not a style choice.** This is
   the only place UPLIFT Stars shows participation to somebody without the
   results grant, so it carries counts and shares and nothing else: no names,
   no picks, no reasons, no resolutions, and no list of who has not sent --
   which is the thing somebody would ask for next and is a public list of
   colleagues to chase. The server applies a size floor (`pulse.minDept`)
   under which a department is counted into the company total and ranked
   nowhere, because a team of two at 50% points at a person. Nothing in here
   may render a figure off a department the server marked `ranked: false`.

   There is no bottom five, by the same reasoning: ranking the leaders is an
   invitation, naming the stragglers is something done to people. A department
   at the foot of such a list is usually one whose people are on a plant floor
   rather than at a desk.

   Motion is the shared vocabulary only (`animate-grow-x`, `animate-rise`,
   `animate-glow`, `Counter`) -- this feature defines no keyframes, so
   `prefers-reduced-motion` keeps switching all of it off from `index.css`. */
import { Flame, Sparkles, TrendingUp, Trophy, Users } from 'lucide-react';

import type { Form, PulseValue, Value } from './api';
import { artFor, Counter, ValueIcon } from './ui';

/** A department's bar. One hue for every row: these are answers to the same
    question, and a colour per department would imply the colours meant
    something. The number is printed beside it, as every bar here is. */
function Row({ d, mine, place }: { d: { department: string; sent: number; people: number; share: number };
                                   mine?: boolean; place?: number }) {
  return (
    <div className={`flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 ${mine ? 'bg-amber-50 ring-1 ring-amber-200' : ''}`}>
      <span className={`w-5 text-center text-[11px] font-black tabular-nums
                        ${mine ? 'text-amber-700' : 'text-slate-400'}`}>
        {place ?? '·'}
      </span>
      <span className={`min-w-0 flex-1 truncate text-[12.5px] font-bold
                        ${mine ? 'text-amber-900' : 'text-slate-700'}`}>
        {d.department}{mine && <span className="ml-1.5 text-[10.5px] font-black uppercase tracking-wide text-amber-600">you</span>}
      </span>
      <span className="hidden sm:block w-24 h-1.5 rounded-full bg-slate-100 overflow-hidden">
        <span className="block h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 animate-grow-x"
          style={{ width: `${Math.max(d.share, 2)}%` }} />
      </span>
      <span className="w-14 text-right text-[12px] font-black tabular-nums text-slate-900">{d.share}%</span>
      <span className="hidden md:block w-16 text-right text-[11px] font-semibold tabular-nums text-slate-400">
        {d.sent}/{d.people}
      </span>
    </div>
  );
}

export function PulseBand({ form }: { form: Form }) {
  const p = form.pulse;
  const { mine } = p;
  // Is the reader's own department already in the five on screen? If it is,
  // it is highlighted there rather than printed a second time underneath.
  const inTop = mine.ranked && p.top.some(d => d.department === mine.department);

  /* The one sentence that changes what somebody does next. Being first from
     your own department is the strongest of them, which is why it outranks
     the others -- and it is only ever said where the server ranked the
     department, since "nobody from Costing yet" about a team of three is a
     statement about two named colleagues. */
  const nudge =
    mine.ranked && mine.sent === 0 ? { tone: 'first' as const,
      text: `Nobody from ${mine.department} has sent theirs yet — be the first.` }
    : !form.locked ? { tone: 'join' as const,
      text: p.sent > 0 ? `${p.sent} ${p.sent === 1 ? 'colleague has' : 'colleagues have'} already sent theirs.`
                       : 'Nobody has sent theirs yet — you can be the very first.' }
    : { tone: 'done' as const, text: 'Yours is counted. Nudge someone who has not sent theirs.' };

  return (
    <section className="rounded-2xl bg-white ring-1 ring-slate-200 overflow-hidden animate-rise">
      <div className="grid lg:grid-cols-[minmax(0,320px)_1fr]">

        {/* ── the company, in one figure ── */}
        <div className="relative overflow-hidden px-5 py-4 bg-gradient-to-br from-amber-50 via-orange-50/60 to-white
                        border-b lg:border-b-0 lg:border-r border-slate-100">
          <p className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-amber-700">
            <Users className="w-3.5 h-3.5" />How the round is going
          </p>
          <p className="mt-2 flex items-baseline gap-1.5">
            <Counter to={p.sent} className="text-[34px] font-black leading-none text-slate-900 tabular-nums" />
            <span className="text-[14px] font-bold text-slate-500">of {p.eligible} colleagues</span>
          </p>
          <div className="mt-2.5 h-2 rounded-full bg-white ring-1 ring-amber-200/70 overflow-hidden">
            <div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 animate-grow-x"
              style={{ width: `${Math.max(p.share, 1)}%` }} />
          </div>
          <div className="mt-2 flex items-center gap-3 text-[11.5px] font-bold">
            <span className="text-amber-800 tabular-nums">{p.share}% have sent theirs</span>
            {p.today > 0 && (
              <span className="inline-flex items-center gap-1 text-orange-700">
                <Flame className="w-3.5 h-3.5" />{p.today} today
              </span>
            )}
          </div>

          <p className={`mt-3 flex items-start gap-1.5 rounded-xl px-2.5 py-2 text-[12px] font-bold leading-snug
                         ${nudge.tone === 'first' ? 'bg-amber-100/80 text-amber-900 ring-1 ring-amber-300 animate-glow'
                           : nudge.tone === 'done' ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                           : 'bg-white/80 text-slate-600 ring-1 ring-slate-200'}`}>
            {nudge.tone === 'first' ? <Sparkles className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
              : <TrendingUp className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />}
            {nudge.text}
          </p>
        </div>

        {/* ── the departments out in front ── */}
        <div className="px-4 py-4 min-w-0">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-500" />
            <p className="text-[13px] font-black text-slate-900">Departments out in front</p>
            <span className="ml-auto text-[11px] font-semibold text-slate-400">
              share of the department that has sent
            </span>
          </div>

          {p.top.length === 0 ? (
            <p className="mt-3 rounded-xl bg-slate-50 px-3 py-4 text-center text-[12.5px] font-semibold text-slate-500">
              No department has sent enough yet for a standing. Yours could be the first.
            </p>
          ) : (
            <div className="mt-2 space-y-0.5">
              {p.top.map(d => (
                <Row key={d.department} d={d} place={d.rank}
                  mine={mine.ranked && d.department === mine.department} />
              ))}
              {/* Their own department, where it did not make the five. This is
                  the part that makes the standings personal -- "you are 7th,
                  two behind Quality" is what gets somebody to nudge a team. */}
              {mine.ranked && !inTop && (
                <>
                  <p className="pt-1 pl-2.5 text-[10.5px] font-black uppercase tracking-wider text-slate-300">
                    Yours
                  </p>
                  <Row d={mine} place={mine.rank} mine />
                </>
              )}
            </div>
          )}

          {/* Why a small team is not on the board. Said plainly, because the
              alternative is somebody deciding the figures are wrong. */}
          {!mine.ranked && (
            <p className="mt-2.5 text-[11px] font-semibold text-slate-400 leading-snug">
              Departments with fewer than {p.minDept} people are not listed on their own — with a team
              that size the share would say who had sent and who had not. {mine.department} is counted
              in the figure on the left.
            </p>
          )}
        </div>
      </div>

      <ValueShares form={form} />
    </section>
  );
}

/* ── Which values the company is mentioning ────────────────────────────────

   Asked for on 30-12-2026: let somebody see which values other people are
   picking. Two things about this are not presentation choices.

   **It is bars and never a pie.** Up to `maxValues` values are ticked on
   every card, so the eight shares do not add up to 100 and are not parts of
   one whole -- a pie or a stacked bar would state something false about them.
   The label says "of nominations" for the same reason, because "42%" with no
   denominator reads as 42% of people.

   **It is the whole eight, ranked, not a top three.** The point of showing it
   is partly the quiet end of the list: a value nobody is mentioning is the
   one worth noticing, and cropping to the leaders turns the board into a
   bandwagon -- which is the real risk of publishing this at all. The line
   under it says to pick what fits the colleague, for the same reason. A value
   somebody ticks because it is winning is a worse record than one they picked
   themselves, and this feature's whole output is that record. */
function ValueShares({ form }: { form: Form }) {
  const p = form.pulse;
  const byKey = new Map(form.values.map(v => [v.key, v]));
  const most = p.values.length ? p.values[0].share : 0;

  return (
    <div className="border-t border-slate-100 px-4 py-4">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Sparkles className="w-4 h-4 text-amber-500" />
        <p className="text-[13px] font-black text-slate-900">What colleagues are being recognised for</p>
        {p.values.length > 0 && (
          <span className="ml-auto text-[11px] font-semibold text-slate-400">
            share of the {p.nominations} nominations sent so far · each card ticks up to {form.maxValues},
            so these do not add up to 100%
          </span>
        )}
      </div>

      {p.values.length === 0 ? (
        <p className="mt-3 rounded-xl bg-slate-50 px-3 py-4 text-center text-[12.5px] font-semibold text-slate-500">
          This appears once {p.minVoices} colleagues have sent theirs — with fewer than that, the
          shares would simply be reading one person's own ticks back out.
        </p>
      ) : (
        <>
          <div className="mt-2.5 grid gap-x-5 gap-y-1 sm:grid-cols-2">
            {p.values.map(v => <ValueRow key={v.key} v={v} meta={byKey.get(v.key)} most={most} />)}
          </div>
          <p className="mt-3 text-[11px] font-semibold text-slate-400 leading-snug">
            Pick the values that fit the colleague you are nominating, not the ones out in front —
            what somebody is recognised for is read out at the review, and it should be the real reason.
          </p>
        </>
      )}
    </div>
  );
}

/* One value's bar. The icon carries which value it is -- the eight gradients
   are decorative identity, as `Avatar` is -- and the BAR stays one hue with
   its number printed beside it, which is the rule the value bars on Results
   already follow. Scaled against the most-mentioned rather than against 100,
   so the differences between eight values that all score 20-60% stay
   readable; the printed figure is the real one either way. */
function ValueRow({ v, meta, most }: { v: PulseValue; meta?: Value; most: number }) {
  return (
    <div className="flex items-center gap-2.5 py-0.5">
      <span className="w-5 text-center text-[11px] font-black tabular-nums text-slate-400">{v.rank}</span>
      {meta
        ? <ValueIcon v={meta} />
        : <span className={`w-6 text-center text-[11px] font-black ${artFor(v.key).ink}`}>{v.letter}</span>}
      <span className="min-w-0 flex-1 truncate text-[12.5px] font-bold text-slate-700">{v.name}</span>
      <span className="w-20 sm:w-28 h-1.5 rounded-full bg-slate-100 overflow-hidden">
        <span className="block h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 animate-grow-x"
          style={{ width: `${most ? Math.max(Math.round(v.share * 100 / most), 2) : 2}%` }} />
      </span>
      <span className="w-12 text-right text-[12px] font-black tabular-nums text-slate-900">{v.share}%</span>
    </div>
  );
}
