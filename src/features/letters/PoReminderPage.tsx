import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload, FileSpreadsheet, Users, Plus, Trash2, Save, Send, FlaskConical,
  AlertOctagon, CalendarClock, Search, Mail, History, CheckCircle2, XCircle, Loader2, X, Download,
} from 'lucide-react';
import { apiFetch } from '../portal/session';
import { apiBase } from '../../apiBase';

/* PO receipt reminders — built like the FSSAI reminder. Upload the ERP
   purchase-line sheet; the server keeps the latest list, works out which
   lines are overdue (up to `maxOverdueDays`) or due within `dueDays`, and
   mails the saved people — now, as a test to yourself, or every morning from
   the daily job (`manage.py send_po_reminders`). All rules live on the
   server; this page only shows them. */

const API = `${apiBase()}/api/pms/po`;

interface PoLine {
  id: number; vendor: string; status: string; no: string; description: string;
  orderDate: string; expectedDate: string; dueSoon: string; daysOverdue: number | null;
}
interface Recipient { name: string; email: string }
interface SendLog {
  id: number; kind: string; kindLabel: string; forDate: string; sentAt: string; sentBy: string;
  recipients: string[]; cc?: string[]; overdue: number; due: number; ok: boolean; error: string;
}
interface State {
  today: string; dueDays: number; maxOverdueDays: number; maxRecipients: number; maxCc: number;
  config: {
    recipients: Recipient[]; cc: string[]; autoEnabled: boolean;
    fileName: string; uploadedBy: string; uploadedAt: string; rowCount: number;
  };
  overdue: PoLine[]; dueSoon: PoLine[];
  preview: { subject: string; text: string; html: string; from: string; to: string; toName: string; cc: string[]; attachment: string };
  devOnly: boolean;
  lastAuto: SendLog | null;
  uploaded?: { rows: number; skipped: number; problems: string[]; blank: number; hidden?: number };
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const r = await apiFetch(`${API}${path}`, init);
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `Request failed (${r.status}).`);
  return d as T;
}

/* "a@x.com, b@y.com" or one per line -> ["a@x.com", "b@y.com"] */
const splitEmails = (v: string) => v.split(/[\s,;]+/).map(e => e.trim().toLowerCase()).filter(Boolean);

const card = 'rounded-2xl bg-white border border-slate-200 shadow-sm';

export function PoReminderPage() {
  const [st, setSt] = useState<State | null>(null);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'' | 'upload' | 'save' | 'test' | 'now'>('');
  const [recips, setRecips] = useState<Recipient[]>([]);
  const [cc, setCc] = useState<string[]>([]);
  const [ccDraft, setCcDraft] = useState('');
  const [auto, setAuto] = useState(false);
  const [tab, setTab] = useState<'overdue' | 'due' | 'preview' | 'history'>('due');
  const [q, setQ] = useState('');
  const [history, setHistory] = useState<SendLog[]>([]);
  const [plain, setPlain] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const adopt = (d: State) => {
    setSt(d);
    setRecips(d.config.recipients.length ? d.config.recipients : [{ name: '', email: '' }]);
    setCc(d.config.cc ?? []);
    setCcDraft('');
    setAuto(d.config.autoEnabled);
  };

  const loadHistory = () =>
    call<{ items: SendLog[] }>('/history/?limit=30').then(d => setHistory(d.items)).catch(() => {});

  useEffect(() => {
    call<State>('/').then(adopt).catch(e => setErr(e.message));
    loadHistory();
  }, []);

  const run = async (kind: typeof busy, fn: () => Promise<void>) => {
    setBusy(kind); setErr(''); setNote('');
    try { await fn(); } catch (e) { setErr(e instanceof Error ? e.message : 'Something went wrong.'); }
    finally { setBusy(''); }
  };

  const onFile = (f: File | undefined) => {
    if (!f) return;
    const fd = new FormData();
    fd.append('file', f);
    run('upload', async () => {
      const d = await call<State>('/upload/', { method: 'POST', body: fd });
      adopt(d);
      setTab(d.dueSoon.length || !d.overdue.length ? 'due' : 'overdue');
      const blank = d.uploaded?.blank ?? 0;
      const hidden = d.uploaded?.hidden ?? 0;
      setNote(`Loaded ${d.uploaded?.rows ?? 0} PO lines from ${f.name}.`
        + (hidden ? ` ${hidden} rows hidden by your Excel filter were left out.` : '')
        + (blank ? ` ${blank} have no expected receipt date and are not checked.` : ''));
    });
    if (fileRef.current) fileRef.current.value = '';
  };

  const saved = st?.config;
  const dirty = !!saved && (
    auto !== saved.autoEnabled || ccDraft.trim() !== '' ||
    JSON.stringify(cc) !== JSON.stringify(saved.cc ?? []) ||
    JSON.stringify(recips.filter(r => r.name || r.email)) !== JSON.stringify(saved.recipients));

  const addCc = () => {
    const add = splitEmails(ccDraft).filter(x => !cc.includes(x));
    setCc(xs => [...xs, ...add].slice(0, st?.maxCc ?? 10));
    setCcDraft('');
  };

  const save = () => run('save', async () => {
    const d = await call<State>('/settings/', {
      method: 'POST',
      // Anything still typed in the CC box counts, so Save never drops it.
      body: JSON.stringify({ recipients: recips, cc: [...cc, ...splitEmails(ccDraft)], autoEnabled: auto }),
    });
    adopt(d);
    setNote('Saved.');
  });

  const send = (mode: 'test' | 'now') => {
    if (mode === 'now' && !window.confirm(
      `Mail the PO list to ${saved?.recipients.map(r => r.email).join(', ')} now?`)) return;
    run(mode, async () => {
      const d = await call<{ log: SendLog }>('/send/', { method: 'POST', body: JSON.stringify({ mode }) });
      setNote(st?.devOnly
        ? `Done — but this computer has no mail account, so nothing left the machine. `
          + `Open "Mail preview" to see exactly what ${d.log.recipients.join(', ')} will receive.`
        : `Sent to ${d.log.recipients.join(', ')}.`);
      loadHistory();
    });
  };

  /* The attachment needs the session header, so it is fetched and saved as a
     blob rather than opened as a plain link. */
  const [dl, setDl] = useState(false);
  const download = async () => {
    setDl(true); setErr('');
    try {
      const r = await apiFetch(`${API}/download/`);
      if (!r.ok) throw new Error(`Download failed (${r.status}).`);
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement('a');
      a.href = url; a.download = st?.preview.attachment || 'PO_Receipts.xlsx';
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
    } catch (e) { setErr(e instanceof Error ? e.message : 'Download failed.'); }
    finally { setDl(false); }
  };

  const shown = useMemo(() => {
    const rows = (tab === 'overdue' ? st?.overdue : st?.dueSoon) ?? [];
    const s = q.trim().toLowerCase();
    return s ? rows.filter(r => `${r.vendor} ${r.no} ${r.description} ${r.status}`.toLowerCase().includes(s)) : rows;
  }, [st, tab, q]);

  if (!st) {
    return (
      <div className="p-10 flex justify-center text-slate-500 text-sm">
        {err ? <p className="text-rose-600 font-semibold">{err}</p>
          : <Loader2 className="w-5 h-5 animate-spin" />}
      </div>
    );
  }

  const kpis = [
    { label: 'PO lines on file', val: st.config.rowCount, icon: FileSpreadsheet, cls: 'text-slate-800', wrap: 'bg-slate-100 text-slate-600' },
    { label: `Overdue (≤ ${st.maxOverdueDays} days)`, val: st.overdue.length, icon: AlertOctagon, cls: 'text-rose-600', wrap: 'bg-rose-50 text-rose-600' },
    { label: `Due in next ${st.dueDays} days`, val: st.dueSoon.length, icon: CalendarClock, cls: 'text-orange-600', wrap: 'bg-orange-50 text-orange-600' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-6 py-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900">PO Receipt Reminders</h1>
          <p className="text-[13px] text-slate-500 mt-0.5">
            Status as on <b className="text-slate-700">{st.today}</b>. PO lines whose expected receipt date
            is in the next {st.dueDays} days, or passed up to {st.maxOverdueDays} days ago, are mailed to the people below.
          </p>
        </div>
      </div>

      {(err || note) && (
        <div className={`rounded-xl px-4 py-2.5 text-[13px] font-semibold border ${err
          ? 'bg-rose-50 border-rose-200 text-rose-700' : 'bg-emerald-50 border-emerald-200 text-emerald-700'}`}>
          {err || note}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {kpis.map(k => {
          const I = k.icon;
          return (
            <div key={k.label} className={`${card} p-4 flex items-center gap-3`}>
              <span className={`w-10 h-10 rounded-xl flex items-center justify-center ${k.wrap}`}><I className="w-5 h-5" /></span>
              <div>
                <p className={`text-2xl font-black tabular-nums ${k.cls}`}>{k.val}</p>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{k.label}</p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-5 items-start">
        {/* ── Left: upload, people, send ───────────────────────────────── */}
        <div className="space-y-5">
          <section className={`${card} p-5`}>
            <h2 className="flex items-center gap-2 text-[13px] font-black text-slate-800 mb-3">
              <Upload className="w-4 h-4 text-amber-600" />1. Upload PO Excel
            </h2>
            <input ref={fileRef} type="file" accept=".xlsx" className="hidden"
              onChange={e => onFile(e.target.files?.[0])} />
            <button type="button" onClick={() => fileRef.current?.click()} disabled={busy === 'upload'}
              onDragOver={e => e.preventDefault()}
              onDrop={e => { e.preventDefault(); onFile(e.dataTransfer.files?.[0]); }}
              className="w-full rounded-xl border-2 border-dashed border-amber-300 bg-amber-50/50 hover:bg-amber-50
                         px-4 py-5 text-center transition-colors disabled:opacity-60">
              {busy === 'upload'
                ? <Loader2 className="w-5 h-5 animate-spin mx-auto text-amber-600" />
                : <FileSpreadsheet className="w-6 h-6 mx-auto text-amber-600" />}
              <p className="text-[13px] font-bold text-slate-700 mt-1.5">Choose or drop the .xlsx</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Reads: Vendor Name, Purchase Status, No., Description, Order Date,
                Expected Receipt Date. Other columns are ignored.
              </p>
            </button>
            {st.config.fileName && (
              <p className="text-[11px] text-slate-500 mt-2.5">
                Current list: <b className="text-slate-700">{st.config.fileName}</b> · {st.config.rowCount} lines ·
                {' '}{st.config.uploadedBy}, {st.config.uploadedAt}
              </p>
            )}
            {!!st.uploaded?.hidden && (
              <p className="mt-2 text-[11px] text-slate-500">
                {st.uploaded.hidden} row(s) hidden in the sheet (Excel filter) — left out.
              </p>
            )}
            {!!st.uploaded?.blank && (
              <p className="mt-2 text-[11px] text-slate-500">
                {st.uploaded.blank} line(s) have no expected receipt date — not checked.
              </p>
            )}
            {!!st.uploaded?.skipped && (
              <details className="mt-2 text-[11px] text-amber-700">
                <summary className="cursor-pointer font-bold">{st.uploaded.skipped} line(s) skipped — expected receipt date is not a date</summary>
                <ul className="mt-1 space-y-0.5 max-h-32 overflow-y-auto">
                  {st.uploaded.problems.map(p => <li key={p}>{p}</li>)}
                </ul>
              </details>
            )}
          </section>

          <section className={`${card} p-5`}>
            <h2 className="flex items-center gap-2 text-[13px] font-black text-slate-800 mb-3">
              <Users className="w-4 h-4 text-amber-600" />2. Who gets the mail
            </h2>
            <div className="space-y-2">
              {recips.map((r, i) => (
                <div key={i} className="flex gap-1.5">
                  <input value={r.name} placeholder="Name"
                    onChange={e => setRecips(rs => rs.map((x, j) => j === i ? { ...x, name: e.target.value } : x))}
                    className="w-28 shrink-0 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[13px] focus:outline-none focus:ring-2 focus:ring-amber-200" />
                  <input value={r.email} placeholder="email@company.com" type="email"
                    onChange={e => setRecips(rs => rs.map((x, j) => j === i ? { ...x, email: e.target.value } : x))}
                    className="flex-1 min-w-0 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[13px] focus:outline-none focus:ring-2 focus:ring-amber-200" />
                  <button type="button" title="Remove" onClick={() => setRecips(rs => rs.filter((_, j) => j !== i))}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            {recips.length < st.maxRecipients && (
              <button type="button" onClick={() => setRecips(rs => [...rs, { name: '', email: '' }])}
                className="mt-2 flex items-center gap-1 text-[12px] font-bold text-amber-700 hover:text-amber-800">
                <Plus className="w-3.5 h-3.5" />Add person
              </button>
            )}
            <p className="text-[11px] text-slate-400 mt-1">Each person gets their own mail — "Dear &lt;name&gt;". Up to {st.maxRecipients}.</p>

            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mt-4 mb-1">CC</label>
            <div className="flex flex-wrap gap-1.5 rounded-lg border border-slate-200 px-2 py-1.5 focus-within:ring-2 focus-within:ring-amber-200">
              {cc.map(e => (
                <span key={e} className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[12px] text-slate-700">
                  {e}
                  <button type="button" title="Remove" onClick={() => setCc(xs => xs.filter(x => x !== e))}
                    className="text-slate-400 hover:text-rose-600"><X className="w-3 h-3" /></button>
                </span>
              ))}
              {cc.length < st.maxCc && (
                <input value={ccDraft} placeholder={cc.length ? 'Add another' : 'email@company.com'}
                  onChange={e => setCcDraft(e.target.value)}
                  onKeyDown={e => {
                    if (['Enter', ',', ';', ' ', 'Tab'].includes(e.key) && ccDraft.trim()) {
                      e.preventDefault();
                      addCc();
                    } else if (e.key === 'Backspace' && !ccDraft && cc.length) {
                      setCc(xs => xs.slice(0, -1));
                    }
                  }}
                  className="flex-1 min-w-[140px] text-[13px] py-0.5 focus:outline-none" />
              )}
              {cc.length < st.maxCc && (
                <button type="button" onClick={addCc} disabled={!ccDraft.trim()}
                  className="flex items-center gap-0.5 rounded-md px-2 py-0.5 text-[12px] font-bold text-amber-700
                             hover:bg-amber-50 disabled:text-slate-300 disabled:hover:bg-transparent">
                  <Plus className="w-3.5 h-3.5" />Add
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              Add as many as you need (up to {st.maxCc}): type an address, click Add (or press Enter), then the next.
              Copied on the mail once, not once per person. Not used for "Test to me".
            </p>

            <label className="mt-4 flex items-start gap-2.5 cursor-pointer select-none">
              <input type="checkbox" checked={auto} onChange={e => setAuto(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-amber-600" />
              <span>
                <span className="block text-[13px] font-bold text-slate-700">Send automatically every day</span>
                <span className="block text-[11px] text-slate-500">
                  Once each morning, only when a PO line is overdue or due soon.
                  {st.lastAuto && <> Last: {st.lastAuto.sentAt} {st.lastAuto.ok ? '✓' : '— failed'}.</>}
                </span>
              </span>
            </label>

            <button type="button" onClick={save} disabled={!dirty || busy === 'save'}
              className="mt-4 w-full flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 text-white
                         text-[13px] font-bold py-2 hover:bg-slate-800 disabled:opacity-40">
              {busy === 'save' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {dirty ? 'Save' : 'Saved'}
            </button>
          </section>

          <section className={`${card} p-5`}>
            <h2 className="flex items-center gap-2 text-[13px] font-black text-slate-800 mb-3">
              <Send className="w-4 h-4 text-amber-600" />3. Send
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => send('test')} disabled={!!busy || !st.config.rowCount}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 text-slate-700
                           text-[12px] font-bold py-2 hover:bg-slate-50 disabled:opacity-40">
                {busy === 'test' ? <Loader2 className="w-4 h-4 animate-spin" /> : <FlaskConical className="w-4 h-4" />}
                Test to me
              </button>
              <button type="button" onClick={() => send('now')}
                disabled={!!busy || dirty || !saved?.recipients.length || !(st.overdue.length + st.dueSoon.length)}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600
                           text-white text-[12px] font-bold py-2 hover:opacity-90 disabled:opacity-40">
                {busy === 'now' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
                Send now ({saved?.recipients.length ?? 0})
              </button>
            </div>
            <p className="text-[11px] text-slate-400 mt-2">
              "Test to me" goes only to your own address.{dirty && ' Save your changes before sending.'}
            </p>
          </section>
        </div>

        {/* ── Right: lists, preview, history ───────────────────────────── */}
        <section className={`${card} overflow-hidden`}>
          <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 px-3 pt-3">
            {([
              ['due', `Due in next ${st.dueDays} days (${st.dueSoon.length})`, 'text-orange-600 border-orange-500'],
              ['overdue', `Overdue (${st.overdue.length})`, 'text-rose-600 border-rose-500'],
              ['preview', 'Mail preview', 'text-slate-900 border-slate-900'],
              ['history', 'Sent', 'text-slate-900 border-slate-900'],
            ] as const).map(([id, label, on]) => (
              <button key={id} type="button" onClick={() => setTab(id)}
                className={`px-3 py-2 text-[12px] font-bold border-b-2 -mb-px transition-colors ${tab === id
                  ? on : 'border-transparent text-slate-400 hover:text-slate-700'}`}>
                {label}
              </button>
            ))}
          </div>

          {(tab === 'overdue' || tab === 'due') && (
            <div className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="relative w-full max-w-xs">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search vendor, No., description"
                    className="w-full rounded-lg border border-slate-200 pl-8 pr-2.5 py-1.5 text-[13px] focus:outline-none focus:ring-2 focus:ring-amber-200" />
                </div>
                <button type="button" onClick={download} disabled={dl || !st.config.rowCount}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5
                             text-[12px] font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-40">
                  {dl ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  Download Excel
                </button>
              </div>
              {shown.length === 0 ? (
                <p className="text-[13px] text-slate-400 py-10 text-center">
                  {st.config.rowCount ? 'No PO lines here.' : 'Upload the PO sheet to see what is due.'}
                </p>
              ) : (
                <div className="ih-scroll-thin max-h-[60vh] overflow-auto rounded-xl border border-slate-200">
                  <table className="w-full text-[13px]">
                    <thead className="sticky top-0 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                      <tr>
                        {['Vendor Name', 'PO Status', 'No.', 'Description', 'Order Date',
                          ...(tab === 'overdue' ? ['Expected Receipt Date', 'Days Overdue']
                            : [`Due in next ${st.dueDays} days`])].map(h =>
                          <th key={h} className="text-left font-bold px-3 py-2 whitespace-nowrap">{h}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map(r => (
                        <tr key={r.id} className="border-t border-slate-100 hover:bg-slate-50/70">
                          <td className="px-3 py-1.5 font-semibold text-slate-800">{r.vendor}</td>
                          <td className="px-3 py-1.5 text-slate-600">{r.status}</td>
                          <td className="px-3 py-1.5 font-mono text-[12px] text-slate-600">{r.no}</td>
                          <td className="px-3 py-1.5 text-slate-600">{r.description}</td>
                          <td className="px-3 py-1.5 text-slate-500 tabular-nums whitespace-nowrap">{r.orderDate}</td>
                          {tab === 'overdue' ? (
                            <>
                              <td className="px-3 py-1.5 text-slate-700 tabular-nums whitespace-nowrap">{r.expectedDate}</td>
                              <td className="px-3 py-1.5 font-bold text-rose-600 tabular-nums text-right">{r.daysOverdue ?? ''}</td>
                            </>
                          ) : (
                            <td className="px-3 py-1.5 font-bold text-orange-600 tabular-nums whitespace-nowrap">{r.dueSoon}</td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === 'preview' && (
            <div className="p-4">
              <div className="flex items-center justify-between mb-3">
                <p className="text-[12px] text-slate-500">
                  How it looks in the inbox{st.preview.toName ? <> of <b className="text-slate-700">{st.preview.toName}</b></> : ''}.
                  Each person gets their own copy.
                </p>
                <div className="flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold">
                  {([['Formatted', false], ['Plain text', true]] as const).map(([l, v]) => (
                    <button key={l} type="button" onClick={() => setPlain(v)}
                      className={`px-2.5 py-1 rounded-md ${plain === v ? 'bg-white shadow text-slate-900' : 'text-slate-500'}`}>{l}</button>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                <div className="bg-slate-50 border-b border-slate-200 px-5 py-3.5">
                  <p className="text-[16px] font-bold text-slate-900 leading-snug">{st.preview.subject}</p>
                  <div className="flex items-center gap-2.5 mt-2.5">
                    <span className="w-8 h-8 rounded-full bg-amber-500 text-white flex items-center justify-center text-[13px] font-black">A</span>
                    <div className="text-[12px] leading-tight min-w-0">
                      <p className="font-bold text-slate-800 truncate">APIS India <span className="font-normal text-slate-500">&lt;{st.preview.from || 'mail account'}&gt;</span></p>
                      <p className="text-slate-500 truncate">to {st.preview.to || 'the people in step 2'}</p>
                      {st.preview.cc.length > 0 && (
                        <p className="text-slate-500 truncate">cc {st.preview.cc.join(', ')}</p>
                      )}
                    </div>
                  </div>
                </div>
                {plain ? (
                  <pre className="ih-scroll-thin max-h-[60vh] overflow-auto whitespace-pre-wrap p-5 text-[13px] leading-relaxed text-slate-800 font-sans bg-white">{st.preview.text}</pre>
                ) : (
                  /* sandbox with no allowances: the mail's HTML is shown, never run */
                  <iframe title="Mail preview" sandbox="" srcDoc={st.preview.html}
                    className="w-full h-[60vh] bg-white block" />
                )}
              </div>
              {st.devOnly && (
                <p className="text-[11px] text-amber-700 mt-2">
                  This computer has no mail account, so "Test to me" and "Send now" don't reach an inbox here.
                  On QA they send for real.
                </p>
              )}
            </div>
          )}

          {tab === 'history' && (
            <div className="p-4">
              {history.length === 0 ? (
                <p className="text-[13px] text-slate-400 py-10 text-center">Nothing sent yet.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {history.map(h => (
                    <li key={h.id} className="py-2.5 flex items-start gap-2.5">
                      {h.ok ? <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                        : <XCircle className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />}
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold text-slate-800">
                          {h.kindLabel} · {h.sentAt}
                          <span className="font-normal text-slate-500"> — {h.overdue} overdue, {h.due} due soon</span>
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          <History className="w-3 h-3 inline mr-1" />{h.sentBy} → {h.recipients.join(', ')}{h.cc?.length ? ` · cc ${h.cc.join(', ')}` : ''}
                        </p>
                        {h.error && <p className="text-[11px] text-rose-600">{h.error}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default PoReminderPage;
