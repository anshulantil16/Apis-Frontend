/* Identity Cards - every employee ID card saved on the intranet.

   For a superadmin or someone granted "Identity Cards" (AppKey
   IDENTITY_CARDS). Lists the cards people have saved through profile menu
   > Identity Card, newest first, with the counts worked out on the server.
   The date filter is the day a card was last saved (photo or details).
   Only COMPLETE cards are listed and downloaded - photo, blood group,
   emergency number and mobile - the server decides (idcard.views.complete);
   the rest are only counted.

   A card is opened from /api/idcard/people/<id>/ and drawn with the same
   idCardDraw.ts the person's own popup uses, so HR sees exactly the card the
   employee sees and downloads the same PNG. */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download, FileText, Hourglass, IdCard, Loader2, Pencil, Plus, RefreshCw, RotateCcw, Search, Users, X,
} from 'lucide-react';

import { apiFetch } from '../portal/session';
import { apiBase } from '../../apiBase';
import { H, W, loadImage, type Card } from '../home/idCardDraw';
import { buildCardsPdf, renderCard } from './idCardPdf';
import { CardEditor } from './CardEditor';

const API = `${apiBase()}/api/idcard`;

interface Row {
  id: number; name: string; employeeCode: string; department: string; designation: string; location: string;
  dateOfJoining: string | null; bloodGroup: string; mobile: string; emergencyMobile: string;
  thumb: string | null; hasPhoto: boolean; photoUpdatedAt: string | null; updatedAt: string;
}
interface Data {
  rows: Row[]; limited: boolean; firstDay: string | null; today: string;
  counts: { cards: number; incomplete: number };
  canReset?: boolean;
}

/* A local yyyy-mm-dd - never toISOString, which is UTC and gives yesterday
   in IST before 05:30. */
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const when = (s: string | null) => (s ? new Date(s).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

const PRESETS: { key: string; label: string; range: () => [string, string] }[] = [
  { key: 'all', label: 'All time', range: () => ['', ''] },
  { key: 'today', label: 'Today', range: () => { const t = iso(new Date()); return [t, t]; } },
  { key: '7', label: 'Last 7 days', range: () => { const d = new Date(); const t = iso(d); d.setDate(d.getDate() - 6); return [iso(d), t]; } },
  { key: '30', label: 'Last 30 days', range: () => { const d = new Date(); const t = iso(d); d.setDate(d.getDate() - 29); return [iso(d), t]; } },
  { key: 'month', label: 'This month', range: () => { const d = new Date(); const t = iso(d); d.setDate(1); return [iso(d), t]; } },
];

export function IdentityCardsPage() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [preset, setPreset] = useState('all');
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<Row | null>(null);
  const [saving, setSaving] = useState(false);
  const [pdfDone, setPdfDone] = useState<[number, number] | null>(null);
  // HR's card editor: undefined = closed, null = pick somebody new, a number = that person.
  const [editing, setEditing] = useState<number | null | undefined>(undefined);
  const [resetting, setResetting] = useState(false);
  const asked = useRef(0);

  useEffect(() => { const t = window.setTimeout(() => setQ(text.trim()), 350); return () => window.clearTimeout(t); }, [text]);

  const load = useCallback(async () => {
    const me = ++asked.current;
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      if (q) qs.set('q', q);
      const r = await apiFetch(`${API}/all/?${qs}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || `Could not load the cards (${r.status}).`);
      if (me === asked.current) { setData(d); setError(''); }
    } catch (e) {
      if (me === asked.current) setError(e instanceof Error ? e.message : 'Could not load the cards.');
    } finally {
      if (me === asked.current) setLoading(false);
    }
  }, [from, to, q]);
  useEffect(() => { const t = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(t); }, [load]);

  /* The same filters as the list, so the file holds exactly the cards on
     screen (all of them - the screen stops at 1,000). */
  const download = async () => {
    setSaving(true);
    try {
      const qs = new URLSearchParams();
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      if (q) qs.set('q', q);
      const r = await apiFetch(`${API}/all/download/?${qs}`);
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        throw new Error(d.error || `Could not build the file (${r.status}).`);
      }
      const name = /filename="([^"]+)"/.exec(r.headers.get('Content-Disposition') || '')?.[1] || 'Identity-Cards.xlsx';
      const a = document.createElement('a');
      a.href = URL.createObjectURL(await r.blob());
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not build the file.');
    } finally {
      setSaving(false);
    }
  };

  /* Print-ready PDF of the cards on screen: 8 a sheet, fronts then backs. */
  const dmy = (v: string) => v.split('-').reverse().join('-');
  const downloadPdf = async () => {
    if (!data?.rows.length) return;
    setPdfDone([0, data.rows.length]);
    try {
      const caption = from || to ? `saved ${from ? dmy(from) : 'from the first'} to ${to ? dmy(to) : 'today'}` : 'all time';
      const blob = await buildCardsPdf(API, data.rows.map(r => r.id), caption, (d, t) => setPdfDone([d, t]));
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = from || to ? `Identity-Cards_${from ? dmy(from) : 'start'}_to_${to ? dmy(to) : dmy(data.today)}.pdf` : 'Identity-Cards_all-time.pdf';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not build the PDF.');
    } finally {
      setPdfDone(null);
    }
  };

  const pick = (key: string) => {
    const p = PRESETS.find(x => x.key === key);
    if (!p) return;
    const [a, b] = p.range();
    setPreset(key); setFrom(a); setTo(b);
  };

  const c = data?.counts;
  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1500px] mx-auto">
      <div className="rounded-2xl ring-1 ring-amber-200 bg-gradient-to-r from-amber-100 via-amber-50 to-orange-50 px-6 py-5 flex flex-wrap items-center gap-4">
        <span className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm flex items-center justify-center"><IdCard className="w-7 h-7" /></span>
        <div>
          <h1 className="text-[22px] font-black text-slate-900 leading-tight">Identity Cards</h1>
          <p className="text-[13px] font-semibold text-amber-900/80">Every employee ID card saved on the intranet, with its photo and details.</p>
        </div>
        <button type="button" onClick={() => setEditing(null)}
          title="Make an ID card for an employee: photo and details"
          className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 px-3.5 py-2 text-[12.5px] font-black text-white shadow-sm">
          <Plus className="w-3.5 h-3.5" />Create ID card
        </button>
        <button type="button" onClick={() => void downloadPdf()} disabled={!!pdfDone || !data || data.rows.length === 0}
          title="Print-ready PDF: 8 cards a sheet at real size, fronts then backs"
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-3.5 py-2 text-[12.5px] font-black text-white shadow-sm disabled:opacity-50">
          {pdfDone ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
          {pdfDone ? `Building PDF… ${pdfDone[0]}/${pdfDone[1]}` : `Download PDF${data ? ` (${data.rows.length.toLocaleString('en-IN')})` : ''}`}
        </button>
        <button type="button" onClick={() => void download()} disabled={saving || !data || data.counts.cards === 0}
          title={`Excel of the ${data?.counts.cards ?? ''} cards matching the dates and filters below`}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white ring-1 ring-amber-300 px-3.5 py-2 text-[12.5px] font-black text-amber-800 shadow-sm hover:bg-amber-50 disabled:opacity-50">
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
          Download Excel{data ? ` (${data.counts.cards.toLocaleString('en-IN')})` : ''}
        </button>
        <button type="button" onClick={() => void load()} disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-3.5 py-2 text-[12.5px] font-black text-white shadow-sm disabled:opacity-60">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />Refresh
        </button>
        {data?.canReset && (
          <button type="button" onClick={() => setResetting(true)}
            title="Delete every saved ID card so everybody starts again (super admin only)"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white ring-1 ring-rose-300 px-3.5 py-2 text-[12.5px] font-black text-rose-700 shadow-sm hover:bg-rose-50">
            <RotateCcw className="w-3.5 h-3.5" />Reset
          </button>
        )}
      </div>

      {/* Filters: one row. The dates are the day a card was last saved. */}
      <div className="rounded-2xl bg-white ring-1 ring-slate-200 px-4 py-3 flex flex-wrap items-center gap-3">
        <div className="flex rounded-xl bg-amber-50 ring-1 ring-amber-200 p-1">
          {PRESETS.map(p => (
            <button key={p.key} type="button" onClick={() => pick(p.key)}
              className={`rounded-lg px-3 py-1.5 text-[12px] font-black transition-colors ${preset === p.key ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-sm' : 'text-amber-800 hover:bg-white'}`}>
              {p.label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-1.5 text-[12px] font-bold text-slate-500">Saved from
          <input type="date" value={from} max={to || data?.today} min={data?.firstDay ?? undefined}
            onChange={e => { setFrom(e.target.value); setPreset(''); }}
            className="rounded-lg ring-1 ring-slate-200 px-2 py-1.5 text-[12.5px] text-slate-800" />
        </label>
        <label className="flex items-center gap-1.5 text-[12px] font-bold text-slate-500">to
          <input type="date" value={to} min={from || data?.firstDay || undefined} max={data?.today}
            onChange={e => { setTo(e.target.value); setPreset(''); }}
            className="rounded-lg ring-1 ring-slate-200 px-2 py-1.5 text-[12.5px] text-slate-800" />
        </label>
        <label className="ml-auto flex items-center gap-2 rounded-lg ring-1 ring-slate-200 px-2.5 py-1.5 min-w-[16rem]">
          <Search className="w-4 h-4 text-slate-400" />
          <input value={text} onChange={e => setText(e.target.value)} placeholder="Name, code, department…"
            className="flex-1 text-[12.5px] outline-none bg-transparent" />
        </label>
      </div>

      {error && <p className="rounded-xl bg-rose-50 ring-1 ring-rose-200 px-4 py-3 text-sm font-semibold text-rose-700">{error}</p>}

      {c && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Tile icon={IdCard} tone="border-l-amber-400 text-amber-600 bg-amber-50" label="Cards ready to download" value={c.cards} />
          <Tile icon={Hourglass} tone="border-l-slate-400 text-slate-600 bg-slate-100" label="Started but not complete (not listed)" value={c.incomplete} />
        </div>
      )}

      {!data && loading ? (
        <div className="py-20 text-center"><Loader2 className="w-7 h-7 animate-spin mx-auto text-amber-500" /></div>
      ) : data && data.rows.length === 0 ? (
        <div className="rounded-2xl bg-white ring-1 ring-slate-200 px-6 py-14 text-center">
          <Users className="w-9 h-9 mx-auto text-amber-500" />
          <p className="mt-3 text-[15px] font-black text-slate-800">No complete cards match</p>
          <p className="mt-1 text-[13px] text-slate-500">A card appears here once its owner has added a photo, blood group, emergency number and mobile under profile menu › Identity Card.</p>
        </div>
      ) : data && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
            {data.rows.map(r => <Person key={r.id} r={r} onOpen={() => setOpen(r)} />)}
          </div>
          {data.limited && <p className="text-center text-[12px] text-slate-500">Showing the newest {data.rows.length}. Narrow the dates or search to see the rest.</p>}
        </>
      )}

      {open && <CardModal row={open} onClose={() => setOpen(null)} onEdit={() => { setEditing(open.id); setOpen(null); }} />}
      {editing !== undefined && (
        <CardEditor api={API} personId={editing}
          onClose={changed => { setEditing(undefined); if (changed) void load(); }} />
      )}
      {resetting && (
        <ResetModal total={(c?.cards ?? 0) + (c?.incomplete ?? 0)} filtered={!!(from || to || q)}
          onClose={done => { setResetting(false); if (done) void load(); }} />
      )}
    </div>
  );
}

/* Super admin only (the server checks too): deletes EVERY saved card -
   photo, blood group, numbers - complete or not, whatever the filters say.
   Typing RESET is the confirmation. */
function ResetModal({ total, filtered, onClose }: { total: number; filtered: boolean; onClose: (done: boolean) => void }) {
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [removed, setRemoved] = useState<{ cards: number; photos: number } | null>(null);
  const go = async () => {
    setBusy(true); setErr('');
    try {
      const r = await apiFetch(`${API}/reset/`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirm: word }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `Could not reset (${r.status}).`);
      setRemoved(d.removed);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not reset.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={() => !busy && onClose(!!removed)}>
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200 overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-2 px-5 py-3.5 border-b border-slate-100">
          <RotateCcw className="w-4 h-4 text-rose-600" />
          <h2 className="text-[15px] font-black text-slate-900">Reset identity cards</h2>
          <button type="button" onClick={() => onClose(!!removed)} disabled={busy} className="ml-auto p-1 rounded-lg hover:bg-slate-100"><X className="w-4 h-4 text-slate-500" /></button>
        </div>
        {removed ? (
          <div className="px-5 py-5 space-y-4">
            <p className="text-[13.5px] text-slate-700">Done. <b>{removed.cards.toLocaleString('en-IN')}</b> cards and <b>{removed.photos.toLocaleString('en-IN')}</b> photos were deleted. Everybody now starts their card again from the profile menu.</p>
            <button type="button" onClick={() => onClose(true)} className="w-full rounded-xl bg-slate-900 px-4 py-2 text-[13px] font-black text-white">Close</button>
          </div>
        ) : (
          <div className="px-5 py-5 space-y-3">
            <p className="text-[13.5px] text-slate-700">
              This deletes <b>every saved ID card</b>{filtered ? ', not only the ones in this view' : <> - <b>{total.toLocaleString('en-IN')}</b> in all</>}:
              photos, blood groups, emergency and mobile numbers, complete or not. Names, codes and joining dates stay (they come from HRMS).
            </p>
            <p className="rounded-xl bg-rose-50 ring-1 ring-rose-200 px-3 py-2 text-[12.5px] font-bold text-rose-700">This cannot be undone. Download the Excel or PDF first if you need a copy.</p>
            <label className="block text-[12.5px] font-bold text-slate-600">Type <span className="font-black text-rose-700">RESET</span> to confirm
              <input value={word} onChange={e => setWord(e.target.value)} autoFocus
                className="mt-1 w-full rounded-lg ring-1 ring-slate-300 px-3 py-2 text-[13px] outline-none focus:ring-rose-400" />
            </label>
            {err && <p className="text-[12.5px] font-semibold text-rose-700">{err}</p>}
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => onClose(false)} disabled={busy}
                className="flex-1 rounded-xl ring-1 ring-slate-300 px-4 py-2 text-[13px] font-black text-slate-700 hover:bg-slate-50">Cancel</button>
              <button type="button" onClick={() => void go()} disabled={busy || word.trim().toUpperCase() !== 'RESET'}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2 text-[13px] font-black text-white disabled:opacity-40">
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}Delete all cards
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Tile({ icon: Icon, tone, label, value }: { icon: typeof IdCard; tone: string; label: string; value: number }) {
  const [edge, ...icon] = tone.split(' ');
  return (
    <div className={`rounded-2xl bg-white ring-1 ring-slate-200 border-l-4 ${edge} px-4 py-3.5`}>
      <div className="flex items-center gap-2">
        <span className={`w-8 h-8 rounded-lg flex items-center justify-center ${icon.join(' ')}`}><Icon className="w-4 h-4" /></span>
        <p className="text-[11.5px] font-bold uppercase tracking-wide text-slate-500 leading-tight">{label}</p>
      </div>
      <p className="mt-2 text-[28px] font-black text-slate-900 leading-none tabular-nums">{value.toLocaleString('en-IN')}</p>
    </div>
  );
}

function Person({ r, onOpen }: { r: Row; onOpen: () => void }) {
  const role = [r.department, r.designation].filter(Boolean).join(' · ');
  return (
    <div className="rounded-2xl bg-white ring-1 ring-slate-200 p-3.5 flex gap-3 hover:shadow-md transition-shadow">
      <span className="w-[4.2rem] h-[5.4rem] rounded-lg bg-slate-100 ring-1 ring-slate-200 overflow-hidden flex-shrink-0 flex items-center justify-center">
        {r.thumb && <img src={r.thumb} alt="" className="w-full h-full object-cover" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-black text-slate-900 truncate">{r.name}</p>
        <p className="text-[11.5px] font-bold text-amber-700">{r.employeeCode}</p>
        <p className="text-[11.5px] text-slate-500 truncate">{role || '—'}</p>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {r.bloodGroup && <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10.5px] font-black text-rose-700">{r.bloodGroup}</span>}
        </div>
        <div className="mt-1.5 flex items-center gap-2">
          <span className="text-[10.5px] text-slate-400">Saved {when(r.updatedAt)}</span>
          <button type="button" onClick={onOpen}
            className="ml-auto rounded-lg bg-amber-500 hover:bg-amber-600 px-2.5 py-1 text-[11.5px] font-black text-white">View card</button>
        </div>
      </div>
    </div>
  );
}

function CardModal({ row, onClose, onEdit }: { row: Row; onClose: () => void; onEdit: () => void }) {
  const [sides, setSides] = useState<{ front: HTMLCanvasElement; back: HTMLCanvasElement } | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const r = await apiFetch(`${API}/people/${row.id}/`);
        const card: Card = await r.json();
        if (!r.ok) throw new Error((card as unknown as { error?: string }).error || 'Could not load this card.');
        const drawn = await renderCard(card, await loadImage('/logo.png'));
        if (live) setSides(drawn);
      } catch (e) {
        if (live) setErr(e instanceof Error ? e.message : 'Could not load this card.');
      }
    })();
    return () => { live = false; };
  }, [row.id]);

  const download = () => {
    if (!sides) return;
    const gap = 60;
    const out = document.createElement('canvas');
    out.width = W * 2 + gap * 3; out.height = H + gap * 2;
    const ctx = out.getContext('2d')!;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(sides.front, gap, gap);
    ctx.drawImage(sides.back, W + gap * 2, gap);
    out.toBlob(b => {
      if (!b) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = `ID-Card-${row.employeeCode}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose} />
      <div className="ih-pop-in relative w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200">
        <div className="sticky top-0 z-10 flex items-center gap-3 px-5 py-4 bg-gradient-to-r from-amber-100 via-amber-50 to-orange-50 border-b border-amber-100">
          <IdCard className="w-5 h-5 text-amber-600" />
          <div className="min-w-0">
            <p className="text-[16px] font-black text-slate-900 truncate">{row.name}</p>
            <p className="text-[12px] font-semibold text-amber-800/80">{row.employeeCode} · saved {when(row.updatedAt)}</p>
          </div>
          <button type="button" onClick={onEdit} title="Change this person's photo or details"
            className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-white ring-1 ring-amber-300 px-3.5 py-2 text-[13px] font-black text-amber-800 hover:bg-amber-50">
            <Pencil className="w-4 h-4" />Edit
          </button>
          <button type="button" onClick={download} disabled={!sides}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-2 text-[13px] font-black text-white shadow-sm disabled:opacity-50">
            <Download className="w-4 h-4" />Download
          </button>
          <button type="button" onClick={onClose} title="Close" className="w-9 h-9 rounded-lg hover:bg-white/70 flex items-center justify-center text-slate-500"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5">
          {err ? <p className="text-center text-rose-700 font-semibold">{err}</p> : (
            <div className="grid grid-cols-2 gap-4">
              {(['front', 'back'] as const).map(side => (
                <figure key={side} className="text-center">
                  {sides ? <img src={sides[side].toDataURL('image/png')} alt={`${side} of the card`} className="w-full rounded-xl shadow-lg ring-1 ring-slate-200" />
                    : <div className="aspect-[54/86] rounded-xl bg-slate-100 animate-pulse" />}
                  <figcaption className="mt-2 text-[11.5px] font-bold uppercase tracking-wide text-slate-400">{side}</figcaption>
                </figure>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
