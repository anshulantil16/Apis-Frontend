/* Shared primitives for Help Desk — formatting, animated components, and the
   "live radar" visual language (cyan/violet accents on a light control-room
   background, radar sweeps, pulsing live-status dots). Deliberately distinct
   from SalesIQ's warm honey theme — this is a live-ops tool, not a
   data-analysis one — while staying light per the house style. */
import { useState, useEffect, useRef } from 'react';
import { Users2 } from 'lucide-react';
import { apiBase } from '../../apiBase';
import { getToken as portalToken } from '../portal/session';

export const _API_BASE = apiBase();
export const API = `${_API_BASE}/api/roompulse`;

/* Ticket attachments come back as a root-relative, signed path
   (/api/roompulse/attachments/<token>/), not an absolute URL: the server
   cannot reliably know its own public address from behind the proxy, and the
   absolute one it used to guess pointed somewhere the browser could not
   reach. The frontend does know, so it joins the two here. Absolute URLs are
   still accepted so an older response does not break. */
export const fileHref = (url: string) =>
  !url ? '' : /^https?:\/\//i.test(url) ? url : `${_API_BASE}${url}`;

export const SESSION_KEY = 'roompulse_session';
export type Role = 'employee' | 'admin' | 'it_support' | 'super_admin';
export interface Session {
  email: string; name: string; role: Role; token: string; ts: number;
  /* The intranet token this session was derived from, on a session that has
     no token of its own. See loadSession. */
  via?: string;
}

export function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s?.email || Date.now() - (s.ts || 0) > 12 * 60 * 60 * 1000) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    // A session with no token of its own was handed over by the intranet
    // (see ensureSession). It is only as alive as the intranet session
    // behind it: once that is gone, this copy identifies nobody, and keeping
    // it would render the page as that person while every call it makes is
    // refused.
    if (!s.token && !portalToken()) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    // And it belongs to the intranet session it came from, not to the
    // browser. A shared laptop gets signed out and signed in as somebody
    // else; without this the next person opens Help Desk and is shown the
    // previous one's name, tickets and queue.
    if (s.via && s.via !== portalToken()) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    return s;
  } catch { return null; }
}
export const saveSession = (s: Omit<Session, 'ts'>) =>
  localStorage.setItem(SESSION_KEY, JSON.stringify({ ...s, ts: Date.now() }));
export const clearSession = () => localStorage.removeItem(SESSION_KEY);

/* Every AdminPulse call goes through here.
 *
 * The server used to take the caller's word for who they were — each request
 * carried an `email` field and was believed — so the sign-in bought nothing
 * and anybody could act as anybody. Identity is now the token minted when the
 * OTP was verified, sent in a header; the server looks it up rather than
 * reading a name off the request body.
 *
 * Nothing calls fetch directly any more, so there is no call site that can
 * quietly forget to identify itself. */
export async function rpFetch(url: string, init: RequestInit = {},
                              opts: { allowUnauthorised?: boolean } = {}) {
  const token = loadSession()?.token || '';
  const isForm = typeof FormData !== 'undefined' && init.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) headers['X-AdminPulse-Session'] = token;
  // The intranet session, for the person who reached Help Desk from the
  // dashboard and never saw a sign-in screen here. The server tries the
  // Help Desk token first and only falls back to this, so an OTP session
  // behaves exactly as it did; see roompulse/views/auth.session_email.
  if (!headers['Authorization']) {
    const pt = portalToken();
    if (pt) headers['Authorization'] = `Bearer ${pt}`;
  }
  if (!isForm && init.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(url, { ...init, headers });
  // The token has a 12-hour life and can be revoked; when it is gone the
  // honest thing is to send them back to the sign-in screen rather than
  // render a page full of empty panels.
  //
  // `allowUnauthorised` is for the one call that ASKS whether this person is
  // signed in -- the dashboard hand-off in HelpDeskPage. Reloading on its
  // 401 would reload forever: the reload asks again, is refused again, and
  // reloads again, with the sign-in screen never getting a frame to render.
  if (res.status === 401 && !opts.allowUnauthorised) {
    clearSession();
    if (typeof window !== 'undefined') window.location.reload();
  }
  return res;
}

/* Who the server says is calling. The one authority on identity here. */
let whoInFlight: Promise<{ email: string; name: string; role: Role } | null> | null = null;
function whoAmI() {
  if (!whoInFlight) {
    whoInFlight = rpFetch(`${API}/me/`, {}, { allowUnauthorised: true })
      .then(async r => {
        if (!r.ok) return null;
        const d = await r.json();
        if (!d?.email || !d?.role) return null;
        return { email: d.email as string, name: (d.name || '') as string, role: d.role as Role };
      })
      .catch(() => null)
      // One flight per page load: ensureSession is called from the Help Desk
      // page and from Ask APIS, and they must not race to a different answer.
      .finally(() => { setTimeout(() => { whoInFlight = null; }, 0); });
  }
  return whoInFlight;
}

/* The session to work with, reconciled with the intranet sign-in.
 *
 * Help Desk is reached from the dashboard, by somebody the portal has already
 * identified. Asking them for an address and a mailed code at that point is a
 * second door to the same building, and the slow one is the inner door. So a
 * missing Help Desk session is derived from the intranet one.
 *
 * It also settles the harder case: a Help Desk session that is PRESENT but
 * belongs to somebody else. These sessions last twelve hours and live in the
 * browser, so on a shared laptop the next person signs in to the dashboard as
 * themselves and Help Desk still shows the previous person. The server now
 * resolves such a request to the dashboard identity
 * (roompulse/views/auth.session_email), so asking it who is calling is what
 * detects the mismatch -- and what the page then renders as.
 *
 * Nothing about anyone's rights is taken from the browser: the role is
 * whatever the server resolved from the same roster the OTP path reads, so
 * this changes who has to sign in, never who may do what.
 *
 * `token` is empty on a derived session: rpFetch then identifies each call
 * with the intranet's own Bearer token, and the empty token is also what
 * tells the page this person did not sign in here and cannot sign out here
 * either. `via` pins it to the intranet session it came from.
 *
 * Returns null for somebody with no intranet session and no Help Desk one, or
 * for a dashboard user without the Help Desk tile granted -- both of whom
 * still have the OTP screen.
 */
export async function ensureSession(): Promise<Session | null> {
  const existing = loadSession();
  const pt = portalToken();
  // Nobody signed in to the dashboard: an OTP session stands on its own, and
  // without one there is nothing to derive from.
  if (!pt) return existing;

  const who = await whoAmI();
  // The server could not say -- offline, or this dashboard user has no Help
  // Desk tile. An OTP session in hand is still a real sign-in; drop it only
  // when it names somebody other than the dashboard user, which is the one
  // case we cannot tell apart here, so leave that to rpFetch's 401.
  if (!who) return existing;

  if (existing && existing.email === who.email) {
    // Same person. Keep their own token, but refresh name and role in case
    // either changed in HRMS or on the roster since they signed in.
    if (existing.name === who.name && existing.role === who.role) return existing;
    const same = { ...existing, name: who.name, role: who.role };
    saveSession(same);
    return { ...same, ts: Date.now() };
  }

  // Either there was no session, or it was somebody else's. Whatever token it
  // carried is not this person's, so the new one is derived.
  const full = { email: who.email, name: who.name, role: who.role, token: '', via: pt };
  saveSession(full);
  return { ...full, ts: Date.now() };
}

export const ROLE_LABEL: Record<Role, string> = {
  employee: 'Employee', admin: 'Admin', it_support: 'IT Support', super_admin: 'Super Admin',
};

/* ── animated counter ───────────────────────────────────────────────────── */
export function useCountUp(target: number, duration = 800) {
  const [val, setVal] = useState(0);
  const fromRef = useRef(0);
  useEffect(() => {
    const from = fromRef.current;
    const delta = target - from;
    if (delta === 0) { setVal(target); return; }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / duration);
      const e = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);
      setVal(from + delta * e);
      if (p < 1) raf = requestAnimationFrame(tick);
      else fromRef.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return val;
}
export function Counter({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const v = useCountUp(value || 0);
  return <>{v.toFixed(decimals)}</>;
}

/* ── staggered reveal ───────────────────────────────────────────────────── */
export function Reveal({ delay = 0, children, className = '' }:
  { delay?: number; children: any; className?: string }) {
  return (
    <div className={`rp-reveal ${className}`} style={{ animationDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}

/* ── live status pill ───────────────────────────────────────────────────── */
const STATUS_META: Record<string, { label: string; dot: string; text: string; bg: string; ring: string }> = {
  occupied: { label: 'Occupied', dot: 'bg-rose-500', text: 'text-rose-600', bg: 'bg-rose-50', ring: 'ring-rose-200' },
  upcoming: { label: 'Starting soon', dot: 'bg-amber-500', text: 'text-amber-600', bg: 'bg-amber-50', ring: 'ring-amber-200' },
  free:     { label: 'Free', dot: 'bg-emerald-500', text: 'text-emerald-600', bg: 'bg-emerald-50', ring: 'ring-emerald-200' },
};
const STATUS_GLOW: Record<string, string> = {
  occupied: 'rgba(244,63,94,.4)', upcoming: 'rgba(245,158,11,.4)', free: 'rgba(16,185,129,.35)',
};
export function StatusPill({ status }: { status: string }) {
  const m = STATUS_META[status] || STATUS_META.free;
  return (
    <span className={`rp-pop-in inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px]
                      font-black uppercase tracking-wide ring-1 ${m.bg} ${m.text} ${m.ring}`}
      style={{ '--rp-glow': STATUS_GLOW[status] || STATUS_GLOW.free } as any}>
      <span className={`relative w-1.5 h-1.5 rounded-full ${m.dot}`}>
        {status !== 'free' && <span className={`rp-ping absolute inset-0 rounded-full ${m.dot}`} />}
      </span>
      {m.label}
    </span>
  );
}
export { STATUS_META };

/* ── glass panel ────────────────────────────────────────────────────────── */
export function Panel({ title, icon: Icon, subtitle, right, children, delay = 0, className = '' }: any) {
  return (
    <Reveal delay={delay} className={className}>
      <div className="group relative rounded-2xl bg-white/90 backdrop-blur-xl border border-slate-200
                      shadow-sm p-5 h-full transition-all duration-300
                      hover:border-cyan-200 hover:shadow-xl hover:shadow-cyan-500/[0.06] hover:-translate-y-0.5">
        <div className="flex items-start justify-between mb-4 gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {Icon && (
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-50 to-violet-50
                              ring-1 ring-slate-200 flex items-center justify-center flex-shrink-0
                              transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6">
                <Icon className="w-4 h-4 text-cyan-600" />
              </div>
            )}
            <div className="min-w-0">
              <h3 className="text-sm font-black text-slate-800 tracking-tight">{title}</h3>
              {subtitle && <p className="text-[11px] text-slate-400">{subtitle}</p>}
            </div>
          </div>
          {right}
        </div>
        {children}
      </div>
    </Reveal>
  );
}

export const Skel = ({ className = '' }: { className?: string }) => (
  <div className={`rp-shimmer rounded-xl bg-slate-100 ${className}`} />
);

export const Empty = ({ msg, icon: Icon = Users2 }: { msg: string; icon?: any }) => (
  <div className="flex flex-col items-center justify-center py-10 text-slate-300">
    <Icon className="w-8 h-8 mb-2" />
    <p className="text-[12px] font-semibold text-slate-400 text-center max-w-xs">{msg}</p>
  </div>
);

/* ── purpose badge ──────────────────────────────────────────────────────── */
export const PURPOSE_LABEL: Record<string, string> = {
  client_meeting: 'Client Meeting', internal_meeting: 'Internal Team Meeting',
  interview: 'Interview', training: 'Training / Workshop', board_meeting: 'Board Meeting',
  presentation: 'Presentation', vendor_meeting: 'Vendor Meeting', erp_meeting: 'ERP Meeting', other: 'Other',
};
export const PURPOSE_COLOUR: Record<string, string> = {
  client_meeting: '#f59e0b', internal_meeting: '#6366f1', interview: '#ec4899',
  training: '#10b981', board_meeting: '#ef4444', presentation: '#06b6d4',
  vendor_meeting: '#8b5cf6', erp_meeting: '#0ea5e9', other: '#94a3b8',
};

/* ── 12-hour clock ─────────────────────────────────────────────────────
   The API sends 24-hour "14:00" (and the timeline maths uses it); people
   read "2:00 PM". Use these wherever a time is shown. */
export const to12 = (t?: string | null): string => {
  if (!t) return '';
  const [h, m = '00'] = t.split(':');
  const hr = Number(h);
  if (Number.isNaN(hr)) return t;
  return `${hr % 12 || 12}:${m.slice(0, 2)} ${hr < 12 ? 'AM' : 'PM'}`;
};
export const span12 = (a?: string | null, b?: string | null) => `${to12(a)}–${to12(b)}`;
/** An hour 0–23 as "2 PM". */
export const hour12 = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;

/* ── resource/item request badges — everything Admin covers that isn't IT
   (that lives on the ticket side — see TICKET_CATEGORY_LABEL in
   HelpDeskTickets.tsx). Keys mirror ResourceRequest.CATEGORY_CHOICES. ── */
export const CATEGORY_LABEL: Record<string, string> = {
  stationery_office_supplies: 'Stationery & Office Supplies',
  housekeeping: 'Housekeeping',
  pantry_refreshments: 'Pantry & Refreshments',
  furniture_seating: 'Furniture & Seating',
  facility_maintenance: 'Facility Maintenance',
  electricity_lighting: 'Electricity & Lighting',
  plumbing: 'Plumbing',
  security_access: 'Security & Access',
  id_card_employee_badge: 'ID Card / Employee Badge',
  courier_dispatch: 'Courier & Dispatch',
  travel_accommodation: 'Travel & Accommodation',
  cab_transportation: 'Cab / Transportation',
  meeting_room: 'Meeting Room',
  office_equipment: 'Office Equipment',
  printing_photocopy: 'Printing & Photocopy',
  events_administration: 'Events & Administration',
  vendor_service_request: 'Vendor / Service Request',
  workplace_safety: 'Workplace Safety',
  general_administration: 'General Administration',
  other: 'Other',
};
export const CATEGORY_COLOUR: Record<string, string> = {
  stationery_office_supplies: '#0891b2',
  housekeeping: '#10b981',
  pantry_refreshments: '#f59e0b',
  furniture_seating: '#b45309',
  facility_maintenance: '#64748b',
  electricity_lighting: '#eab308',
  plumbing: '#3b82f6',
  security_access: '#e11d48',
  id_card_employee_badge: '#8b5cf6',
  courier_dispatch: '#f97316',
  travel_accommodation: '#0ea5e9',
  cab_transportation: '#6366f1',
  meeting_room: '#14b8a6',
  office_equipment: '#a855f7',
  printing_photocopy: '#d946ef',
  events_administration: '#ec4899',
  vendor_service_request: '#84cc16',
  workplace_safety: '#ef4444',
  general_administration: '#6b7280',
  other: '#94a3b8',
};
export const URGENCY_LABEL: Record<string, string> = {
  low: 'Low', normal: 'Normal', urgent: 'Urgent',
};
export const URGENCY_COLOUR: Record<string, string> = {
  low: '#64748b', normal: '#0891b2', urgent: '#e11d48',
};

/* Shared across all three request types (room bookings, item requests, IT
   tickets) — the union of every status any of them can have, so one badge
   map covers all in the unified My Requests / Approvals views. `in_progress`
   and `closed` only apply to tickets; the rest are shared. */
export const REQUEST_STATUS_BADGE: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-600 ring-amber-200',
  approved: 'bg-emerald-50 text-emerald-600 ring-emerald-200',
  fulfilled: 'bg-cyan-50 text-cyan-700 ring-cyan-200',
  in_progress: 'bg-sky-50 text-sky-600 ring-sky-200',
  closed: 'bg-emerald-50 text-emerald-600 ring-emerald-200',
  rejected: 'bg-rose-50 text-rose-600 ring-rose-200',
  cancelled: 'bg-slate-50 text-slate-400 ring-slate-200',
  // Nobody turned it down -- the slot came and went unanswered. Grey like
  // cancelled rather than red like rejected, because no one decided
  // anything, and that difference is the whole point of the state.
  expired: 'bg-slate-100 text-slate-500 ring-slate-300',
};

export const fmtTime = (t: string) => t; // already HH:MM from the API
export const fmtDate = (d: string) =>
  new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

// yyyy-mm-dd for a Date, read from its LOCAL fields. toISOString() reads UTC,
// which between midnight and 5:30 AM IST is still yesterday - so "today", and
// day-shifting arithmetic built on it, would silently land a day off.
export const isoLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/* Shared page-scoped keyframes — one <style> block, imported by every screen
   in this feature so the whole app doesn't carry unused animation CSS. */

/* ── Who should handle this? ──────────────────────────────────────
   Two or three people share each desk, so every request names one of them
   and lands on that person's screen alone. The list is the roster the super
   admin keeps — /desk-staff/ is that roster reduced to a name and an
   address, which is all a dropdown needs.

   Required, so it opens unset rather than on whoever happens to be first:
   a pre-picked name is a name nobody chose. ────────────────────── */
export type Location = 'ho' | 'plant';
export type DeskPerson = { email: string; name: string; location?: '' | Location };

export const LOCATION_LABEL: Record<Location, string> = { ho: 'HO (Head Office)', plant: 'Plant' };

/* ?helpdeskLocationTest=1 | admin | it: the pickers show the pretend roster
   below instead of the real one, so the HO / Plant split can be seen without
   setting the roster up. `admin` / `it` also open the Support Ticket form on
   that tab (the Admin Ticket tab is shown even to an admin in this mode).
   Submitting is refused in this mode (these are not real addresses). */
const LOCATION_TEST_MODE = typeof window !== 'undefined'
  ? new URLSearchParams(window.location.search).get('helpdeskLocationTest') : null;
export const LOCATION_TEST = LOCATION_TEST_MODE === '1' || LOCATION_TEST_MODE === 'admin' || LOCATION_TEST_MODE === 'it';
export const LOCATION_TEST_TAB: 'admin' | 'it' | null =
  LOCATION_TEST_MODE === 'admin' || LOCATION_TEST_MODE === 'it' ? LOCATION_TEST_MODE : null;
const TEST_ROSTER: Record<'it' | 'admin', DeskPerson[]> = {
  it: [
    { email: 'test-ho-it-1', name: 'Devender Kumar', location: 'ho' },
    { email: 'test-ho-it-2', name: 'Kunal Parewa', location: 'ho' },
    { email: 'test-plant-it-1', name: 'Ravi Sharma', location: 'plant' },
  ],
  admin: [
    { email: 'test-ho-admin-1', name: 'Kanchan Juneja', location: 'ho' },
    { email: 'test-ho-admin-2', name: 'Shobhit Verma', location: 'ho' },
    { email: 'test-plant-admin-1', name: 'Amandeep', location: 'plant' },
    { email: 'test-plant-admin-2', name: 'Praveen Sharma', location: 'plant' },
  ],
};

/** HO or Plant, for the IT ticket and admin request forms. */
export function LocationPicker({ value, onChange, labelCls, inputCls }: {
  value: '' | Location; onChange: (v: Location) => void; labelCls?: string; inputCls?: string;
}) {
  return (
    <div>
      <label className={labelCls || "text-[11px] font-black text-slate-500 uppercase tracking-wide"}>Location</label>
      <select className={inputCls} value={value} required
        onChange={e => onChange(e.target.value as Location)}>
        <option value="" disabled>HO or Plant…</option>
        <option value="ho">{LOCATION_LABEL.ho}</option>
        <option value="plant">{LOCATION_LABEL.plant}</option>
      </select>
    </div>
  );
}

export function useDeskStaff(desk: 'it' | 'admin') {
  const [people, setPeople] = useState<DeskPerson[]>(() => (LOCATION_TEST ? TEST_ROSTER[desk] : []));
  const [err, setErr] = useState('');
  useEffect(() => {
    if (LOCATION_TEST) return;
    let live = true;
    rpFetch(`${API}/desk-staff/?desk=${desk}`)
      .then(r => r.json())
      .then(d => { if (live) setPeople(d.results || []); })
      .catch(() => { if (live) setErr('Could not load the list.'); });
    return () => { live = false; };
  }, [desk]);
  return { people, err };
}

export function AssigneePicker({ desk, value, onChange, label, labelCls, inputCls, location, needLocation }: {
  desk: 'it' | 'admin';
  value: string;
  onChange: (email: string) => void;
  label?: string;
  // Each form has its own look; the picker borrows it rather than importing
  // a third one into the middle of somebody else's layout.
  labelCls?: string;
  inputCls?: string;
  /** HO / Plant: offer only the people for that place (their roster
   *  location, set by the Super Admin under Manage). People whose location
   *  is not set yet are offered for both, so nobody drops off the list while
   *  the roster is being filled in -- the server applies the same rule. */
  location?: '' | Location;
  /** True on forms that ask HO / Plant: stay empty until it is answered. */
  needLocation?: boolean;
}) {
  const { people: all, err } = useDeskStaff(desk);
  const waiting = !!needLocation && !location;
  const people = waiting ? [] : !location ? all
    : all.filter(p => !p.location || p.location === location);
  // A person chosen for HO is not valid once Plant is picked: clear it
  // rather than submit a name the list no longer shows.
  useEffect(() => {
    if (value && !people.some(p => p.email === value)) onChange('');
  }, [location]);  // eslint-disable-line react-hooks/exhaustive-deps
  const cls = inputCls
    || "w-full px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-800 text-sm "
     + "focus:outline-none focus:border-cyan-400 focus:ring-4 focus:ring-cyan-400/10";
  return (
    <div>
      <label className={labelCls || "text-[11px] font-black text-slate-500 uppercase tracking-wide"}>
        {label || (desk === 'it' ? 'Who in IT should handle this?' : 'Which admin should handle this?')}
      </label>
      <select className={cls} value={value} onChange={e => onChange(e.target.value)} required disabled={waiting}>
        <option value="" disabled>{waiting ? 'Choose HO or Plant first…' : 'Choose a person…'}</option>
        {people.map(p => <option key={p.email} value={p.email}>{p.name}</option>)}
      </select>
      {err && <p className="text-[11px] text-rose-600 mt-1">{err}</p>}
      {!err && !waiting && !people.length && (
        <p className="text-[11px] text-amber-600 mt-1">
          {location ? `Nobody is set up for ${LOCATION_LABEL[location]} on this desk yet`
                    : 'Nobody is set up on this desk yet'} — a Super Admin adds them under Manage.
        </p>
      )}
    </div>
  );
}

/* ── Passing work to the right person ──────────────────────────────────────
   Whoever raised this picked one name off a list, and they were guessing.
   When they guessed wrong the only ways out were to answer it anyway or to
   leave it sitting, and a request sitting with the wrong person looks exactly
   like one nobody has got to yet.

   Folded away until asked for, because the common case is still to approve or
   reject: an open form beside every row would make passing it on look like
   the expected move. ───────────────────────────────────────────────────── */
export function TransferControl({ desk, currentEmail, onTransfer, busy }: {
  desk: 'it' | 'admin';
  // Whoever has it now, so they are not offered as somewhere to send it.
  currentEmail?: string;
  onTransfer: (toEmail: string, reason: string) => Promise<void> | void;
  busy?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState('');
  const [why, setWhy] = useState('');
  const { people, err } = useDeskStaff(desk);
  const others = people.filter(
    p => p.email.toLowerCase() !== (currentEmail || '').toLowerCase());
  const ready = !!to && !!why.trim();

  if (!open) {
    return (
      <button onClick={() => setOpen(true)}
        className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px]
                   font-black text-slate-500 hover:border-violet-300 hover:text-violet-600
                   transition-colors">
        Pass to someone else
      </button>
    );
  }

  return (
    <div className="w-full rounded-xl bg-violet-50/60 ring-1 ring-violet-200 p-3 space-y-2">
      <p className="text-[10px] font-black uppercase tracking-wide text-violet-500">
        Pass this on — it stays at the same stage, on their desk instead
      </p>
      <select value={to} onChange={e => setTo(e.target.value)}
        className="w-full px-2.5 py-2 rounded-lg bg-white border border-violet-200
                   text-[12.5px] font-bold text-slate-700 focus:outline-none
                   focus:border-violet-400">
        <option value="" disabled>Choose who should have it…</option>
        {others.map(p => <option key={p.email} value={p.email}>{p.name}</option>)}
      </select>
      {/* Required. "Passed to Sana" answers nothing; whoever picks this up
          needs the sentence that explains why it is theirs. */}
      <input value={why} onChange={e => setWhy(e.target.value)}
        placeholder="Why? e.g. Sana looks after the VPN"
        className="w-full px-2.5 py-2 rounded-lg bg-white border border-violet-200
                   text-[12.5px] text-slate-700 focus:outline-none focus:border-violet-400" />
      <div className="flex items-center gap-2">
        <button disabled={!ready || busy}
          onClick={async () => { await onTransfer(to, why.trim()); setOpen(false); setTo(''); setWhy(''); }}
          className="px-3 py-1.5 rounded-lg bg-violet-600 text-white text-[11px] font-black
                     hover:bg-violet-700 disabled:opacity-40 transition-colors">
          {busy ? 'Passing…' : 'Pass it on'}
        </button>
        <button onClick={() => { setOpen(false); setTo(''); setWhy(''); }}
          className="px-3 py-1.5 rounded-lg text-[11px] font-black text-slate-400
                     hover:text-slate-700 transition-colors">
          Cancel
        </button>
      </div>
      {err && <p className="text-[11px] text-rose-600">{err}</p>}
      {!err && !others.length && (
        <p className="text-[11px] text-amber-600">
          There is nobody else on this desk to pass it to — a Super Admin adds
          people under Manage.
        </p>
      )}
    </div>
  );
}

/* ── Where this has been ──────────────────────────────────────────────────
   Shown on the card of whoever holds it now, because "why is this mine?" is
   the first thing they ask. Every hop, not just the last: raised to A, passed
   to B who was away, passed to C — the middle hop is often the one that
   explains it. ─────────────────────────────────────────────────────────── */
export function TransferTrail({ hops }: { hops?: any[] }) {
  if (!hops || !hops.length) return null;
  return (
    <div className="mt-2 rounded-lg bg-violet-50/70 ring-1 ring-violet-100 px-2.5 py-2">
      {hops.map((h, i) => (
        <p key={i} className="text-[10.5px] text-violet-700 leading-relaxed">
          <span className="font-black">
            {h.from ? `${h.from} → ${h.to}` : `Given to ${h.to}`}
          </span>
          {h.reason ? ` — ${h.reason}` : ''}
          {h.by ? <span className="text-violet-400"> · by {h.by}</span> : null}
        </p>
      ))}
    </div>
  );
}

export const RP_STYLES = `
  @keyframes rpReveal { from { opacity:0; transform: translateY(14px) scale(.985);} to {opacity:1;transform:none;} }
  .rp-reveal { animation: rpReveal .55s cubic-bezier(.2,.8,.2,1) both; }
  @keyframes rpShimmer { 0%{background-position:-500px 0} 100%{background-position:500px 0} }
  .rp-shimmer { background-image:linear-gradient(90deg,#f1f5f9 0px,#e2e8f0 100px,#f1f5f9 200px);
                background-size:600px 100%; animation:rpShimmer 1.3s linear infinite; }
  @keyframes rpPing { 75%,100%{ transform: scale(2.4); opacity:0; } }
  .rp-ping { animation: rpPing 1.6s cubic-bezier(0,0,.2,1) infinite; }
  @keyframes rpFloat { 0%,100%{transform:translate(0,0) scale(1)} 50%{transform:translate(20px,-24px) scale(1.06)} }
  .rp-blob { animation: rpFloat 18s ease-in-out infinite; }
  @keyframes rpSweep { from{transform:rotate(0deg)} to{transform:rotate(360deg)} }
  .rp-radar-sweep { animation: rpSweep 4s linear infinite; }
  @keyframes rpGrow { from { width:0 !important; } }
  .rp-grow { animation: rpGrow .8s cubic-bezier(.2,.8,.2,1) both; }
  @keyframes rpPulseGlow{0%,100%{opacity:.5}50%{opacity:1}}
  .rp-pulse-glow{animation:rpPulseGlow 2.4s ease-in-out infinite;}

  /* button/card hover sheen — a light sweep that reads as "alive" on hover */
  .rp-sheen{position:relative;overflow:hidden;}
  @keyframes rpSheenMove{from{transform:translateX(-130%) skewX(-12deg);}to{transform:translateX(230%) skewX(-12deg);}}
  .rp-sheen::after{content:'';position:absolute;top:0;left:0;height:100%;width:35%;
    background:linear-gradient(90deg,transparent,rgba(255,255,255,.55),transparent);
    opacity:0;pointer-events:none;}
  .rp-sheen:hover::after{opacity:1;animation:rpSheenMove .9s ease-in-out;}

  /* card lift + tilt on hover — subtle 3D feel without a JS mousemove handler */
  .rp-tilt{transition:transform .35s cubic-bezier(.2,.8,.2,1),box-shadow .35s;}
  .rp-tilt:hover{transform:translateY(-6px) rotateX(2deg) rotateY(-1.5deg) scale(1.012);}

  /* coloured glow ring — status-aware "this room is live" pulse */
  @keyframes rpGlowRing{0%,100%{box-shadow:0 0 0 0 var(--rp-glow,rgba(239,68,68,.35))}
                         50%{box-shadow:0 0 0 8px transparent}}
  .rp-glow-ring{animation:rpGlowRing 2.6s ease-in-out infinite;}

  /* animated conic-gradient border — used sparingly, on the single most
     "this is live" element per screen so it doesn't become visual noise */
  @keyframes rpBorderSpin{to{--rp-angle:360deg;}}
  @property --rp-angle{syntax:'<angle>';inherits:false;initial-value:0deg;}
  .rp-border-flow{position:relative;}
  .rp-border-flow::before{content:'';position:absolute;inset:-1.5px;border-radius:inherit;
    padding:1.5px;background:conic-gradient(from var(--rp-angle),#22d3ee,#8b5cf6,#22d3ee);
    -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);
    -webkit-mask-composite:xor;mask-composite:exclude;
    animation:rpBorderSpin 3.5s linear infinite;pointer-events:none;}

  /* modal entrance — scale+fade reads as "materialising" rather than a flat fade */
  @keyframes rpPop{from{opacity:0;transform:scale(.92) translateY(10px);}to{opacity:1;transform:none;}}
  .rp-pop{animation:rpPop .35s cubic-bezier(.2,.9,.25,1.15) both;}
  @keyframes rpBackdrop{from{opacity:0;}to{opacity:1;}}
  .rp-backdrop{animation:rpBackdrop .25s ease both;}

  /* drifting mesh background for the main dashboard — cheap (CSS only),
     gives the page a sense of motion even when no data is loading */
  @keyframes rpMeshDrift{0%,100%{transform:translate(0,0) rotate(0deg);}
                          33%{transform:translate(3%,-4%) rotate(1.5deg);}
                          66%{transform:translate(-2%,3%) rotate(-1deg);}}
  .rp-mesh{animation:rpMeshDrift 26s ease-in-out infinite;}

  /* slow decorative spin for background icons/rings */
  @keyframes rpSpinSlow{to{transform:rotate(360deg);}}
  .rp-spin-slow{animation:rpSpinSlow 16s linear infinite;}

  /* number/icon pop when a KPI updates */
  @keyframes rpPopIn{0%{transform:scale(.6);opacity:0;}60%{transform:scale(1.08);opacity:1;}100%{transform:scale(1);}}
  .rp-pop-in{animation:rpPopIn .5s cubic-bezier(.2,.9,.25,1.2) both;}
`;
