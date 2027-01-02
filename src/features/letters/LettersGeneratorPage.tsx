import { useState, useEffect } from 'react';
import { apiFetch } from '../portal/session';
import {
  FileText, FileWarning, ArrowLeft, ArrowRight, BarChart3,
  Mail, CheckCircle2, Layers, IndianRupee, PartyPopper, ShieldAlert, PackageCheck,
  Award,
} from 'lucide-react';
import { OfferLetterSimplePage } from './OfferLetterSimplePage';
import { WarningLetterPage } from './WarningLetterPage';
import { WelcomeAboardPage } from './WelcomeAboardPage';
import { FssaiReminderPage } from './FssaiReminderPage';
import { PoReminderPage } from './PoReminderPage';
import { StarsCertificatePage } from './StarsCertificatePage';
import { ArrearsPage } from '../arrears';
import { TOOL_STYLES } from '../../Components/toolStyles';

/* Pointer handlers come from the shared kit: it measures once per
   hover and batches its writes, where this file's old private copy
   measured inside every mousemove and forced a synchronous layout. */
import { onTilt3dMove, onTilt3dLeave } from '../../ui';
import { apiBase } from '../../apiBase';

const _API_BASE = apiBase();
const PMS_API = `${_API_BASE}/api/pms`;

type LetterKind = 'appraisal' | 'warning' | 'arrears' | 'welcome' | 'fssai' | 'po' | 'stars';

/* Add a new letter type by appending one entry here plus its page component —
   the hub cards, routing and stat lookups all key off this list. */
const LETTERS: {
  id: LetterKind;
  title: string;
  tag: string;
  blurb: string;
  bullets: string[];
  icon: any;
  /* Tailwind can't build class names at runtime, so every variant is spelled out. */
  bar: string;
  hover: string;
  iconWrap: string;
  tagCls: string;
  /* rgba accent fed to `--ih-neon` for the hover edge glow */
  glow: string;
  statsPath: string;
}[] = [
  {
    id: 'appraisal',
    title: 'Appraisal Letters',
    tag: 'Compensation',
    blurb: 'Annual compensation review letters with the Annexure-A salary break-up.',
    bullets: ['Salary revision', 'Promotion', 'Redesignation'],
    icon: FileText,
    bar: 'from-amber-500 to-orange-600',
    hover: 'hover:border-amber-300 hover:shadow-amber-500/10',
    iconWrap: 'bg-amber-50 text-amber-600 ring-amber-100',
    tagCls: 'bg-amber-50 text-amber-600 ring-amber-100',
    glow: 'rgba(245,158,11,.35)',
    statsPath: 'offer-letter',
  },
  {
    id: 'warning',
    title: 'Warning Letters',
    tag: 'Disciplinary',
    blurb: 'Formal disciplinary communication, issued to one employee or in bulk.',
    bullets: ['Verbal & written', 'Final warning', 'Show cause'],
    icon: FileWarning,
    bar: 'from-yellow-500 to-amber-600',
    hover: 'hover:border-yellow-300 hover:shadow-yellow-500/10',
    iconWrap: 'bg-yellow-50 text-yellow-700 ring-yellow-100',
    tagCls: 'bg-yellow-50 text-yellow-700 ring-yellow-100',
    glow: 'rgba(234,179,8,.35)',
    statsPath: 'warning-letter',
  },
  {
    id: 'arrears',
    title: 'Arrears Structure',
    tag: 'Compensation',
    blurb: 'Arrears already owed for a period that has passed, broken down component by component.',
    bullets: ['Earnings & reimbursements', 'Employee deductions', 'In-hand amount'],
    icon: IndianRupee,
    bar: 'from-teal-500 to-emerald-600',
    hover: 'hover:border-teal-300 hover:shadow-teal-500/10',
    iconWrap: 'bg-teal-50 text-teal-600 ring-teal-100',
    tagCls: 'bg-teal-50 text-teal-600 ring-teal-100',
    glow: 'rgba(20,184,166,.35)',
    statsPath: 'arrears',
  },
  {
    id: 'welcome',
    title: 'Welcome Aboard',
    tag: 'Onboarding',
    blurb: 'The new-joiner announcement, circulated to the company with their photograph.',
    bullets: ['Photo & profile', 'Company-wide Bcc', 'Preview before sending'],
    icon: PartyPopper,
    bar: 'from-emerald-500 to-green-600',
    hover: 'hover:border-emerald-300 hover:shadow-emerald-500/10',
    iconWrap: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
    tagCls: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
    glow: 'rgba(16,185,129,.35)',
    statsPath: 'welcome',
  },
  {
    id: 'stars',
    title: 'S.T.A.R.S Award',
    tag: 'Recognition',
    blurb: 'The monthly Strive to Achieve Record Sales certificate, for General Trade and Alternate Channels.',
    bullets: ['Certificate of Achievement', 'GT & Alternate', 'Preview before sending'],
    icon: Award,
    bar: 'from-amber-400 to-yellow-600',
    hover: 'hover:border-yellow-300 hover:shadow-yellow-500/10',
    iconWrap: 'bg-yellow-50 text-yellow-600 ring-yellow-100',
    tagCls: 'bg-yellow-50 text-yellow-600 ring-yellow-100',
    glow: 'rgba(202,138,4,.35)',
    statsPath: 'stars-certificate',
  },
  {
    id: 'fssai',
    title: 'FSSAI License Reminder',
    tag: 'Customers',
    blurb: 'Upload the customer sheet and mail who has an expired or expiring FSSAI license — daily, automatically.',
    bullets: ['Expired', 'Expiring in 2 days', 'Daily auto-mail'],
    icon: ShieldAlert,
    bar: 'from-rose-500 to-orange-500',
    hover: 'hover:border-rose-300 hover:shadow-rose-500/10',
    iconWrap: 'bg-rose-50 text-rose-600 ring-rose-100',
    tagCls: 'bg-rose-50 text-rose-600 ring-rose-100',
    glow: 'rgba(244,63,94,.35)',
    statsPath: 'fssai',
  },
  {
    id: 'po',
    title: 'PO Receipt Reminder',
    tag: 'Purchase',
    blurb: 'Upload the PO sheet and mail which receipts are overdue or due in the next 7 days — daily, automatically.',
    bullets: ['Overdue (up to 30 days)', 'Due in next 7 days', 'Daily auto-mail'],
    icon: PackageCheck,
    bar: 'from-sky-500 to-indigo-500',
    hover: 'hover:border-sky-300 hover:shadow-sky-500/10',
    iconWrap: 'bg-sky-50 text-sky-600 ring-sky-100',
    tagCls: 'bg-sky-50 text-sky-600 ring-sky-100',
    glow: 'rgba(14,165,233,.35)',
    statsPath: 'po',
  },
];

type Stats = Record<string, { total: number; sent: number }>;

interface Props {
  onNavigateBack?: () => void;
  onNavigateToApprovals?: () => void;
}

export function LettersGeneratorPage({ onNavigateToApprovals }: Props) {
  const [kind, setKind] = useState<LetterKind | null>(null);
  const [stats, setStats] = useState<Stats>({});


  // Live counts make the hub reflect real activity instead of static marketing
  // copy. Failures are silent on purpose — the hub must still render offline.
  useEffect(() => {
    if (kind) return;
    let alive = true;
    (async () => {
      const out: Stats = {};
      await Promise.all(LETTERS.map(async l => {
        try {
          const r = await apiFetch(`${PMS_API}/${l.statsPath}/history/?limit=1`);
          if (!r.ok) return;
          const d = await r.json();
          out[l.id] = { total: d.summary?.total ?? 0, sent: d.summary?.sent ?? 0 };
        } catch { /* offline / not deployed yet — card just shows no counts */ }
      }));
      if (alive) setStats(out);
    })();
    return () => { alive = false; };
  }, [kind]);

  /* ── A letter type is open ───────────────────────────────────────────── */
  if (kind) {
    const active = LETTERS.find(l => l.id === kind)!;
    const Icon = active.icon;
    return (
      <div className="min-h-full bg-[#f5f7fa]">
        <style>{TOOL_STYLES}</style>
        <div className="bg-white px-6 py-2.5 flex items-center gap-3 relative z-20
                        border-b border-slate-200 shadow-sm">
          <button onClick={() => setKind(null)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-bold
                       text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-all">
            <ArrowLeft className="w-3.5 h-3.5" />All Letters
          </button>
          <div className="w-px h-5 bg-slate-200" />
          <div className="flex items-center gap-2 min-w-0">
            <Icon className="w-4 h-4 text-slate-400 flex-shrink-0" />
            <p className="text-slate-800 font-bold text-[13px] truncate">{active.title}</p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {active.id === 'appraisal' && onNavigateToApprovals && (
              <button onClick={onNavigateToApprovals}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-bold
                           text-emerald-600 hover:bg-emerald-50 transition-all">
                <BarChart3 className="w-3.5 h-3.5" />Approvals
              </button>
            )}
          </div>
        </div>
        {active.id === 'appraisal' ? <OfferLetterSimplePage />
          : active.id === 'arrears' ? <ArrearsPage />
            : active.id === 'welcome' ? <WelcomeAboardPage />
              : active.id === 'fssai' ? <FssaiReminderPage />
              : active.id === 'po' ? <PoReminderPage />
              : active.id === 'stars' ? <StarsCertificatePage />
                : <WarningLetterPage />}
      </div>
    );
  }

  /* ── Hub — fills the shell's content area, centred ───────────────────── */
  const grandTotal = Object.values(stats).reduce((a, s) => a + s.total, 0);
  const grandSent = Object.values(stats).reduce((a, s) => a + s.sent, 0);

  return (
    <div className="min-h-full relative flex flex-col overflow-hidden">
      <style>{TOOL_STYLES}</style>
      {/* The desk-and-envelope illustration is the page, the way every other
          hub/sign-in screen in the intranet works now — not a colour wash. */}
      <img src="/letter_generator_bg.png" alt="" aria-hidden decoding="async"
        className="absolute inset-0 w-full h-full object-cover" />

      {/* Vertically centred within whatever height the shell provides */}
      <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center px-6 py-6">
        <div className="w-full max-w-4xl">
          {/* Hero */}
          <div className="tp-reveal text-center mb-8">
            <span className="ih-float ih-halo inline-flex w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500
              items-center justify-center shadow-lg shadow-amber-500/30 mb-4"
              style={{ ['--ih-halo' as string]: 'rgba(245,158,11,.45)' }}>
              <Mail className="w-7 h-7 text-white" />
            </span>
            <h1 className="text-4xl sm:text-5xl font-black tracking-tight mb-3 text-slate-900">
              Letters Generator
            </h1>
            <p className="text-slate-600 text-sm max-w-md mx-auto leading-relaxed font-medium">
              Generate, send and archive official employee letters — each type with its own
              template, delivery and searchable history.
            </p>

            {grandTotal > 0 && (
              <div className="flex items-center justify-center gap-7 mt-6">
                {[
                  { icon: Layers, val: grandTotal, label: 'Generated', cls: 'text-slate-700' },
                  { icon: Mail, val: grandSent, label: 'Delivered', cls: 'text-emerald-600' },
                  { icon: CheckCircle2, val: LETTERS.length, label: 'Letter types', cls: 'text-amber-600' },
                ].map(s => {
                  const I = s.icon;
                  return (
                    <div key={s.label} className="tp-pop-in text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <I className={`w-3.5 h-3.5 ${s.cls} opacity-60`} />
                        <p className={`text-xl font-black tabular-nums ${s.cls}`}>{s.val}</p>
                      </div>
                      <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400 mt-0.5">
                        {s.label}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {LETTERS.map((l, i) => {
              const Icon = l.icon;
              const st = stats[l.id];
              return (
                <button key={l.id} onClick={() => setKind(l.id)}
                  onMouseMove={onTilt3dMove} onMouseLeave={onTilt3dLeave}
                  className={`ih-inview ih-tilt3d ih-spotlight ih-neon group relative text-left rounded-2xl
                              bg-white/95 backdrop-blur-xl border border-slate-200
                              p-6 shadow-[0_25px_60px_-20px_rgba(217,119,6,.25)] overflow-hidden
                              hover:shadow-xl ${l.hover}`}
                  style={{ transitionDelay: `${i * 80}ms`, '--ih-neon': l.glow } as any}>
                  <div className={`absolute top-0 left-0 h-1 w-full bg-gradient-to-r ${l.bar}
                                   opacity-0 group-hover:opacity-100 transition-opacity`} />

                  <div className="flex items-start justify-between mb-4">
                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center
                                     ring-1 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6 ${l.iconWrap}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase
                                      tracking-widest ring-1 ${l.tagCls}`}>
                      {l.tag}
                    </span>
                  </div>

                  <h2 className="text-lg font-black text-slate-900 mb-1.5">{l.title}</h2>
                  <p className="text-[13px] text-slate-500 leading-relaxed mb-4">{l.blurb}</p>

                  <div className="flex flex-wrap gap-1.5 mb-5">
                    {l.bullets.map(b => (
                      <span key={b}
                        className="px-2 py-0.5 rounded-md text-[11px] font-semibold
                                   text-slate-500 bg-slate-50 ring-1 ring-slate-100">
                        {b}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center justify-between pt-3.5 border-t border-slate-100">
                    <p className="text-[11px] font-bold text-slate-400 tabular-nums">
                      {st
                        ? st.total > 0
                          ? <>{st.total} issued · <span className="text-emerald-600">{st.sent} sent</span></>
                          : 'No letters yet'
                        : '—'}
                    </p>
                    <span className="flex items-center gap-1 text-[12px] font-black text-slate-400
                                     group-hover:text-slate-900 transition-colors">
                      Open
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export default LettersGeneratorPage;
