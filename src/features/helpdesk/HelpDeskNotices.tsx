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
   notices are shown and nothing is sent to the server. */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRightLeft, Ban, Bell, CheckCheck, CheckCircle2, DoorOpen, Inbox, Wrench, X, XCircle,
} from 'lucide-react';
import { API, rpFetch } from './HelpDeskShared';

type Kind = 'booking' | 'resource' | 'ticket';
interface Notice { id: number; kind: Kind; action: string; title: string; body: string; at: string; read: boolean }

const TEST = typeof window !== 'undefined'
  && new URLSearchParams(window.location.search).get('helpdeskNoticeTest') === '1';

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
  const box = useRef<HTMLDivElement>(null);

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
    const first = window.setTimeout(load, 0);
    const t = window.setInterval(load, 60_000);
    // In test mode, pop the first pretend one so the toast can be seen too.
    const demo = TEST ? window.setTimeout(() => setToast(TEST_ITEMS[0]), 800) : 0;
    return () => { window.clearTimeout(first); window.clearInterval(t); window.clearTimeout(demo); };
  }, [load]);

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

  return (
    <div ref={box} className="relative">
      <button onClick={toggle} title="Notifications" aria-label={`Notifications${unread ? `, ${unread} new` : ''}`}
        className={`relative p-2 rounded-lg transition-all ${open ? 'bg-cyan-50 text-cyan-700' : 'text-slate-500 hover:text-cyan-700 hover:bg-cyan-50'}`}>
        <Bell className={`w-4 h-4 ${unread ? 'animate-[wiggle_1s_ease-in-out_2]' : ''}`} />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white
                           text-[9px] font-black flex items-center justify-center ring-2 ring-white tabular-nums">
            {unread > 9 ? '9+' : unread}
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
            {items.length === 0 && (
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

function NoticeIcon({ action }: { action: string }) {
  const { icon: Icon, tint } = STEP[action] ?? { icon: Bell, tint: 'bg-slate-50 text-slate-500 ring-slate-100' };
  return (
    <span className={`w-8 h-8 shrink-0 rounded-lg ring-1 flex items-center justify-center ${tint}`}>
      <Icon className="w-4 h-4" />
    </span>
  );
}
