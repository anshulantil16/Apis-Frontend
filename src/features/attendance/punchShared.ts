/* Shared by the punch popup and the "Today's attendance" fields in My
   Profile: both read the signed-in employee's OWN punch for today from
   /api/attendance/my-punch/ (the server takes the employee from the
   session, never from the request). */
import { apiFetch } from '../portal/session';
import { apiBase } from '../../apiBase';

export const SHIFT_MIN = 8 * 60 + 30;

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

export type PunchTestMode = '1' | 'extra' | 'none';

/** ?punchTest=1 / extra / none in the address: pretend data, nothing fetched. */
export function punchTestMode(): PunchTestMode | null {
  if (typeof window === 'undefined') return null;
  const m = new URLSearchParams(window.location.search).get('punchTest');
  return m === '1' || m === 'extra' || m === 'none' ? m : null;
}

/** The pretend punch for a test mode, fixed at page load so the popup and
 *  the profile show the same times. */
const LOADED_AT = Date.now();
export function testPunch(mode: PunchTestMode): { punchIn: Date | null; punchOut: Date | null } {
  if (mode === 'none') return { punchIn: null, punchOut: null };
  return mode === 'extra'
    ? { punchIn: new Date(LOADED_AT - (SHIFT_MIN + 42) * 60_000), punchOut: new Date(LOADED_AT - 2 * 60_000) }
    : { punchIn: new Date(LOADED_AT - (SHIFT_MIN * 60 - 15) * 1000), punchOut: null };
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
