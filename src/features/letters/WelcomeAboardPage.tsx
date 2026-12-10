import { useState, useEffect, useCallback, useRef } from 'react';
import { apiFetch } from '../portal/session';
import { openFile } from '../../utils/downloadFile';
import {
  AlertCircle, Calculator, Eye, History, Image as ImageIcon, Loader,
  PartyPopper, RefreshCw, Search, Send, Trash2, Users, X,
} from 'lucide-react';
import { apiBase } from '../../apiBase';

const _API_BASE = apiBase();
const API = `${_API_BASE}/api/pms/welcome`;

/* toISOString() reads the UTC calendar day: between midnight and 5:30 AM IST
   that is still yesterday, so "today" would default a day early. */
const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const EMPTY = {
  employee_code: '', employee_name: '', salutation: 'Mr.',
  designation: '', department: '', location: '', reports_to: '',
  effective_date: '', letter_date: todayLocal(),
  qualification: '', institute: '',
  experience_years: '', experience_areas: '', previous_companies: '',
  last_domain: '', last_company: '', last_role: '',
  email: '', mobile: '', hr_buddy: '',
  custom_body: '',
};
type Form = typeof EMPTY;

const INPUT_CLS =
  'w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/60 text-sm ' +
  'text-slate-800 placeholder:text-slate-400 transition-all ' +
  'hover:border-slate-300 focus:outline-none focus:bg-white focus:border-emerald-400 ' +
  'focus:ring-4 focus:ring-emerald-500/10';
const LABEL_CLS =
  'block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1.5';

/* Declared at module scope: a component declared inside the page would be a
   new component type on every render, so React would remount the input and
   the field would lose focus after each keystroke. */
function Field({ label, value, onChange, type = 'text', ph = '', req = false }: {
  label: string; value: string; onChange: (v: string) => void;
  type?: string; ph?: string; req?: boolean;
}) {
  return (
    <div>
      <label className={LABEL_CLS}>{label}{req && <span className="text-rose-500"> *</span>}</label>
      <input type={type} value={value} placeholder={ph}
        onChange={e => onChange(e.target.value)} className={INPUT_CLS} />
    </div>
  );
}

function Area({ label, value, onChange, ph = '', rows = 3, hint = '' }: {
  label: string; value: string; onChange: (v: string) => void;
  ph?: string; rows?: number; hint?: string;
}) {
  return (
    <div>
      <label className={LABEL_CLS}>{label}</label>
      <textarea value={value} placeholder={ph} rows={rows}
        onChange={e => onChange(e.target.value)}
        className={`${INPUT_CLS} resize-y leading-relaxed`} />
      {hint && <p className="text-[11px] text-slate-400 mt-1">{hint}</p>}
    </div>
  );
}


function Select({ label, value, onChange, options, req = false, placeholder = '' }: {
  label: string; value: string; onChange: (v: string) => void;
  options: string[]; req?: boolean; placeholder?: string;
}) {
  return (
    <div>
      <label className={LABEL_CLS}>{label}{req && <span className="text-rose-500"> *</span>}</label>
      <select value={value} onChange={e => onChange(e.target.value)} className={INPUT_CLS}>
        <option value="">{placeholder || '— select —'}</option>
        {/* A value that is not on the list (an older record, or a prefill from
            a spreadsheet) is shown rather than silently swapped for blank. */}
        {value && !options.includes(value) && <option value={value}>{value}</option>}
        {options.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );
}

function SectionHead({ n, title, hint }: { n: number; title: string; hint?: string }) {
  return (
    <div className="flex items-center gap-3 mb-4">
      <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600
                      text-white text-xs font-black flex items-center justify-center
                      shadow-md shadow-emerald-500/25 flex-shrink-0">{n}</div>
      <div className="min-w-0">
        <h3 className="text-sm font-black text-slate-800 tracking-tight leading-none">{title}</h3>
        {hint && <p className="text-[11px] text-slate-400 mt-1">{hint}</p>}
      </div>
      <div className="flex-1 h-px bg-gradient-to-r from-slate-200 to-transparent ml-2" />
    </div>
  );
}

/* Everything the two endpoints need, in one place: the form, the photograph
   and the send flag. Built here rather than at each call site so the preview
   and the real send can never disagree about what is on the poster. */
function toFormData(form: Form, photo: File | null,
                    extra: Record<string, string> = {}): FormData {
  const fd = new FormData();
  Object.entries(form).forEach(([k, v]) => fd.append(k, v));
  Object.entries(extra).forEach(([k, v]) => fd.append(k, v));
  if (photo) fd.append('photo', photo);
  return fd;
}

type Person = { name: string; email: string; department: string };

/* ────────────────────────────────────────────────────────────────────────── */
/* Who the announcement goes to.                                              */
/*                                                                            */
/* A picker rather than a "send to everyone" switch. This mail reaches the     */
/* whole company and cannot be recalled, so the count sits in front of the     */
/* sender before they press send — that is the only check that reliably works. */
/* ────────────────────────────────────────────────────────────────────────── */
function RecipientPicker({ chosen, setChosen }: {
  chosen: Set<string>; setChosen: (s: Set<string>) => void;
}) {
  const [people, setPeople] = useState<Person[]>([]);
  const [depts, setDepts] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const [dept, setDept] = useState('');
  const [loading, setLoading] = useState(false);
  const [extra, setExtra] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams();
      if (q.trim()) p.set('search', q.trim());
      if (dept) p.set('department', dept);
      const r = await apiFetch(`${API}/recipients/?${p}`);
      if (r.ok) {
        const d = await r.json();
        setPeople(d.results || []);
        if ((d.departments || []).length) setDepts(d.departments);
      }
    } catch { /* offline — the free-text box below still works */ }
    setLoading(false);
  }, [q, dept]);

  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); }, [load]);

  const toggle = (email: string) => {
    const next = new Set(chosen);
    if (next.has(email)) next.delete(email); else next.add(email);
    setChosen(next);
  };

  const addTyped = () => {
    const next = new Set(chosen);
    extra.replace(/[;\n ]/g, ',').split(',')
      .map(e => e.trim()).filter(e => e.includes('@'))
      .forEach(e => next.add(e));
    setChosen(next);
    setExtra('');
  };

  const shownEmails = people.map(p => p.email);
  const allShownChosen = shownEmails.length > 0 && shownEmails.every(e => chosen.has(e));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={q} onChange={e => setQ(e.target.value)}
            placeholder="Search by name, email or department"
            className={`${INPUT_CLS} pl-9`} />
        </div>
        <select value={dept} onChange={e => setDept(e.target.value)}
          className="px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm
                     focus:outline-none focus:ring-2 focus:ring-emerald-400">
          <option value="">All departments</option>
          {depts.map(d => <option key={d} value={d}>{d}</option>)}
        </select>
        <button type="button" onClick={load}
          className="p-2.5 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="flex items-center justify-between text-[12px]">
        <button type="button"
          onClick={() => {
            const next = new Set(chosen);
            shownEmails.forEach(e => allShownChosen ? next.delete(e) : next.add(e));
            setChosen(next);
          }}
          className="font-bold text-emerald-700 hover:underline">
          {allShownChosen ? 'Clear these' : `Select all ${people.length} shown`}
        </button>
        <span className="font-black tabular-nums text-slate-600">
          {chosen.size} selected
        </span>
      </div>

      <div className="max-h-64 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
        {people.length === 0 && (
          <p className="p-4 text-sm text-slate-400">
            {loading ? 'Loading the directory…' : 'Nobody matches that. Add addresses by hand below.'}
          </p>
        )}
        {people.map(p => (
          <label key={p.email}
            className="flex items-center gap-3 px-3 py-2 hover:bg-slate-50 cursor-pointer">
            <input type="checkbox" checked={chosen.has(p.email)} onChange={() => toggle(p.email)}
              className="w-4 h-4 accent-emerald-600" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-slate-800 truncate">{p.name}</span>
              <span className="block text-[11px] text-slate-400 truncate">
                {p.email}{p.department ? ` · ${p.department}` : ''}
              </span>
            </span>
          </label>
        ))}
      </div>

      <div className="flex gap-2">
        <input value={extra} onChange={e => setExtra(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTyped(); } }}
          placeholder="Or paste addresses, separated by commas"
          className={INPUT_CLS} />
        <button type="button" onClick={addTyped}
          className="px-4 rounded-xl bg-slate-800 text-white text-sm font-bold hover:bg-slate-900">
          Add
        </button>
      </div>

      {chosen.size > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {[...chosen].slice(0, 40).map(e => (
            <span key={e}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px]
                         font-semibold bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100">
              {e}
              <button type="button" onClick={() => toggle(e)} className="hover:text-emerald-900">
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
          {chosen.size > 40 && (
            <span className="text-[11px] font-bold text-slate-400 self-center">
              +{chosen.size - 40} more
            </span>
          )}
        </div>
      )}
    </div>
  );
}


type CtcMatch = {
  id: number; employee_code: string; employee_name: string;
  designation: string; department: string; location: string; effective_date: string;
};

/* ────────────────────────────────────────────────────────────────────────── */
/* Pull the appointment out of the CTC Calculator.                            */
/*                                                                            */
/* Half this form is a retype of something the portal already knows: a person  */
/* whose CTC was worked out has a name, a designation, a department, a         */
/* location and a joining date on file. Retyping them is how the announcement  */
/* ends up disagreeing with the offer. Only those six fields are filled — the  */
/* background and the photograph are not in that record and never were.        */
/* ────────────────────────────────────────────────────────────────────────── */
function CtcPrefill({ onPick }: { onPick: (m: CtcMatch) => void }) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<CtcMatch[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const r = await apiFetch(`${API}/from-ctc/?search=${encodeURIComponent(q.trim())}`);
        if (r.ok && alive) setRows((await r.json()).results || []);
      } catch { /* the form still works by hand */ }
      if (alive) setLoading(false);
    }, 300);
    return () => { alive = false; clearTimeout(t); };
  }, [q, open]);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}
        className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-dashed
                   border-slate-300 text-[13px] font-bold text-slate-600
                   hover:border-emerald-400 hover:text-emerald-700 hover:bg-emerald-50/50
                   transition-all w-full justify-center">
        <Calculator className="w-4 h-4" />
        Fill from a CTC Calculator candidate
      </button>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input autoFocus value={q} onChange={e => setQ(e.target.value)}
            placeholder="Search the costed candidates by name or code"
            className={`${INPUT_CLS} pl-9 bg-white`} />
        </div>
        <button type="button" onClick={() => setOpen(false)}
          className="p-2.5 rounded-xl text-slate-400 hover:bg-slate-200/60">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="max-h-48 overflow-y-auto rounded-lg bg-white border border-slate-200
                      divide-y divide-slate-100">
        {rows.length === 0 ? (
          <p className="p-3 text-[13px] text-slate-400">
            {loading ? 'Looking…' : 'No candidate matches. Type the details below instead.'}
          </p>
        ) : rows.map(m => (
          <button key={m.id} type="button"
            onClick={() => { onPick(m); setOpen(false); }}
            className="block w-full text-left px-3 py-2 hover:bg-emerald-50/60">
            <span className="block text-sm font-semibold text-slate-800 truncate">
              {m.employee_name}
            </span>
            <span className="block text-[11px] text-slate-400 truncate">
              {[m.designation, m.department, m.employee_code].filter(Boolean).join(' · ') || '—'}
            </span>
          </button>
        ))}
      </div>
      <p className="text-[11px] text-slate-400">
        Fills the name, designation, department, location, code and joining date.
        Nothing about pay is read.
      </p>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────────────── */
/* The form.                                                                  */
/* ────────────────────────────────────────────────────────────────────────── */
function AnnouncementForm({ onDone }: { onDone: () => void }) {
  const [form, setForm] = useState<Form>({ ...EMPTY });
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoUrl, setPhotoUrl] = useState('');
  const [preview, setPreview] = useState('');
  const [previewing, setPreviewing] = useState(false);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [send, setSend] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [result, setResult] = useState<any>(null);
  const [departments, setDepartments] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  /* The department list is the company's, held in the backend and served
     here, so the form and the records cannot drift into three spellings of
     "Export". A failed fetch leaves the select holding whatever the record
     already had rather than blanking it. */
  useEffect(() => {
    let alive = true;
    apiFetch(`${API}/options/`)
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (alive && d?.departments) setDepartments(d.departments); })
      .catch(() => { /* offline — the rest of the form still works */ });
    return () => { alive = false; };
  }, []);

  const set = (k: keyof Form, v: string) => setForm(f => ({ ...f, [k]: v }));
  const F = (label: string, k: keyof Form,
             o: { type?: string; ph?: string; req?: boolean } = {}) => (
    <Field key={k} label={label} value={form[k]} onChange={v => set(k, v)}
      type={o.type} ph={o.ph} req={o.req} />
  );

  /* Object URLs are revoked when they are replaced and when the page closes:
     each one pins the whole blob in memory until it is let go, and a few
     preview renders of a photo-bearing PDF add up quickly. */
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
    if (photoUrl) URL.revokeObjectURL(photoUrl);
  }, [preview, photoUrl]);

  const pickPhoto = (f: File | null) => {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhoto(f);
    setPhotoUrl(f ? URL.createObjectURL(f) : '');
  };

  const doPreview = async () => {
    if (!form.employee_name.trim()) { setErr('Add the name first — the preview needs one.'); return; }
    setPreviewing(true); setErr('');
    try {
      const r = await apiFetch(`${API}/preview/`, { method: 'POST', body: toFormData(form, photo) });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        throw new Error(d.error || 'The preview could not be rendered.');
      }
      if (preview) URL.revokeObjectURL(preview);
      setPreview(URL.createObjectURL(await r.blob()));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'The preview could not be rendered.');
    } finally { setPreviewing(false); }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.employee_name.trim()) { setErr('Employee name is required.'); return; }
    if (!form.designation.trim()) { setErr('Designation is required — it is the poster\'s headline.'); return; }
    if (send && chosen.size === 0) { setErr('Pick who it goes to, or turn off "circulate".'); return; }
    setBusy(true); setErr('');
    try {
      const r = await apiFetch(`${API}/`, {
        method: 'POST',
        body: toFormData(form, photo, {
          send_email: send ? 'true' : 'false',
          recipients: [...chosen].join(','),
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'The announcement could not be created.');
      setResult(d);
      onDone();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'The announcement could not be created.');
    } finally { setBusy(false); }
  };

  if (result) {
    return (
      <div className="text-center py-10">
        <div className="w-20 h-20 rounded-3xl mx-auto mb-5 flex items-center justify-center
                        bg-emerald-50 ring-8 ring-emerald-500/10">
          <PartyPopper className="w-10 h-10 text-emerald-500" />
        </div>
        <h3 className="text-2xl font-black text-slate-900 tracking-tight mb-1.5">
          {result.sent > 0
            ? `Announced to ${result.sent} ${result.sent === 1 ? 'person' : 'people'}`
            : 'Announcement saved'}
        </h3>
        <p className="text-sm text-slate-500">
          {result.sent > 0
            ? 'Everyone received it as a Bcc, so nobody can reply to the whole list.'
            : 'It is ready to circulate whenever you are — open History to send it.'}
        </p>
        {result.error && <p className="text-sm text-rose-600 mt-3">{result.error}</p>}
        <div className="flex items-center justify-center gap-3 mt-7">
          {result.pdf_url && (
            <button type="button" onClick={() => openFile(`${_API_BASE}${result.pdf_url}`)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-800 text-white
                         text-sm font-bold hover:bg-slate-900 transition-all hover:-translate-y-0.5">
              <Eye className="w-4 h-4" />View the poster
            </button>
          )}
          <button onClick={() => {
            setResult(null); setForm({ ...EMPTY }); pickPhoto(null);
            setChosen(new Set()); setSend(false);
          }}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white
                       text-sm font-bold shadow-lg shadow-emerald-500/25 transition-all
                       hover:-translate-y-0.5">
            Announce someone else
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px] gap-6">
      <div className="space-y-7">
        {err && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3">
            <AlertCircle className="w-4 h-4 text-rose-600 mt-0.5 flex-shrink-0" />
            <p className="text-sm text-rose-800">{err}</p>
          </div>
        )}

        <section>
          <SectionHead n={1} title="The appointment" hint="This is what the coloured bands carry" />
          <div className="mb-4">
            <CtcPrefill onPick={m => setForm(f => ({
              ...f,
              employee_name: m.employee_name || f.employee_name,
              employee_code: m.employee_code || f.employee_code,
              designation: m.designation || f.designation,
              department: m.department || f.department,
              location: m.location || f.location,
              effective_date: m.effective_date || f.effective_date,
            }))} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {F('Employee Name', 'employee_name', { req: true, ph: 'Mahboob Yazdani' })}
            <div>
              <label className={LABEL_CLS}>Title</label>
              <select value={form.salutation} onChange={e => set('salutation', e.target.value)}
                className={INPUT_CLS}>
                <option>Mr.</option><option>Ms.</option><option>Mrs.</option><option>Dr.</option>
              </select>
            </div>
            {F('Designation', 'designation', { req: true, ph: 'Manager- Export' })}
            <Select label="Department" value={form.department}
              onChange={v => set('department', v)} options={departments} />
            {F('Announcement Date', 'letter_date', { type: 'date' })}
            {F('Effective From', 'effective_date', { type: 'date' })}
            {F('Based In', 'location', { ph: 'Delhi' })}
            {F('Reports To', 'reports_to', { ph: 'Mr. Ershad - HOD Export' })}
            {F('Employee Code', 'employee_code', { ph: 'Optional — for your records' })}
          </div>
        </section>

        <section>
          <SectionHead n={2} title="Photograph" hint="Passport-style, portrait. JPG or PNG, under 6 MB" />
          <div className="flex items-center gap-4">
            <div className="w-24 h-28 rounded-xl border border-slate-200 bg-slate-50
                            flex items-center justify-center overflow-hidden flex-shrink-0">
              {photoUrl
                ? <img src={photoUrl} alt="" className="w-full h-full object-cover" />
                : <ImageIcon className="w-7 h-7 text-slate-300" />}
            </div>
            <div className="flex flex-wrap gap-2">
              <input ref={fileRef} type="file" accept="image/*" className="hidden"
                onChange={e => pickPhoto(e.target.files?.[0] || null)} />
              <button type="button" onClick={() => fileRef.current?.click()}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-bold
                           text-slate-700 hover:bg-slate-50">
                {photo ? 'Change photo' : 'Choose photo'}
              </button>
              {photo && (
                <button type="button" onClick={() => { pickPhoto(null); if (fileRef.current) fileRef.current.value = ''; }}
                  className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-sm font-bold
                             text-rose-600 hover:bg-rose-50">
                  <Trash2 className="w-3.5 h-3.5" />Remove
                </button>
              )}
            </div>
          </div>
        </section>

        <section>
          <SectionHead n={3} title="Background" hint="Leave anything blank and that sentence is simply left out" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {F('Qualification', 'qualification', { ph: 'a Bachelor of Arts (B.A.)' })}
            {F('Institute', 'institute', { ph: 'Jamia Millia Islamia, New Delhi' })}
            {F('Years of Experience', 'experience_years', { ph: '20' })}
            {F('Last Assignment — Field', 'last_domain', { ph: 'Export & Import' })}
            <div className="sm:col-span-2">
              {<Area label="Areas of Experience" value={form.experience_areas}
                onChange={v => set('experience_areas', v)} rows={2}
                ph="International Logistics, Air & Sea Shipment Handling, Demand Planning" />}
            </div>
            <div className="sm:col-span-2">
              {<Area label="Previously Worked With" value={form.previous_companies}
                onChange={v => set('previous_companies', v)} rows={2}
                ph="Capro International, One Commodities, Chembond Chemicals & Harco India" />}
            </div>
            {F('Last Company', 'last_company', { ph: 'Millman (India) Pvt. Ltd.' })}
            {F('Last Role', 'last_role', { ph: 'Sr. Operation Manager- Export & Import' })}
          </div>
        </section>

        <section>
          <SectionHead n={4} title="Contact details" hint="Printed on the poster so colleagues can reach them" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {F('Email', 'email', { ph: 'name@apisindia.com' })}
            {F('Mobile', 'mobile', { ph: '9000000000' })}
            {F('HR Buddy', 'hr_buddy', { ph: 'Mr. Gulam- AM Export' })}
          </div>
        </section>

        <section>
          <SectionHead n={5} title="Wording" hint="Optional — only when the fields above cannot say it" />
          <Area label="Replace the generated paragraphs" value={form.custom_body}
            onChange={v => set('custom_body', v)} rows={4}
            ph="Leave blank to use the standard wording."
            hint="This replaces the welcome and background paragraphs. The greeting, the contact block and the sign-off stay." />
        </section>

        <section>
          <SectionHead n={6} title="Who it goes to"
            hint="Everyone is Bcc'd — a welcome note is a famous way to start a reply-all storm" />
          <label className="flex items-center gap-3 mb-4 cursor-pointer">
            <input type="checkbox" checked={send} onChange={e => setSend(e.target.checked)}
              className="w-4 h-4 accent-emerald-600" />
            <span className="text-sm font-bold text-slate-700">
              Circulate it now
              <span className="font-normal text-slate-400"> — otherwise it is only saved</span>
            </span>
          </label>
          {send && <RecipientPicker chosen={chosen} setChosen={setChosen} />}
        </section>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button type="submit" disabled={busy}
            className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-br
                       from-emerald-500 to-teal-600 text-white text-sm font-bold
                       shadow-lg shadow-emerald-500/25 transition-all hover:-translate-y-0.5
                       disabled:opacity-50 disabled:translate-y-0">
            {busy ? <Loader className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            {send ? `Announce to ${chosen.size || 0}` : 'Save the announcement'}
          </button>
          <button type="button" onClick={doPreview} disabled={previewing}
            className="flex items-center gap-2 px-5 py-3 rounded-xl border border-slate-200
                       text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            {previewing ? <Loader className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />}
            Preview
          </button>
        </div>
      </div>

      {/* The poster, beside the form. Nothing is saved to render it. */}
      <aside className="xl:sticky xl:top-4 self-start">
        <p className="text-[11px] font-black text-slate-400 uppercase tracking-wider mb-2">
          Preview
        </p>
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
          {preview ? (
            <iframe title="Welcome Aboard preview" src={preview}
              className="w-full h-[560px] border-0" />
          ) : (
            <div className="h-[560px] flex flex-col items-center justify-center gap-3 px-6 text-center">
              <Eye className="w-8 h-8 text-slate-200" />
              <p className="text-sm text-slate-400 leading-relaxed">
                Fill in the name and press <b className="text-slate-500">Preview</b> to see the
                poster exactly as it will be circulated.
              </p>
            </div>
          )}
        </div>
      </aside>
    </form>
  );
}

/* ────────────────────────────────────────────────────────────────────────── */
/* Everything announced so far.                                               */
/* ────────────────────────────────────────────────────────────────────────── */
function AnnouncementHistory({ reloadKey }: { reloadKey: number }) {
  const [rows, setRows] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams();
      if (q.trim()) p.set('search', q.trim());
      const r = await apiFetch(`${API}/history/?${p}`);
      if (r.ok) setRows((await r.json()).results || []);
    } catch { /* leave the last good list on screen */ }
    setLoading(false);
  }, [q]);

  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); },
    [load, reloadKey]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={q} onChange={e => setQ(e.target.value)}
            placeholder="Search by name, department or designation"
            className={`${INPUT_CLS} pl-9`} />
        </div>
        <button type="button" onClick={load}
          className="p-2.5 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {rows.length === 0 ? (
        <p className="py-16 text-center text-sm text-slate-400">
          {loading ? 'Loading…' : 'Nobody has been announced yet.'}
        </p>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden">
          {rows.map(r => (
            <div key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-800 truncate">{r.name}</p>
                <p className="text-[11px] text-slate-400 truncate">
                  {[r.designation, r.department, r.letter_date].filter(Boolean).join(' · ')}
                </p>
              </div>
              <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider
                ${r.status === 'sent' ? 'bg-emerald-50 text-emerald-700'
                  : r.status === 'failed' ? 'bg-rose-50 text-rose-700'
                    : 'bg-amber-50 text-amber-700'}`}>
                {r.status === 'sent' ? `Sent to ${r.recipient_count}` : r.status}
              </span>
              {r.pdf_url && (
                <button type="button" onClick={() => openFile(`${_API_BASE}${r.pdf_url}`)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px]
                             font-bold text-slate-600 hover:bg-slate-100">
                  <Eye className="w-3.5 h-3.5" />Open
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────────────── */

export function WelcomeAboardPage() {
  const [tab, setTab] = useState<'new' | 'history'>('new');
  const [reloadKey, setReloadKey] = useState(0);

  return (
    <div className="p-5 sm:p-7 max-w-[1400px] mx-auto">
      <div className="flex items-center gap-2 mb-6">
        {([['new', 'New announcement', Users], ['history', 'History', History]] as const)
          .map(([id, label, Icon]) => (
            <button key={id} type="button" onClick={() => setTab(id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-bold transition-all
                ${tab === id ? 'bg-slate-900 text-white shadow-md'
                  : 'text-slate-500 hover:bg-slate-100'}`}>
              <Icon className="w-4 h-4" />{label}
            </button>
          ))}
      </div>

      {tab === 'new'
        ? <AnnouncementForm onDone={() => setReloadKey(k => k + 1)} />
        : <AnnouncementHistory reloadKey={reloadKey} />}
    </div>
  );
}

export default WelcomeAboardPage;
