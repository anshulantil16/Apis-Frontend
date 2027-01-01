/* The single application frame for the whole intranet.
 *
 * Every screen — the home dashboard and every tool — renders INSIDE this shell,
 * so the sidebar and header are identical everywhere and only the centre
 * content changes. Tools must NOT ship their own sidebar, their own top-level
 * header, or their own "back to home" button: this shell owns all of that.
 *
 * Before this existed each tool carried a bespoke dark sidebar of its own, so
 * opening any tool visually threw you back into a different, older-looking
 * product. If you are adding a new tool, add it to QUICK_ACCESS/NAV_GROUPS in
 * IntranetHomeShared.tsx and render its body as `children` here.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { portalFetch, type PortalUser } from '../portal/session';
import { WelcomeToast, WelcomeNotification } from './WelcomeToast';
import { WishNotifications, useMyWishes } from './wishes';
import { isWelcomePreview, markWelcomed } from './welcome';
import {
  Search, Bell, ChevronDown, ChevronLeft, ChevronRight, Home as HomeIcon, Building2, Command, CornerDownLeft,
  HelpCircle, User, Network, ShieldCheck, HeartPulse, CalendarDays, Quote, X, LogOut, Crown, Images, Calculator, UserSearch, ClipboardList, BarChart3,
  MessageSquare, Award, IdCard, Mails,
  Users, UsersRound, Landmark, MapPin, Mail, Phone, CalendarClock, Gift, UserCheck, Stamp, Factory,
} from 'lucide-react';
import {
  QUICK_ACCESS, NAV_GROUPS, COMING_SOON, SOCIAL_LINKS, IH_STYLES, dailyQuote, type QuickAccessId,
} from './IntranetHomeShared';
import { AskApisButton } from '../assistant/AskApisButton';
import { PunchPopup } from '../attendance/PunchPopup';
import { TodayPunch } from '../attendance/TodayPunch';
/* Straight from the two modules, not the folder's index: that also
   exports ChatPage, and importing it here would pull the whole
   screen into the shell bundle and undo its lazy load. */
import { ChatToasts } from '../chat/ChatToasts';
import { useChatAlerts } from '../chat/alerts';
/* Lazy: it carries the QR code library, which nothing else in the shell needs. */
const MyIdCard = lazy(() => import('./MyIdCard').then(m => ({ default: m.MyIdCard })));
import { useScrollRailHidden } from './scrollRailStore';

/* Views the shell can highlight. 'home' plus every tool id, plus a couple of
   sub-views that live under a parent tool (approvals sits under letters). */
export type ShellView = QuickAccessId | 'home' | 'offer-approvals' | 'apis-tree' | 'policies' | 'apis-wall' | 'talent-match' | 'ctc-calculator' | 'npd-tracker' | 'manpower-plan' | 'sign-ins' | 'nominations' | 'identity-cards' | 'company-mailer' | 'insurance' | 'attendance' | 'manpower' | 'chat' | 'admin-console';

interface Props {
  active: ShellView;
  onNavigate: (id: ShellView) => void;
  children: ReactNode;
  /** Optional per-tool secondary nav, rendered in the sidebar under the tool list. */
  subNav?: ReactNode;
  /** Optional per-tool title shown in the header, e.g. "Data Extractor". */
  title?: string;
  subtitle?: string;
  /** Who is signed in, for the dashboard greeting. Supplied by the portal. */
  userName?: string;
  /** Sign-out, rendered in the header when a session is present. */
  onSignOut?: () => void;
  /** Shows the administrator entry. Superadmin only. */
  isSuperadmin?: boolean;
  /** Which tools this person may open. Gates the sidebar and the command
   *  palette so nobody is shown — let alone can click into — a tool nobody
   *  granted them. A superadmin bypasses this (mayOpen already does, in
   *  App.tsx; this list is what decides what to SHOW, not what to allow). */
  allowedApps?: string[];
  /** The signed-in person, for the new joiner's "Welcome aboard" note. */
  user?: PortalUser;
}

/* What the scroll-reveal observer watches. `.tp-reveal` is the legacy
   equivalent used throughout the older view files — see the observer below. */
const REVEAL_SEL = '.ih-inview, .tp-reveal, .animate-rise';

/* Sub-views map back to the tool that owns them so the sidebar still
   highlights the right entry when you're deep inside a tool. */
const PARENT_OF: Partial<Record<ShellView, QuickAccessId>> = {
  'offer-approvals': 'offer-letters',
};

/* ── My Profile ──────────────────────────────────────────
   Your own record, as the company holds it. Read-only on purpose: this is
   HR's data, and a field edited here would be overwritten by the next sync
   while looking like it had saved. The footer says who to ask instead.

   Grouped rather than listed — where you sit, how to reach you, and the
   dates are three different questions, and nine rows in one column makes the
   reader do that sorting themselves. ───────────────────────── */
function MyProfileCard({ onClose }: { onClose: () => void }) {
  const [p, setP] = useState<any>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    let live = true;
    portalFetch('/profile/')
      .then(r => r.json())
      .then(d => { if (live) { if (d.profile) setP(d.profile); else setErr('Could not load your profile.'); } })
      .catch(() => { if (live) setErr('Could not reach the server.'); });
    return () => { live = false; };
  }, []);

  // Escape closes it, like every other layer on this page.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const initials = (p?.name || '?').trim().split(/\s+/).slice(0, 2)
    .map((w: string) => w[0]).join('').toUpperCase();

  /* Every field is shown, filled in or not. A row that disappears when it
     is empty makes a half-filled record look complete -- you cannot tell
     "we have no HOD for you" from "this screen does not show HODs", and
     there is nothing to point at when asking P & C to fix it. Blank is
     drawn as an em dash so the gap is visibly a gap. */
  const groups: { title: string; rows: [any, string, string][] }[] = p ? [
    {
      title: 'Where you sit',
      rows: [
        [Users, 'Department', p.department],
        [Landmark, 'Category', p.category],
        [MapPin, 'Location', p.location],
      ] as [any, string, string][],
    },
    {
      title: 'Your reporting line',
      rows: [
        [Network, 'Reports to', p.manager],
        [ShieldCheck, 'Head of department', p.hod],
        [UserCheck, 'Leave recommender', p.leave_recommender],
        [Stamp, 'Leave approver', p.leave_approver],
      ] as [any, string, string][],
    },
    {
      title: 'How to reach you',
      rows: [
        [Mail, 'Email', p.email],
        [Phone, 'Work number', p.office_mobile],
      ] as [any, string, string][],
    },
    {
      title: 'Dates',
      rows: [
        [CalendarClock, 'Joined', p.date_of_joining],
        [Gift, 'Birthday', p.birthday],
      ] as [any, string, string][],
    },
  ] : [];

  return (
    // Static: same size as always, centred on the screen, and nothing
    // scrolls -- not the card, not the overlay, not the page behind it.
    <div className="ih-fade fixed inset-0 z-[60] flex items-center justify-center p-2
                    bg-slate-900/50 backdrop-blur-sm overflow-hidden overscroll-none"
      onClick={onClose}>
      <div className="ih-pop-in w-full max-w-lg rounded-3xl bg-white shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}>

        {/* The sidebar's own surface, honeycomb and all, so this reads as
            part of the intranet rather than a system dialog. */}
        <div className="relative overflow-hidden bg-gradient-to-br from-amber-400 via-amber-500 to-orange-600 px-6 pt-6 pb-7">
          <div aria-hidden className="ih-aurora pointer-events-none absolute -top-20 -right-10 w-56 h-56
                                      rounded-full bg-amber-200/40 blur-2xl" />
          <svg aria-hidden className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.12]">
            <defs>
              <pattern id="ih-comb-profile" width="28" height="24" patternUnits="userSpaceOnUse">
                <path d="M0 12 L7 0 L21 0 L28 12 L21 24 L7 24 Z" fill="none" stroke="#fff" strokeWidth="1" />
                <path d="M-14 24 L-7 12 L7 12 L14 24 L7 36 L-7 36 Z" fill="none" stroke="#fff" strokeWidth="1" />
                <path d="M14 24 L21 12 L35 12 L42 24 L35 36 L21 36 Z" fill="none" stroke="#fff" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#ih-comb-profile)" />
          </svg>

          {/* z-10: the name row below is `relative` and later in the DOM, so
              without it that row is painted over this button and eats the click. */}
          <button onClick={onClose} title="Close" aria-label="Close"
            className="absolute top-4 right-4 z-10 w-7 h-7 rounded-lg bg-white/25 hover:bg-white/40
                       ring-1 ring-white/30 text-white grid place-items-center transition-all">
            <X className="w-4 h-4" />
          </button>

          <div className="relative flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-white ring-2 ring-white/60 shadow-xl shadow-orange-900/25
                            grid place-items-center text-xl font-black text-amber-600 flex-shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <p className="text-[21px] leading-tight font-black text-[#2b2005] truncate">
                {p?.name || 'Loading…'}
              </p>
              {p?.designation && (
                <p className="text-[12.5px] font-black uppercase tracking-wide text-amber-50 truncate mt-0.5">
                  {p.designation}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                {p?.employee_code && (
                  <span className="px-2 py-0.5 rounded-md bg-[#2b2005]/20 text-[10.5px] font-black
                                   uppercase tracking-wide text-[#2b2005]">
                    {p.employee_code}
                  </span>
                )}
                {/* The one line on this card anybody would say out loud. */}
                {p?.served && (
                  <span className="px-2 py-0.5 rounded-md bg-white/90 text-[10.5px] font-black
                                   text-amber-700 shadow-sm">
                    {p.served} with APIS
                  </span>
                )}
                {p?.is_superadmin && (
                  <span className="px-2 py-0.5 rounded-md bg-white/90 text-[10.5px] font-black text-violet-600 shadow-sm">
                    Super Admin
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="p-6">
          {err && <p className="text-[12.5px] text-rose-600 font-semibold text-center py-6">{err}</p>}
          {!err && !p && (
            <div className="space-y-2.5">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="ih-skeleton h-9 rounded-xl" />
              ))}
            </div>
          )}

          {/* Today's punch in / punch out / time left — the popup shows once
              per sign-in, after that this is where you check it. */}
          {p && <TodayPunch />}

          {p && groups.map(g => (
            <div key={g.title} className="mb-5 last:mb-0">
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-300 mb-2">
                {g.title}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {g.rows.map(([Icon, label, value]) => (
                  <div key={label}
                    className="rounded-xl bg-slate-50/80 ring-1 ring-slate-100 px-3 py-2.5 min-w-0">
                    <span className="flex items-center gap-1.5 text-[10px] font-black uppercase
                                     tracking-wide text-slate-400">
                      <Icon className="w-3 h-3" /> {label}
                    </span>
                    <p className={`text-[13px] mt-0.5 break-words ${value
                      ? 'font-bold text-slate-700' : 'font-semibold text-slate-300'}`}>
                      {value || '—'}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}

          {/* No footer note. The card is plainly a read-only record of
              somebody's own details; a paragraph explaining that it comes
              from HR and cannot be edited was answering a question nobody
              had asked, at the bottom of every visit. */}
        </div>
      </div>
    </div>
  );
}

export function IntranetShell({ active, onNavigate, children, subNav, title, subtitle,
                                userName, onSignOut, isSuperadmin, allowedApps, user }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  /* A plain scrollbar on every page, but not on a tool's sign-in screen. */
  const hideScrollbar = useScrollRailHidden();
  const canOpen = (id: string) => isSuperadmin || !allowedApps || allowedApps.includes(id);
  /* Messages runs from the shell rather than from its own page, so a
     message finds you wherever you are in the intranet. Muted while you are
     already reading Messages -- the thread itself is the notification. */
  const chat = useChatAlerts(canOpen('chat'), active === 'chat');
  /* Birthday and anniversary wishes sent to this person. Open to everyone,
     like the celebrations feed they come from -- not an app you are granted. */
  const wishes = useMyWishes();
  const VISIBLE_GROUPS = useMemo(
    () => NAV_GROUPS
      .map(g => ({ ...g, items: g.items.filter(i => canOpen(i.id)) }))
      .filter(g => g.items.length > 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allowedApps, isSuperadmin],
  );
  const [collapsed, setCollapsed] = useState(false);
  const [now, setNow] = useState(new Date());
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [paletteIndex, setPaletteIndex] = useState(0);
  const paletteInputRef = useRef<HTMLInputElement>(null);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const todaysQuote = useMemo(() => dailyQuote(), []);
  const [notifOpen, setNotifOpen] = useState(false);

  /* A new joiner's welcome: the note waits for the Quote of the Day to have
     shown and closed, and steps aside whenever the quote is reopened, so the
     two never sit on top of each other. Its notification stays all day. */
  const [welcomePreview] = useState(isWelcomePreview);
  const [welcomeOpen, setWelcomeOpen] = useState(() => !!user && (welcomePreview || !!user.welcome));
  const [quoteShown, setQuoteShown] = useState(false);
  const welcomeVisible = welcomeOpen && quoteShown && !quoteOpen;
  const welcomeMarked = useRef(false);
  useEffect(() => {
    if (!welcomeVisible || welcomePreview || welcomeMarked.current) return;
    welcomeMarked.current = true;
    markWelcomed();
  }, [welcomeVisible, welcomePreview]);
  /* The note closes by itself after 9 seconds; the bell keeps it all day. */
  useEffect(() => {
    if (!welcomeVisible) return;
    const t = setTimeout(() => setWelcomeOpen(false), 9000);
    return () => clearTimeout(t);
  }, [welcomeVisible]);
  const welcomeNote = !!user && (welcomePreview || !!user.welcome || !!user.welcome_today);
  const [notifSeen, setNotifSeen] = useState(false);

  // Greets with the quote popup on its own the moment the dashboard loads
  // (once — not on every re-render), auto-dismissing after 4s same as a
  // toast. Still toggleable by hand afterwards via the icon.
  useEffect(() => {
    const openTimer = setTimeout(() => { setQuoteOpen(true); setQuoteShown(true); }, 600);
    return () => clearTimeout(openTimer);  
  }, []);
  useEffect(() => {
    if (!quoteOpen) return;
    const closeTimer = setTimeout(() => setQuoteOpen(false), 4000);
    return () => clearTimeout(closeTimer);
  }, [quoteOpen]);

  const activeTool = PARENT_OF[active] ?? active;

  /* All groups start CLOSED — the sidebar shows just the four category names
   * and the user opens whichever they want. Groups are independent, so
   * opening one doesn't close the others.
   *
   * `go()` still expands the destination's group on navigate, so if you jump
   * to a tool via ⌘K or a dashboard card the sidebar shows where you landed. */
  const groupOf = (id: string) => NAV_GROUPS.find(g => g.items.some(i => i.id === id))?.label ?? null;
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const iv = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(iv);
  }, []);

  /* Global scroll-reveal driver.
   *
   * Runs here — the one component wrapping every screen — so `.ih-inview`
   * just works anywhere in the app and no page has to wire up its own hook.
   *
   * `.tp-reveal` is observed too. The ten large view files that predate the
   * design system are full of it, and on its own it is an entrance that plays
   * once on mount — by the time you scroll to a card further down the page it
   * has long finished, so the screen reads as static. Observing it here turns
   * every one of those cards into a proper scroll reveal without touching
   * those files. */
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;   // CSS leaves content visible

    /* threshold 0, not a fraction: an element taller than the viewport can
       never reach a ratio like 0.12, so tall panels would never reveal. */
    const io = new IntersectionObserver(
      entries => entries.forEach(en => en.target.toggleAttribute('data-in', en.isIntersecting)),
      { threshold: 0, rootMargin: '0px 0px -40px 0px' },
    );

    /* Reveal anything already on screen.

       IntersectionObserver's first callback can report not-intersecting for an
       element React has just inserted, because layout has not settled — and it
       does not reliably fire again without a scroll. That left freshly mounted
       content at opacity:0 permanently, and an invisible element still takes
       clicks, so a button could be pressed but not seen. Measuring directly on
       the next frame closes that gap; the observer still drives everything
       after.

       The flag is an attribute rather than a class because React rewrites
       className wholesale on re-render and would strip a class straight back
       off; it never touches data-* it did not render. */
    const showIfVisible = (el: Element) => {
      const r = el.getBoundingClientRect();
      if ((r.width || r.height) && r.bottom > 0 && r.top < window.innerHeight
          && r.right > 0 && r.left < window.innerWidth) {
        el.setAttribute('data-in', '');
      }
    };
    /* Sweeps only the elements handed to it, batched into one frame.
     *
     * This used to re-query the whole document each time. Every list that
     * re-renders, every keystroke in a filter, every row that repaints is a
     * childList mutation — so a document-wide selector match plus a
     * getBoundingClientRect per hit was running through ordinary interaction,
     * which is precisely when the main thread needs to be free. What actually
     * needs measuring is what just mounted, and the caller already knows
     * exactly which elements those are. */
    let queued: Element[] = [];
    let sweepQueued = false;
    const sweep = (els: Element[]) => {
      for (const el of els) queued.push(el);
      if (sweepQueued) return;
      sweepQueued = true;
      requestAnimationFrame(() => {
        sweepQueued = false;
        const batch = queued;
        queued = [];
        for (const el of batch) if (!el.hasAttribute('data-in')) showIfVisible(el);
      });
    };

    // Only hide-then-reveal once we know the observer is actually running.
    // Without this the CSS would hide content unconditionally, and any failure
    // to observe would leave it invisible — and invisible elements still
    // swallow clicks, which is a far worse failure than "no animation".
    document.documentElement.classList.add('ih-reveal-ready');

    /* data-rev marks "the observer has this one". The hiding CSS is gated on
     * it, so an element the observer never saw stays VISIBLE rather than stuck
     * at opacity:0.
     *
     * That gap is reachable: React reuses a DOM node when the element type is
     * unchanged, so a component that swaps className between two branches can
     * turn a plain div into a .tp-reveal without adding or removing a node.
     * childList sees nothing, the element is never observed, and it would
     * otherwise be invisible for good — which is how picking a file in the
     * Data Extractor left an empty card behind.
     *
     * data-* survives React re-renders (it rewrites className wholesale but
     * never touches attributes it did not render), so this stays put. */
    const claim = (el: Element) => { io.observe(el); el.setAttribute('data-rev', ''); };
    const release = (el: Element) => { io.unobserve(el); el.removeAttribute('data-rev'); };

    const initial = Array.from(document.querySelectorAll(REVEAL_SEL));
    initial.forEach(claim);
    sweep(initial);

    /* Tool pages mount their content long after the shell and swap it on every
     * navigation, so we track adds AND removes.
     *
     * Unobserving on removal is not optional: an IntersectionObserver keeps
     * processing every target it was given, so without this each tool you open
     * leaves its cards in the observer forever. After a few navigations the
     * observer is recomputing intersections for hundreds of detached nodes on
     * every scroll and layout — the main thread janks and clicks stop landing.
     *
     * Walking only the changed subtrees (rather than re-querying the whole
     * document) keeps this proportional to what actually changed. */
    const eachTarget = (n: Node, fn: (el: Element) => void) => {
      if (!(n instanceof Element)) return;
      if (n.matches(REVEAL_SEL)) fn(n);
      n.querySelectorAll(REVEAL_SEL).forEach(fn);
    };
    const mo = new MutationObserver(records => {
      const added: Element[] = [];
      for (const rec of records) {
        rec.removedNodes.forEach(n => eachTarget(n, release));
        rec.addedNodes.forEach(n => eachTarget(n, el => { claim(el); added.push(el); }));
      }
      // Only the newly mounted elements are measured; everything already
      // observed is the IntersectionObserver's job.
      if (added.length) sweep(added);
    });
    /* childList ONLY, deliberately.
     *
     * This used to watch attributes: ['class'] as well, to catch an element
     * whose size or position changed without a node being added. React
     * rewrites className on every render, so that fired constantly, and each
     * record scheduled a full-document querySelectorAll — a document-wide
     * selector match running continuously on the main thread, which is what
     * made the whole app feel slow.
     *
     * IntersectionObserver already re-fires when an observed element crosses
     * the threshold for ANY reason, layout shifts included, so the attribute
     * watch was buying almost nothing. A freshly mounted node is the one case
     * it genuinely cannot see, because it was never observed — and that is
     * exactly childList. */
    mo.observe(document.body, { childList: true, subtree: true });

    /* A resize can bring a still-hidden element into view without any node
       being added, so this one case does re-scan the document. It is safe to
       be thorough here: resizing is rare and already re-lays-out the page,
       unlike the mutation path, which fires during ordinary interaction. */
    const sweepAll = () => sweep(Array.from(
      document.querySelectorAll(REVEAL_SEL + ':not([data-in])')));
    window.addEventListener('resize', sweepAll);

    return () => {
      io.disconnect();
      mo.disconnect();
      window.removeEventListener('resize', sweepAll);
      document.documentElement.classList.remove('ih-reveal-ready');
    };
  }, []);

  // Resets query/selection and focuses the input — called from every path
  // that opens the palette, so there's no effect reacting to paletteOpen
  // (an effect that calls setState the instant it fires just adds an extra
  // render for no benefit — doing the reset at the point of opening is both
  // simpler and one render cheaper).
  const openPalette = () => {
    setPaletteQuery(''); setPaletteIndex(0); setPaletteOpen(true);
    setTimeout(() => paletteInputRef.current?.focus(), 10);
  };

  // Global ⌘K / Ctrl+K — the fast path power users expect from any modern app.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (paletteOpen) setPaletteOpen(false); else openPalette();
      } else if (e.key === 'Escape') {
        setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paletteOpen]);

  const toggleGroup = (label: string) => setOpenGroups(g => ({ ...g, [label]: !g[label] }));

  // Recent-tool tracking happens centrally in App.tsx's navigate(), so every
  // path (this shell, ⌘K, or a click inside a page's own content) is covered.
  // Also expands the destination's group, so arriving via ⌘K or a card on the
  // home page still leaves the sidebar showing where you are.
  const go = (id: ShellView) => {
    setPaletteOpen(false);
    const g = groupOf(id);
    if (g) setOpenGroups(prev => ({ ...prev, [g]: true }));
    onNavigate(id);
  };

  const pq = paletteQuery.trim().toLowerCase();
  const paletteResults = useMemo(() => {
    const openable = QUICK_ACCESS.filter(t => canOpen(t.id));
    return pq
      ? openable.filter(t => t.label.toLowerCase().includes(pq) || t.desc.toLowerCase().includes(pq))
      : openable;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pq, allowedApps, isSuperadmin]);

  const onPaletteKey = (e: ReactKeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setPaletteIndex(i => Math.min(i + 1, paletteResults.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setPaletteIndex(i => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter' && paletteResults[paletteIndex]) { go(paletteResults[paletteIndex].id); }
  };

  return (
    <div className="h-screen overflow-hidden bg-[#f5f7fa] flex">
      <style>{IH_STYLES}</style>

      {/* ── Sidebar — identical on every screen ─────────────────────────── */}
      <aside className={`${collapsed ? 'w-[76px]' : 'w-64'} bg-gradient-to-b from-[#5c4413] via-[#3d2f0c] to-[#241a06] flex flex-col flex-shrink-0 h-screen
                         sticky top-0 overflow-hidden transition-all duration-300`}>
        {/* Brand panel — the app's one deliberately-amber surface, echoing
            the honey business; everything else in the shell stays neutral
            dark/light so this reads as an accent, not a theme change. */}
        <div className="ih-sheen relative overflow-hidden flex-shrink-0">
          <div className="absolute inset-0 bg-gradient-to-br from-amber-400 via-amber-500 to-orange-600" />
          {/* One slow drift behind the gradient so the panel is not a flat
              slab. 18s: atmosphere, not a tic — this is chrome somebody
              looks at all day. */}
          <div aria-hidden className="ih-aurora pointer-events-none absolute -top-16 -left-10 w-52 h-52
                                      rounded-full bg-amber-200/35 blur-2xl" />
          {/* The company makes honey. This is the one thing in the panel that
              could not belong to anybody else's intranet. */}
          <svg aria-hidden className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.13]">
            <defs>
              <pattern id="ih-comb" width="28" height="24" patternUnits="userSpaceOnUse">
                <path d="M0 12 L7 0 L21 0 L28 12 L21 24 L7 24 Z"
                  fill="none" stroke="#fff" strokeWidth="1" />
                <path d="M-14 24 L-7 12 L7 12 L14 24 L7 36 L-7 36 Z"
                  fill="none" stroke="#fff" strokeWidth="1" />
                <path d="M14 24 L21 12 L35 12 L42 24 L35 36 L21 36 Z"
                  fill="none" stroke="#fff" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#ih-comb)" />
          </svg>
          {/* A lit edge at the bottom instead of the hard cut into the dark
              sidebar — the two surfaces meet rather than collide. */}
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-px
                                      bg-gradient-to-r from-transparent via-amber-200/70 to-transparent" />

          <div className={`relative flex items-center justify-between gap-2 ${collapsed ? 'px-2 py-4' : 'px-4 py-5'}`}>
            <div className="flex items-center gap-3 min-w-0">
              {/* Straight onto the amber: the mark carries its own dark oval,
                  so it holds on its own, and a white tile behind it only read
                  as packaging. */}
              <img src="/logo.png" alt="APIS India"
                className={`object-contain flex-shrink-0 transition-transform duration-300
                            hover:scale-105 drop-shadow-[0_2px_6px_rgba(120,53,15,.45)]
                            ${collapsed ? 'w-11 h-11' : 'w-14 h-14'}`} />
              {!collapsed && (
                <div className="min-w-0">
                  {/* "Intranet" alone says what the page is, not whose it is. */}
                  <p className="text-[9px] font-black uppercase tracking-[0.24em] text-amber-50/90 leading-none">
                    APIS India
                  </p>
                  <p className="mt-1.5 text-[23px] leading-none font-black uppercase tracking-[0.01em]
                                truncate text-[#2b2005]"
                    style={{ textShadow: '0 1px 0 rgba(255,236,179,.55)' }}>
                    Intranet
                  </p>
                  {/* A short rule under the word, in the light the panel is
                      lit from — it finishes the lockup and stops the word
                      floating in the middle of a gradient. */}
                  <span aria-hidden className="mt-2 block h-[2px] w-12 rounded-full
                                               bg-gradient-to-r from-[#2b2005]/70 to-transparent" />
                </div>
              )}
            </div>
            {/* Collapse toggle — small, sits fully inside the brand header
                (never straddles the sidebar's edge), centred on the lockup
                so it reads as part of it, and in the same spot collapsed or
                expanded so it is always where you left it. */}
            <button onClick={() => setCollapsed(c => !c)} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="w-6 h-6 rounded-lg bg-white/20 hover:bg-white/35 ring-1 ring-white/25
                         text-white flex items-center justify-center flex-shrink-0
                         transition-all hover:scale-110">
              {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        <nav className="ih-scroll-clean flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-2.5 pt-4">
          <button onClick={() => go('home')} title="Home"
            className={`w-full flex items-center gap-2.5 px-2.5 py-2.5 rounded-lg text-[13px] font-black mb-1.5 transition-all
                       ${active === 'home'
                         ? 'bg-white/10 text-amber-300 ring-1 ring-amber-500/30'
                         : 'text-amber-100/70 hover:bg-white/10 hover:text-white'}
                       ${collapsed ? 'justify-center' : ''}`}>
            <HomeIcon className="w-4 h-4 flex-shrink-0" />{!collapsed && 'Home'}
          </button>

          {!collapsed && <p className="px-2.5 pt-4 pb-1.5 text-[9px] font-bold text-amber-100/40 uppercase tracking-widest">Tools</p>}
          {VISIBLE_GROUPS.map(group => {
            const GIcon = group.icon;
            const open = !!openGroups[group.label];
            const hasActive = group.items.some(i => i.id === activeTool);
            return (
              <div key={group.label} className="mb-0.5">
                <button
                  onClick={() => { if (collapsed) setCollapsed(false); toggleGroup(group.label); }}
                  title={group.label}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-[12px] font-bold transition-all
                             ${hasActive ? group.accent : 'text-amber-100/70 hover:text-white'} hover:bg-white/10
                             ${collapsed ? 'justify-center' : 'justify-between'}`}>
                  <span className="flex items-center gap-2.5"><GIcon className="w-3.5 h-3.5 flex-shrink-0" />{!collapsed && group.label}</span>
                  {!collapsed && <ChevronDown className={`w-3 h-3 transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />}
                </button>
                {!collapsed && (
                  // max-h-96 (not max-h-60): the ceiling has to clear the
                  // tallest group or its last items get silently clipped off
                  // and become unclickable.
                  <div className={`overflow-hidden transition-all duration-300 ${open ? 'max-h-96' : 'max-h-0'}`}>
                    {group.items.map(item => {
                      const on = item.id === activeTool;
                      return (
                        <button key={item.id} onClick={() => go(item.id)}
                          className={`w-full flex items-center gap-2 pl-9 pr-2.5 py-2 rounded-lg text-[12px] font-semibold transition-all
                                     ${on ? `bg-white/10 ${group.accent}` : `text-amber-50/80 hover:bg-white/10 ${group.hoverAccent}`}`}>
                          <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${on ? `${group.dot} ih-pulse-glow` : 'bg-amber-100/40'}`} />
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {/* Per-tool secondary nav (e.g. Data Extractor's individual tools) */}
          {!collapsed && subNav}

          {!collapsed && (
            <>
              <p className="px-2.5 pt-4 pb-1.5 text-[9px] font-bold text-amber-100/40 uppercase tracking-widest">Resources</p>
              <button onClick={() => {
                go('home');
                setTimeout(() => document.getElementById('our-products')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
              }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[12px] font-bold
                           text-amber-50/80 hover:bg-white/10 hover:text-white transition-all">
                <Building2 className="w-3.5 h-3.5" />Our Products
              </button>

              <button onClick={() => go('apis-tree')} title="APIS Tree"
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[12px] font-bold transition-all
                           ${active === 'apis-tree'
                             ? 'bg-white/10 text-amber-300 ring-1 ring-amber-500/30'
                             : 'text-amber-50/80 hover:bg-white/10 hover:text-white'}`}>
                <Network className="w-3.5 h-3.5" />APIS Tree
              </button>

              <button onClick={() => go('policies')} title="Policies & Guidelines"
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[12px] font-bold transition-all
                           ${active === 'policies'
                             ? 'bg-white/10 text-amber-300 ring-1 ring-amber-500/30'
                             : 'text-amber-50/80 hover:bg-white/10 hover:text-white'}`}>
                <ShieldCheck className="w-3.5 h-3.5" />Policies & Guidelines
              </button>

              <button onClick={() => go('apis-wall')} title="APIS Wall"
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[12px] font-bold transition-all
                           ${active === 'apis-wall'
                             ? 'bg-white/10 text-amber-300 ring-1 ring-amber-500/30'
                             : 'text-amber-50/80 hover:bg-white/10 hover:text-white'}`}>
                <Images className="w-3.5 h-3.5" />APIS Wall
              </button>

              {canOpen('talent-match') && (
                <button onClick={() => go('talent-match')} title="TalentMatch — compare resumes with a JD"
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[12px] font-bold transition-all
                             ${active === 'talent-match'
                               ? 'bg-white/10 text-amber-300 ring-1 ring-amber-500/30'
                               : 'text-amber-50/80 hover:bg-white/10 hover:text-white'}`}>
                  <UserSearch className="w-3.5 h-3.5" />TalentMatch
                </button>
              )}

              {canOpen('ctc-calculator') && (
                <button onClick={() => go('ctc-calculator')} title="CTC Calculator"
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[12px] font-bold transition-all
                             ${active === 'ctc-calculator'
                               ? 'bg-white/10 text-amber-300 ring-1 ring-amber-500/30'
                               : 'text-amber-50/80 hover:bg-white/10 hover:text-white'}`}>
                  <Calculator className="w-3.5 h-3.5" />CTC Calculator
                </button>
              )}

              {canOpen('npd-tracker') && (
                <button onClick={() => go('npd-tracker')} title="NPD Master Tracker"
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[12px] font-bold transition-all
                             ${active === 'npd-tracker'
                               ? 'bg-white/10 text-amber-300 ring-1 ring-amber-500/30'
                               : 'text-amber-50/80 hover:bg-white/10 hover:text-white'}`}>
                  <ClipboardList className="w-3.5 h-3.5" />NPD Master Tracker
                </button>
              )}

              {canOpen('manpower-plan') && (
                <button onClick={() => go('manpower-plan')} title="Manpower Planning — sanctioned headcount and requests"
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[12px] font-bold transition-all
                             ${active === 'manpower-plan'
                               ? 'bg-white/10 text-amber-300 ring-1 ring-amber-500/30'
                               : 'text-amber-50/80 hover:bg-white/10 hover:text-white'}`}>
                  <UsersRound className="w-3.5 h-3.5" />Manpower Planning
                </button>
              )}

              {/* Who signs in, day by day. A superadmin always; anyone else
                  only when granted "Sign-ins" in Admin Console. */}
              {canOpen('sign-ins') && (
                <button onClick={() => go('sign-ins')} title="Sign-ins — who signs in to the intranet"
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[12px] font-bold transition-all
                             ${active === 'sign-ins'
                               ? 'bg-white/10 text-amber-300 ring-1 ring-amber-500/30'
                               : 'text-amber-50/80 hover:bg-white/10 hover:text-white'}`}>
                  <BarChart3 className="w-3.5 h-3.5" />Sign-ins
                </button>
              )}

              {/* Every employee nominates colleagues for the values - no grant
                  needed (the results are, inside the page). */}
              <button onClick={() => go('nominations')} title="UPLIFT Stars — nominate colleagues who live our values"
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[12px] font-bold transition-all
                           ${active === 'nominations'
                             ? 'bg-white/10 text-amber-300 ring-1 ring-amber-500/30'
                             : 'text-amber-50/80 hover:bg-white/10 hover:text-white'}`}>
                <Award className="w-3.5 h-3.5" />UPLIFT Stars
              </button>

              {/* Everybody's saved ID card. A superadmin always; anyone else
                  only when granted "Identity Cards" in Admin Console. */}
              {canOpen('identity-cards') && (
                <button onClick={() => go('identity-cards')} title="Identity Cards — every saved employee ID card"
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[12px] font-bold transition-all
                             ${active === 'identity-cards'
                               ? 'bg-white/10 text-amber-300 ring-1 ring-amber-500/30'
                               : 'text-amber-50/80 hover:bg-white/10 hover:text-white'}`}>
                  <IdCard className="w-3.5 h-3.5" />Identity Cards
                </button>
              )}

              {/* Mails the whole company at once. The narrowest grant in the
                  portal by intent -- one press reaches every employee from
                  the company's own address and cannot be taken back. */}
              {canOpen('company-mailer') && (
                <button onClick={() => go('company-mailer')} title="Company Mailer — one personally addressed mail to every employee"
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[12px] font-bold transition-all
                             ${active === 'company-mailer'
                               ? 'bg-white/10 text-amber-300 ring-1 ring-amber-500/30'
                               : 'text-amber-50/80 hover:bg-white/10 hover:text-white'}`}>
                  <Mails className="w-3.5 h-3.5" />Company Mailer
                </button>
              )}

              {canOpen('insurance') && (
                <button onClick={() => go('insurance')} title="Medical Insurance — health cover, cards and claims"
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[12px] font-bold transition-all
                             ${active === 'insurance'
                               ? 'bg-white/10 text-amber-300 ring-1 ring-amber-500/30'
                               : 'text-amber-50/80 hover:bg-white/10 hover:text-white'}`}>
                  <HeartPulse className="w-3.5 h-3.5" />Medical Insurance
                </button>
              )}

              {canOpen('attendance') && (
                <button onClick={() => go('attendance')} title="Attendance — live from Pocket HRMS"
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[12px] font-bold transition-all
                             ${active === 'attendance'
                               ? 'bg-white/10 text-amber-300 ring-1 ring-amber-500/30'
                               : 'text-amber-50/80 hover:bg-white/10 hover:text-white'}`}>
                  <CalendarDays className="w-3.5 h-3.5" />Attendance
                </button>
              )}

              {canOpen('manpower') && (
                <button onClick={() => go('manpower')} title="Plant Manpower — the plants' daily register"
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[12px] font-bold transition-all
                             ${active === 'manpower'
                               ? 'bg-white/10 text-amber-300 ring-1 ring-amber-500/30'
                               : 'text-amber-50/80 hover:bg-white/10 hover:text-white'}`}>
                  <Factory className="w-3.5 h-3.5" />Plant Manpower
                </button>
              )}

              {/* These are genuinely not built yet. They're dimmed and
                  `cursor-not-allowed` on purpose so it's obvious they differ
                  from the live tools above — which must NOT look dimmed. */}
              {COMING_SOON.map(c => {
                const CIcon = c.icon;
                return (
                  <div key={c.label} title={`${c.label} — not available yet`}
                    className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-[12px]
                               font-semibold text-amber-100/50 cursor-not-allowed opacity-60">
                    <span className="flex items-center gap-2.5"><CIcon className="w-3.5 h-3.5" />{c.label}</span>
                    <span className="text-[8px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-black/20 text-amber-100/60">Soon</span>
                  </div>
                );
              })}
            </>
          )}
        </nav>

        {!collapsed && (
          <div className="p-3 border-t border-white/[0.06] flex-shrink-0">
            <p className="text-[9px] text-amber-100/40 font-semibold text-right truncate">
              © {now.getFullYear()} APIS Enterprise Platform
            </p>
          </div>
        )}
      </aside>

      {/* ── Main ────────────────────────────────────────────────────────── */}
      <main className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-xl border-b border-slate-200">
          <div className="px-7 py-3 flex items-center gap-5">
            {active === 'home' ? (
              // Greeting header for the dashboard itself. The name comes from
              // the portal session — before that existed there was no app-wide
              // identity, so this deliberately greeted nobody by name rather
              // than showing every teammate the same hardcoded one.
              <div className="hidden lg:block pr-5 border-r border-slate-200 leading-tight">
                <p className="text-[15px] font-black text-slate-900 tracking-tight flex items-center gap-1.5">
                  {now.getHours() < 12 ? 'Good Morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening'}
                  {userName ? <span className="text-amber-600">{userName.trim().split(/\s+/)[0]}</span> : null}
                  <span aria-hidden></span>
                </p>
                <p className="text-[11px] font-semibold text-slate-400 mt-0.5">
                  Here's what's happening across your workspace today.
                </p>
              </div>
            ) : (
              <div className="hidden lg:flex items-center gap-3 pr-5 border-r border-slate-200">
                <img src="/logo.png" alt="APIS" className="w-9 h-9 object-contain flex-shrink-0" />
                <div className="leading-none">
                  <p className="text-[13px] font-black text-slate-900 tracking-tight">
                    {title || 'APIS Intranet Tools'}
                  </p>
                  <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400 mt-1">
                    {subtitle || 'Enterprise Platform'}
                  </p>
                </div>
              </div>
            )}

            <button onClick={openPalette}
              className="relative flex-1 max-w-md flex items-center gap-2 pl-9 pr-3 py-2 rounded-xl bg-slate-100
                         border border-transparent text-sm text-slate-400 hover:bg-slate-200/70 transition-all text-left">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              Search tools…
              <span className="ml-auto hidden sm:flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-white
                               border border-slate-200 text-[10px] font-bold text-slate-400">
                <Command className="w-2.5 h-2.5" />K
              </span>
            </button>

            {/* Stay Connected — moved out of the home page's right-column
                widget and into the header itself, right beside search, so
                it's visible immediately rather than requiring a scroll.
                Home-only (matches the greeting block above, same
                active === 'home' gate) since the header is shared by every
                screen in the shell. Amber ring + neon glow-on-hover ties it
                into the mustard theme while each icon keeps its own real
                brand colour underneath. */}
            {active === 'home' && (
              <div className="hidden md:flex items-center gap-1.5 pl-4 ml-1 border-l border-slate-200">
                {SOCIAL_LINKS.map(s => {
                  const Icon = s.icon;
                  return (
                    <a key={s.label} href={s.href} target="_blank" rel="noopener noreferrer" title={s.label}
                      style={{ ['--ih-neon' as string]: 'rgba(245,158,11,.5)' }}
                      className={`ih-tilt ih-neon w-7 h-7 rounded-full ${s.bg} flex items-center justify-center text-white
                                 ring-1 ring-amber-300/50 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:scale-110`}>
                      <Icon className="w-3.5 h-3.5" />
                    </a>
                  );
                })}

                {/* AmbitionBox — what employees say about working at APIS.
                    Just the blue mark, no circle behind it: the logo is its
                    own shape. Same footprint and hover lift as the icons
                    beside it. */}
                <a href="https://www.ambitionbox.com/reviews/apis-india-limited-reviews"
                  target="_blank" rel="noopener noreferrer" title="APIS India reviews on AmbitionBox"
                  className="w-7 h-7 flex items-center justify-center transition-all duration-300
                             hover:-translate-y-0.5 hover:scale-110">
                  <img src="/AmbitionBox.png" alt="AmbitionBox" className="w-7 h-7 max-w-none object-contain drop-shadow-sm" />
                </a>

                {/* Quote of the day — same neon-tilt treatment as the social
                    icons it sits beside, opens a small popup with today's
                    quote (dailyQuote() picks the same one for everyone all
                    day, see IntranetHomeShared). */}
                <div className="relative">
                  <button onClick={() => setQuoteOpen(o => !o)} title="Quote of the Day"
                    style={{ ['--ih-neon' as string]: 'rgba(245,158,11,.5)' }}
                    className="ih-tilt ih-neon w-7 h-7 rounded-full bg-gradient-to-br from-amber-400 to-orange-500
                               flex items-center justify-center text-white ring-1 ring-amber-300/50 shadow-sm
                               transition-all duration-300 hover:-translate-y-0.5 hover:scale-110">
                    <Quote className="w-3.5 h-3.5" />
                  </button>

                  {quoteOpen && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setQuoteOpen(false)} />
                      <div className="absolute right-0 top-[calc(100%+10px)] z-50 w-80 rounded-2xl bg-white shadow-2xl
                                     ring-1 ring-black/5 p-4 ih-palette-in">
                        <div className="flex items-center justify-between mb-2">
                          <p className="text-[10px] font-black uppercase tracking-widest text-amber-600 flex items-center gap-1.5">
                            <Quote className="w-3 h-3" />Quote of the Day
                          </p>
                          <button onClick={() => setQuoteOpen(false)} title="Close"
                            className="text-slate-300 hover:text-slate-600 transition-colors">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-[13px] font-semibold text-slate-700 leading-snug">"{todaysQuote.text}"</p>
                        <p className="text-[11px] font-bold text-slate-400 mt-2">— {todaysQuote.author}</p>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            <div className="ml-auto flex items-center gap-2">
              {/* Messages lives up here rather than in the sidebar: it is
                  checked many times a day and belongs with the other
                  always-on controls, not among the tools you open once. */}
              {canOpen('chat') && (
                <button onClick={() => go('chat' as ShellView)} title="Messages"
                  className={`relative p-2 rounded-lg transition-all ${active === 'chat'
                    ? 'text-amber-600 bg-amber-50' : 'text-slate-400 hover:text-amber-600 hover:bg-amber-50'}`}>
                  <MessageSquare className="w-4 h-4" />
                  {chat.unread > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[1.05rem] h-[1.05rem] px-1 rounded-full
                                     bg-amber-500 text-white text-[10px] font-black leading-none
                                     flex items-center justify-center ring-2 ring-white">
                      {chat.unread > 9 ? '9+' : chat.unread}
                    </span>
                  )}
                </button>
              )}

              {/* Notifications — same fixed-overlay/dropdown pattern as the
                  Quote of the Day popup above. Carries unread messages, the
                  new joiner's welcome, and birthday/anniversary wishes sent
                  to this person. A wish is only ever listed on the day it is
                  for: the server returns today's and no others, so this list
                  empties itself overnight with nothing having to run. */}
              <div className="relative">
                <button onClick={() => { setNotifOpen(o => !o); setNotifSeen(true); void wishes.markSeen(); }} title="Notifications"
                  className="relative p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-all">
                  <Bell className="w-4 h-4" />
                  {(chat.items.length > 0 || wishes.unseen > 0 || (welcomeNote && !notifSeen)) && (
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white" />
                  )}
                </button>

                {notifOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                    <div className="absolute right-0 top-[calc(100%+10px)] z-50 w-80 rounded-2xl bg-white shadow-2xl
                                   ring-1 ring-black/5 p-4 ih-palette-in">
                      <div className="flex items-center justify-between mb-1">
                        <p className="text-[10px] font-black uppercase tracking-widest text-amber-600 flex items-center gap-1.5">
                          <Bell className="w-3 h-3" />Notifications
                        </p>
                        <button onClick={() => setNotifOpen(false)} title="Close"
                          className="text-slate-300 hover:text-slate-600 transition-colors">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {welcomeNote && user && <div className="mt-2"><WelcomeNotification user={user} /></div>}
                      <WishNotifications wishes={wishes.wishes} />
                      {chat.items.length > 0 && (
                        <div className="-mx-1 mt-1 max-h-80 overflow-y-auto divide-y divide-slate-50">
                          {chat.items.map(n => (
                            <button key={n.conversationId} type="button"
                              onClick={() => { setNotifOpen(false); go('chat' as ShellView); }}
                              className="w-full flex items-start gap-2.5 px-2 py-2.5 text-left rounded-lg hover:bg-amber-50">
                              <span className="w-8 h-8 rounded-full bg-amber-100 text-amber-700 flex items-center
                                               justify-center flex-shrink-0">
                                <MessageSquare className="w-3.5 h-3.5" />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[12.5px] font-black text-slate-800">{n.name}</span>
                                <span className="block truncate text-[11.5px] text-slate-500">{n.preview}</span>
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                      {chat.items.length === 0 && wishes.wishes.length === 0 && !(welcomeNote && user) && (
                        <div className="flex flex-col items-center text-center py-6">
                          <div className="w-10 h-10 rounded-full bg-slate-50 flex items-center justify-center mb-2">
                            <Bell className="w-4.5 h-4.5 text-slate-300" />
                          </div>
                          <p className="text-[12.5px] font-bold text-slate-600">No notifications yet</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">You're all caught up.</p>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
              <button title="Help & Support — not available yet" className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-all">
                <HelpCircle className="w-4 h-4" />
              </button>
              {isSuperadmin && (
                <button onClick={() => go('admin-console' as ShellView)} title="Administrator console"
                  className={`p-2 rounded-lg transition-all ${active === 'admin-console'
                    ? 'text-amber-600 bg-amber-50' : 'text-slate-400 hover:text-amber-600 hover:bg-amber-50'}`}>
                  <Crown className="w-4 h-4" />
                </button>
              )}
              {/* Who is signed in. The initials were only ever a label; the
                  company already knows this person's code, department, work
                  number and joining date, and their own screen is the one
                  place all of it can be shown without a question being
                  raised. Sign out moves in here with it, so the top bar is
                  one control rather than two. */}
              <div className="relative">
                <button onClick={() => setMenuOpen(o => !o)}
                  title={userName || 'Signed in'}
                  className={`w-8 h-8 rounded-full bg-amber-100 ring-1 flex items-center justify-center
                              text-[11px] font-black text-amber-700 transition-all hover:ring-amber-400
                              ${menuOpen ? 'ring-amber-500 ring-2' : 'ring-amber-200'}`}>
                  {userName
                    ? userName.trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()
                    : <User className="w-4 h-4" />}
                </button>

                {menuOpen && (
                  <>
                    {/* Click anywhere else to close, including on the page
                        behind — a menu that only closes by its own button is
                        a menu people leave open. */}
                    <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                    <div className="ih-pop-in absolute right-0 top-10 z-50 w-56 rounded-xl bg-white
                                    shadow-xl ring-1 ring-slate-200 overflow-hidden">
                      <div className="px-3.5 py-3 border-b border-slate-100">
                        <p className="text-[13px] font-black text-slate-800 truncate">
                          {userName || 'Signed in'}
                        </p>
                        <p className="text-[11px] text-slate-400">Signed in</p>
                      </div>
                      <button onClick={() => { setMenuOpen(false); setProfileOpen(true); }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-[13px] font-bold
                                   text-slate-600 hover:bg-amber-50 hover:text-amber-700 transition-colors">
                        <User className="w-4 h-4" /> My Profile
                      </button>
                      <button onClick={() => { setMenuOpen(false); setCardOpen(true); }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-[13px] font-bold
                                   text-slate-600 hover:bg-amber-50 hover:text-amber-700 transition-colors
                                   border-t border-slate-100">
                        <IdCard className="w-4 h-4" /> Identity Card
                      </button>
                      {onSignOut && (
                        <button onClick={() => { setMenuOpen(false); onSignOut(); }}
                          className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-[13px] font-bold
                                     text-slate-600 hover:bg-rose-50 hover:text-rose-600 transition-colors
                                     border-t border-slate-100">
                          <LogOut className="w-4 h-4" /> Sign out
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </header>

        <div className={`${hideScrollbar ? 'ih-scroll-clean' : 'ih-scroll-bar'} flex-1 min-h-0 overflow-y-auto overflow-x-hidden`}>{children}</div>
        {welcomeVisible && user && <WelcomeToast user={user} onClose={() => setWelcomeOpen(false)} />}
        {profileOpen && <MyProfileCard onClose={() => setProfileOpen(false)} />}
        {cardOpen && <Suspense fallback={null}><MyIdCard onClose={() => setCardOpen(false)} /></Suspense>}
      </main>

      <ChatToasts toasts={chat.toasts} onDismiss={chat.dismiss}
        onOpen={id => { chat.dismiss(id); go('chat' as ShellView); }} />

      <PunchPopup employeeCode={user?.employee_code} />

      <AskApisButton onNavigate={onNavigate} canOpen={canOpen} userName={userName} employeeCode={user?.employee_code} userEmail={user?.email} />

      {/* ── Command palette — ⌘K / Ctrl+K from anywhere in the app ─────────── */}
      {paletteOpen && (
        <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[12vh] px-4
                        bg-slate-900/40 backdrop-blur-sm" onClick={() => setPaletteOpen(false)}>
          <div onClick={e => e.stopPropagation()}
            className="ih-palette-in w-full max-w-lg rounded-2xl bg-white shadow-2xl ring-1 ring-black/5 overflow-hidden">
            <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-100">
              <Search className="w-4 h-4 text-slate-400 flex-shrink-0" />
              <input ref={paletteInputRef} value={paletteQuery}
                onChange={e => { setPaletteQuery(e.target.value); setPaletteIndex(0); }}
                onKeyDown={onPaletteKey}
                placeholder="Jump to a tool…"
                className="flex-1 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none" />
              <kbd className="text-[10px] font-bold text-slate-400 px-1.5 py-0.5 rounded bg-slate-100">esc</kbd>
            </div>
            <div className="max-h-80 overflow-y-auto py-1.5">
              {paletteResults.length === 0 ? (
                <p className="px-4 py-6 text-center text-sm text-slate-400">No tools match "{paletteQuery}"</p>
              ) : paletteResults.map((t, i) => {
                const Icon = t.icon;
                const on = i === paletteIndex;
                return (
                  <button key={t.id} onMouseEnter={() => setPaletteIndex(i)} onClick={() => go(t.id)}
                    className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${on ? 'bg-cyan-50' : 'hover:bg-slate-50'}`}>
                    <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${t.gradient} flex items-center justify-center flex-shrink-0`}>
                      <Icon className="w-4 h-4 text-white" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-bold text-slate-800">{t.label}</p>
                      <p className="text-[11px] text-slate-400 truncate">{t.desc}</p>
                    </div>
                    {on && <CornerDownLeft className="w-3.5 h-3.5 text-cyan-500 flex-shrink-0" />}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-4 px-4 py-2 border-t border-slate-100 text-[10px] font-bold text-slate-400">
              <span className="flex items-center gap-1"><kbd className="px-1 py-0.5 rounded bg-slate-100">↑↓</kbd>navigate</span>
              <span className="flex items-center gap-1"><kbd className="px-1 py-0.5 rounded bg-slate-100">↵</kbd>open</span>
              <span className="flex items-center gap-1 ml-auto"><Command className="w-2.5 h-2.5" />K anywhere</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default IntranetShell;
