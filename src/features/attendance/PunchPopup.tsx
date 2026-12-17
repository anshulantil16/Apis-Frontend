/* Today's punch-in popup, mounted once in the intranet shell.

   1. When the intranet opens, it asks the backend for the signed-in
      employee's OWN punch-in today (/api/attendance/my-punch/ — the server
      takes the employee from the session, so nobody can see anyone else's).
      A bomb with a lit fuse drops in, goes BOOM, and shows the punch-in
      time and when the 8 h 30 min shift ends.
   2. When the shift's 8 h 30 min are up, a siren popup flashes
      "Shift complete". If the intranet is opened after that, it shows then.
   The punch-in popup shows ONCE per sign-in. The shift-complete and extra
   time popups show TWICE per sign-in (on sign-in, and once more on the next
   visit or refresh), then stop until the next sign-in. After that, the
   punch in, punch out and time left stay visible in My Profile ("Today's
   attendance"). The count is kept in this browser only, against a one-way
   fingerprint of the session (never the token, and no punch times).

   3. Extra time comes ONLY from a real punch-out — never from the clock,
      because a punch-out can take hours to reach HRMS. If the employee has punched out AFTER
      their shift ended, opening the intranet shows an "Extra time" popup:
      punch in, punch out, total worked and how much extra.

   Test it without real data (nothing is fetched in test mode, no sound):
     ?punchTest=1      the bomb shows a pretend punch-in from 8 h 29 min 45 s
                       ago, and the shift-complete popup shows 15 s later.
     ?punchTest=extra  a pretend day with a punch-out 40 min past the shift.
     ?punchTest=early  in at 09:00, out at 18:20 -> 30 min early + 20 min late.
     ?punchTest=none   no punch-in recorded yet today.

   The shift starts at 09:30 at the earliest (shiftWindow): a punch-in before
   that does not start it early, and the minutes before 09:30 are extra time.

   4. No punch-in yet (the swipe has not reached the attendance system):
      a small "No punch-in recorded yet" popup, at most TWICE per sign-in
      (and at most once per page load). The 5-minute checks carry on quietly;
      when the real punch-in arrives the bomb popup shows by itself, once. */
import { useEffect, useState } from 'react';
import { Award, CalendarDays, CheckCircle2, Clock, Hourglass, LogIn, LogOut, Timer, X } from 'lucide-react';
import { getToken } from '../portal/session';
import { SHIFT_MIN, dur, extraMs, fetchMyPunch, left, msUntil, punchTestMode, shiftWindow, testPunch, to12 } from './punchShared';

/* "Seen today" flags — per employee, per day, per popup. Never the times. */
const seenKey = (who: string, what: 'in' | 'done' | 'extra' | 'none') => `punch-seen:${who}:${new Date().toDateString()}:${what}`;
/** A short one-way fingerprint of the current sign-in (FNV-1a of the
 *  session token). A new sign-in has a new token, so a new fingerprint, and
 *  the popup shows again. The token itself is never written anywhere here. */
function signInId(): string {
  const t = getToken();
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}
/* How many times each popup may show per sign-in, then it stops. Stored as
   "<sign-in id>:<count>". The punch-in popup once; "not recorded yet" twice;
   shift complete and extra time twice. */
const MAX_SHOWS: Record<'in' | 'done' | 'extra' | 'none', number> = { in: 1, none: 2, done: 2, extra: 2 };
function shownCount(k: string): number {
  try {
    const [id, n] = (localStorage.getItem(k) || '').split(':');
    if (id !== signInId()) return 0;
    return n ? Number(n) || 0 : 1;   // older entries had no count: shown once
  } catch { return 0; }
}
const wasSeen = (k: string) => shownCount(k) >= MAX_SHOWS[k.slice(k.lastIndexOf(':') + 1) as keyof typeof MAX_SHOWS];
/** Called when a popup is SHOWN (not when it is closed). */
const markSeen = (k: string) => {
  try { localStorage.setItem(k, `${signInId()}:${shownCount(k) + 1}`); } catch { /* private window */ }
};

const STYLES = `
@keyframes pp-drop { 0% { transform: translateY(-60px) rotate(-20deg); opacity: 0; } 70% { transform: translateY(4px) rotate(6deg); opacity: 1; } 100% { transform: translateY(0) rotate(0); } }
@keyframes pp-shake { 0%,100% { transform: rotate(0); } 25% { transform: rotate(-6deg); } 75% { transform: rotate(6deg); } }
@keyframes pp-boom { 0% { transform: scale(.3); opacity: 0; } 50% { transform: scale(1.15); opacity: 1; } 100% { transform: scale(1); } }
@keyframes pp-ring { 0% { transform: scale(1); opacity: .5; } 100% { transform: scale(1.9); opacity: 0; } }
@keyframes pp-glow { 0%,100% { box-shadow: 0 0 0 0 rgba(239,68,68,.45); } 50% { box-shadow: 0 0 0 10px rgba(239,68,68,0); } }
@keyframes pp-bar { 0%,49% { background: #dc2626; } 50%,100% { background: #2563eb; } }
@keyframes pp-in { from { transform: translateY(12px) scale(.97); opacity: 0; } to { transform: none; opacity: 1; } }
`;

export function PunchPopup({ employeeCode }: { employeeCode?: string }) {
  const mode = punchTestMode();
  const test = mode !== null;
  const who = test ? 'test' : (employeeCode || 'me');
  // Test mode: a pretend punch-in 15 s short of a full shift, or (extra) a
  // pretend day that ended with a punch-out 40 min past the shift.
  const [punchIn, setPunchIn] = useState<Date | null>(() => (mode ? testPunch(mode).punchIn : null));
  const [punchOut, setPunchOut] = useState<Date | null>(() => (mode ? testPunch(mode).punchOut : null));
  const punchedOut = !!punchOut;
  const [showIn, setShowIn] = useState(false);
  const [boom, setBoom] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [showExtra, setShowExtra] = useState(false);
  const [showNone, setShowNone] = useState(false);   // no punch-in recorded yet
  const [now, setNow] = useState(() => Date.now());

  // 1. Where the punch-in comes from: the server, or a pretend one in test mode.
  // Until a punch-in shows up, ask again every 5 minutes (the server keeps
  // the answer for 3, so this is at most one attendance-system call per
  // 5 minutes per person).
  useEffect(() => {
    if (mode === 'none') {
      const t = window.setTimeout(() => setShowNone(true), 0);
      return () => window.clearTimeout(t);
    }
    if (test || !employeeCode || punchIn) return;
    let alive = true;
    const noneKey = seenKey(who, 'none');
    let noneShown = false;   // at most once per page load, and the cap across loads
    const load = () => fetchMyPunch()
      .then(p => {
        if (!alive || !p) return;
        // Not this employee's department while the feature is piloted: no
        // popup, and stop asking — otherwise this 403s every five minutes
        // for the whole company.
        if (p === 'denied') { alive = false; window.clearInterval(t); return; }
        if (p.punchIn) { setShowNone(false); setPunchIn(p.punchIn); setPunchOut(p.punchOut); return; }
        // "No punch yet": at most twice per sign-in, once per page load.
        if (!p.message && !noneShown && !wasSeen(noneKey)) {
          noneShown = true; markSeen(noneKey); setShowNone(true);
        }
      })
      .catch(() => { /* no popup if the attendance system is down */ });
    // Declared before load() runs so the handler above can stop the polling.
    let t = 0;
    load();
    t = window.setInterval(load, 5 * 60_000);
    return () => { alive = false; window.clearInterval(t); };
  }, [employeeCode, test, punchIn === null]);  // eslint-disable-line react-hooks/exhaustive-deps

  const win = punchIn ? shiftWindow(punchIn) : null;
  const shiftEnd = win ? win.end : null;

  // 2. Bomb on open (once a day), siren when the shift is up.
  useEffect(() => {
    if (!punchIn || !shiftEnd) return;
    const inKey = seenKey(who, 'in'), doneKey = seenKey(who, 'done'), extraKey = seenKey(who, 'extra');
    const remaining = msUntil(shiftEnd);
    const timers: number[] = [];
    // Already punched out: the day is over. Only the "extra time" popup, and
    // only if they stayed past the shift (at least a minute).
    if (punchOut) {
      // Only for a completed shift: early minutes alone on a short day are not "stayed extra".
      if (punchOut >= shiftEnd && extraMs(punchIn, punchOut) >= 60_000 && (test || !wasSeen(extraKey))) {
        timers.push(window.setTimeout(() => { if (!test) markSeen(extraKey); setShowExtra(true); }, 0));
      }
      return () => timers.forEach(window.clearTimeout);
    }
    if (remaining <= 0) {
      if (test || (!wasSeen(doneKey) && !punchedOut)) {
        timers.push(window.setTimeout(() => { if (!test) markSeen(doneKey); setShowDone(true); }, 0));
      }
      return () => timers.forEach(window.clearTimeout);
    }
    if (test || !wasSeen(inKey)) {
      timers.push(window.setTimeout(() => { if (!test) markSeen(inKey); setShowIn(true); }, 0));
      timers.push(window.setTimeout(() => setBoom(true), 1700));   // fuse burns, then BOOM
    }
    const siren = window.setTimeout(() => {
      if (test || !wasSeen(doneKey)) { if (!test) markSeen(doneKey); setShowIn(false); setShowDone(true); }
    }, remaining);
    timers.push(siren);
    return () => timers.forEach(window.clearTimeout);
  }, [punchIn?.getTime(), punchOut?.getTime()]);  // eslint-disable-line react-hooks/exhaustive-deps

  // Live clock while the bomb popup (countdown) or the shift-complete popup
  // (extra time so far) is open.
  useEffect(() => {
    if (!showIn && !showDone) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [showIn, showDone]);

  const closeNone = () => setShowNone(false);
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

  if (!punchIn || !shiftEnd) {
    if (!showNone) return null;
    return (
      <>
        <style>{STYLES}</style>
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4" onClick={closeNone}>
          <div onClick={e => e.stopPropagation()} role="dialog" aria-label="No punch-in yet"
            className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200 overflow-hidden" style={{ animation: 'pp-in .3s ease-out' }}>
            <div className="bg-gradient-to-r from-slate-900 to-slate-800 px-5 py-3.5 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-400">Attendance</p>
                <p className="text-sm font-semibold text-white flex items-center gap-1.5 mt-0.5">
                  <CalendarDays className="w-3.5 h-3.5 text-slate-400" /> {today}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {test && <span className="text-[10px] font-bold tracking-wider bg-amber-400/15 text-amber-300 px-2 py-0.5 rounded">TEST</span>}
                <button onClick={closeNone} aria-label="Close" className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10"><X className="w-4 h-4" /></button>
              </div>
            </div>
            <div className="p-5">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 shrink-0 rounded-full bg-slate-50 ring-1 ring-slate-200 flex items-center justify-center">
                  <span className="text-3xl leading-none select-none opacity-60" style={{ animation: 'pp-shake .6s infinite' }}>💣</span>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Today's punch-in</p>
                  <p className="text-xl font-bold text-slate-900">Not recorded yet</p>
                  <p className="text-xs text-slate-500 mt-0.5">Your swipe hasn't reached the attendance system yet.</p>
                </div>
              </div>
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-[12px] text-slate-600 leading-relaxed">
                We'll keep checking every few minutes. As soon as your punch-in arrives, it will pop up here
                and show in <b>My Profile</b>.
              </div>
              <div className="mt-5 flex justify-end">
                <button onClick={closeNone} className="rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold px-5 py-2">Okay</button>
              </div>
            </div>
          </div>
        </div>
      </>
    );
  }

  const closeIn = () => setShowIn(false);
  const closeDone = () => setShowDone(false);
  const closeExtra = () => setShowExtra(false);

  const elapsedPct = Math.min(100, Math.max(0, ((now - win!.start.getTime()) / (SHIFT_MIN * 60_000)) * 100));
  const early = win!.earlyMs >= 60_000 ? win!.earlyMs : 0;
  const extra = punchOut ? extraMs(punchIn, punchOut) : 0;

  return (
    <>
      <style>{STYLES}</style>

      {showIn && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4" onClick={closeIn}>
          <div onClick={e => e.stopPropagation()} role="dialog" aria-label="Today's punch-in"
            className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200 overflow-hidden" style={{ animation: 'pp-in .3s ease-out' }}>
            {/* Header band */}
            <div className="bg-gradient-to-r from-slate-900 to-slate-800 px-5 py-3.5 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-400">Attendance</p>
                <p className="text-sm font-semibold text-white flex items-center gap-1.5 mt-0.5">
                  <CalendarDays className="w-3.5 h-3.5 text-slate-400" /> {today}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {test && <span className="text-[10px] font-bold tracking-wider bg-amber-400/15 text-amber-300 px-2 py-0.5 rounded">TEST</span>}
                <button onClick={closeIn} aria-label="Close" className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10"><X className="w-4 h-4" /></button>
              </div>
            </div>

            <div className="p-5">
              <div className="flex items-center gap-4">
                {/* Badge: the bomb drops in, its fuse burns, then it turns into the punch-in mark */}
                <div className="relative w-16 h-16 shrink-0 rounded-full bg-amber-50 ring-1 ring-amber-200 flex items-center justify-center">
                  {!boom ? (
                    <span className="text-3xl leading-none select-none" style={{ animation: 'pp-drop .6s ease-out, pp-shake .3s .6s infinite' }}>💣</span>
                  ) : (
                    <>
                      <span className="absolute inset-0 rounded-full bg-amber-300" style={{ animation: 'pp-ring .7s ease-out forwards' }} />
                      <LogIn className="relative w-7 h-7 text-amber-600" style={{ animation: 'pp-boom .4s ease-out' }} />
                    </>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{boom ? 'Punched in at' : 'Checking your punch-in'}</p>
                  {boom
                    ? <p className="text-3xl font-bold text-slate-900 tabular-nums" style={{ animation: 'pp-in .3s ease-out' }}>{to12(punchIn)}</p>
                    : <div className="mt-1.5 h-7 w-32 rounded-md bg-slate-100 animate-pulse" />}
                </div>
              </div>

              {boom && (
                <div style={{ animation: 'pp-in .35s ease-out' }}>
                  {/* Shift progress */}
                  <div className="mt-5">
                    <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                      <span>Shift progress</span><span className="tabular-nums">{Math.floor(elapsedPct)}%</span>
                    </div>
                    <div className="mt-1.5 h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-amber-500 transition-all duration-700" style={{ width: `${elapsedPct}%` }} />
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-3 divide-x divide-slate-200 rounded-xl border border-slate-200 bg-slate-50/60">
                    {[
                      { icon: LogIn, label: 'Punch in', value: to12(punchIn) },
                      { icon: LogOut, label: 'Shift ends', value: to12(shiftEnd) },
                      { icon: Timer, label: 'Time left', value: left(shiftEnd.getTime() - now) },
                    ].map(c => (
                      <div key={c.label} className="px-3 py-2.5">
                        <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500"><c.icon className="w-3 h-3" /> {c.label}</p>
                        <p className="mt-0.5 text-[15px] font-bold text-slate-900 tabular-nums">{c.value}</p>
                      </div>
                    ))}
                  </div>

                  {early > 0 && (
                    <p className="mt-3 rounded-lg bg-emerald-50 ring-1 ring-emerald-100 px-3 py-2 text-[12px] font-semibold text-emerald-700">
                      You came in {dur(early)} before 9:30 AM. That counts as extra time; your 8 h 30 min shift runs from 9:30 AM.
                    </p>
                  )}

                  <div className="mt-5 flex items-center justify-between gap-3">
                    <p className="text-[11px] text-slate-400 flex items-center gap-1"><Clock className="w-3 h-3" /> Shift: 8 h 30 min from 9:30 AM</p>
                    <button onClick={closeIn} className="rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold px-5 py-2">Got it</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {showDone && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4" onClick={closeDone}>
          <div onClick={e => e.stopPropagation()} role="dialog" aria-label="Shift complete"
            className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200 overflow-hidden" style={{ animation: 'pp-in .3s ease-out' }}>
            {/* Siren light bar */}
            <div className="h-1.5" style={{ animation: 'pp-bar .6s infinite' }} />
            <div className="px-5 pt-4 flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-red-600">Attendance · Shift complete</p>
              <div className="flex items-center gap-2">
                {test && <span className="text-[10px] font-bold tracking-wider bg-slate-100 text-slate-600 px-2 py-0.5 rounded">TEST</span>}
                <button onClick={closeDone} aria-label="Close" className="p-1.5 rounded-md text-slate-400 hover:bg-slate-100"><X className="w-4 h-4" /></button>
              </div>
            </div>

            <div className="p-5 pt-3">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 shrink-0 rounded-full bg-red-50 ring-1 ring-red-200 flex items-center justify-center" style={{ animation: 'pp-glow 1.2s infinite' }}>
                  <span className="text-3xl leading-none select-none">🚨</span>
                </div>
                <div>
                  <p className="text-2xl font-bold text-slate-900">Your shift is complete</p>
                  <p className="text-sm text-slate-500 mt-0.5">You have completed 8 h 30 min today.</p>
                </div>
              </div>

              {/* No "extra time" here: there is no punch-out yet, and the clock
                  running past the shift end is not extra work (the punch-out
                  may simply not have reached HRMS). Extra time is shown only
                  from a real punch-out, in the Extra time popup. */}
              <div className="mt-5 grid grid-cols-2 divide-x divide-slate-200 rounded-xl border border-slate-200 bg-slate-50/60">
                <div className="px-4 py-3">
                  <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500"><LogIn className="w-3 h-3" /> Punched in</p>
                  <p className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">{to12(punchIn)}</p>
                </div>
                <div className="px-4 py-3">
                  <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500"><CheckCircle2 className="w-3 h-3 text-emerald-600" /> Shift ended</p>
                  <p className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">{to12(shiftEnd)}</p>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between gap-3">
                <p className="text-[11px] text-slate-400">Remember to punch out before you leave.</p>
                <button onClick={closeDone} className="rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold px-5 py-2">Okay</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showExtra && punchOut && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4" onClick={closeExtra}>
          <div onClick={e => e.stopPropagation()} role="dialog" aria-label="Extra time today"
            className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200 overflow-hidden" style={{ animation: 'pp-in .3s ease-out' }}>
            <div className="bg-gradient-to-r from-emerald-800 to-emerald-600 px-5 py-3.5 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-200">Attendance · Extra time</p>
                <p className="text-sm font-semibold text-white flex items-center gap-1.5 mt-0.5">
                  <CalendarDays className="w-3.5 h-3.5 text-emerald-200" /> {today}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {test && <span className="text-[10px] font-bold tracking-wider bg-white/15 text-white px-2 py-0.5 rounded">TEST</span>}
                <button onClick={closeExtra} aria-label="Close" className="p-1.5 rounded-md text-emerald-100 hover:text-white hover:bg-white/10"><X className="w-4 h-4" /></button>
              </div>
            </div>

            <div className="p-5">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 shrink-0 rounded-full bg-emerald-50 ring-1 ring-emerald-200 flex items-center justify-center" style={{ animation: 'pp-boom .5s ease-out' }}>
                  <Award className="w-8 h-8 text-emerald-600" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">You stayed extra today</p>
                  <p className="text-3xl font-bold text-emerald-700 tabular-nums">+{dur(extra)}</p>
                  <p className="text-xs text-slate-500">beyond your 8 h 30 min shift. Thank you for the extra effort.</p>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-px rounded-xl border border-slate-200 bg-slate-200 overflow-hidden">
                {[
                  { icon: LogIn, label: 'Punched in', value: to12(punchIn) },
                  { icon: LogOut, label: 'Punched out', value: to12(punchOut) },
                  { icon: Clock, label: 'Total worked', value: dur(punchOut.getTime() - punchIn.getTime()) },
                  { icon: Hourglass, label: 'Extra time', value: `+${dur(extra)}`, hi: true },
                ].map(c => (
                  <div key={c.label} className={`px-4 py-3 ${c.hi ? 'bg-emerald-50' : 'bg-slate-50'}`}>
                    <p className={`flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider ${c.hi ? 'text-emerald-700' : 'text-slate-500'}`}><c.icon className="w-3 h-3" /> {c.label}</p>
                    <p className={`mt-0.5 text-lg font-bold tabular-nums ${c.hi ? 'text-emerald-700' : 'text-slate-900'}`}>{c.value}</p>
                  </div>
                ))}
              </div>

              <div className="mt-5 flex items-center justify-between gap-3">
                <p className="text-[11px] text-slate-400">
                  Shift {to12(win!.start)}–{to12(shiftEnd)}{early > 0 ? ` · ${dur(early)} before 9:30 AM` : ''}
                  {punchOut.getTime() - shiftEnd.getTime() >= 60_000 ? ` · ${dur(punchOut.getTime() - shiftEnd.getTime())} after the shift` : ''}.
                </p>
                <button onClick={closeExtra} className="shrink-0 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-5 py-2">Okay</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
