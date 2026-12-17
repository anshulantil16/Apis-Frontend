/* "Today's attendance" in My Profile: punch in, punch out and time left,
   for the signed-in employee only. The punch popup shows once per sign-in;
   after that this is where the employee checks their times.

   Same source as the popup (/api/attendance/my-punch/, the server picks the
   employee from the session), and the same ?punchTest=1 / ?punchTest=extra
   pretend data. The time left ticks live while the profile is open. */
import { useEffect, useState } from 'react';
import { Clock, Hourglass, LogIn, LogOut, Timer } from 'lucide-react';
import { SHIFT_MIN, dur, extraMs, fetchMyPunch, left, punchTestMode, shiftWindow, testPunch, to12 } from './punchShared';

type State =
  | { kind: 'loading' }
  | { kind: 'off' }          // not this employee's department: show nothing at all
  | { kind: 'error'; message?: string }
  | { kind: 'ok'; punchIn: Date | null; punchOut: Date | null };

export function TodayPunch() {
  const mode = punchTestMode();
  const [st, setSt] = useState<State>(() => (mode ? { kind: 'ok', ...testPunch(mode) } : { kind: 'loading' }));
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (mode) return;
    let alive = true;
    fetchMyPunch()
      .then(p => { if (alive) setSt(p === 'denied' ? { kind: 'off' }
        : !p ? { kind: 'error' }
        : !p.punchIn && p.message ? { kind: 'error', message: p.message }
        : { kind: 'ok', punchIn: p.punchIn, punchOut: p.punchOut }); })
      .catch(() => { if (alive) setSt({ kind: 'error' }); });
    return () => { alive = false; };
  }, [mode]);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  // Nothing on screen, not even the heading — see fetchMyPunch's note.
  if (st.kind === 'off') return null;

  const punchIn = st.kind === 'ok' ? st.punchIn : null;
  const punchOut = st.kind === 'ok' ? st.punchOut : null;
  // The shift runs 8 h 30 min from 09:30 (or from a later punch-in); minutes
  // before 09:30 are extra time.
  const win = punchIn ? shiftWindow(punchIn) : null;
  const shiftEnd = win ? win.end : null;
  const early = win && win.earlyMs >= 60_000 ? win.earlyMs : 0;

  // Time left, and a small note under it.
  let leftValue = '—', leftNote = '', leftTone = 'text-slate-700';
  if (punchIn && shiftEnd) {
    const end = punchOut ?? new Date(now);
    const extra = end.getTime() - shiftEnd.getTime();
    if (punchOut) {
      const total = extraMs(punchIn, punchOut);
      if (extra >= 0 && total >= 60_000) { leftValue = 'Completed'; leftNote = `+${dur(total)} extra`; leftTone = 'text-emerald-700'; }
      else if (extra >= 0) { leftValue = 'Completed'; leftTone = 'text-emerald-700'; }
      else { leftValue = `${dur(-extra)} short`; leftNote = 'Punched out early'; leftTone = 'text-rose-600'; }
    } else if (extra < 0) {
      leftValue = left(-extra); leftNote = `Shift ends ${to12(shiftEnd)}`;
    } else {
      leftValue = 'Shift complete'; leftTone = 'text-emerald-700';
      // No punch-out yet: time on the clock past the shift end is not extra
      // work (the punch-out may just not have reached HRMS yet).
      leftNote = 'Remember to punch out';
    }
  }
  const pct = win ? Math.min(100, Math.max(0, (((punchOut?.getTime() ?? now) - win.start.getTime()) / (SHIFT_MIN * 60_000)) * 100)) : 0;

  const fields: { icon: typeof Clock; label: string; value: string; note?: string; tone?: string }[] = [
    { icon: LogIn, label: 'Punch in', value: punchIn ? to12(punchIn) : 'Not yet',
      note: !punchIn ? 'Not in HRMS yet' : early ? `+${dur(early)} early (extra)` : '', tone: early ? 'text-emerald-700' : undefined },
    { icon: LogOut, label: 'Punch out time', value: punchOut ? to12(punchOut) : '—', note: punchOut && punchIn ? `Worked ${dur(punchOut.getTime() - punchIn.getTime())}` : '' },
    { icon: leftNote.includes('extra') ? Hourglass : Timer, label: 'Time left', value: leftValue, note: leftNote, tone: leftTone },
  ];

  return (
    <div className="mb-5">
      <div className="flex items-center justify-between mb-2">
        <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-300">
          Today's attendance{mode && <span className="ml-2 text-amber-500">· TEST</span>}
        </p>
        <p className="text-[10px] font-semibold text-slate-400 flex items-center gap-1"><Clock className="w-3 h-3" /> 8 h 30 min shift from 9:30 AM</p>
      </div>

      {st.kind === 'loading' && (
        <div className="grid grid-cols-3 gap-2">{[0, 1, 2].map(i => <div key={i} className="ih-skeleton h-14 rounded-xl" />)}</div>
      )}
      {st.kind === 'error' && (
        <p className="rounded-xl bg-slate-50/80 ring-1 ring-slate-100 px-3 py-3 text-[12px] font-semibold text-slate-400">
          {st.message || "Couldn't load today's punch from the attendance system. Try again in a few minutes."}
        </p>
      )}
      {st.kind === 'ok' && (
        <>
          <div className="grid grid-cols-3 gap-2">
            {fields.map(f => (
              <div key={f.label} className="rounded-xl bg-slate-50/80 ring-1 ring-slate-100 px-3 py-2.5 min-w-0">
                <span className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wide text-slate-400">
                  <f.icon className="w-3 h-3" /> {f.label}
                </span>
                <p className={`text-[13px] mt-0.5 font-bold tabular-nums truncate ${f.tone ?? (f.value === '—' || f.value === 'Not yet' ? 'text-slate-300' : 'text-slate-700')}`}>
                  {f.value}
                </p>
                {f.note && <p className="text-[10.5px] font-semibold text-slate-400 truncate">{f.note}</p>}
              </div>
            ))}
          </div>
          {punchIn && (
            <div className="mt-2 h-1.5 rounded-full bg-slate-100 overflow-hidden" title={`${Math.floor(pct)}% of the shift`}>
              <div className={`h-full rounded-full transition-all duration-700 ${pct >= 100 ? 'bg-emerald-500' : 'bg-amber-400'}`} style={{ width: `${pct}%` }} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
