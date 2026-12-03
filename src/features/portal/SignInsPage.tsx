/* Sign-ins: how many people sign in to the intranet, today and day by day,
   and who they were on a chosen day. A tool of its own in the sidebar (under
   NPD Master Tracker): a superadmin always sees it, anyone else only once
   it is granted in Admin Console → "Who can open what".

   Data: GET /api/accounts/portal/sign-ins/ (the server checks the grant).
   "People" counts each person once a day; "sign-ins" counts every sign-in
   (someone who signs out and back in counts twice). Days are India days. */
import { useEffect, useState } from 'react';
import { BarChart3, CalendarDays, ChevronRight, Loader2, LogIn, RefreshCw, Users, UserCheck } from 'lucide-react';
import { portalFetch } from './session';

interface Stats {
  summary: { today_people: number; today_logins: number; week_people: number; month_people: number; ever_people: number; total_people: number };
  daily: { date: string; people: number; logins: number }[];
  day: { date: string; people: { name: string; email: string; department: string; logins: number; first: string; last: string }[] };
}

const RANGES = [7, 30, 90] as const;

const fmtDay = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

export function SignInsPage() {
  return (
    <div className="min-h-full bg-[#f8fafc] relative overflow-x-hidden">
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="ih-aurora absolute -top-40 -left-32 w-[32rem] h-[32rem] rounded-full bg-indigo-300/20 blur-[130px]" />
        <div className="ih-drift absolute top-1/3 -right-32 w-[30rem] h-[30rem] rounded-full bg-amber-300/15 blur-[130px]" />
      </div>
      <div className="relative max-w-[1400px] mx-auto px-6 py-5 space-y-5">
        <div className="ih-fade flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
          <span>Apps</span><ChevronRight className="w-3 h-3" /><span className="text-indigo-600">Sign-ins</span>
        </div>
        <div className="ih-reveal relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-900 text-white p-6 shadow-lg">
          <div className="relative flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center shrink-0">
              <BarChart3 className="w-6 h-6 text-amber-300" />
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tight">Sign-ins</h1>
              <p className="text-sm text-white/60 mt-0.5">Who signed in to the intranet, today and day by day.</p>
            </div>
          </div>
        </div>
        <SignInsBody />
      </div>
    </div>
  );
}

function SignInsBody() {
  const [days, setDays] = useState<number>(30);
  const [pick, setPick] = useState<string>('');           // '' = today
  const [data, setData] = useState<Stats | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(true);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    const q = new URLSearchParams({ days: String(days), ...(pick ? { date: pick } : {}) });
    portalFetch(`/sign-ins/?${q}`)
      .then(async r => {
        const d = await r.json().catch(() => ({}));
        if (!alive) return;
        if (r.ok) { setData(d); setErr(''); } else setErr(d.error || 'Could not load the sign-in count.');
      })
      .catch(() => { if (alive) setErr('Could not reach the server.'); })
      .finally(() => { if (alive) setBusy(false); });
    return () => { alive = false; };
  }, [days, pick, reload]);

  if (!data && busy) return <div className="p-10 text-center text-slate-400"><Loader2 className="w-6 h-6 animate-spin mx-auto" /></div>;
  if (!data) return <p className="p-10 text-center text-rose-600 font-semibold text-sm">{err}</p>;

  const s = data.summary;
  const max = Math.max(1, ...data.daily.map(d => d.people));
  const chart = [...data.daily].reverse();                 // oldest → newest, left → right
  const cards = [
    { label: 'Today', value: s.today_people, note: `${s.today_logins} sign-in${s.today_logins === 1 ? '' : 's'}`, icon: LogIn, tint: 'from-amber-400 to-orange-500' },
    { label: 'Last 7 days', value: s.week_people, note: 'different people', icon: CalendarDays, tint: 'from-sky-500 to-indigo-500' },
    { label: 'Last 30 days', value: s.month_people, note: 'different people', icon: Users, tint: 'from-violet-500 to-fuchsia-500' },
    { label: 'Ever signed in', value: s.ever_people, note: `of ${s.total_people} active accounts`, icon: UserCheck, tint: 'from-emerald-500 to-teal-500' },
  ];

  return (
    <div className="space-y-4">
      {/* 1. The headline numbers */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map(c => (
          <div key={c.label} className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center gap-3">
            <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${c.tint} flex items-center justify-center shrink-0`}>
              <c.icon className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-wide text-slate-400">{c.label}</p>
              <p className="text-2xl font-black text-slate-900 leading-tight tabular-nums">{c.value}</p>
              <p className="text-[11px] font-semibold text-slate-400 truncate">{c.note}</p>
            </div>
          </div>
        ))}
      </div>

      {/* 2. People per day */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <p className="text-sm font-black text-slate-900">People signed in, per day</p>
            <p className="text-[11px] text-slate-400 font-semibold">Each person counted once a day. Click a day to see who.</p>
          </div>
          <div className="flex items-center gap-1.5">
            {RANGES.map(r => (
              <button key={r} onClick={() => { setBusy(true); setDays(r); }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-black ${days === r ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}>
                {r} days
              </button>
            ))}
            <button onClick={() => { setBusy(true); setReload(n => n + 1); }} title="Refresh"
              className="p-1.5 rounded-lg bg-slate-100 text-slate-500 hover:bg-slate-200">
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="mt-4 flex items-end gap-[3px] h-40">
          {chart.map(d => {
            const on = d.date === data.day.date;
            return (
              <button key={d.date} onClick={() => { setBusy(true); setPick(d.date); }}
                title={`${fmtDay(d.date)}: ${d.people} people, ${d.logins} sign-ins`}
                className="group flex-1 min-w-0 h-full flex flex-col justify-end items-center">
                {d.people > 0 && chart.length <= 31 && (
                  <span className={`text-[9px] font-black tabular-nums mb-0.5 ${on ? 'text-amber-600' : 'text-slate-400'}`}>{d.people}</span>
                )}
                <div className={`w-full rounded-t-md transition-colors ${on ? 'bg-amber-500' : 'bg-indigo-300 group-hover:bg-indigo-400'}`}
                  style={{ height: `${Math.max(d.people ? 4 : 1, (d.people / max) * 100)}%` }} />
              </button>
            );
          })}
        </div>
        <div className="mt-1 flex justify-between text-[10px] font-semibold text-slate-400">
          <span>{fmtDay(chart[0].date)}</span><span>{fmtDay(chart[chart.length - 1].date)}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* 3. Day by day table */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="overflow-auto max-h-[420px]">
            <table className="w-full text-xs">
              <thead className="bg-slate-50/95 text-slate-500 sticky top-0">
                <tr>{['Day', 'People', 'Sign-ins'].map(h => <th key={h} className="px-3 py-2 text-left font-black">{h}</th>)}</tr>
              </thead>
              <tbody>
                {data.daily.map(d => (
                  <tr key={d.date} onClick={() => { setBusy(true); setPick(d.date); }}
                    className={`border-t border-slate-100 cursor-pointer ${d.date === data.day.date ? 'bg-amber-50' : 'hover:bg-slate-50'}`}>
                    <td className="px-3 py-2 font-bold text-slate-700 whitespace-nowrap">{fmtDay(d.date)}</td>
                    <td className="px-3 py-2 font-black text-slate-900 tabular-nums">{d.people}</td>
                    <td className="px-3 py-2 text-slate-500 tabular-nums">{d.logins}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* 4. Who signed in on the chosen day */}
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <p className="text-sm font-black text-slate-900">Who signed in · {fmtDay(data.day.date)}</p>
            <span className="text-[11px] font-black text-slate-400">{data.day.people.length} people</span>
          </div>
          <div className="overflow-auto max-h-[372px]">
            <table className="w-full min-w-[520px] text-xs">
              <thead className="bg-slate-50/95 text-slate-500 sticky top-0">
                <tr>{['Person', 'Department', 'First', 'Last', 'Sign-ins'].map(h => <th key={h} className="px-3 py-2 text-left font-black">{h}</th>)}</tr>
              </thead>
              <tbody>
                {data.day.people.map(p => (
                  <tr key={p.email} className="border-t border-slate-100">
                    <td className="px-3 py-2"><p className="font-black text-slate-800">{p.name}</p><p className="text-slate-400">{p.email}</p></td>
                    <td className="px-3 py-2 text-slate-500">{p.department || '—'}</td>
                    <td className="px-3 py-2 text-slate-500 whitespace-nowrap">{p.first}</td>
                    <td className="px-3 py-2 text-slate-500 whitespace-nowrap">{p.last}</td>
                    <td className="px-3 py-2 font-black text-slate-800 tabular-nums">{p.logins}</td>
                  </tr>
                ))}
                {data.day.people.length === 0 && (
                  <tr><td colSpan={5} className="px-3 py-10 text-center text-slate-300 font-semibold">Nobody signed in that day.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
