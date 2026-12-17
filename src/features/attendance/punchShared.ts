/* Shared by the punch popup and the "Today's attendance" fields in My
   Profile: both read the signed-in employee's OWN punch for today from
   /api/attendance/my-punch/ (the server takes the employee from the
   session, never from the request). */
import { apiFetch } from '../portal/session';
import { apiBase } from '../../apiBase';

export const SHIFT_MIN = 8 * 60 + 30;
/** The shift never starts before 09:30. Punching in earlier does not start
 *  it earlier; those minutes count as extra time. */
export const SHIFT_START_MIN = 9 * 60 + 30;

export interface MyPunch { date: string; inTime: string; outTime: string; shiftEnd: string; shiftMinutes: number; message?: string }

export const to12 = (d: Date) => d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase();

/** 'HH:MM' today → Date. */
export function todayAt(hhmm: string): Date | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '');
  if (!m) return null;
  const d = new Date(); d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  return d;
}

/** A countdown as "2h 5m" / "4m 10s" / "9s". */
export function left(ms: number) {
  if (ms <= 0) return '0m';
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}h ${m}m` : m ? `${m}m ${sec}s` : `${sec}s`;
}

/** A length of time as "9h 12m" / "40m". */
export function dur(ms: number) {
  const mins = Math.max(0, Math.floor(ms / 60_000)), h = Math.floor(mins / 60), m = mins % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}

export type PunchTestMode = '1' | 'extra' | 'early' | 'none';

/** ?punchTest=1 / extra / none in the address: pretend data, nothing fetched. */
export function punchTestMode(): PunchTestMode | null {
  if (typeof window === 'undefined') return null;
  const m = new URLSearchParams(window.location.search).get('punchTest');
  return m === '1' || m === 'extra' || m === 'early' || m === 'none' ? m : null;
}

/** The pretend punch for a test mode, fixed at page load so the popup and
 *  the profile show the same times. */
const LOADED_AT = Date.now();
export function testPunch(mode: PunchTestMode): { punchIn: Date | null; punchOut: Date | null } {
  if (mode === 'none') return { punchIn: null, punchOut: null };
  if (mode === 'early') {   // in at 09:00, out at 18:20: 30m early + 20m late = 50m extra
    const at = (h: number, m: number) => { const d = new Date(LOADED_AT); d.setHours(h, m, 0, 0); return d; };
    return { punchIn: at(9, 0), punchOut: at(18, 20) };
  }
  return mode === 'extra'
    ? { punchIn: new Date(LOADED_AT - (SHIFT_MIN + 42) * 60_000), punchOut: new Date(LOADED_AT - 2 * 60_000) }
    : { punchIn: new Date(LOADED_AT - (SHIFT_MIN * 60 - 15) * 1000), punchOut: null };
}

/** When today's shift starts and ends for this punch-in, and how much of the
 *  morning before 09:30 was extra. ?punchTest=1 / extra keep their pretend
 *  times by starting the shift at the punch-in itself. */
export function shiftWindow(punchIn: Date): { start: Date; end: Date; earlyMs: number } {
  const mode = punchTestMode();
  const nineThirty = new Date(punchIn); nineThirty.setHours(0, SHIFT_START_MIN, 0, 0);
  const start = mode === '1' || mode === 'extra' || punchIn > nineThirty ? punchIn : nineThirty;
  return { start, end: new Date(start.getTime() + SHIFT_MIN * 60_000), earlyMs: start.getTime() - punchIn.getTime() };
}

/** Extra time for a finished day: before 09:30 plus after the shift end. */
export function extraMs(punchIn: Date, punchOut: Date): number {
  const w = shiftWindow(punchIn);
  return w.earlyMs + Math.max(0, punchOut.getTime() - w.end.getTime());
}

/** Today's punch from the server.
 *
 *  'denied' means the server will not answer this employee at all — while the
 *  feature is being piloted it serves only certain departments (the list is on
 *  the server, deliberately not copied here, so there is one of it). Callers
 *  must render NOTHING for 'denied': an error box saying "couldn't load your
 *  punch" would put the feature on screen for exactly the people it is being
 *  kept from. `null` is the different case of "it broke, try later".
 */
export async function fetchMyPunch(): Promise<{ punchIn: Date | null; punchOut: Date | null; message?: string } | 'denied' | null> {
  const r = await apiFetch(`${apiBase()}/api/attendance/my-punch/`);
  if (r.status === 403) return 'denied';
  if (!r.ok) return null;
  const p: MyPunch = await r.json();
  return { punchIn: todayAt(p.inTime), punchOut: todayAt(p.outTime), message: p.message };
}

/** Milliseconds from now until `d` (negative once it has passed). */
export const msUntil = (d: Date) => d.getTime() - Date.now();
