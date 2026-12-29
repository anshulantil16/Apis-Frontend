/* NPD Master Tracker — linked from the sidebar's Resources section, under
   CTC Calculator.

   Three parts, simplest first:
     1. three big numbers (how many products, how many running, how many done);
     2. a board with one column per stage, so you can see where every
        product is today;
     3. one card per product: when it started, which stage, latest status.

   Click any stage (on the board or on a card's step dots) and a form opens
   for that stage. The product's designated employee writes where it stands
   there, and ticks "stage complete" to move it on to the next stage. Who may
   do that is decided by the server, never here: `canUpdate` only decides
   whether the form is drawn. A super admin chooses the designated employee
   and adds products. Data and calls are in npdData.ts. */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity, AlertTriangle, XCircle, Archive, Download, RotateCcw, Box, CalendarDays, Check, CheckCircle2, ChevronRight, ClipboardList, Clock, Paperclip, Trash2, FileText, Image as ImageIcon,
  ChevronDown, ChevronUp, Eye, Hourglass, KeyRound, MoreVertical, Layers, Loader, Package, PauseCircle, Plus, Search, Send, Tag, UserRound, X,
} from 'lucide-react';
import {
  PHASES, addNpdBrief, addNpdProduct, addNpdStageNote, daysSince, fmtDate, latestUpdate, stageDates, listNpd,
  ATTACH_ACCEPT, uploadNpdAttachment, deleteNpdAttachment, downloadNpdAttachment, fetchNpdAttachment,
  searchNpdPeople, setNpdOwner, setNpdRemoved, setNpdHalt, setNpdAccess, removeNpdAccess, resetNpd, searchNpdEmployees, type NpdEmployee, addNpdManager, removeNpdManager, type NpdPerson, type NpdProject, type NpdAccessRow, type NpdAttachment, type NpdUpdate as NpdUpdateRow,
} from './npdData';
import { downloadNpdExcel } from './npdExcel';

const PHASE_TINT = [
  'bg-sky-50 border-sky-200 text-sky-800',
  'bg-violet-50 border-violet-200 text-violet-800',
  'bg-rose-50 border-rose-200 text-rose-800',
  'bg-amber-50 border-amber-200 text-amber-800',
  'bg-teal-50 border-teal-200 text-teal-800',
  'bg-emerald-50 border-emerald-200 text-emerald-800',
  'bg-indigo-50 border-indigo-200 text-indigo-800',
  'bg-orange-50 border-orange-200 text-orange-800',
  'bg-cyan-50 border-cyan-200 text-cyan-800',
  'bg-lime-50 border-lime-200 text-lime-800',
  'bg-fuchsia-50 border-fuchsia-200 text-fuchsia-800',
];

const labelCls = 'block text-[10px] font-black uppercase tracking-widest text-amber-700/80 mb-1.5';
const inputCls = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[13px] text-slate-800 '
  + 'focus:outline-none focus:ring-2 focus:ring-amber-300 focus:border-amber-300';

const todayIso = () => {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
};

function StatusBadge({ p }: { p: NpdProject }) {
  return p.done ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-700 px-2.5 py-1 text-[11px] font-black">
      <CheckCircle2 className="w-3.5 h-3.5" /> Done
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2.5 py-1 text-[11px] font-black">
      <Clock className="w-3.5 h-3.5" /> In progress
    </span>
  );
}

/* The dot beside each stage chip — same hues as PHASE_TINT. */
const PHASE_DOT = ['bg-sky-500', 'bg-violet-500', 'bg-rose-500', 'bg-amber-500', 'bg-teal-500', 'bg-emerald-500',
  'bg-indigo-500', 'bg-orange-500', 'bg-cyan-500', 'bg-lime-500', 'bg-fuchsia-500'];

/** One circle per stage, joined by a line: green tick = done, amber = where
    it is now, grey = not reached. Each one opens that stage. */
function PhaseSteps({ p, onPick }: { p: NpdProject; onPick: (stage: number) => void }) {
  return (
    <div className="flex items-start">
      {PHASES.map((ph, i) => {
        const reached = p.completedStages.includes(i);
        // Orange = somebody has started work on it and it is not complete:
        // an update written at that stage (in any order). The stage the
        // product sits at is NOT orange by itself -- only once work starts.
        // The Excel tracker's notes carry no stage; they were written about
        // wherever the product stood, so they count for that stage.
        const current = !reached && p.updates.some(u =>
          u.phase === i || (u.phase === null && u.kind !== 'brief' && i === p.phase && !p.done));
        return (
          <button key={ph.short} type="button" onClick={() => onPick(i)}
            title={`${ph.label} — click to open`}
            className="flex-1 flex flex-col items-center min-w-0 group">
            <div className="w-full flex items-center">
              <div className={`h-0.5 flex-1 ${i === 0 ? 'invisible' : reached && p.completedStages.includes(i - 1) ? 'bg-emerald-400' : 'bg-slate-200'}`} />
              <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0
                transition-transform group-hover:scale-125
                ${reached ? 'bg-emerald-500 text-white'
                  : current ? 'bg-amber-400 text-white ring-4 ring-amber-100'
                  : 'bg-white border border-slate-300 text-slate-400'}`}>
                {reached ? <Check className="w-3 h-3" strokeWidth={3.5} /> : <ChevronRight className="w-3 h-3" strokeWidth={3} />}
              </div>
              <div className={`h-0.5 flex-1 ${i === PHASES.length - 1 ? 'invisible' : reached && p.completedStages.includes(i + 1) ? 'bg-emerald-400' : 'bg-slate-200'}`} />
            </div>
            <span className={`mt-1.5 text-[10.5px] font-semibold text-center leading-tight truncate w-full px-0.5 group-hover:underline
              ${current ? 'text-amber-700' : reached ? 'text-slate-600' : 'text-slate-400'}`}>
              {ph.short}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ── popup shell, in the intranet's style ─────────────────────────────── */
function Modal({ title, subtitle, onClose, children }: {
  title: string; subtitle?: string; onClose: () => void; children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm"
         onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ih-reveal w-full max-w-xl max-h-[90vh] flex flex-col rounded-3xl bg-white shadow-2xl overflow-hidden">
        <div className="relative bg-gradient-to-br from-amber-400 to-orange-500 px-6 py-5 text-white">
          <button onClick={onClose} title="Close" aria-label="Close"
            className="absolute top-4 right-4 z-10 w-7 h-7 rounded-lg bg-white/25 hover:bg-white/40
                       ring-1 ring-white/30 grid place-items-center transition-all">
            <X className="w-4 h-4" />
          </button>
          <h3 className="text-lg font-black pr-10 leading-snug">{title}</h3>
          {subtitle && <p className="text-[12px] text-white/90 mt-0.5 pr-10">{subtitle}</p>}
        </div>
        <div className="overflow-y-auto">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

function ErrorLine({ text }: { text: string }) {
  if (!text) return null;
  return (
    <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3">
      <AlertTriangle className="w-4 h-4 text-rose-500 mt-0.5 shrink-0" />
      <p className="text-[12px] text-rose-700">{text}</p>
    </div>
  );
}

/* ── the stage form ───────────────────────────────────────────────────── */
const dayGap = (from: string, to: string) => {
  const t = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((t(to) - t(from)) / 86_400_000);
};
/** Packaging Development's level-neutral activities ("Packaging - Pack size")
 *  read with the level picked: "Secondary packaging - Pack size". */
const withLevel = (o: string, level?: string) =>
  level && o.startsWith('Packaging - ') ? `${level} packaging - ${o.slice('Packaging - '.length)}` : o;
const plural = (n: number) => `${n} day${n === 1 ? '' : 's'}`;

/** The day count for one accept/reject entry, by the server's rule
 *  (views._proofs): a round starts at its first rejection and ends at the
 *  next acceptance of the same proof. `all` is the product's every update. */
function proofCount(u: NpdUpdateRow, all: NpdUpdateRow[]): { text: string; open: boolean } | null {
  if (!u.decision) return null;
  const same = all.filter(x => x.phase === u.phase && x.status === u.status && x.decision)
    .sort((a, b) => a.onDate.localeCompare(b.onDate) || a.id - b.id);
  const at = same.findIndex(x => x.id === u.id);
  // first rejection of the round this entry belongs to
  let start = at;
  while (start > 0 && same[start - 1].decision === 'reject') start--;
  const first = same[start].decision === 'reject' ? same[start] : null;
  if (u.decision === 'accept') {
    return first && first.id !== u.id
      ? { text: `Accepted after ${plural(dayGap(first.onDate, u.onDate))} — first rejected ${fmtDate(first.onDate)}`, open: false }
      : { text: 'Accepted first time', open: false };
  }
  const accepted = same.slice(at + 1).find(x => x.decision === 'accept');
  const again = first && first.id !== u.id ? ` (rejected again; counted from ${fmtDate(first.onDate)})` : '';
  return accepted
    ? { text: `Accepted ${fmtDate(accepted.onDate)} — after ${plural(dayGap(first!.onDate, accepted.onDate))}${again}`, open: false }
    : { text: `${plural(daysSince(first!.onDate))} pending — not accepted yet${again}`, open: true };
}

/** One saved entry: the note, and who/when, plus the status chip for a
 *  stage popup's Add entry. `all` (the product's updates) lets an
 *  accept/reject entry show its day count. */
function EntryList({ rows, empty, all, files }: { rows: NpdUpdateRow[]; empty: string; all?: NpdUpdateRow[];
  /** The product's attachments and what to do with one; each update shows its own on the right. */
  files?: { p: NpdProject; onSaved: (p: NpdProject) => void };
}) {
  if (rows.length === 0) return <p className="text-[12px] italic text-slate-400">{empty}</p>;
  return (
    <ol className="space-y-2">
      {rows.map(u => {
        const mine = files ? (files.p.attachments ?? []).filter(a => a.updateId === u.id) : [];
        return (
        <li key={u.id} className="rounded-xl bg-amber-50/70 border border-amber-100 p-3 flex gap-3">
          <div className="flex-1 min-w-0">
          {u.kind === 'progress' && u.phase != null && (
            <span className="inline-block mb-1.5 mr-1.5 rounded-full bg-amber-500 text-white px-2 py-0.5 text-[10.5px] font-black">
              Stage {u.phase + 1}: {PHASES[u.phase]?.label}
            </span>
          )}
          {u.packLevel && !u.status.startsWith('Packaging - ') && (
            <span className="inline-block mb-1.5 mr-1.5 rounded-full bg-orange-500 text-white px-2 py-0.5 text-[10.5px] font-black">
              {u.packLevel} packaging
            </span>
          )}
          {u.decision && (
            <span className={`inline-block mb-1.5 mr-1.5 rounded-full px-2 py-0.5 text-[10.5px] font-black text-white
              ${u.decision === 'accept' ? 'bg-emerald-600' : 'bg-rose-600'}`}>
              {u.decision === 'accept' ? 'Accepted' : 'Rejected'}
            </span>
          )}
          {u.status && (
            <span className="inline-block mb-1.5 rounded-full bg-white border border-amber-200 text-amber-800 px-2 py-0.5 text-[10.5px] font-black">
              {withLevel(u.status, u.packLevel)}
            </span>
          )}
          <p className="text-[12px] text-slate-700 whitespace-pre-line leading-relaxed">
            {u.note || <span className="italic text-emerald-700">Marked the stage complete.</span>}
          </p>
          {(() => {
            const c = all ? proofCount(u, all) : null;
            return c && (
              <p className={`mt-2 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-black
                ${c.open ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>
                <Clock className="w-3.5 h-3.5" /> {c.text}
              </p>
            );
          })()}
          <p className="mt-1.5 text-[10.5px] font-bold text-slate-400">
            {fmtDate(u.onDate)} · {u.by || '—'}
            {u.completedStage && <span className="text-emerald-600"> · completed the stage</span>}
          </p>
          </div>
          {files && mine.length > 0 && <UpdateFiles p={files.p} files={mine} onSaved={files.onSaved} />}
        </li>
        );
      })}
    </ol>
  );
}

/** An update's own files, in a column on the right of its card. */
function UpdateFiles({ p, files, onSaved }: { p: NpdProject; files: NpdAttachment[]; onSaved: (p: NpdProject) => void }) {
  const [err, setErr] = useState('');
  const [viewing, setViewing] = useState<NpdAttachment | null>(null);
  const open = async (a: NpdAttachment) => {
    setErr('');
    try { await downloadNpdAttachment(p.id, a); } catch (e) { setErr((e as Error).message); }
  };
  const remove = async (a: NpdAttachment) => {
    if (!window.confirm(`Remove ${a.name}?`)) return;
    setErr('');
    try { onSaved(await deleteNpdAttachment(p.id, a.id)); } catch (e) { setErr((e as Error).message); }
  };
  return (
    <div className="w-44 shrink-0 space-y-1.5 border-l border-amber-200/70 pl-3">
      <p className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-amber-700/80">
        <Paperclip className="w-3 h-3" /> {files.length} file{files.length === 1 ? '' : 's'}
      </p>
      {files.map(a => (
        <div key={a.id} className="flex items-center gap-1 rounded-lg bg-white border border-amber-100 px-2 py-1">
          {/\.(jpe?g|png)$/i.test(a.name)
            ? <ImageIcon className="w-3.5 h-3.5 shrink-0 text-sky-600" />
            : <FileText className="w-3.5 h-3.5 shrink-0 text-orange-600" />}
          <button type="button" onClick={() => setViewing(a)} title={`Open ${a.name} (${fmtSize(a.size)})`}
            className="flex-1 min-w-0 truncate text-left text-[11px] font-bold text-slate-700 hover:text-orange-600">
            {a.name}
          </button>
          <button type="button" onClick={() => open(a)} title="Download"
            className="p-0.5 rounded text-slate-400 hover:text-orange-600"><Download className="w-3 h-3" /></button>
          {a.canDelete && (
            <button type="button" onClick={() => remove(a)} title="Remove"
              className="p-0.5 rounded text-slate-400 hover:text-rose-600"><Trash2 className="w-3 h-3" /></button>
          )}
        </div>
      ))}
      {err && <p className="text-[10.5px] font-bold text-rose-600">{err}</p>}
      {viewing && <AttachmentPreview p={p} a={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}

/** A file opened in a popup: pictures and PDFs are shown, a deck can only be
 *  downloaded (browsers cannot draw .pptx). Download is its own button. */
function AttachmentPreview({ p, a, onClose }: { p: NpdProject; a: NpdAttachment; onClose: () => void }) {
  const [url, setUrl] = useState('');
  const [err, setErr] = useState('');
  const kind = /\.(jpe?g|png)$/i.test(a.name) ? 'image' : /\.pdf$/i.test(a.name) ? 'pdf' : 'other';
  useEffect(() => {
    if (kind === 'other') return;
    let made = '';
    let live = true;
    fetchNpdAttachment(p.id, a)
      .then(b => {
        // Typed by extension, so the browser draws it rather than saving it.
        made = URL.createObjectURL(new Blob([b], { type: kind === 'pdf' ? 'application/pdf' : b.type }));
        if (live) setUrl(made); else URL.revokeObjectURL(made);
      })
      .catch((e: Error) => { if (live) setErr(e.message); });
    return () => { live = false; if (made) URL.revokeObjectURL(made); };
  }, [p.id, a, kind]);
  // Escape closes this popup only, not the stage popup underneath.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  const download = () => downloadNpdAttachment(p.id, a).catch((e: Error) => setErr(e.message));
  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
      onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="w-full max-w-4xl h-[85vh] flex flex-col rounded-3xl bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 bg-gradient-to-br from-amber-400 to-orange-500 px-5 py-3.5 text-white">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-black">{a.name}</p>
            <p className="text-[11.5px] text-white/90">{fmtSize(a.size)} · {a.by || '—'} · {fmtDate(a.onDate)}</p>
          </div>
          <button type="button" onClick={download} title="Download"
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/25 hover:bg-white/40 ring-1 ring-white/30 px-3 py-1.5 text-[12px] font-black">
            <Download className="w-4 h-4" /> Download
          </button>
          <button type="button" onClick={onClose} title="Close" aria-label="Close"
            className="w-8 h-8 rounded-lg bg-white/25 hover:bg-white/40 ring-1 ring-white/30 grid place-items-center">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 min-h-0 bg-slate-100 flex items-center justify-center">
          {err ? <p className="text-[13px] font-bold text-rose-600 px-6 text-center">{err}</p>
            : kind === 'other' ? (
              <div className="text-center px-6">
                <FileText className="w-12 h-12 mx-auto text-orange-500" />
                <p className="mt-3 text-[14px] font-black text-slate-800">A PowerPoint file cannot be shown in the browser.</p>
                <p className="mt-1 text-[12.5px] text-slate-500">Download it to open it in PowerPoint.</p>
              </div>
            ) : !url ? <Loader className="w-7 h-7 animate-spin text-orange-500" />
            : kind === 'image' ? <img src={url} alt={a.name} className="max-w-full max-h-full object-contain" />
            : <iframe src={url} title={a.name} className="w-full h-full bg-white" />}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** A View details list, newest first: the latest and the two before it,
 *  and a "more" button for anything older. */
const BRIEFS_SHOWN = 3;
function BriefList({ briefs, empty = 'No brief details yet.' }: { briefs: NpdUpdateRow[]; empty?: string }) {
  const [all, setAll] = useState(false);
  const rows = all ? briefs : briefs.slice(0, BRIEFS_SHOWN);
  const more = briefs.length - BRIEFS_SHOWN;
  const toggle = more > 0 && (
    <button type="button" onClick={() => setAll(a => !a)}
      title={all ? 'Show only the latest three' : `Show ${more} older`}
      className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-[10.5px] font-black hover:bg-amber-200">
      {all ? <><ChevronUp className="w-3 h-3" /> Show less</> : <><ChevronDown className="w-3 h-3" /> {more} more</>}
    </button>
  );
  return <><EntryList rows={rows} empty={empty} />{toggle}</>;
}

/** The small "Add" form: a text box, and a Status dropdown when `statuses`
 *  is given. The server checks the status against its own list. */
function AddEntryForm({ label, placeholder, statuses, levels, decides, completeLabel, withFiles, onSave, onCancel }: {
  label: string; placeholder: string; statuses?: string[];
  /** Packaging Development only: Primary / Secondary / Tertiary, asked
   *  before the Status dropdown, which appears once one is picked. */
  levels?: string[];
  /** Activities that are accepted or rejected (Artwork Development's proofs). */
  decides?: string[];
  /** Shown as a "mark complete" tick box when given. */
  completeLabel?: string;
  /** Offer "Attach files" (jpg, png, pdf, pptx) that go with this update. */
  withFiles?: boolean;
  onSave: (note: string, status: string, complete: boolean, level: string, decision: string, files: File[]) => Promise<void>; onCancel: () => void;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const addFiles = (list: FileList | null) => {
    if (!list) return;
    setErr('');
    for (const f of Array.from(list)) {
      const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
      if (!ATTACH_EXTS.includes(ext)) { setErr(`${f.name}: only .jpg, .png, .pdf and .pptx files can be attached.`); continue; }
      if (f.size > ATTACH_MAX_MB * 1024 * 1024) { setErr(`${f.name}: keep each file under ${ATTACH_MAX_MB} MB.`); continue; }
      setFiles(fs => [...fs, f]);
    }
    if (fileInput.current) fileInput.current.value = '';
  };
  const [note, setNote] = useState('');
  const [status, setStatus] = useState('');
  const [level, setLevel] = useState('');
  const [decision, setDecision] = useState('');
  const needDecision = !!decides && decides.includes(status);
  const [complete, setComplete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const needLevel = !!levels && levels.length > 0;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) { setErr(`Write the ${label.toLowerCase()}.`); return; }
    if (needLevel && !level) { setErr('Choose Primary, Secondary or Tertiary.'); return; }
    if (statuses && !status) { setErr('Choose a status.'); return; }
    if (needDecision && !decision) { setErr('Choose Accept or Reject.'); return; }
    setBusy(true); setErr('');
    try { await onSave(note.trim(), status, complete, level, needDecision ? decision : '', files); }
    catch (e2) { setErr(e2 instanceof Error ? e2.message : 'Could not save.'); setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 space-y-3">
      <div>
        <label className={labelCls}>{label}</label>
        <textarea value={note} onChange={e => setNote(e.target.value)} rows={3} maxLength={4000} autoFocus
          placeholder={placeholder} className={`${inputCls} resize-none`} />
      </div>
      {needLevel && (
        <div>
          <label className={labelCls}>Packaging level</label>
          <div className="grid grid-cols-3 gap-2">
            {levels!.map(l => (
              <button key={l} type="button" onClick={() => setLevel(l)}
                className={`rounded-xl border-2 px-3 py-2.5 text-[12.5px] font-black transition-all
                  ${level === l ? 'border-orange-400 bg-orange-50 text-orange-700'
                                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}>
                {l}
              </button>
            ))}
          </div>
          {!level && <p className="mt-1.5 text-[11px] font-bold text-slate-400">Pick one to see the activities.</p>}
        </div>
      )}
      {statuses && (!needLevel || level) && (
        <div>
          <label className={labelCls}>Status — activity at this stage</label>
          <select value={status} onChange={e => setStatus(e.target.value)} className={inputCls}>
            <option value="">Choose the activity this update is about</option>
            {statuses.map((o, i) => <option key={o} value={o}>{i + 1}. {withLevel(o, level)}</option>)}
          </select>
        </div>
      )}
      {needDecision && (
        <div>
          <label className={labelCls}>Accept or reject</label>
          <div className="grid grid-cols-2 gap-2">
            {([['accept', 'Accept', 'border-emerald-400 bg-emerald-50 text-emerald-700'],
               ['reject', 'Reject', 'border-rose-400 bg-rose-50 text-rose-700']] as const).map(([v, t, on]) => (
              <button key={v} type="button" onClick={() => setDecision(v)}
                className={`rounded-xl border-2 px-3 py-2.5 text-[12.5px] font-black transition-all
                  ${decision === v ? on : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}>
                {t}
              </button>
            ))}
          </div>
          {decision === 'reject' && (
            <p className="mt-1.5 text-[11px] font-bold text-rose-600">
              Days are counted from this rejection until this proof is accepted.
            </p>
          )}
        </div>
      )}
      {withFiles && (
        <div>
          <label className={labelCls}>Attachments (optional)</label>
          <input ref={fileInput} type="file" multiple accept={ATTACH_ACCEPT} className="hidden"
            onChange={e => addFiles(e.target.files)} />
          <button type="button" onClick={() => fileInput.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5
                       text-[12px] font-black text-amber-800 hover:bg-amber-50">
            <Paperclip className="w-3.5 h-3.5" /> Attach files
          </button>
          <span className="ml-2 text-[11px] text-slate-500">.jpg, .png, .pdf or .pptx · up to {ATTACH_MAX_MB} MB each</span>
          {files.length > 0 && (
            <ul className="mt-2 space-y-1">
              {files.map((f, i) => (
                <li key={`${f.name}-${i}`} className="flex items-center gap-2 rounded-lg bg-white border border-slate-200 px-2.5 py-1.5">
                  <FileText className="w-3.5 h-3.5 shrink-0 text-orange-600" />
                  <span className="flex-1 min-w-0 truncate text-[12px] font-bold text-slate-700">{f.name}</span>
                  <span className="text-[11px] text-slate-400">{fmtSize(f.size)}</span>
                  <button type="button" onClick={() => setFiles(fs => fs.filter((_, j) => j !== i))} title="Remove"
                    className="p-0.5 text-slate-400 hover:text-rose-600"><X className="w-3.5 h-3.5" /></button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {completeLabel && (
        <label className={`flex items-center gap-2.5 rounded-xl border-2 p-3 cursor-pointer transition-all
          ${complete ? 'border-emerald-400 bg-emerald-50' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
          <input type="checkbox" checked={complete} onChange={e => setComplete(e.target.checked)}
            className="w-4 h-4 accent-emerald-600" />
          <span className="text-[12.5px] font-black text-slate-800">{completeLabel}</span>
        </label>
      )}
      <ErrorLine text={err} />
      <div className="flex items-center gap-2">
        <button type="submit" disabled={busy}
          className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl
                     bg-gradient-to-r from-amber-400 to-orange-500 text-white text-[12.5px] font-black
                     shadow-md shadow-orange-500/20 hover:-translate-y-0.5 transition-all
                     disabled:opacity-50 disabled:translate-y-0">
          {busy ? <><Loader className="w-4 h-4 animate-spin" />Saving…</> : <><Send className="w-3.5 h-3.5" />Save</>}
        </button>
        <button type="button" onClick={onCancel}
          className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-[12.5px] font-black hover:bg-slate-50">
          Cancel
        </button>
      </div>
    </form>
  );
}

/** "Updates at this stage" heading with an Add + button on its right. */
function SectionHead({ title, onAdd }: { title: string; onAdd?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2 mb-2">
      <p className={`${labelCls} mb-0`}>{title}</p>
      {onAdd && (
        <button type="button" onClick={onAdd}
          className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-amber-400 to-orange-500 text-white
                     px-2.5 py-1 text-[11px] font-black shadow-sm hover:-translate-y-0.5 transition-all">
          <Plus className="w-3.5 h-3.5" /> Add
        </button>
      )}
    </div>
  );
}

/* ── the stage popup ──────────────────────────────────────────────────────
   Three ways in:
     update  -- the Update button: brief details (Add +), then a Stage
                dropdown (all stages) and that stage's details form, whose
                tick box completes the stage;
     view    -- a stage circle: that stage's updates, with Add + for stage
                details and a status (moves nothing);
     details -- View details: brief details about the product (Add +), then
                the updates at the stage it is at now. */
type StageLists = { statuses: string[]; levels?: string[]; decides?: string[] };

function StageModal({ p, stage: opened, mode, lists, onSaved, onClose }: {
  p: NpdProject; stage: number; mode: 'update' | 'view' | 'details';
  /** A stage's activity dropdown; levels only for Packaging Development,
   *  decides (accept / reject proofs) only for Artwork Development. */
  lists: (stage: number) => StageLists;
  onSaved: (p: NpdProject) => void; onClose: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [briefSaved, setBriefSaved] = useState(false);
  const [fileErr, setFileErr] = useState('');
  // The Update form picks its stage from a dropdown; the other modes are opened on one.
  // Stages this person may write at; stage-limited rights narrow the Update form's dropdown.
  const editable = p.editStages ?? (p.canUpdate ? PHASES.map((_, i) => i) : []);
  const mayEdit = editable.length > 0;
  // No stage dropdown: the Update popup shows the stage the product is at (or the first one this person may edit).
  const stage = mode === 'update' && mayEdit && !editable.includes(opened) ? editable[0] : opened;
  const { statuses, levels, decides } = lists(stage);

  const ph = PHASES[stage];
  const isCurrent = stage === p.phase && !p.done;
  const reached = p.completedStages.includes(stage);
  // A stage ahead of the product's own with updates already written at it.
  const started = !reached && !isCurrent && p.updates.some(u => u.phase === stage);
  // The stage the product sits at, but nobody has written anything there yet.
  const notStarted = isCurrent && !p.updates.some(u => u.phase === stage || (u.phase === null && u.kind !== 'brief'));
  // Completing this stage finishes the product when it is the only one left.
  const isLast = !reached && p.completedStages.length === PHASES.length - 1;
  // Update-form entries (progress) are read in View details, not here.
  const here = p.updates.filter(u => u.phase === stage && u.kind !== 'progress');
  // The Excel history never said which stage it was written at; it belongs
  // with wherever the product stands now.
  const imported = isCurrent || (p.done && isLast) ? p.updates.filter(u => u.phase === null && u.kind !== 'brief') : [];
  const history = [...imported, ...here].reverse();
  const briefs = p.updates.filter(u => u.kind === 'brief').reverse();
  // Stages are worked in any order, so details can go on any of them.
  const canAddStage = editable.includes(stage);

  const title = mode === 'view' ? `Stage ${stage + 1}: ${ph.label}` : `${p.sr}. ${p.product}`;
  const subtitle = mode === 'details' ? `Now at Stage ${stage + 1}: ${ph.label}`
    : mode === 'update' ? 'Update this product'
    : `${p.sr}. ${p.product}${mode === 'view' ? ' · Stage updates' : ''}`;

  return (
    <Modal title={title} subtitle={subtitle} onClose={onClose}>
      <div className="p-6 space-y-5">
        {(mode === 'details' || (mode === 'update' && p.canUpdate)) && (
          <div>
            <SectionHead title="Brief details" onAdd={mode === 'update' && p.canUpdate && !adding ? () => setAdding(true) : undefined} />
            {adding && (
              <div className="mb-3">
                <AddEntryForm label="Brief details" placeholder="e.g. Target launch before Diwali; 3 SKUs."
                  onCancel={() => setAdding(false)}
                  onSave={async n => { onSaved(await addNpdBrief(p.id, n)); setAdding(false); setBriefSaved(true); }} />
              </div>
            )}
            {/* Here they are only ADDED; they are read in View details. */}
            {mode === 'update' && briefSaved && !adding && (
              <p className="flex items-center gap-1.5 text-[12px] font-bold text-emerald-700">
                <CheckCircle2 className="w-4 h-4" /> Brief details saved — they show in View details.
              </p>
            )}
            {mode === 'details' && <BriefList briefs={briefs} />}
          </div>
        )}


        {/* View details shows the brief details only. */}
        {(mode === 'view' || (mode === 'update' && mayEdit)) && <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
          {isCurrent && !notStarted && <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2.5 py-1">
            <Hourglass className="w-3.5 h-3.5" /> Pending at this stage</span>}
          {notStarted && <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-500 px-2.5 py-1">
            Next stage — not started yet</span>}
          {reached && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-700 px-2.5 py-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> Stage complete</span>}
          {started && <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2.5 py-1">
            <Hourglass className="w-3.5 h-3.5" /> In progress at this stage</span>}
          {!isCurrent && !reached && !started && <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-500 px-2.5 py-1">
            Open — the product is at {PHASES[p.phase].label}</span>}
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-600 px-2.5 py-1">
            <UserRound className="w-3.5 h-3.5" /> {p.owner ? `Updated by ${p.owner.name}` : 'Nobody designated yet'}</span>
        </div>}
        {(mode === 'view' || (mode === 'update' && mayEdit)) && (() => {
          const sd = stageDates(p, stage);
          if (!sd.start && !sd.complete) return null;
          return (
            <div className="grid grid-cols-3 gap-2">
              {[
                { k: 'Start date', v: sd.start ? fmtDate(sd.start) : 'Not recorded', tone: 'text-slate-800' },
                { k: 'End date', v: sd.end ? fmtDate(sd.end) : sd.complete ? 'Not recorded' : 'In progress',
                  tone: sd.end ? 'text-emerald-700' : 'text-amber-700' },
                { k: sd.complete ? 'Took' : 'Days so far',
                  v: sd.days == null ? '—' : `${sd.days} day${sd.days === 1 ? '' : 's'}`, tone: 'text-slate-800' },
              ].map(c => (
                <div key={c.k} className="rounded-xl border border-amber-100 bg-white px-3 py-2">
                  <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">{c.k}</p>
                  <p className={`text-[13px] font-black ${c.tone}`}>{c.v}</p>
                </div>
              ))}
            </div>
          );
        })()}


        {mode === 'update' && (() => {
          /* Completed stages of this product, in stage order, with their dates. */
          const done = [...p.completedStages].sort((a, b) => a - b);
          return (
            <div className="rounded-2xl border border-emerald-100 bg-gradient-to-br from-emerald-50/70 to-white p-4">
              <p className={labelCls}>Completed stages · {done.length} of {PHASES.length}</p>
              {done.length === 0
                ? <p className="text-[12px] text-slate-500">No stage completed yet.</p>
                : (
                  <ol className="space-y-1.5">
                    {done.map(i => {
                      const sd = stageDates(p, i);
                      return (
                        <li key={i} className="flex items-start gap-2 text-[12px] leading-snug">
                          <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-emerald-600" />
                          <span className="flex-1 font-bold text-emerald-800">{i + 1}. {PHASES[i].label}</span>
                          <span className="shrink-0 text-[11px] font-bold text-slate-500 text-right">
                            {sd.start ? fmtDate(sd.start) : '—'} → {sd.end ? fmtDate(sd.end) : '—'}
                            {sd.days != null && ` · ${sd.days} day${sd.days === 1 ? '' : 's'}`}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                )}
            </div>
          );
        })()}
        {mode === 'update' && !mayEdit && (
          <p className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-[12px] text-slate-600">
            {p.owner ? `You have view rights only. ${p.owner.name} updates this product.`
                     : 'Nobody has been designated to update this product yet. A super admin can choose someone.'}
          </p>
        )}

        {mode === 'view' && statuses.length > 0 && (
          /* What this stage covers, from the roadmap. Ticked when an update
             has been written against that activity. */
          <div className="rounded-2xl border border-amber-100 bg-gradient-to-br from-amber-50/80 to-white p-4">
            <p className={labelCls}>Stage {stage + 1} covers</p>
            {/* One per line, in the dropdown's order. */}
            <ol className="space-y-1.5">
              {statuses.map((o, i) => {
                const proof = decides?.includes(o) ? p.proofs?.find(x => x.status === o) : undefined;
                // A proof counts as covered only once accepted; anything else once written about.
                const hit = proof ? proof.state === 'accepted' : here.some(u => u.status === o);
                const rejected = proof?.state === 'rejected';
                return (
                  <li key={o} className={`flex items-start gap-2 text-[12px] leading-snug
                    ${hit ? 'text-emerald-800 font-bold' : rejected ? 'text-rose-700 font-bold' : 'text-slate-600'}`}>
                    <span className="w-4 shrink-0 text-right text-[11px] font-black text-slate-400 mt-px">{i + 1}.</span>
                    {hit
                      ? <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-emerald-600" />
                      : rejected
                        ? <XCircle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-rose-600" />
                        : <span className="w-1.5 h-1.5 mt-1.5 mx-1 rounded-full shrink-0 bg-amber-400" />}
                    <span className="flex-1">
                      {o}
                      {levels && levels.map(l => here.some(u => u.status === o && u.packLevel === l) && (
                        <span key={l} className="ml-1.5 inline-block rounded-full bg-orange-500 text-white px-1.5 py-0.5 text-[10px] font-black">
                          {l}
                        </span>
                      ))}
                      {proof && proof.state === 'rejected' && (
                        <span className="ml-2 inline-block rounded-full bg-rose-600 text-white px-2 py-0.5 text-[10.5px] font-black">
                          Rejected {fmtDate(proof.rejectedOn!)} · {proof.days} day{proof.days === 1 ? '' : 's'} pending
                        </span>
                      )}
                      {proof && proof.state === 'accepted' && (
                        <span className="ml-2 inline-block rounded-full bg-emerald-600 text-white px-2 py-0.5 text-[10.5px] font-black">
                          {proof.rejectedOn
                            ? `Accepted after ${proof.days} day${proof.days === 1 ? '' : 's'} · ${proof.rejections} rejection${proof.rejections === 1 ? '' : 's'}`
                            : 'Accepted first time'}
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        )}

        {mode === 'view' && (
          <div>
            <SectionHead title="Updates at this stage"
              onAdd={canAddStage && !adding ? () => setAdding(true) : undefined} />
            {adding && (
              <div className="mb-3">
                <AddEntryForm label="Stage details" placeholder="e.g. Artwork approved by marketing; printer quote awaited."
                  statuses={statuses} levels={levels} decides={decides} onCancel={() => setAdding(false)}
                  withFiles={!!p.attachStages?.includes(stage)}
                  completeLabel={reached ? undefined : isLast ? 'Mark this stage complete — the product is launched' : 'Mark this stage complete'}
                  onSave={async (n, st, c, lv, dc, fs) => {
                    let saved = await addNpdStageNote(p.id, stage, { note: n, status: st, complete: c, ...(lv ? { packLevel: lv } : {}), ...(dc ? { decision: dc } : {}) });
                    onSaved(saved);
                    setAdding(false);
                    // The update just written is the newest at this stage; its files go with it.
                    const made = Math.max(...saved.updates.filter(u => u.phase === stage).map(u => u.id));
                    const failed: string[] = [];
                    for (const f of fs) {
                      try { saved = await uploadNpdAttachment(p.id, stage, f, made); onSaved(saved); }
                      catch (e) { failed.push(`${f.name}: ${(e as Error).message}`); }
                    }
                    setFileErr(failed.length ? `The update is saved, but ${failed.length === 1 ? 'a file' : 'some files'} could not be attached — ${failed.join('; ')}` : '');
                  }} />
              </div>
            )}
            {/* While the Add form is open it stands alone; the saved
                updates come back when it is saved or cancelled. */}
            <ErrorLine text={fileErr} />
            {!adding && <EntryList rows={history} all={p.updates} empty="No updates written at this stage."
              files={{ p, onSaved }} />}
            {/* Files attached on their own (from the Update popup), not with an update. */}
            {!adding && p.attachStages?.includes(stage) && (p.attachments ?? []).some(a => a.phase === stage && !a.updateId) && (
              <div className="mt-3">
                <StageAttachments p={p} stages={[stage]} addable={[]} loose onSaved={onSaved} />
              </div>
            )}
          </div>
        )}

      </div>
    </Modal>
  );
}

/* ── attachments at one stage ──────────────────────────────────────────── */
const ATTACH_EXTS = ['jpg', 'jpeg', 'png', 'pdf', 'pptx'];
const ATTACH_MAX_MB = 25;

function fmtSize(b: number) {
  return b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;
}

/** Files at the given stages. `addable` = the stages this person may attach
 *  to; with more than one, a small picker says which stage a file goes to. */
function StageAttachments({ p, stages, addable, prefer, loose, onSaved }: {
  p: NpdProject; stages: number[]; addable: number[]; prefer?: number;
  /** Only files attached on their own, not with an update. */
  loose?: boolean; onSaved: (p: NpdProject) => void;
}) {
  const files = (p.attachments ?? []).filter(a => stages.includes(a.phase) && (!loose || !a.updateId)).reverse();
  const many = stages.length > 1;
  const canAdd = addable.length > 0;
  const [target, setTarget] = useState(prefer != null && addable.includes(prefer) ? prefer : addable[0]);
  const stage = addable.includes(target) ? target : addable[0];
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const [viewing, setViewing] = useState<NpdAttachment | null>(null);

  const pick = async (list: FileList | null) => {
    if (!list?.length) return;
    setErr('');
    setBusy(true);
    try {
      let latest: NpdProject | null = null;
      for (const f of Array.from(list)) {
        const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
        if (!ATTACH_EXTS.includes(ext)) throw new Error(`${f.name}: only .jpg, .png, .pdf and .pptx files can be attached.`);
        if (f.size > ATTACH_MAX_MB * 1024 * 1024) throw new Error(`${f.name}: keep each file under ${ATTACH_MAX_MB} MB.`);
        latest = await uploadNpdAttachment(p.id, stage, f);
        onSaved(latest);
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  const remove = async (id: number, name: string) => {
    if (!window.confirm(`Remove ${name}?`)) return;
    setErr('');
    try { onSaved(await deleteNpdAttachment(p.id, id)); } catch (e) { setErr((e as Error).message); }
  };

  const open = async (a: (typeof files)[number]) => {
    setErr('');
    try { await downloadNpdAttachment(p.id, a); } catch (e) { setErr((e as Error).message); }
  };

  return (
    <div className="rounded-2xl border border-amber-100 bg-white p-4">
      <div className="flex items-center justify-between gap-2 mb-2">
        <p className={`${labelCls} !mb-0 flex items-center gap-1.5`}><Paperclip className="w-3.5 h-3.5" /> {loose ? 'Other files' : 'Attachments'} · {files.length}</p>
        {canAdd && (
          <>
            <input ref={input} type="file" multiple accept={ATTACH_ACCEPT} className="hidden"
              onChange={e => pick(e.target.files)} />
            {addable.length > 1 && (
              <select value={stage} onChange={e => setTarget(Number(e.target.value))} title="Attach to which stage"
                className="ml-auto rounded-lg border border-amber-200 bg-white px-2 py-1.5 text-[12px] font-bold text-slate-700">
                {addable.map(i => <option key={i} value={i}>{i + 1}. {PHASES[i].short}</option>)}
              </select>
            )}
            <button type="button" disabled={busy} onClick={() => input.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-amber-400 to-orange-500 px-3 py-1.5
                         text-[12px] font-black text-white shadow-sm hover:brightness-105 disabled:opacity-60">
              {busy ? <Loader className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              {busy ? 'Uploading…' : 'Attach'}
            </button>
          </>
        )}
      </div>
      {canAdd && <p className="mb-2 text-[11px] text-slate-500">
        {many && <>Attaching to <b>{stage + 1}. {PHASES[stage].label}</b> · </>}.jpg, .png, .pdf or .pptx · up to {ATTACH_MAX_MB} MB each</p>}
      {many && !canAdd && <p className="mb-2 text-[11px] text-slate-500">Files from {stages.map(i => PHASES[i].short).join(', ')}.</p>}
      <ErrorLine text={err} />
      {viewing && <AttachmentPreview p={p} a={viewing} onClose={() => setViewing(null)} />}
      {files.length === 0
        ? <p className="text-[12px] text-slate-500">{many ? 'No files attached yet.' : 'No files attached at this stage.'}</p>
        : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100">
            {files.map(a => {
              const img = /\.(jpe?g|png)$/i.test(a.name);
              return (
                <li key={a.id} className="flex items-center gap-2 px-3 py-2">
                  {img ? <ImageIcon className="w-4 h-4 shrink-0 text-sky-600" /> : <FileText className="w-4 h-4 shrink-0 text-orange-600" />}
                  <button type="button" onClick={() => setViewing(a)} title="Open"
                    className="flex-1 min-w-0 text-left">
                    <span className="block truncate text-[12.5px] font-bold text-slate-800 hover:text-orange-600">{a.name}</span>
                    <span className="block text-[11px] text-slate-500">{many && <b className="text-orange-700">{a.phase + 1}. {PHASES[a.phase].short} · </b>}{fmtSize(a.size)} · {a.by || '—'} · {fmtDate(a.onDate)}</span>
                  </button>
                  <button type="button" onClick={() => open(a)} title="Download"
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-amber-50 hover:text-orange-600"><Download className="w-4 h-4" /></button>
                  {a.canDelete && (
                    <button type="button" onClick={() => remove(a.id, a.name)} title="Remove"
                      className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="w-4 h-4" /></button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
    </div>
  );
}

/* ── choose a person (super admin) ────────────────────────────────────── */
function PersonSearch({ onPick, onlyGranted = false, autoFocus = true }: {
  onPick: (p: NpdPerson) => void; onlyGranted?: boolean; autoFocus?: boolean;
}) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<NpdPerson[]>([]);
  const [err, setErr] = useState('');
  const seq = useRef(0);
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setFound([]); return; }
    const mine = ++seq.current;
    const t = setTimeout(() => {
      searchNpdPeople(term)
        .then(rows => { if (mine === seq.current) { setFound(rows); setErr(''); } })
        .catch((e: Error) => { if (mine === seq.current) setErr(e.message); });
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search by name or department"
          className={`${inputCls} pl-9`} autoFocus={autoFocus} />
      </div>
      <ErrorLine text={err} />
      {found.length > 0 && (
        <ul className="rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-56 overflow-y-auto">
          {found.map(f => (
            <li key={f.id}>
              <button type="button" onClick={() => onPick(f)} disabled={onlyGranted && !f.hasAccess}
                className="w-full text-left px-3 py-2 hover:bg-amber-50 transition-colors
                           disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:bg-transparent">
                <span className="block text-[12.5px] font-black text-slate-800">{f.name}</span>
                <span className="block text-[11px] text-slate-500">
                  {[f.designation, f.department].filter(Boolean).join(' · ') || '—'}
                  {!f.hasAccess && <span className="text-rose-600 font-bold"> · no NPD access — grant it in Admin Console</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** NPD HOD: stop a product mid-way. Hold pauses it (resume later); Drop
    abandons it. Either way nothing is deleted and it can be started again. */
function HaltModal({ p, onSaved, onClose }: { p: NpdProject; onSaved: (p: NpdProject) => void; onClose: () => void }) {
  const [kind, setKind] = useState<'hold' | 'dropped'>('hold');
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true); setErr('');
    try { onSaved(await setNpdHalt(p.id, kind, reason.trim())); onClose(); }
    catch (e) { setErr(e instanceof Error ? e.message : 'Could not save.'); }
    finally { setBusy(false); }
  };
  return (
    <Modal title="Drop or hold this product?" subtitle={`${p.sr}. ${p.product}`} onClose={onClose}>
      <div className="p-6 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          {([['hold', 'Hold', 'Pause it for now. Resume it later from where it stopped.'],
             ['dropped', 'Drop', 'Stop it for good. It is kept for the record and can be restored.']] as const).map(([k, t, d]) => (
            <button key={k} type="button" onClick={() => setKind(k)}
              className={`text-left rounded-xl border p-3 transition-all ${kind === k
                ? (k === 'hold' ? 'border-amber-400 bg-amber-50 ring-2 ring-amber-200' : 'border-rose-400 bg-rose-50 ring-2 ring-rose-200')
                : 'border-slate-200 hover:bg-slate-50'}`}>
              <div className={`text-[13px] font-black ${k === 'hold' ? 'text-amber-700' : 'text-rose-700'}`}>{t}</div>
              <div className="mt-0.5 text-[11px] text-slate-500">{d}</div>
            </button>
          ))}
        </div>
        <label className="block">
          <span className="text-[11.5px] font-black text-slate-600">Reason (optional)</span>
          <textarea value={reason} onChange={e => setReason(e.target.value)} maxLength={500} rows={3}
            placeholder="Why is it being stopped?"
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-amber-300" />
        </label>
        <p className="text-[11.5px] text-slate-500">
          While it is stopped nobody can update it. It moves to the Hold / Dropped tab.
        </p>
        <ErrorLine text={err} />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose}
            className="rounded-xl px-4 py-2 text-[12.5px] font-black bg-white border border-slate-200 text-slate-600 hover:bg-slate-50">Cancel</button>
          <button type="button" onClick={save} disabled={busy}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-[12.5px] font-black text-white shadow disabled:opacity-50
              ${kind === 'hold' ? 'bg-amber-500 hover:bg-amber-600' : 'bg-rose-600 hover:bg-rose-700'}`}>
            {busy && <Loader className="w-3.5 h-3.5 animate-spin" />} {kind === 'hold' ? 'Put on hold' : 'Drop product'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/** NPD HOD: who may see this product, and who may edit it -- the whole
    product or only chosen stages. Without rights a person does not see the
    product at all (the assigned person always does). */
/** Search every employee (from the punch-in API). People with no intranet
 *  account are listed but cannot be picked -- they could not sign in. */
function EmployeeSearch({ onPick }: { onPick: (e: NpdEmployee) => void }) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<NpdEmployee[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const seq = useRef(0);
  const search = (term: string) => {
    setQ(term);
    const mine = ++seq.current;
    if (term.trim().length < 2) { setFound([]); setErr(''); return; }
    setBusy(true);
    setTimeout(() => {
      if (mine !== seq.current) return;
      searchNpdEmployees(term.trim())
        .then(r => { if (mine === seq.current) { setFound(r.employees); setErr(''); } })
        .catch(e => { if (mine === seq.current) setErr(e instanceof Error ? e.message : 'Search failed.'); })
        .finally(() => { if (mine === seq.current) setBusy(false); });
    }, 300);
  };
  return (
    <div>
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input value={q} onChange={e => search(e.target.value)} placeholder="Search any employee by name, code or designation"
          className={`${inputCls} pl-9`} />
        {busy && <Loader className="w-4 h-4 animate-spin text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />}
      </div>
      <ErrorLine text={err} />
      {found.length > 0 && (
        <ul className="mt-2 max-h-56 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100 bg-white">
          {found.map(e => {
            const ok = !!e.id && e.canSignIn;
            return (
              <li key={e.code}>
                <button type="button" disabled={!ok} onClick={() => onPick(e)}
                  title={ok ? undefined : 'Has no intranet account with an email, so cannot sign in'}
                  className="w-full text-left px-3 py-2 hover:bg-amber-50 disabled:opacity-50 disabled:hover:bg-transparent disabled:cursor-not-allowed">
                  <span className="block text-[12.5px] font-black text-slate-800">{e.name} <span className="font-bold text-slate-400">· {e.code}</span></span>
                  <span className="block text-[11px] text-slate-500">
                    {e.designation || '—'}
                    {!ok ? ' · not on the intranet' : !e.hasAccess ? ' · will be given NPD Tracker' : ''}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {q.trim().length >= 2 && !busy && !err && found.length === 0 && (
        <p className="mt-1.5 text-[11px] text-slate-400">Nobody matches.</p>
      )}
    </div>
  );
}

function RightsModal({ p, onSaved, onClose }: { p: NpdProject; onSaved: (p: NpdProject) => void; onClose: () => void }) {
  const [who, setWho] = useState<{ id: number | null; name: string; code?: string } | null>(null);
  const [level, setLevel] = useState<'view' | 'edit' | 'stages'>('view');
  const [stages, setStages] = useState<number[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<NpdProject>, after?: () => void) => {
    setBusy(true); setErr('');
    try { onSaved(await fn()); after?.(); }
    catch (e) { setErr(e instanceof Error ? e.message : 'Could not save.'); }
    finally { setBusy(false); }
  };
  const pick = (a: { id: number | null; name: string; code?: string; level?: 'view' | 'edit'; stages?: number[] }) => {
    setWho({ id: a.id, name: a.name, code: a.code });
    setLevel(a.level === 'edit' ? (a.stages?.length ? 'stages' : 'edit') : 'view');
    setStages(a.stages ?? []);
  };
  const save = () => {
    if (!who) return;
    if (level === 'stages' && stages.length === 0) { setErr('Tick at least one stage.'); return; }
    run(() => setNpdAccess(p.id, who.code ? { employeeCode: who.code } : { userId: who.id }, level === 'view' ? 'view' : 'edit', level === 'stages' ? stages : []),
        () => { setWho(null); setLevel('view'); setStages([]); });
  };
  const describe = (a: NpdAccessRow) => a.level === 'view' ? 'View only'
    : a.stages.length ? `Edit: ${a.stages.map(s => PHASES[s].short).join(', ')}` : 'Edit whole product';
  const rows = p.access ?? [];
  return (
    <Modal title="View / edit rights" subtitle={`${p.sr}. ${p.product}`} onClose={onClose}>
      <div className="p-6 space-y-4">
        <p className="text-[12px] text-slate-600">
          Only the people listed here see this product{p.owner ? <>, plus <b>{p.owner.name}</b> (assigned to update it)</> : ''}.
          The NPD HOD and super admins always see it.
        </p>
        {rows.length > 0 && (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {rows.map(a => (
              <li key={a.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="min-w-0">
                  <span className="block text-[12.5px] font-black text-slate-800 truncate">{a.name}</span>
                  <span className={`block text-[11px] font-bold ${a.level === 'edit' ? 'text-emerald-700' : 'text-slate-500'}`}>{describe(a)}</span>
                </span>
                <span className="flex items-center gap-3 shrink-0">
                  <button type="button" disabled={busy} onClick={() => pick(a)}
                    className="text-[11.5px] font-bold text-amber-700 hover:underline disabled:opacity-50">Change</button>
                  <button type="button" disabled={busy} onClick={() => run(() => removeNpdAccess(p.id, a.id))}
                    className="text-[11.5px] font-bold text-rose-600 hover:underline disabled:opacity-50">Remove</button>
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 space-y-3">
          <p className={labelCls}>{who && rows.some(a => a.id === who.id) ? 'Change rights' : 'Give rights'}</p>
          {who ? (
            <div className="flex items-center justify-between rounded-xl bg-white border border-slate-200 px-3 py-2">
              <span className="text-[12.5px] font-black text-slate-800">{who.name}</span>
              <button type="button" onClick={() => setWho(null)} className="text-[11.5px] font-bold text-amber-700 hover:underline">Change</button>
            </div>
          ) : <EmployeeSearch onPick={e => pick(e)} />}
          <div className="grid grid-cols-3 gap-2">
            {([['view', 'View only'], ['edit', 'Edit whole product'], ['stages', 'Edit chosen stages']] as const).map(([k, t]) => (
              <button key={k} type="button" onClick={() => setLevel(k)}
                className={`rounded-xl border-2 px-2 py-2 text-[12px] font-black transition-all
                  ${level === k ? 'border-orange-400 bg-orange-50 text-orange-700' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}>
                {t}
              </button>
            ))}
          </div>
          {level === 'stages' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {PHASES.map((ph, i) => (
                <label key={i} className="flex items-center gap-2 rounded-lg bg-white border border-slate-200 px-2.5 py-1.5 text-[12px] text-slate-700 cursor-pointer">
                  <input type="checkbox" className="w-4 h-4 accent-orange-500" checked={stages.includes(i)}
                    onChange={e => setStages(s => e.target.checked ? [...s, i].sort((a, b) => a - b) : s.filter(x => x !== i))} />
                  {i + 1}. {ph.label}
                </label>
              ))}
            </div>
          )}
          <ErrorLine text={err} />
          <button type="button" disabled={busy || !who} onClick={save}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500
                       text-white text-[12.5px] font-black shadow-md disabled:opacity-50">
            {busy ? <Loader className="w-4 h-4 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />} Save rights
          </button>
        </div>
      </div>
    </Modal>
  );
}

/** The HOD's actions on one product card, behind a single "more" button. */
type MenuItem = { label: string; hint?: string; icon: typeof Eye; onClick: () => unknown; danger?: boolean };
function CardMenu({ items, busy }: { items: (MenuItem | false | null | undefined)[]; busy?: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  const list = items.filter((x): x is MenuItem => !!x);
  if (!list.length) return null;
  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen(o => !o)} disabled={busy} title="More actions"
        aria-haspopup="menu" aria-expanded={open}
        className={`inline-flex items-center justify-center w-9 h-9 rounded-xl border transition-all disabled:opacity-50
          ${open ? 'bg-amber-50 border-amber-300 text-amber-700' : 'bg-white border-slate-200 text-slate-600 hover:bg-amber-50'}`}>
        {busy ? <Loader className="w-4 h-4 animate-spin" /> : <MoreVertical className="w-4 h-4" />}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full mt-1.5 z-30 w-56 rounded-xl bg-white border border-slate-200 shadow-xl py-1.5">
          {list.map(it => (
            <button key={it.label} type="button" role="menuitem"
              onClick={() => { setOpen(false); it.onClick(); }}
              className={`w-full flex items-start gap-2.5 px-3 py-2 text-left transition-colors
                ${it.danger ? 'hover:bg-rose-50' : 'hover:bg-amber-50'}`}>
              <it.icon className={`w-4 h-4 mt-0.5 shrink-0 ${it.danger ? 'text-rose-600' : 'text-slate-500'}`} />
              <span>
                <span className={`block text-[12.5px] font-black ${it.danger ? 'text-rose-700' : 'text-slate-800'}`}>{it.label}</span>
                {it.hint && <span className="block text-[10.5px] text-slate-400">{it.hint}</span>}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** NPD HOD only: wipe the tracker. Asks for the word RESET first. */
function ResetModal({ count, onDone, onClose }: { count: number; onDone: () => void; onClose: () => void }) {
  const [word, setWord] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true); setErr('');
    try { await resetNpd(); onDone(); onClose(); }
    catch (e) { setErr(e instanceof Error ? e.message : 'Could not reset.'); }
    finally { setBusy(false); }
  };
  return (
    <Modal title="Reset NPD Master Tracker" subtitle="This cannot be undone" onClose={onClose}>
      <div className="p-6 space-y-4">
        <div className="flex items-start gap-2.5 rounded-xl bg-rose-50 border border-rose-200 p-3 text-[12.5px] text-rose-800">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>
            This removes <b>all {count} product{count === 1 ? '' : 's'}</b> and everything on them -- updates, stage
            details, brief details and rights -- for everyone. The NPD HOD list is kept. Download the Excel first if you
            may need the data.
          </span>
        </div>
        <label className="block">
          <span className={labelCls}>Type RESET to confirm</span>
          <input value={word} onChange={e => setWord(e.target.value)} autoFocus placeholder="RESET" className={inputCls} />
        </label>
        <ErrorLine text={err} />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose}
            className="rounded-xl px-4 py-2 text-[12.5px] font-black bg-white border border-slate-200 text-slate-600 hover:bg-slate-50">Cancel</button>
          <button type="button" onClick={go} disabled={busy || word.trim().toUpperCase() !== 'RESET'}
            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-[12.5px] font-black text-white bg-rose-600 hover:bg-rose-700 shadow disabled:opacity-50">
            {busy && <Loader className="w-3.5 h-3.5 animate-spin" />} Reset everything
          </button>
        </div>
      </div>
    </Modal>
  );
}

function OwnerModal({ p, onSaved, onClose }: { p: NpdProject; onSaved: (p: NpdProject) => void; onClose: () => void }) {
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (id: number | null) => {
    setBusy(true); setErr('');
    try { onSaved(await setNpdOwner(p.id, id)); onClose(); }
    catch (e) { setErr(e instanceof Error ? e.message : 'Could not save.'); }
    finally { setBusy(false); }
  };
  return (
    <Modal title="Who updates this product?" subtitle={`${p.sr}. ${p.product}`} onClose={onClose}>
      <div className="p-6 space-y-4">
        <p className="text-[12px] text-slate-600">
          Currently: <b>{p.owner ? p.owner.name : 'nobody'}</b>. Only this person (and super admins) can
          write updates and move the product between stages.
        </p>
        <PersonSearch onPick={f => save(f.id)} />
        <ErrorLine text={err} />
        {p.owner && (
          <button type="button" disabled={busy} onClick={() => save(null)}
            className="text-[12px] font-bold text-rose-600 hover:underline disabled:opacity-50">
            Remove {p.owner.name}
          </button>
        )}
      </div>
    </Modal>
  );
}

/* Super admin only: who the NPD HODs are. */
function HodModal({ managers, onSaved, onClose }: {
  managers: NpdPerson[]; onSaved: (m: NpdPerson[]) => void; onClose: () => void;
}) {
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<NpdPerson[]>) => {
    setBusy(true); setErr('');
    try { onSaved(await fn()); }
    catch (e) { setErr(e instanceof Error ? e.message : 'Could not save.'); }
    finally { setBusy(false); }
  };
  return (
    <Modal title="NPD HOD" subtitle="Adds products and chooses who updates each one" onClose={onClose}>
      <div className="p-6 space-y-4">
        <p className="text-[12px] text-slate-600">
          An HOD does not need to be a super admin. They add products, give access, change it later and
          remove finished products. Updating a product stays with the person given access to it.
        </p>
        {managers.length > 0 ? (
          <ul className="rounded-xl border border-slate-200 divide-y divide-slate-100">
            {managers.map(m => (
              <li key={m.id} className="flex items-center gap-3 px-3 py-2">
                <UserRound className="w-4 h-4 text-amber-700 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[12.5px] font-black text-slate-800 truncate">{m.name}</span>
                  <span className="block text-[11px] text-slate-500 truncate">
                    {[m.designation, m.department].filter(Boolean).join(' · ') || '—'}
                  </span>
                </span>
                <button type="button" disabled={busy} onClick={() => run(() => removeNpdManager(m.id))}
                  className="text-[11.5px] font-bold text-rose-600 hover:underline disabled:opacity-50">Remove</button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[12px] font-bold text-slate-500">No HOD yet. Only super admins can add products.</p>
        )}
        <div>
          <label className={labelCls}>Add an HOD</label>
          <PersonSearch onlyGranted onPick={f => run(() => addNpdManager(f.id))} />
        </div>
        <ErrorLine text={err} />
      </div>
    </Modal>
  );
}

function AddProductModal({ brands, categories, onSaved, onClose }: {
  brands: string[]; categories: string[]; onSaved: (p: NpdProject) => void; onClose: () => void;
}) {
  const [f, setF] = useState({ product: '', pmCategory: '', sku: '', details: '', startDate: todayIso(),
                               brand: '', category: '', version: '' });
  const [productType, setProductType] = useState<'' | 'existing' | 'new'>('');
  const [owner, setOwner] = useState<NpdPerson | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF(x => ({ ...x, [k]: e.target.value }));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.product.trim()) { setErr('Give the product a name.'); return; }
    if (!f.brand) { setErr('Choose the brand.'); return; }
    if (!f.category) { setErr('Choose the category.'); return; }
    if (!productType) { setErr('Choose the product type: Existing or New.'); return; }
    if (!f.details.trim()) { setErr('Write the details.'); return; }
    if (!owner) { setErr('Choose who gets access to update this product.'); return; }
    setBusy(true); setErr('');
    try { onSaved(await addNpdProduct({ ...f, productType, ownerId: owner.id })); onClose(); }
    catch (e2) { setErr(e2 instanceof Error ? e2.message : 'Could not add the product.'); }
    finally { setBusy(false); }
  };
  return (
    <Modal title="Add a new product" subtitle={`It starts at stage 1, ${PHASES[0].label}.`} onClose={onClose}>
      <form onSubmit={submit} className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
        <div className="sm:col-span-2">
          <label className={labelCls}>Product</label>
          <input value={f.product} onChange={set('product')} maxLength={300} className={inputCls}
            placeholder="e.g. 1kg Honey PET bottle development" />
        </div>
        <div>
          <label className={labelCls}>Brand</label>
          <select value={f.brand} onChange={set('brand')} className={inputCls}>
            <option value="">Choose brand</option>
            {brands.map(b => <option key={b} value={b}>{b}</option>)}
          </select>
        </div>
        <div>
          <label className={labelCls}>Category</label>
          <select value={f.category} onChange={set('category')} className={inputCls}>
            <option value="">Choose category</option>
            {categories.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className={labelCls}>Packaging type</label>
          <input value={f.pmCategory} onChange={set('pmCategory')} maxLength={200} className={inputCls} placeholder="e.g. Pouch" />
        </div>
        <div>
          <label className={labelCls}>SKU</label>
          <input value={f.sku} onChange={set('sku')} maxLength={300} className={inputCls} placeholder="e.g. 250g & 500g" />
        </div>
        <div>
          <label className={labelCls}>Version</label>
          <input value={f.version} onChange={set('version')} maxLength={50} className={inputCls} placeholder="e.g. V1" />
        </div>
        <div>
          <label className={labelCls}>Start date</label>
          <input type="date" value={f.startDate} onChange={set('startDate')} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Product type</label>
          <div className="grid grid-cols-2 gap-2">
            {([['existing', 'Existing'], ['new', 'New']] as const).map(([v, t]) => (
              <button key={v} type="button" onClick={() => setProductType(v)}
                className={`rounded-xl border-2 px-3 py-2.5 text-[13px] font-black transition-all
                  ${productType === v ? 'border-amber-400 bg-amber-50 text-amber-800'
                                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}>
                {t}
              </button>
            ))}
          </div>
        </div>
        <div className="sm:col-span-2">
          <label className={labelCls}>Details</label>
          <textarea value={f.details} onChange={set('details')} rows={2} className={`${inputCls} resize-none`} />
        </div>
        <div className="sm:col-span-2">
          <label className={labelCls}>Give access to</label>
          {owner ? (
            <div className="flex items-center gap-3 rounded-xl border-2 border-amber-300 bg-amber-50 px-3 py-2">
              <UserRound className="w-4 h-4 text-amber-700 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block text-[12.5px] font-black text-slate-800 truncate">{owner.name}</span>
                <span className="block text-[11px] text-slate-500 truncate">
                  {[owner.designation, owner.department].filter(Boolean).join(' · ') || '—'}
                </span>
              </span>
              <button type="button" onClick={() => setOwner(null)}
                className="text-[11.5px] font-bold text-rose-600 hover:underline">Change</button>
            </div>
          ) : (
            <PersonSearch onlyGranted autoFocus={false} onPick={setOwner} />
          )}
          <p className="mt-1 text-[11px] text-slate-500">
            Only this person (and super admins) can update this product, until its last stage is done.
          </p>
        </div>
        <div className="sm:col-span-2"><ErrorLine text={err} /></div>
        <button type="submit" disabled={busy}
          className="sm:col-span-2 w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl
                     bg-gradient-to-r from-amber-400 to-orange-500 text-white font-black
                     shadow-lg shadow-orange-500/25 hover:-translate-y-0.5 transition-all
                     disabled:opacity-50 disabled:translate-y-0">
          {busy ? <><Loader className="w-4 h-4 animate-spin" />Adding…</> : <><Plus className="w-4 h-4" />Add product</>}
        </button>
      </form>
    </Modal>
  );
}

/* ── the page ─────────────────────────────────────────────────────────── */
export function NpdTrackerPage() {
  const [products, setProducts] = useState<NpdProject[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // 'update' = the form only; 'view' = the stage's updates only.
  const [open, setOpen] = useState<{ id: number; stage: number; mode: 'update' | 'view' | 'details' } | null>(null);
  const [stageStatuses, setStageStatuses] = useState<string[][]>([]);
  const [pack, setPack] = useState<{ stage: number; levels: string[] } | null>(null);
  const [proof, setProof] = useState<{ stage: number; statuses: string[] } | null>(null);
  const [ownerFor, setOwnerFor] = useState<number | null>(null);
  const [rightsFor, setRightsFor] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  // The NPD HODs: they add products and give access without being super admins.
  // Only a super admin names them (canSetManagers).
  const [canSetManagers, setCanSetManagers] = useState(false);
  const [managers, setManagers] = useState<NpdPerson[]>([]);
  const [hodOpen, setHodOpen] = useState(false);
  const [canReset, setCanReset] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  // The Add-product form's dropdowns, owned by the server (npd/models.py).
  const [choices, setChoices] = useState<{ brands: string[]; categories: string[] }>({ brands: [], categories: [] });
  const [stageFilter, setStageFilter] = useState<number | null>(null);
  // 'tracker' = everything still on the board; 'done' = finished products removed from it.
  const [tab, setTab] = useState<'tracker' | 'done' | 'halted'>('tracker');
  const [haltFor, setHaltFor] = useState<number | null>(null);
  const [removing, setRemoving] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);
  const [actionErr, setActionErr] = useState('');

  const toggleRemoved = async (p: NpdProject, removed: boolean) => {
    if (removed && !window.confirm(`Remove "${p.product}" from the tracker?\n\nIt stays counted as done and moves to the Done tab, where it can be put back.`)) return;
    setRemoving(p.id); setActionErr('');
    try { replace(await setNpdRemoved(p.id, removed)); }
    catch (e) { setActionErr(e instanceof Error ? e.message : 'Could not change it.'); }
    finally { setRemoving(null); }
  };
  const resume = async (p: NpdProject) => {
    if (!window.confirm(`${p.halt === 'dropped' ? 'Restore' : 'Resume'} "${p.product}"?\n\nIt goes back on the tracker and can be updated again.`)) return;
    setRemoving(p.id); setActionErr('');
    try { replace(await setNpdHalt(p.id, '')); }
    catch (e) { setActionErr(e instanceof Error ? e.message : 'Could not change it.'); }
    finally { setRemoving(null); }
  };
  const exportExcel = async () => {
    setExporting(true); setActionErr('');
    try { await downloadNpdExcel(products); }
    catch (e) { setActionErr(e instanceof Error ? e.message : 'Could not build the Excel file.'); }
    finally { setExporting(false); }
  };

  useEffect(() => {
    let alive = true;
    listNpd()
      .then(d => { if (alive) { setProducts(d.products); setCanManage(d.canManage); setStageStatuses(d.stageStatuses || []); setChoices({ brands: d.brands || [], categories: d.categories || [] }); setCanSetManagers(!!d.canSetManagers); setCanReset(!!d.canReset); setManagers(d.managers || []); if (d.packLevelStage != null && d.packLevels) setPack({ stage: d.packLevelStage, levels: d.packLevels }); if (d.proofStage != null && d.proofStatuses) setProof({ stage: d.proofStage, statuses: d.proofStatuses }); } })
      .catch((e: Error) => { if (alive) setError(e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  // A stage popup opened with no activity list for its stage (a page left
  // open across a change to the stages, or a first load that failed): fetch
  // the lists again rather than show an empty dropdown.
  useEffect(() => {
    if (!open || (stageStatuses[open.stage]?.length ?? 0) > 0) return;
    let alive = true;
    listNpd()
      .then(d => { if (alive) { setProducts(d.products); setStageStatuses(d.stageStatuses || []); if (d.packLevelStage != null && d.packLevels) setPack({ stage: d.packLevelStage, levels: d.packLevels }); if (d.proofStage != null && d.proofStatuses) setProof({ stage: d.proofStage, statuses: d.proofStatuses }); } })
      .catch(() => { /* the popup says so below */ });
    return () => { alive = false; };
  }, [open, stageStatuses]);

  const replace = (p: NpdProject) =>
    setProducts(rows => rows.some(r => r.id === p.id) ? rows.map(r => (r.id === p.id ? p : r)) : [...rows, p]);

  // The numbers count every product, removed ones included: a removed product
  // is still done. The board and its stage chips show only what is on it.
  const total = products.length;
  const done = products.filter(p => p.done).length;
  const haltedList = products.filter(p => !p.done && p.halt)
    .sort((a, b) => (b.haltedOn ?? '').localeCompare(a.haltedOn ?? '') || b.sr - a.sr);
  const running = total - done - haltedList.length;   // held and dropped products are not in progress
  const board = products.filter(p => !p.removed && !(p.halt && !p.done));
  const removedList = products.filter(p => p.removed)
    .sort((a, b) => (b.removedOn ?? '').localeCompare(a.removedOn ?? '') || b.sr - a.sr);
  const boardDone = board.filter(p => p.done).length;
  const shown = tab === 'done' ? removedList : tab === 'halted' ? haltedList
    : stageFilter == null ? board : board.filter(p => p.phase === stageFilter);
  const openP = open ? products.find(p => p.id === open.id) : undefined;
  const haltP = haltFor != null ? products.find(p => p.id === haltFor) : undefined;
  const ownerP = ownerFor != null ? products.find(p => p.id === ownerFor) : undefined;
  const rightsP = rightsFor != null ? products.find(p => p.id === rightsFor) : undefined;
  const lastUpdate = products.flatMap(p => p.updates.map(u => u.onDate)).sort().pop();

  return (
    <div className="min-h-full bg-[#fdfbf6] relative overflow-x-hidden">
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="ih-drift absolute -top-40 -left-32 w-[32rem] h-[32rem] rounded-full bg-amber-300/20 blur-[130px]" />
        <div className="ih-aurora absolute top-1/3 -right-32 w-[30rem] h-[30rem] rounded-full bg-orange-300/15 blur-[130px]" />
      </div>

      <div className="relative max-w-[1400px] mx-auto px-6 py-5 space-y-6">
        <div className="ih-fade flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
          <span>Apps</span>
          <ChevronRight className="w-3 h-3" />
          <span className="text-amber-600">NPD Master Tracker</span>
        </div>

        {/* Hero */}
        <div className="ih-reveal ih-sweep relative overflow-hidden rounded-3xl bg-gradient-to-br from-amber-50 via-white to-amber-50/60
                        border border-amber-100 shadow-sm p-6 md:p-8">
          <div className="ih-drift pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-amber-300/25 blur-[100px]" />
          <div className="relative flex flex-wrap items-center gap-4">
            <div className="ih-float w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-lg shrink-0">
              <ClipboardList className="w-7 h-7 text-white" />
            </div>
            <div className="flex-1 min-w-[240px]">
              <h1 className="text-2xl md:text-3xl font-black tracking-tight text-slate-900">NPD Master Tracker</h1>
              <p className="text-sm text-slate-500 mt-1">
                New Product Development: every product from idea to launch, in one place.
                {lastUpdate && <> Last update <b className="text-slate-700">{fmtDate(lastUpdate)}</b>.</>}
                {' '}Click a stage to see or update it.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-xl bg-white border border-amber-200 p-1 shadow-sm">
                {([['tracker', 'Tracker', board.length], ['halted', 'Hold / Dropped', haltedList.length], ['done', 'Done', removedList.length]] as const).map(([k, t, n]) => (
                  <button key={k} type="button" onClick={() => { setTab(k); setStageFilter(null); }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-black transition-all
                      ${tab === k
                        ? (k === 'done' ? 'bg-emerald-600 text-white shadow' : k === 'halted' ? 'bg-rose-600 text-white shadow' : 'bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow')
                        : 'text-slate-600 hover:bg-amber-50'}`}>
                    {k === 'done' ? <Archive className="w-3.5 h-3.5" /> : k === 'halted' ? <PauseCircle className="w-3.5 h-3.5" /> : <ClipboardList className="w-3.5 h-3.5" />}
                    {t}
                    <span className={`rounded-full px-1.5 text-[10.5px] ${tab === k ? 'bg-white/25' : 'bg-slate-100 text-slate-500'}`}>{n}</span>
                  </button>
                ))}
              </div>
              <button type="button" onClick={exportExcel} disabled={exporting || products.length === 0}
                title="Every product, and every product's history combined, in one Excel file"
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-emerald-300 text-emerald-700
                           text-[12.5px] font-black shadow-sm hover:bg-emerald-50 transition-all disabled:opacity-50">
                {exporting ? <Loader className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Excel
              </button>
            {canReset && (
              <button type="button" onClick={() => setResetOpen(true)}
                title="Remove every product and all their data (NPD HOD only)"
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-rose-300 text-rose-600
                           text-[12.5px] font-black shadow-sm hover:bg-rose-50 transition-all">
                <RotateCcw className="w-4 h-4" /> Reset
              </button>
            )}
            {canSetManagers && (
              <button type="button" onClick={() => setHodOpen(true)}
                title="Who adds products and gives access, without being a super admin"
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-amber-300 text-amber-800
                           text-[12.5px] font-black shadow-sm hover:bg-amber-50 transition-all">
                <UserRound className="w-4 h-4" /> NPD HOD{managers.length ? ` · ${managers.length}` : ''}
              </button>
            )}
            {canManage && (
              <button onClick={() => setAdding(true)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500
                           text-white text-[12.5px] font-black shadow-lg shadow-orange-500/25 hover:-translate-y-0.5 transition-all">
                <Plus className="w-4 h-4" /> Add product
              </button>
            )}
            </div>
          </div>
        </div>

        {loading && (
          <div className="flex items-center gap-2 text-sm text-slate-500"><Loader className="w-4 h-4 animate-spin" /> Loading products…</div>
        )}
        {error && <ErrorLine text={error} />}
        {actionErr && <ErrorLine text={actionErr} />}

        {!loading && !error && (<>
          {/* 1. Big numbers */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { label: 'Total products', value: total, icon: Layers, tint: 'from-slate-700 to-slate-900' },
              { label: 'In progress', value: running, icon: Clock, tint: 'from-amber-400 to-orange-500' },
              { label: 'Done', value: done, icon: CheckCircle2, tint: 'from-emerald-400 to-emerald-600' },
            ].map(c => (
              <div key={c.label} className="rounded-2xl bg-white border border-slate-100 shadow-sm p-5 flex items-center gap-4">
                <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${c.tint} flex items-center justify-center shadow`}>
                  <c.icon className="w-6 h-6 text-white" />
                </div>
                <div>
                  <p className="text-3xl font-black text-slate-900 leading-none">{c.value}</p>
                  <p className="text-xs font-bold text-slate-500 mt-1">{c.label}</p>
                </div>
              </div>
            ))}
          </div>

          {/* 2. Where is every product? — one small chip per stage; click to filter */}
          {tab === 'tracker' && <section>
            <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
              <Box className="w-5 h-5 text-amber-500" /> Where is every product right now?
            </h2>
            <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
              {PHASES.map((ph, i) => {
                const count = board.filter(p => p.phase === i && !p.done).length
                  + (i === PHASES.length - 1 ? boardDone : 0);
                const on = stageFilter === i;
                return (
                  <button key={ph.short} type="button" onClick={() => setStageFilter(on ? null : i)}
                    title={on ? 'Show all products' : `Show products at ${ph.label}`}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left shadow-sm transition-all
                      hover:-translate-y-0.5 hover:shadow-md
                      ${on ? 'bg-amber-50 border-amber-300 ring-2 ring-amber-200' : 'bg-white border-slate-200'}`}>
                    <span className={`w-2 h-2 rounded-full shrink-0 ${PHASE_DOT[i]}`} />
                    <span className="flex-1 min-w-0 text-[12px] font-bold text-slate-800 truncate">{i + 1}. {ph.label}</span>
                    <span className="text-[11px] font-black text-slate-500">{count}</span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          </section>}

          {/* 3. One row per product */}
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
                {tab === 'done'
                  ? <><Archive className="w-5 h-5 text-emerald-600" /> Done — removed from the tracker</>
                  : tab === 'halted'
                  ? <><PauseCircle className="w-5 h-5 text-rose-600" /> On hold or dropped — stopped mid-way</>
                  : <><Activity className="w-5 h-5 text-amber-500" /> Status of each product</>}
              </h2>
              {stageFilter != null && (
                <button type="button" onClick={() => setStageFilter(null)}
                  className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-3 py-1 text-[11px] font-black hover:bg-amber-200">
                  {PHASES[stageFilter].label} only <X className="w-3 h-3" />
                </button>
              )}
            </div>
            {shown.length === 0 && <p className="text-sm text-slate-500">
              {tab === 'done' ? 'No product has been removed yet. A completed product can be removed with its Remove button.'
                : tab === 'halted' ? 'No product is on hold or dropped. A product in progress can be stopped with its Drop / Hold button.'
                : board.length ? 'No product at this stage.' : 'No products yet.'}</p>}
            <div className="space-y-3">
              {shown.map(p => {
                const last = latestUpdate(p);
                return (
                  <div key={p.id}
                    className="rounded-2xl bg-white border border-slate-100 shadow-sm px-4 py-3.5
                               flex flex-col lg:flex-row lg:items-center gap-4 hover:shadow-md transition-shadow">
                    {/* tile + name */}
                    <div className="flex items-center gap-4 lg:w-[34%] min-w-0">
                      <div className={`w-16 h-16 rounded-xl border flex items-center justify-center shrink-0 ${PHASE_TINT[p.phase]}`}>
                        <Package className="w-7 h-7" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-[15px] font-black text-slate-900 leading-snug line-clamp-2" title={p.product}>
                          {p.sr}. {p.product}
                        </h3>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1"><CalendarDays className="w-3.5 h-3.5" /> Started {fmtDate(p.startDate)}</span>
                          <span className="text-slate-300">|</span>
                          <span className="inline-flex items-center gap-1 font-bold text-slate-700 bg-[#ffff00] rounded px-1">{daysSince(p.startDate)} days</span>
                          {p.pmCategory && <><span className="text-slate-300">|</span>
                            <span className="inline-flex items-center gap-1"><Tag className="w-3.5 h-3.5" /> {p.pmCategory}</span></>}
                          {(p.brand || p.category || p.version) && <><span className="text-slate-300">|</span>
                            <span className="font-bold text-slate-600">
                              {[p.brand, p.category, p.version].filter(Boolean).join(' · ')}
                            </span></>}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 truncate" title={last?.note}>
                          {p.owner && (
                            <span className="inline-flex items-center gap-1 font-bold text-slate-600">
                              <UserRound className="w-3.5 h-3.5" /> {p.owner.name}
                            </span>
                          )}
                          {last && <span className="italic"> · {fmtDate(last.onDate)}: {last.note}</span>}
                        </p>
                      </div>
                    </div>

                    {/* stage tracker */}
                    <div className="flex-1 min-w-0">
                      <PhaseSteps p={p} onPick={stage => setOpen({ id: p.id, stage, mode: 'view' })} />
                    </div>

                    {/* action — one "View details" for everyone. It opens the
                        current stage: its updates, and the update form for
                        whoever is allowed to write one. */}
                    <div className="flex flex-col items-start lg:items-end gap-2 shrink-0">
                      {/* where it stands */}
                      {(p.done || p.removed || (p.halt && !p.done)) && (
                        <div className="flex flex-wrap items-center lg:justify-end gap-1.5">
                          {p.done && <StatusBadge p={p} />}
                          {p.removed && p.removedOn && (
                            <span className="text-[10.5px] font-bold text-slate-400">
                              Removed {fmtDate(p.removedOn)}{p.removedBy ? ` · ${p.removedBy}` : ''}
                            </span>
                          )}
                          {p.halt && !p.done && (
                            <span title={p.haltReason || undefined}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-black
                                ${p.halt === 'dropped' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'}`}>
                              <PauseCircle className="w-3 h-3" /> {p.halt === 'dropped' ? 'Dropped' : 'On hold'}
                              {p.haltedOn ? ` ${fmtDate(p.haltedOn)}` : ''}{p.haltedBy ? ` · ${p.haltedBy}` : ''}
                            </span>
                          )}
                        </div>
                      )}
                      {p.halt && !p.done && p.haltReason && (
                        <span className="max-w-[16rem] text-[10.5px] italic text-slate-500 line-clamp-2" title={p.haltReason}>{p.haltReason}</span>
                      )}
                      {/* the two main actions, and everything the HOD does behind one menu */}
                      <div className="flex items-center gap-2">
                        {(p.editStages?.length ?? (p.canUpdate ? 1 : 0)) > 0 && !p.done && (
                          <button type="button" onClick={() => setOpen({ id: p.id, stage: p.phase, mode: 'update' })}
                            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12px] font-black transition-all
                                       bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-md shadow-orange-500/20 hover:-translate-y-0.5">
                            <Send className="w-3.5 h-3.5" /> Update
                          </button>
                        )}
                        <button type="button" onClick={() => setOpen({ id: p.id, stage: p.phase, mode: 'details' })}
                          className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12px] font-black transition-all
                                     bg-white border border-slate-200 text-slate-700 hover:bg-amber-50 hover:border-amber-300">
                          <Eye className="w-3.5 h-3.5" /> View details
                        </button>
                        {canManage && (
                          <CardMenu busy={removing === p.id} items={[
                            !p.done && !p.removed && !p.halt && { label: 'Change access', hint: p.owner ? `Now: ${p.owner.name}` : 'Nobody yet', icon: UserRound, onClick: () => setOwnerFor(p.id) },
                            !p.removed && { label: `Rights${p.access?.length ? ` (${p.access.length})` : ''}`, hint: 'Who can view or edit', icon: KeyRound, onClick: () => setRightsFor(p.id) },
                            !!p.halt && !p.done && { label: p.halt === 'dropped' ? 'Restore' : 'Resume', hint: 'Back on the tracker', icon: RotateCcw, onClick: () => resume(p) },
                            !p.done && !p.removed && !p.halt && { label: 'Drop / Hold', hint: 'Stop it mid-way', icon: PauseCircle, onClick: () => setHaltFor(p.id), danger: true },
                            p.done && !p.removed && { label: 'Remove', hint: 'Move to the Done tab', icon: Archive, onClick: () => toggleRemoved(p, true), danger: true },
                            p.removed && { label: 'Put back', hint: 'Back on the tracker', icon: RotateCcw, onClick: () => toggleRemoved(p, false) },
                          ]} />
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>)}
      </div>

      {openP && open && <StageModal p={openP} stage={open.stage} mode={open.mode}
        lists={s => ({
          statuses: stageStatuses[s] ?? [],
          levels: pack && pack.stage === s ? pack.levels : undefined,
          decides: proof && proof.stage === s ? proof.statuses : undefined,
        })}
        onSaved={replace} onClose={() => setOpen(null)} />}
      {ownerP && <OwnerModal p={ownerP} onSaved={replace} onClose={() => setOwnerFor(null)} />}
      {rightsP && <RightsModal p={rightsP} onSaved={replace} onClose={() => setRightsFor(null)} />}
      {haltP && <HaltModal p={haltP} onSaved={p => { replace(p); setActionErr(''); }} onClose={() => setHaltFor(null)} />}
      {hodOpen && <HodModal managers={managers} onSaved={setManagers} onClose={() => setHodOpen(false)} />}
      {resetOpen && <ResetModal count={products.length} onDone={() => { setProducts([]); setTab('tracker'); setStageFilter(null); }} onClose={() => setResetOpen(false)} />}
      {adding && <AddProductModal brands={choices.brands} categories={choices.categories}
        onSaved={replace} onClose={() => setAdding(false)} />}
    </div>
  );
}
