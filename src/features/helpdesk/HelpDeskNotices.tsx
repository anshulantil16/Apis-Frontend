/* The bell in Help Desk's top-right corner. ONE case, for now: a room
   booking, admin request or IT ticket that the desk had APPROVED, then
   cancelled by the same person who raised it. The desk person it was with
   (and whoever approved it) is told -- see roompulse/notice_store.py, which
   decides who sees what. The icons for other steps are kept for later.
   The server decides who sees what (roompulse/notices.py, the same one
   person the Help Desk email goes to) -- this only shows the caller's own.

   Checks every 60 s while Help Desk is open. A new one pops a small popup
   under the bell, 4 seconds each time, at most TWICE; after that it is only
   the number on the bell (1, 2, 3 ...). Opening the panel marks them read
   and stops the popup.

   Test without real data: add ?helpdeskNoticeTest=1 to the address. Pretend
   notices are shown and nothing is sent to the server.

   Not resolved in 2 days (roompulse/overdue.py): room bookings, admin
   requests and IT tickets still open after 2 working days (Sundays skipped)
   pop up for the person one step above whoever has them -- HO IT with
   Kunal -> Devender; other HO IT, HO admin and bookings -> Pankaj; Plant
   IT and admin -> Praveen. The server decides; everybody else gets an
   empty list. The popup comes back on every refresh or sign-in until "Got
   it" is clicked. "Got it" is recorded on the server (overdue/ack/, per
   person, per request), so those requests are never alerted to that person
   again -- on any browser. Nothing about it is saved in the browser.
   Test: ?helpdeskOverdueTest=1 (nothing is sent). */
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle, ArrowRightLeft, Ban, Bell, CheckCheck, CheckCircle2, Clock, DoorOpen, Inbox, Wrench, X, XCircle,
} from 'lucide-react';
import { API, rpFetch } from './HelpDeskShared';

type Kind = 'booking' | 'resource' | 'ticket';
interface Notice { id: number; kind: Kind; action: string; title: string; body: string; at: string; read: boolean }

const TEST = typeof window !== 'undefined'
  && new URLSearchParams(window.location.search).get('helpdeskNoticeTest') === '1';
const OVERDUE_TEST = typeof window !== 'undefined'
  && new URLSearchParams(window.location.search).get('helpdeskOverdueTest') === '1';

interface Overdue {
  kind: Kind; id: number; location: string; title: string; what: string; status: string;
  raised_by: string; assigned_to: string; raised: string; working_days: number;
}
/* ?helpdeskOverdueTest=1: pretend ones, one of each kind. */
const OVERDUE_TEST_ITEMS: Overdue[] = [
  { kind: 'ticket', id: -1, location: 'HO', title: 'IT ticket not resolved in 2 days', what: '#118 Laptop will not boot',
    status: 'In Progress', raised_by: 'Priya Sharma', assigned_to: 'Devender Kumar', raised: '28 Nov, 10:15 AM', working_days: 4 },
  { kind: 'resource', id: -2, location: 'Plant', title: 'Admin request not resolved in 2 days', what: '#42 Office chair',
    status: 'Approved', raised_by: 'Rahul Verma', assigned_to: 'Amandeep', raised: '30 Nov, 11:40 AM', working_days: 3 },
  { kind: 'booking', id: -3, location: 'HO', title: 'Room booking not resolved in 2 days', what: 'Board Room · Mon 08 Dec, 2:00 – 3:00 PM',
    status: 'Pending', raised_by: 'Priya Sharma', assigned_to: 'Shobhit Verma', raised: '01 Dec, 9:50 AM', working_days: 2 },
];

/* ?helpdeskNoticeTest=1: the one case the bell shows -- approved, then
   cancelled by the person who raised it -- once for each kind. */
const TEST_ITEMS: Notice[] = [
  { id: -1, kind: 'booking', action: 'cancelled', title: 'Room booking cancelled after approval', read: false, at: 'Just now',
    body: 'Board Room · Tue 02 Dec, 2:00 – 3:00 PM — Cancelled by Priya Sharma, who raised it, after it was approved by Meena.' },
  { id: -2, kind: 'resource', action: 'cancelled', title: 'Admin request cancelled after approval', read: false, at: '5 min ago',
    body: '#42 Whiteboard marker — Cancelled by Rahul Verma, who raised it, after it was approved by Meena.' },
  { id: -3, kind: 'ticket', action: 'cancelled', title: 'IT ticket cancelled after approval', read: false, at: '12 min ago',
    body: '#118 Laptop will not boot — Cancelled by Priya Sharma, who raised it, after it was approved by IT Desk.' },
];

/* Each notice pops at most TWICE, then it is only the number on the bell.
   Remembered in this browser as "<newest id>:<times popped>" -- ids and a
   count only, no content. */
const POPPED_KEY = 'helpdesk-notice-popped';
const MAX_POPS = 2;
function popped(): [number, number] {
  try {
    const [id, n] = (localStorage.getItem(POPPED_KEY) || '').split(':').map(Number);
    return [id || 0, n || 0];
  } catch { return [0, 0]; }
}
/** Should this notice pop now? Counts it if so. */
function takePop(id: number): boolean {
  const [last, times] = popped();
  if (id < last || (id === last && times >= MAX_POPS)) return false;
  const next = id === last ? times + 1 : 1;
  try { localStorage.setItem(POPPED_KEY, `${id}:${next}`); } catch { /* private window */ }
  return true;
}

/* The step decides the icon and colour: red for a cancel or a "no", green
   for done, cyan for something new, amber for a step in between. */
const STEP: Record<string, { icon: typeof Bell; tint: string }> = {
  raised:      { icon: Inbox,          tint: 'bg-cyan-50 text-cyan-600 ring-cyan-100' },
  approved:    { icon: CheckCircle2,   tint: 'bg-emerald-50 text-emerald-600 ring-emerald-100' },
  started:     { icon: Wrench,         tint: 'bg-amber-50 text-amber-600 ring-amber-100' },
  closed:      { icon: CheckCheck,     tint: 'bg-emerald-50 text-emerald-600 ring-emerald-100' },
  fulfilled:   { icon: CheckCheck,     tint: 'bg-emerald-50 text-emerald-600 ring-emerald-100' },
  rejected:    { icon: XCircle,        tint: 'bg-rose-50 text-rose-600 ring-rose-100' },
  cancelled:   { icon: Ban,            tint: 'bg-rose-50 text-rose-600 ring-rose-100' },
  transferred: { icon: ArrowRightLeft, tint: 'bg-violet-50 text-violet-600 ring-violet-100' },
  released:    { icon: DoorOpen,       tint: 'bg-sky-50 text-sky-600 ring-sky-100' },
};

export function HelpDeskNotices() {
  const [items, setItems] = useState<Notice[]>(() => (TEST ? TEST_ITEMS : []));
  const [unread, setUnread] = useState(() => (TEST ? TEST_ITEMS.filter(n => !n.read).length : 0));
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<Notice | null>(null);
  const [overdue, setOverdue] = useState<Overdue[]>(() => (OVERDUE_TEST ? OVERDUE_TEST_ITEMS : []));
  // Shown once per page load until "Got it", which ends it for good (server-side).
  const [overdueOpen, setOverdueOpen] = useState(OVERDUE_TEST);
  const overdueShown = useRef(OVERDUE_TEST);
  const box = useRef<HTMLDivElement>(null);

  const loadOverdue = useCallback(async () => {
    if (OVERDUE_TEST) return;
    try {
      const r = await rpFetch(`${API}/overdue/`);
      if (!r.ok) return;
      const d: { items: Overdue[] } = await r.json();
      const list = d.items || [];
      setOverdue(list);
      if (list.length && !overdueShown.current) { overdueShown.current = true; setOverdueOpen(true); }
    } catch { /* offline: try again next round */ }
  }, []);

  const load = useCallback(async () => {
    if (TEST) return;
    try {
      const r = await rpFetch(`${API}/notices/`);
      if (!r.ok) return;
      const d: { unread: number; items: Notice[] } = await r.json();
      setItems(d.items || []); setUnread(d.unread || 0);
      // The popup shows at most TWICE per notice (on two checks: a page load
      // or the 60-second check), only while it is unread. After that, and
      // for older ones, it is just the number on the bell.
      const top = d.items?.[0];
      if (top && !top.read && takePop(top.id)) setToast(top);
    } catch { /* offline: try again next round */ }
  }, []);

  useEffect(() => {
    const first = window.setTimeout(() => { load(); loadOverdue(); }, 0);
    const t = window.setInterval(() => { load(); loadOverdue(); }, 60_000);
    // In test mode, pop the first pretend one so the toast can be seen too.
    const demo = TEST ? window.setTimeout(() => setToast(TEST_ITEMS[0]), 800) : 0;
    return () => { window.clearTimeout(first); window.clearInterval(t); window.clearTimeout(demo); };
  }, [load, loadOverdue]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4000);   // 4 seconds
    return () => window.clearTimeout(t);
  }, [toast]);

  // Close the panel on an outside click or Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey); };
  }, [open]);

  const toggle = () => {
    const next = !open;
    setOpen(next); setToast(null);
    if (next && unread > 0) {
      setUnread(0);
      setItems(list => list.map(n => ({ ...n, read: true })));
      if (!TEST) rpFetch(`${API}/notices/read/`, { method: 'POST', body: '{}' }).catch(() => {});
    }
  };

  /* "Got it": the server records it, and these requests are never alerted
     to this person again. If that call fails the popup still closes, and the
     requests simply come back on the next load -- nothing is lost. */
  const acknowledge = () => {
    const sent = overdue.map(o => ({ kind: o.kind, id: o.id }));
    setOverdueOpen(false);
    if (OVERDUE_TEST) { setOverdue([]); return; }
    rpFetch(`${API}/overdue/ack/`, { method: 'POST', body: JSON.stringify({ items: sent }) })
      .then(r => { if (r.ok) setOverdue(list => list.filter(o => !sent.some(x => x.kind === o.kind && x.id === o.id))); })
      .catch(() => {});
  };

  const badge = unread + overdue.length;

  return (
    <div ref={box} className="relative">
      {overdueOpen && overdue.length > 0 && (
        <OverduePopup items={overdue} onClose={acknowledge} />
      )}
      <button onClick={toggle} title="Notifications" aria-label={`Notifications${badge ? `, ${badge} new` : ''}`}
        className={`relative p-2 rounded-lg transition-all ${open ? 'bg-cyan-50 text-cyan-700' : 'text-slate-500 hover:text-cyan-700 hover:bg-cyan-50'}`}>
        <Bell className={`w-4 h-4 ${badge ? 'animate-[wiggle_1s_ease-in-out_2]' : ''}`} />
        {badge > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white
                           text-[9px] font-black flex items-center justify-center ring-2 ring-white tabular-nums">
            {badge > 9 ? '9+' : badge}
          </span>
        )}
      </button>
      <style>{`@keyframes wiggle{0%,100%{transform:rotate(0)}20%{transform:rotate(-14deg)}40%{transform:rotate(12deg)}60%{transform:rotate(-8deg)}80%{transform:rotate(5deg)}}`}</style>

      {/* A new one arriving, shown briefly under the bell */}
      {toast && !open && (
        <button onClick={toggle}
          className="rp-pop-in absolute right-0 top-11 z-40 w-72 text-left rounded-xl bg-white shadow-xl ring-1 ring-slate-200 p-3 flex gap-2.5">
          <NoticeIcon action={toast.action} />
          <div className="min-w-0">
            <p className="text-[12px] font-black text-slate-800">{toast.title}</p>
            <p className="text-[11px] text-slate-500 line-clamp-2">{toast.body}</p>
          </div>
        </button>
      )}

      {open && (
        <div className="rp-pop-in absolute right-0 top-11 z-40 w-[22rem] max-w-[calc(100vw-2rem)] rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <div>
              <p className="text-[13px] font-black text-slate-900">Notifications</p>
              <p className="text-[10px] font-semibold text-slate-400">Approved requests cancelled by the person who raised them</p>
            </div>
            <div className="flex items-center gap-1.5">
              {TEST && <span className="text-[9px] font-black tracking-wider bg-violet-100 text-violet-700 px-1.5 py-0.5 rounded">TEST</span>}
              <button onClick={() => setOpen(false)} aria-label="Close" className="p-1 rounded-md text-slate-400 hover:bg-slate-100"><X className="w-3.5 h-3.5" /></button>
            </div>
          </div>
          <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-100">
            {overdue.map(o => (
              <div key={`o-${o.kind}-${o.id}`} className="px-4 py-3 flex gap-2.5 bg-amber-50/60">
                <span className="w-8 h-8 shrink-0 rounded-lg ring-1 flex items-center justify-center bg-amber-50 text-amber-600 ring-amber-100">
                  <AlertTriangle className="w-4 h-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[12px] font-black text-slate-800">{o.title}</p>
                    <span className="text-[10px] font-semibold text-amber-600 whitespace-nowrap">{o.working_days} working days</span>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">{o.location} · {o.what} — {o.status}, with {o.assigned_to}. Raised by {o.raised_by} on {o.raised}.</p>
                </div>
              </div>
            ))}
            {items.length === 0 && overdue.length === 0 && (
              <p className="px-4 py-8 text-center text-[12px] font-semibold text-slate-300">Nothing yet. When someone cancels a request you approved, it will show here.</p>
            )}
            {items.map(n => (
              <div key={n.id} className={`px-4 py-3 flex gap-2.5 ${n.read ? '' : 'bg-cyan-50/40'}`}>
                <NoticeIcon action={n.action} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[12px] font-black text-slate-800">{n.title}</p>
                    <span className="text-[10px] font-semibold text-slate-400 whitespace-nowrap">{n.at}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">{n.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* Requests not done in 2 working days. Stays until "Got it". */
function OverduePopup({ items, onClose }: { items: Overdue[]; onClose: () => void }) {
  return createPortal(
    <div className="fixed inset-0 z-[80] bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog" aria-modal="true" aria-labelledby="hd-overdue-title">
      <div className="rp-pop-in w-full max-w-lg rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200 overflow-hidden">
        <div className="h-1.5 bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500" />
        <div className="px-5 pt-5 pb-3 flex items-start gap-3">
          <span className="w-10 h-10 shrink-0 rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-100 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p id="hd-overdue-title" className="text-[15px] font-black text-slate-900">
              {items.length} {items.length === 1 ? 'request' : 'requests'} not resolved in 2 working days
            </p>
            <p className="text-[11px] font-semibold text-slate-400">Sundays are not counted. This shows each time you open Help Desk until you click Got it.</p>
          </div>
          {OVERDUE_TEST && <span className="ml-auto text-[9px] font-black tracking-wider bg-violet-100 text-violet-700 px-1.5 py-0.5 rounded">TEST</span>}
        </div>
        <div className="max-h-[50vh] overflow-y-auto px-5 pb-2 space-y-2">
          {items.map(o => (
            <div key={`${o.kind}-${o.id}`} className="rounded-xl border border-slate-100 bg-slate-50/60 px-3.5 py-2.5">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[12px] font-black text-slate-800">{o.title}</p>
                <span className="text-[10px] font-black text-amber-700 bg-amber-100 rounded-full px-2 py-0.5 whitespace-nowrap">
                  {o.working_days} working days
                </span>
              </div>
              <p className="text-[12px] text-slate-700 mt-0.5">
                <span className="text-[10px] font-black text-slate-500 bg-slate-200/70 rounded px-1.5 py-0.5 mr-1.5">{o.location}</span>{o.what}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                <b className="text-slate-600">{o.status}</b> · with {o.assigned_to} · raised by {o.raised_by} on {o.raised}
              </p>
            </div>
          ))}
        </div>
        <div className="px-5 py-4 flex justify-end">
          <button onClick={onClose} autoFocus
            className="px-5 py-2 rounded-xl bg-slate-900 text-white text-[13px] font-black hover:bg-slate-800 transition-all">
            Got it
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function NoticeIcon({ action }: { action: string }) {
  const { icon: Icon, tint } = STEP[action] ?? { icon: Bell, tint: 'bg-slate-50 text-slate-500 ring-slate-100' };
  return (
    <span className={`w-8 h-8 shrink-0 rounded-lg ring-1 flex items-center justify-center ${tint}`}>
      <Icon className="w-4 h-4" />
    </span>
  );
}
