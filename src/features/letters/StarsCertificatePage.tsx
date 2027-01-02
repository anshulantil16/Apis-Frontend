/* S.T.A.R.S Award certificates — Letters Generator component #4.
 *
 * Same three-tab shape as the Warning Letters page (one winner, bulk upload,
 * history), against /api/pms/stars-certificate/. Two things here are not
 * cosmetic:
 *
 * - **Channel is a required choice with no default selected.** It decides
 *   which National Sales Head's signature is printed, and the server refuses
 *   a row it cannot read rather than guessing. A pre-selected channel would
 *   make the commonest mistake — leaving it alone — invisible, so the field
 *   starts empty and the button says what is missing.
 * - **Preview opens the real certificate and saves nothing.** Sending is a
 *   mail to a named colleague congratulating them; reading the page first is
 *   the only check there is, and it must not cost a row in the history.
 */
import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle, Award, CheckCircle, Download, Eye, History, Loader,
  RefreshCw, Search, Send, Trash2, Upload, XCircle,
} from 'lucide-react';
import { apiFetch } from '../portal/session';
import { downloadFile, openFile } from '../../utils/downloadFile';
import { apiBase } from '../../apiBase';

const _API_BASE = apiBase();
const STARS_API = `${apiBase()}/api/pms/stars-certificate`;

/* Mirrored from the server only so the picker can be drawn; the server
   normalises whatever arrives and is the authority on both of these. */
const CHANNELS = [
  { value: 'gt', label: 'General Trade' },
  { value: 'alt', label: 'Alternate Channels' },
];

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

/* The month just gone is what an award is nearly always for — the figures
   are not in until the month has closed. Built from local getters, never
   toISOString(): that reads the UTC day and in IST returns the month before
   for anything up to 05:30 on the 1st. */
const lastMonthLabel = () => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

const badgeFor = (status: string) =>
  status === 'sent' ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
    : status === 'failed' ? 'bg-rose-50 text-rose-700 border-rose-200'
      : 'bg-amber-50 text-amber-700 border-amber-200';

const labelFor = (status: string) =>
  status === 'sent' ? '✓ Sent' : status === 'failed' ? '✕ Failed' : '✓ Generated';

/* Declared at module scope on purpose: a component declared inside a panel is
   a NEW component type every render, so React unmounts and remounts the input
   and the field loses focus after each keystroke. */
const INPUT_CLS =
  'w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/60 text-sm ' +
  'text-slate-800 placeholder:text-slate-400 transition-all ' +
  'hover:border-slate-300 focus:outline-none focus:bg-white focus:border-amber-400 ' +
  'focus:ring-4 focus:ring-amber-500/10';

const LABEL_CLS =
  'block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1.5';

function Field({ label, value, onChange, type = 'text', ph = '', req = false }: {
  label: string; value: string; onChange: (v: string) => void;
  type?: string; ph?: string; req?: boolean;
}) {
  return (
    <div>
      <label className={LABEL_CLS}>
        {label}{req && <span className="text-rose-500"> *</span>}
      </label>
      <input type={type} value={value} placeholder={ph}
        onChange={e => onChange(e.target.value)} className={INPUT_CLS} />
    </div>
  );
}

function SectionHead({ n, title, hint }: { n: number; title: string; hint?: string }) {
  return (
    <div className="flex items-center gap-3 mb-4">
      <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-amber-500 to-yellow-600
                      text-white text-xs font-black flex items-center justify-center
                      shadow-md shadow-amber-500/25 flex-shrink-0">{n}</div>
      <div className="min-w-0">
        <h3 className="text-sm font-black text-slate-800 tracking-tight leading-none">{title}</h3>
        {hint && <p className="text-[11px] text-slate-400 mt-1">{hint}</p>}
      </div>
      <div className="flex-1 h-px bg-gradient-to-r from-slate-200 to-transparent ml-2" />
    </div>
  );
}

/* The channel picker is two big buttons rather than a dropdown, because it is
   the one field on this form that is dangerous to get wrong and a select with
   a default is the easiest thing on a page to skip past. */
function ChannelPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className={LABEL_CLS}>Channel <span className="text-rose-500">*</span></label>
      <div className="grid grid-cols-2 gap-2">
        {CHANNELS.map(c => {
          const on = value === c.value;
          return (
            <button key={c.value} type="button" onClick={() => onChange(c.value)}
              aria-pressed={on}
              className={`px-3 py-2.5 rounded-xl text-sm font-bold border transition-all
                ${on ? 'bg-gradient-to-br from-amber-500 to-yellow-600 text-white border-transparent shadow-lg shadow-amber-500/25'
                     : 'bg-white text-slate-600 border-slate-200 hover:border-amber-300 hover:bg-amber-50/40'}`}>
              {c.label}
            </button>
          );
        })}
      </div>
      <p className="text-[11px] text-slate-400 mt-1.5">
        Decides which National Sales Head signs the certificate.
      </p>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────────────── */
/* One winner                                                                 */
/* ────────────────────────────────────────────────────────────────────────── */
const EMPTY_FORM = {
  employee_code: '', employee_name: '', salutation: 'Mr.',
  designation: '', department: '', work_location: '', reporting_manager: '',
  email_address: '', cc_emails: '',
  channel: '', award_month: lastMonthLabel(), achievement_percent: '',
  citation: '', remarks: '',
};

function SingleCertificatePanel() {
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [sendEmail, setSendEmail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [result, setResult] = useState<any>(null);

  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }));

  /* What is still missing, said in words. The button is never disabled with no
     explanation — a dead button is the hardest kind of form to get past. */
  const missing = [
    !form.employee_name.trim() && 'the winner’s name',
    !form.channel && 'the channel',
    !form.award_month.trim() && 'the month',
    sendEmail && !form.email_address.trim() && 'an email address',
  ].filter(Boolean) as string[];

  const preview = () => {
    setErr('');
    const q = new URLSearchParams({
      employee_name: form.employee_name.trim() || 'Sample Name',
      award_month: form.award_month,
      achievement_percent: form.achievement_percent,
      channel: form.channel || 'gt',
      citation: form.citation,
    });
    /* openFile returns the reason it failed; dropping it left the blank tab
       it had already opened closing again with nothing said, which is
       exactly "I press Preview and nothing happens". */
    openFile(`${STARS_API}/preview/?${q.toString()}`).then(setErr);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (missing.length) { setErr(`Still needed: ${missing.join(', ')}.`); return; }
    setBusy(true); setErr(''); setResult(null);
    try {
      const res = await apiFetch(`${STARS_API}/create/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, send_email: sendEmail ? 'true' : 'false' }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Failed to generate the certificate');
      setResult(d);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to generate the certificate');
    } finally { setBusy(false); }
  };

  /* Helpers that RETURN elements of the stable module-scope Field type.
     Called as functions, never rendered as <F/>. */
  const F = (label: string, k: keyof typeof EMPTY_FORM,
             opts: { type?: string; ph?: string; req?: boolean } = {}) => (
    <Field key={k} label={label} value={form[k]} onChange={v => set(k, v)}
      type={opts.type} ph={opts.ph} req={opts.req} />
  );

  if (result) {
    return (
      <div className="text-center py-8">
        <div className={`w-20 h-20 rounded-3xl mx-auto mb-5 flex items-center justify-center
          ${result.emailed ? 'bg-emerald-50 ring-8 ring-emerald-500/10'
            : result.generated ? 'bg-amber-50 ring-8 ring-amber-500/10'
              : 'bg-rose-50 ring-8 ring-rose-500/10'}`}>
          {result.generated
            ? <Award className={`w-10 h-10 ${result.emailed ? 'text-emerald-500' : 'text-amber-500'}`} />
            : <XCircle className="w-10 h-10 text-rose-500" />}
        </div>
        <h3 className="text-2xl font-black text-slate-900 tracking-tight mb-1.5">
          {result.emailed ? 'Certificate sent'
            : result.generated ? 'Certificate generated' : 'Could not generate'}
        </h3>
        <p className="text-sm text-slate-500">
          Signed by the National Sales Head for <b>{result.channelLabel}</b>.
          {result.generated && !result.emailed && ' Nothing was emailed.'}
        </p>
        {result.error && <p className="text-sm text-rose-600 mt-2">{result.error}</p>}
        <div className="flex items-center justify-center gap-3 mt-7">
          {result.pdf_url && (
            <button type="button" onClick={() => openFile(`${_API_BASE}${result.pdf_url}`)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-800 text-white
                         text-sm font-bold hover:bg-slate-900 transition-all hover:-translate-y-0.5">
              <Award className="w-4 h-4" />View certificate
            </button>
          )}
          <button
            onClick={() => { setResult(null); setForm({ ...EMPTY_FORM }); setSendEmail(false); }}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-br from-amber-500 to-yellow-600 text-white
                       text-sm font-bold shadow-lg shadow-amber-500/25 transition-all
                       hover:-translate-y-0.5 hover:shadow-xl">
            Award someone else
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-8">
      {err && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 mt-0.5 flex-shrink-0" />
          <p className="text-sm text-rose-800">{err}</p>
        </div>
      )}

      <div>
        <SectionHead n={1} title="Who won it" hint="The name is printed on the certificate exactly as typed." />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {F('Employee name', 'employee_name', { req: true, ph: 'Inder Kumar Kandu' })}
          {F('Employee code', 'employee_code', { ph: 'SL00123' })}
          <div>
            <label className={LABEL_CLS}>Title</label>
            <select value={form.salutation} onChange={e => set('salutation', e.target.value)}
              className={INPUT_CLS}>
              <option value="">(none)</option>
              <option value="Mr.">Mr.</option>
              <option value="Ms.">Ms.</option>
            </select>
            <p className="text-[11px] text-slate-400 mt-1.5">
              Used in the email greeting only — never printed on the certificate.
            </p>
          </div>
          {F('Designation', 'designation', { ph: 'Sales Officer' })}
          {F('Department', 'department', { ph: 'Sales' })}
          {F('Work location', 'work_location', { ph: 'Delhi' })}
        </div>
      </div>

      <div>
        <SectionHead n={2} title="The award" hint="These three appear on the certificate itself." />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <ChannelPicker value={form.channel} onChange={v => set('channel', v)} />
          <div className="grid grid-cols-2 gap-4">
            {F('Month', 'award_month', { req: true, ph: 'July 2026' })}
            {F('Achievement %', 'achievement_percent', { ph: '105' })}
          </div>
          <div className="sm:col-span-2">
            {F('Citation', 'citation',
              { ph: 'Leave blank for: for outstanding Sales Record (105%) achievement of assigned KPIs in the month.' })}
          </div>
        </div>
        <button type="button" onClick={preview}
          className="mt-4 flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-300
                     text-slate-700 text-sm font-bold hover:bg-slate-50 hover:border-amber-400 transition-all">
          <Eye className="w-4 h-4" />Preview the certificate
        </button>
        <p className="text-[11px] text-slate-400 mt-1.5">
          Opens the real page. Nothing is saved and nobody is emailed.
        </p>
      </div>

      <div>
        <SectionHead n={3} title="Sending it" hint="Leave the switch off to generate the PDF without emailing anyone." />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {F('Email address', 'email_address', { type: 'email', ph: 'name@apisindia.com' })}
          {F('Cc', 'cc_emails', { ph: 'manager@apisindia.com, nsh@apisindia.com' })}
        </div>
        <label className="flex items-center gap-2.5 mt-4 cursor-pointer w-fit">
          <input type="checkbox" checked={sendEmail} onChange={e => setSendEmail(e.target.checked)}
            className="w-4 h-4 accent-amber-600" />
          <span className="text-sm font-bold text-slate-700">
            Email the certificate to the winner
          </span>
        </label>
      </div>

      {missing.length > 0 && (
        <p className="text-[12px] text-slate-500">
          Still needed: <b className="text-slate-700">{missing.join(', ')}</b>.
        </p>
      )}

      <button type="submit" disabled={busy}
        className="w-full flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl
                   bg-gradient-to-r from-amber-500 to-yellow-600 text-white font-bold
                   shadow-lg shadow-amber-500/25 transition-all
                   hover:-translate-y-0.5 hover:shadow-xl disabled:opacity-60
                   disabled:cursor-not-allowed disabled:translate-y-0">
        {busy ? <Loader className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        {busy ? 'Working…' : sendEmail ? 'Generate and email the certificate' : 'Generate the certificate'}
      </button>
    </form>
  );
}

/* ────────────────────────────────────────────────────────────────────────── */
/* Bulk Excel upload                                                          */
/* ────────────────────────────────────────────────────────────────────────── */
function BulkUploadPanel() {
  const [file, setFile] = useState<File | null>(null);
  const [sendEmails, setSendEmails] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  /* Populated on a "missing required columns" 400 so the panel can show what
     WAS in the sheet — a wrong-template upload is then obvious at a glance. */
  const [columnError, setColumnError] = useState<{
    detected_columns?: string[]; required_columns?: string[]; missing_columns?: string[];
  } | null>(null);
  /* Populated on a "these rows do not say which channel" 400. Named rows, not
     a count: the person has to go and fix those exact lines. */
  const [channelRows, setChannelRows] = useState<string[]>([]);
  const [success, setSuccess] = useState(false);
  const [results, setResults] = useState<any[]>([]);
  const [progress, setProgress] = useState<any>(null);
  const [showFailedOnly, setShowFailedOnly] = useState(false);

  /* Through downloadFile, never a hand-rolled fetch-and-blob. The version
     here did not check res.ok, so a refusal or a crash was saved verbatim
     under an .xlsx name and Excel answered "the file format is not valid" —
     a server error wearing a corrupt-file costume. downloadFile reports the
     refusal instead, and takes the filename from Content-Disposition. */
  const downloadTemplate = async () => {
    setError(await downloadFile(`${STARS_API}/template/`, 'STARS_Certificate_Template.xlsx'));
  };

  const poll = async (batchId: string, attempt = 0) => {
    if (attempt > 1600) {
      setError('Generation is taking unusually long. Check the History tab later.');
      setLoading(false); return;
    }
    try {
      const r = await apiFetch(`${STARS_API}/batch/${batchId}/`);
      const d = await r.json();
      if (!r.ok) { setError(d.error || 'Status check failed'); setLoading(false); return; }
      setProgress(d);
      if (d.status === 'completed') {
        setResults(d.results || []); setSuccess(true); setLoading(false); setFile(null);
      } else if (d.status === 'error') {
        setError((d.errors && d.errors[0]) || 'Generation failed'); setLoading(false);
      } else {
        setTimeout(() => poll(batchId, attempt + 1), 1500);
      }
    } catch {
      setTimeout(() => poll(batchId, attempt + 1), 2500);
    }
  };

  const upload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) { setError('Please choose a file'); return; }
    setLoading(true); setError(''); setSuccess(false);
    setResults([]); setProgress(null); setChannelRows([]);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('send_emails', String(sendEmails));
      const res = await apiFetch(`${STARS_API}/upload/`, { method: 'POST', body: fd });
      const d = await res.json();
      if (!res.ok) {
        setColumnError(d.detected_columns ? d : null);
        setChannelRows(d.rows || []);
        throw new Error(d.error || 'Upload failed');
      }
      setColumnError(null);
      poll(d.batch_id);
    } catch (e2) {
      setError(e2 instanceof Error ? e2.message : 'Upload failed');
      setLoading(false);
    }
  };

  const shown = showFailedOnly ? results.filter(r => r.status === 'failed') : results;
  const failedCount = results.filter(r => r.status === 'failed').length;

  if (loading && progress) {
    const pct = progress.total ? Math.round((progress.processed / progress.total) * 100) : 0;
    return (
      <div className="py-6">
        <div className="text-center mb-6">
          <Loader className="w-12 h-12 text-amber-500 mx-auto mb-3 animate-spin" />
          <h2 className="text-2xl font-bold text-slate-900">Generating certificates…</h2>
          <p className="text-slate-500 text-sm mt-1">
            {progress.processed} of {progress.total} done — please keep this page open.
          </p>
        </div>
        <div className="h-4 bg-slate-100 rounded-full overflow-hidden mb-4">
          <div className="h-full bg-gradient-to-r from-amber-500 to-yellow-600 transition-all duration-500"
            style={{ width: `${pct}%` }} />
        </div>
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-xl bg-amber-50 border border-amber-100 p-3">
            <p className="text-2xl font-black text-amber-600">{progress.generated}</p>
            <p className="text-xs text-slate-500">Generated</p>
          </div>
          <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-3">
            <p className="text-2xl font-black text-emerald-600">
              {progress.send_emails ? progress.emailed : '—'}</p>
            <p className="text-xs text-slate-500">Emailed</p>
          </div>
          <div className="rounded-xl bg-rose-50 border border-rose-100 p-3">
            <p className="text-2xl font-black text-rose-600">{progress.failed}</p>
            <p className="text-xs text-slate-500">Failed</p>
          </div>
        </div>
      </div>
    );
  }

  if (success) {
    return (
      <div>
        <div className="text-center mb-6">
          <CheckCircle className="w-14 h-14 text-emerald-500 mx-auto mb-3" />
          <h2 className="text-2xl font-bold text-slate-900">Done</h2>
          <p className="text-slate-500 text-sm">
            {results.length} certificate(s) processed{failedCount > 0 && `, ${failedCount} failed`}
          </p>
        </div>
        {failedCount > 0 && (
          <label className="flex items-center gap-2 mb-3 cursor-pointer">
            <input type="checkbox" checked={showFailedOnly}
              onChange={e => setShowFailedOnly(e.target.checked)} className="w-4 h-4 accent-rose-600" />
            <span className="text-sm font-bold text-rose-700">Show only failed ({failedCount})</span>
          </label>
        )}
        <div className="max-h-80 overflow-y-auto overflow-x-hidden rounded-xl border border-slate-200 divide-y">
          {shown.map((r, i) => (
            <div key={i} className="flex items-center justify-between gap-3 p-3 text-sm">
              <div className="min-w-0">
                <p className="font-bold text-slate-800 truncate">
                  {r.name} <span className="text-slate-400">({r.employee_id || '—'})</span>
                </p>
                <p className="text-xs text-slate-500 truncate">
                  {r.channelLabel} · {r.month}{r.percent && ` · ${r.percent}%`} · {r.email || 'no email'}
                </p>
                {r.message && <p className="text-xs text-rose-600 mt-0.5">{r.message}</p>}
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <span className={`px-2 py-0.5 rounded-lg border text-xs font-bold ${badgeFor(r.status)}`}>
                  {labelFor(r.status)}
                </span>
                {r.pdf_url && (
                  <button type="button" onClick={() => openFile(`${_API_BASE}${r.pdf_url}`)}
                    className="text-xs font-bold text-amber-600 hover:underline">PDF</button>
                )}
              </div>
            </div>
          ))}
        </div>
        <button onClick={() => { setSuccess(false); setResults([]); setProgress(null); }}
          className="w-full mt-4 px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-600
                     hover:from-amber-600 hover:to-yellow-700 text-white font-bold transition-all">
          Upload another file
        </button>
      </div>
    );
  }

  return (
    <div>
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 mb-4">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 mt-0.5 flex-shrink-0" />
            <p className="text-sm text-rose-800">{error}</p>
          </div>
          {/* Named rows, never a count — these are the exact lines to fix. */}
          {channelRows.length > 0 && (
            <ul className="mt-3 pl-6 space-y-1">
              {channelRows.map((r, i) => (
                <li key={i} className="text-xs text-rose-700 font-mono">{r}</li>
              ))}
            </ul>
          )}
          {columnError && (
            <div className="mt-3 pl-6 space-y-2">
              {!!columnError.missing_columns?.length && (
                <p className="text-xs text-rose-700">
                  <span className="font-bold">Missing:</span> {columnError.missing_columns.join(', ')}
                </p>
              )}
              {!!columnError.detected_columns?.length && (
                <div>
                  <p className="text-xs font-bold text-rose-700 mb-1">
                    Columns found in your file ({columnError.detected_columns.length}):
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {columnError.detected_columns.map((c, i) => (
                      <span key={i} className="px-2 py-0.5 rounded-md bg-white border border-rose-200
                                               text-rose-700 text-[11px] font-semibold">{c}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 mb-4">
        <div className="w-9 h-9 rounded-xl bg-white ring-1 ring-slate-200 flex items-center
                        justify-center text-xs font-black text-slate-500 flex-shrink-0">1</div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-slate-800">Download the template</p>
          <p className="text-[11px] text-slate-500">
            Employee Name, Channel and Month are required on every row.
          </p>
        </div>
        <button onClick={downloadTemplate}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-300
                     text-slate-700 text-sm font-bold hover:bg-slate-50 hover:border-slate-400 transition-all">
          <Download className="w-4 h-4" />Template
        </button>
      </div>

      <form onSubmit={upload}>
        <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 mb-4">
          <div className="w-9 h-9 rounded-xl bg-white ring-1 ring-slate-200 flex items-center
                          justify-center text-xs font-black text-slate-500 flex-shrink-0">2</div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-800">Upload the filled sheet</p>
            <p className="text-[11px] text-slate-500 truncate">
              {file ? file.name : 'No file chosen yet'}
            </p>
          </div>
          <label className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-300
                            text-slate-700 text-sm font-bold hover:bg-slate-50 hover:border-slate-400
                            transition-all cursor-pointer">
            <Upload className="w-4 h-4" />Choose file
            <input type="file" accept=".xlsx,.xls" className="hidden"
              onChange={e => { setFile(e.target.files?.[0] ?? null); setError(''); }} />
          </label>
        </div>

        <label className="flex items-center gap-2.5 mb-4 cursor-pointer w-fit">
          <input type="checkbox" checked={sendEmails}
            onChange={e => setSendEmails(e.target.checked)} className="w-4 h-4 accent-amber-600" />
          <span className="text-sm font-bold text-slate-700">
            Email each certificate to its winner
          </span>
        </label>

        <button type="submit" disabled={loading || !file}
          className="w-full flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl
                     bg-gradient-to-r from-amber-500 to-yellow-600 text-white font-bold
                     shadow-lg shadow-amber-500/25 transition-all hover:-translate-y-0.5
                     disabled:opacity-60 disabled:cursor-not-allowed disabled:translate-y-0">
          {loading ? <Loader className="w-4 h-4 animate-spin" /> : <Award className="w-4 h-4" />}
          {loading ? 'Working…' : 'Generate the certificates'}
        </button>
      </form>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────────────── */
/* History                                                                    */
/* ────────────────────────────────────────────────────────────────────────── */
function StarsHistoryPanel() {
  const [rows, setRows] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [search, setSearch] = useState('');
  const [channel, setChannel] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const q = new URLSearchParams({ limit: '200' });
      if (search.trim()) q.set('search', search.trim());
      if (channel) q.set('channel', channel);
      if (status) q.set('status', status);
      const r = await apiFetch(`${STARS_API}/history/?${q.toString()}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Could not read the history');
      setRows(d.results || []);
      setSummary(d.summary || null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read the history');
    } finally { setLoading(false); }
  }, [search, channel, status]);

  useEffect(() => {
    const t = setTimeout(load, 300);   // debounced, so typing does not fire a request a letter
    return () => clearTimeout(t);
  }, [load]);

  const clearAll = async () => {
    if (!window.confirm(
      'This permanently deletes every S.T.A.R.S certificate record and its PDF. '
      + 'It cannot be undone. Continue?')) return;
    try {
      const r = await apiFetch(`${STARS_API}/history/`, { method: 'DELETE' });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Could not clear the history');
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not clear the history');
    }
  };

  const downloadAll = () => {
    const q = new URLSearchParams();
    if (search.trim()) q.set('search', search.trim());
    if (channel) q.set('channel', channel);
    if (status) q.set('status', status);
    openFile(`${STARS_API}/download-all/?${q.toString()}`);
  };

  const narrowed = !!(search.trim() || channel || status);

  return (
    <div>
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-5">
          {[
            { label: 'Issued', val: summary.total, cls: 'text-slate-700' },
            { label: 'Sent', val: summary.sent, cls: 'text-emerald-600' },
            { label: 'Failed', val: summary.failed, cls: 'text-rose-600' },
            { label: 'General Trade', val: summary.gt, cls: 'text-amber-600' },
            { label: 'Alternate', val: summary.alt, cls: 'text-indigo-600' },
          ].map(s => (
            <div key={s.label} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <p className={`text-2xl font-black tabular-nums ${s.cls}`}>{s.val ?? 0}</p>
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-0.5">
                {s.label}
              </p>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Name, code, department or month"
            className={`${INPUT_CLS} pl-9`} />
        </div>
        <select value={channel} onChange={e => setChannel(e.target.value)}
          className={`${INPUT_CLS} w-auto`}>
          <option value="">Every channel</option>
          {CHANNELS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <select value={status} onChange={e => setStatus(e.target.value)}
          className={`${INPUT_CLS} w-auto`}>
          <option value="">Any status</option>
          <option value="sent">Sent</option>
          <option value="pending">Generated</option>
          <option value="failed">Failed</option>
        </select>
        <button onClick={load} title="Refresh"
          className="p-2.5 rounded-xl bg-white border border-slate-300 text-slate-600
                     hover:bg-slate-50 transition-all">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
        <button onClick={downloadAll}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-300
                     text-slate-700 text-sm font-bold hover:bg-slate-50 transition-all">
          <Download className="w-4 h-4" />ZIP
        </button>
        <button onClick={clearAll}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-rose-200
                     text-rose-600 text-sm font-bold hover:bg-rose-50 transition-all">
          <Trash2 className="w-4 h-4" />Clear
        </button>
      </div>

      {/* "n of m shown" is not optional: narrowing to nothing with no
          explanation is how somebody decides a screen is broken. */}
      <div className="flex items-center justify-between mb-2">
        <p className="text-[12px] font-bold text-slate-400">
          {rows.length} of {summary?.total ?? rows.length} shown
        </p>
        {narrowed && (
          <button onClick={() => { setSearch(''); setChannel(''); setStatus(''); }}
            className="text-[12px] font-bold text-amber-600 hover:underline">
            Clear filters
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 mb-4 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 mt-0.5 flex-shrink-0" />
          <p className="text-sm text-rose-800">{error}</p>
        </div>
      )}

      {!loading && rows.length === 0 && !error ? (
        <div className="text-center py-12">
          <Award className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-bold text-slate-500">
            {narrowed ? 'Nothing matches those filters' : 'No certificates issued yet'}
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 divide-y">
          {rows.map(r => (
            <div key={r.id} className="flex items-center justify-between gap-3 p-3 text-sm">
              <div className="min-w-0">
                <p className="font-bold text-slate-800 truncate">
                  {r.name} <span className="text-slate-400">({r.employee_id || '—'})</span>
                </p>
                <p className="text-xs text-slate-500 truncate">
                  {r.channelLabel} · {r.month || 'no month'}
                  {r.percent && ` · ${r.percent}%`}
                  {r.email && ` · ${r.email}`}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <span className={`px-2 py-0.5 rounded-lg border text-xs font-bold ${badgeFor(r.status)}`}>
                  {labelFor(r.status)}
                </span>
                {r.pdf_url && (
                  <button type="button" onClick={() => openFile(`${_API_BASE}${r.pdf_url}`)}
                    className="text-xs font-bold text-amber-600 hover:underline">PDF</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────────────── */

const TABS = [
  { id: 'single' as const, label: 'One winner', sub: 'Single', icon: Award },
  { id: 'bulk' as const, label: 'From Excel', sub: 'Bulk', icon: Upload },
  { id: 'history' as const, label: 'History', sub: 'Archive', icon: History },
];

export function StarsCertificatePage() {
  const [tab, setTab] = useState<'single' | 'bulk' | 'history'>('single');

  return (
    <div className="min-h-full bg-[#f5f7fa] pb-16">
      <div className="relative overflow-hidden bg-white border-b border-slate-200">
        <div aria-hidden className="absolute inset-0 pointer-events-none">
          <div className="absolute -top-24 -left-16 w-96 h-96 rounded-full bg-amber-400/15 blur-[100px]" />
          <div className="absolute -top-20 right-0 w-96 h-96 rounded-full bg-yellow-300/15 blur-[100px]" />
        </div>
        <div className="relative max-w-6xl mx-auto px-8 pt-8 pb-20">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 ring-1 ring-amber-100
                            flex items-center justify-center flex-shrink-0">
              <Award className="w-6 h-6 text-amber-600" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-1.5">
                <h1 className="text-3xl font-black text-slate-900 tracking-tight">S.T.A.R.S Award</h1>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase
                                 tracking-widest bg-amber-50 text-amber-600 ring-1 ring-amber-100">
                  Recognition
                </span>
              </div>
              <p className="text-slate-500 text-sm max-w-xl leading-relaxed">
                Strive to Achieve Record Sales — the monthly certificate for General Trade and
                Alternate Channels. Issue one, or generate them in bulk from Excel; every
                certificate is archived.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className={`relative z-10 -mt-12 px-8 mx-auto ${tab === 'history' ? 'max-w-6xl' : 'max-w-3xl'}`}>
        <div className="flex items-center gap-1 bg-white rounded-2xl p-1.5
                        border border-slate-200 shadow-lg shadow-slate-900/5 w-fit mb-6">
          {TABS.map(t => {
            const Icon = t.icon;
            const on = tab === t.id;
            return (
              <button key={t.id} onClick={() => setTab(t.id)}
                className={`flex items-center gap-2.5 px-4 py-2.5 rounded-xl transition-all
                  ${on ? 'bg-gradient-to-br from-amber-500 to-yellow-600 text-white shadow-lg shadow-amber-500/25'
                       : 'text-slate-500 hover:bg-slate-100'}`}>
                <Icon className="w-4 h-4 flex-shrink-0" />
                <div className="text-left leading-none">
                  <p className="text-sm font-bold">{t.label}</p>
                  <p className={`text-[9px] font-bold uppercase tracking-widest mt-1
                    ${on ? 'text-white/70' : 'text-slate-400'}`}>{t.sub}</p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="bg-white rounded-2xl shadow-xl shadow-slate-900/5 p-8 border border-slate-200">
          {tab === 'single' && <SingleCertificatePanel />}
          {tab === 'bulk' && <BulkUploadPanel />}
          {tab === 'history' && <StarsHistoryPanel />}
        </div>
      </div>
    </div>
  );
}

export default StarsCertificatePage;
