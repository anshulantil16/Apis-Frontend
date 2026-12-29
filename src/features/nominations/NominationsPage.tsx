/* Nominations - every employee nominates colleagues for the company values.

   Open to everyone signed in (no grant), like Wishes. The rules are the
   server's (/api/nominations/me/): 2 to 6 colleagues a month, 1 to 4 of the
   8 values each, nobody twice, never yourself. This file is the shell and the
   tabs; each screen is its own file beside it.

   Results and Participation show only for a superadmin or somebody granted
   "Nominations - results" - `canSeeResults` on the form's own answer, never
   inferred here. */
import { useEffect, useState } from 'react';
import { Award, BarChart3, Loader2, Trophy, UserCheck } from 'lucide-react';

import { getForm } from './api';
import type { Form } from './api';
import { NominateScreen } from './NominateScreen';
import { ParticipationScreen } from './ParticipationScreen';
import { ResultsScreen } from './ResultsScreen';

type Tab = 'mine' | 'results' | 'participation';

const TABS: { key: Tab; label: string; icon: React.ReactNode; granted: boolean }[] = [
  { key: 'mine', label: 'My nominations', icon: <Award className="w-3.5 h-3.5" />, granted: false },
  { key: 'results', label: 'Results', icon: <Trophy className="w-3.5 h-3.5" />, granted: true },
  { key: 'participation', label: 'Taking part', icon: <UserCheck className="w-3.5 h-3.5" />, granted: true },
];

export function NominationsPage() {
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('mine');

  useEffect(() => {
    let live = true;
    getForm()
      .then(d => { if (live) setForm(d); })
      .catch(e => { if (live) setError(e instanceof Error ? e.message : 'Could not load the nominations.'); });
    return () => { live = false; };
  }, []);

  const tabs = TABS.filter(t => !t.granted || form?.canSeeResults);

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1500px] mx-auto">
      <div className="relative overflow-hidden rounded-2xl ring-1 ring-amber-200
                      bg-gradient-to-r from-amber-100 via-amber-50 to-orange-50 px-6 py-5">
        <span aria-hidden className="absolute -right-8 -top-10 w-40 h-40 rounded-full bg-amber-200/40 blur-2xl animate-float-slow" />
        <div className="relative flex flex-wrap items-center gap-4">
          <span className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white
                           shadow-lg shadow-orange-500/25 flex items-center justify-center flex-shrink-0">
            <Award className="w-7 h-7" />
          </span>
          <div className="min-w-0">
            <h1 className="text-[22px] font-black text-slate-900 leading-tight">
              Nominations{form ? ` · ${form.monthLabel}` : ''}
            </h1>
            <p className="text-[13px] font-semibold text-amber-900/80">
              Nominate {form ? `${form.min} to ${form.max}` : '2 to 6'} colleagues who live our values,
              and tick up to {form?.maxValues ?? 4} values for each.
            </p>
          </div>
          {tabs.length > 1 && (
            <div className="ml-auto flex rounded-xl bg-white/70 ring-1 ring-amber-200 p-1">
              {tabs.map(t => (
                <button key={t.key} type="button" onClick={() => setTab(t.key)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[12.5px] font-black transition-colors
                              ${tab === t.key ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-sm'
                                : 'text-amber-800 hover:bg-white'}`}>
                  {t.icon}{t.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {error && <p className="rounded-xl bg-rose-50 ring-1 ring-rose-200 px-4 py-3 text-sm font-semibold text-rose-700">{error}</p>}
      {!form && !error && (
        <div className="py-20 text-center">
          <Loader2 className="w-7 h-7 animate-spin mx-auto text-amber-500" />
          <p className="mt-3 text-[13px] font-semibold text-slate-500">Opening this month's nominations…</p>
        </div>
      )}

      {form && tab === 'mine' && <NominateScreen form={form} onSaved={setForm} />}
      {form && tab === 'results' && form.canSeeResults && <ResultsScreen month={form.month} />}
      {form && tab === 'participation' && form.canSeeResults && <ParticipationScreen month={form.month} />}

      {form && tab === 'mine' && (
        <p className="flex items-center gap-1.5 text-[11.5px] text-slate-400">
          <BarChart3 className="w-3.5 h-3.5" />
          Colleagues come from HRMS, so the list is whoever HRMS says works here today.
        </p>
      )}
    </div>
  );
}
