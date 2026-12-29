/* HR makes or corrects somebody's ID card from the Identity Cards tool.

   Pick an employee from the directory (/api/idcard/directory/), then add
   the photo, blood group, emergency number and mobile through
   /api/idcard/people/<id>/ - the same rules the employee's own card uses,
   and the employee sees the result on their own card. The preview is drawn
   by idCardDraw.ts, as everywhere else. */
import { useEffect, useRef, useState } from 'react';
import { Camera, Check, IdCard, Loader2, Save, Search, Trash2, UserPlus, X } from 'lucide-react';

import { apiFetch } from '../portal/session';
import { loadImage, type Card } from '../home/idCardDraw';
import { renderCard } from './idCardPdf';

interface Hit { id: number; name: string; employeeCode: string; department: string; designation: string; card: 'none' | 'started' | 'complete' }

const missingOf = (c: Card) => [!c.photo && 'photo', !c.bloodGroup && 'blood group',
  !c.emergencyMobile && 'emergency number', !c.mobile && 'mobile'].filter(Boolean) as string[];

const CHIP: Record<Hit['card'], [string, string]> = {
  none: ['No card yet', 'bg-slate-100 text-slate-500'],
  started: ['Started', 'bg-amber-100 text-amber-800'],
  complete: ['Complete', 'bg-teal-100 text-teal-800'],
};

export function CardEditor({ api, personId, onClose }: { api: string; personId: number | null; onClose: (changed: boolean) => void }) {
  const [pid, setPid] = useState<number | null>(personId);
  const [changed, setChanged] = useState(false);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') onClose(changed); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, changed]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => onClose(changed)} />
      <div className="ih-pop-in relative w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200">
        <div className="sticky top-0 z-10 flex items-center gap-3 px-5 py-4 bg-gradient-to-r from-amber-100 via-amber-50 to-orange-50 border-b border-amber-100">
          <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shadow-sm"><IdCard className="w-5 h-5" /></span>
          <div>
            <p className="text-[17px] font-black text-slate-900 leading-tight">{pid ? 'Make or correct an ID card' : 'Create an ID card'}</p>
            <p className="text-[12px] font-semibold text-amber-800/80">For an employee on the directory. They see the same card under their own Identity Card.</p>
          </div>
          <button type="button" onClick={() => onClose(changed)} title="Close" className="ml-auto w-9 h-9 rounded-lg hover:bg-white/70 flex items-center justify-center text-slate-500"><X className="w-5 h-5" /></button>
        </div>
        {pid ? <Editor api={api} pid={pid} onChanged={() => setChanged(true)} onDone={() => onClose(true)} onPickAnother={personId ? undefined : () => setPid(null)} />
          : <Picker api={api} onPick={setPid} />}
      </div>
    </div>
  );
}

function Picker({ api, onPick }: { api: string; onPick: (id: number) => void }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Hit[]>([]);
  const [busy, setBusy] = useState(false);
  const asked = useRef(0);

  useEffect(() => {
    const term = q.trim();
    const me = ++asked.current;
    const t = window.setTimeout(() => {
      if (term.length < 2) { setHits([]); setBusy(false); return; }
      setBusy(true);
      void apiFetch(`${api}/directory/?q=${encodeURIComponent(term)}`)
        .then(r => (r.ok ? r.json() : []))
        .then((d: Hit[]) => { if (me === asked.current) setHits(d); })
        .catch(() => { if (me === asked.current) setHits([]); })
        .finally(() => { if (me === asked.current) setBusy(false); });
    }, 250);
    return () => window.clearTimeout(t);
  }, [q, api]);

  return (
    <div className="p-5 space-y-3">
      <p className="text-[13px] font-black text-slate-800">Who is the card for?</p>
      <label className="flex items-center gap-2 rounded-xl ring-1 ring-slate-300 focus-within:ring-amber-400 px-3 py-2.5 bg-white">
        {busy ? <Loader2 className="w-4 h-4 text-amber-500 animate-spin" /> : <Search className="w-4 h-4 text-slate-400" />}
        <input value={q} onChange={e => setQ(e.target.value)} autoFocus placeholder="Name, employee code or department…"
          className="flex-1 text-[13px] outline-none bg-transparent" />
      </label>
      {q.trim().length >= 2 && !busy && (
        hits.length ? (
          <div className="rounded-xl ring-1 ring-slate-200 divide-y divide-slate-100">
            {hits.map(h => (
              <button key={h.id} type="button" onClick={() => onPick(h.id)}
                className="w-full text-left px-4 py-2.5 hover:bg-amber-50 flex items-center gap-3">
                <UserPlus className="w-4 h-4 text-amber-600 flex-shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-black text-slate-800 truncate">{h.name}</span>
                  <span className="block text-[11.5px] text-slate-500 truncate">{[h.employeeCode, h.department, h.designation].filter(Boolean).join(' · ')}</span>
                </span>
                <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-black ${CHIP[h.card][1]}`}>{CHIP[h.card][0]}</span>
              </button>
            ))}
          </div>
        ) : <p className="text-[12.5px] text-slate-500">Nobody on the directory matches. Try another spelling.</p>
      )}
      <p className="text-[11.5px] text-slate-400">Name, code, department, designation and joining date come from HR records (HRMS). Somebody not on the directory needs adding in HRMS first.</p>
    </div>
  );
}

function Editor({ api, pid, onChanged, onDone, onPickAnother }: {
  api: string; pid: number; onChanged: () => void; onDone: () => void; onPickAnother?: () => void;
}) {
  const [card, setCard] = useState<Card | null>(null);
  const [form, setForm] = useState({ bloodGroup: '', emergencyMobile: '', mobile: '' });
  const [sides, setSides] = useState<{ front: string; back: string } | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const url = `${api}/people/${pid}/`;

  const take = (d: Card) => {
    setCard(d);
    setForm({ bloodGroup: d.bloodGroupSource === 'self' ? d.bloodGroup : '', emergencyMobile: d.emergencyMobile,
      mobile: d.mobileSource === 'self' ? d.mobile : '' });
  };

  useEffect(() => {
    let live = true;
    apiFetch(url).then(async r => {
      const d = await r.json();
      if (!live) return;
      if (!r.ok) setErr(d.error || 'Could not load this card.');
      else {
        setCard(d);
        setForm({ bloodGroup: d.bloodGroupSource === 'self' ? d.bloodGroup : '', emergencyMobile: d.emergencyMobile,
          mobile: d.mobileSource === 'self' ? d.mobile : '' });
      }
    }).catch(() => { if (live) setErr('Could not reach the server.'); });
    return () => { live = false; };
  }, [url]);

  useEffect(() => {
    if (!card) return;
    let live = true;
    void (async () => {
      const s = await renderCard(card, await loadImage('/logo.png'));
      if (live) setSides({ front: s.front.toDataURL('image/png'), back: s.back.toDataURL('image/png') });
    })();
    return () => { live = false; };
  }, [card]);

  const send = async (init: RequestInit, to = url, what = 'save') => {
    setBusy(what); setErr('');
    try {
      const r = await apiFetch(to, init);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'That did not save.');
      take(d); onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'That did not save.');
    } finally {
      setBusy('');
    }
  };
  const upload = (f: File | undefined) => {
    if (!f) return;
    const fd = new FormData();
    fd.append('photo', f);
    void send({ method: 'POST', body: fd }, `${url}photo/`, 'photo');
  };

  if (!card) {
    return <div className="py-20 text-center">{err ? <p className="text-rose-700 font-semibold">{err}</p> : <Loader2 className="w-7 h-7 animate-spin mx-auto text-amber-500" />}</div>;
  }
  const dirty = form.bloodGroup !== (card.bloodGroupSource === 'self' ? card.bloodGroup : '')
    || form.emergencyMobile !== card.emergencyMobile
    || form.mobile !== (card.mobileSource === 'self' ? card.mobile : '');
  const missing = missingOf(card);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_20rem] gap-5 p-5">
      <div>
        <div className="mb-3 flex items-center gap-2">
          <p className="text-[14px] font-black text-slate-900">{card.name}</p>
          <span className="text-[12px] font-bold text-amber-700">{card.employeeCode}</span>
          {onPickAnother && <button type="button" onClick={onPickAnother} className="ml-auto text-[12px] font-black text-amber-700 hover:underline">Pick someone else</button>}
        </div>
        <div className="grid grid-cols-2 gap-4 items-start">
          {(['front', 'back'] as const).map(side => (
            <figure key={side} className="text-center">
              {sides ? <img src={sides[side]} alt={`ID card ${side}`} className="w-full rounded-xl shadow-lg ring-1 ring-slate-200" />
                : <div className="aspect-[54/86] rounded-xl bg-slate-100 animate-pulse" />}
              <figcaption className="mt-2 text-[11.5px] font-bold uppercase tracking-wide text-slate-400">{side}</figcaption>
            </figure>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        <section className="rounded-xl ring-1 ring-slate-200 p-4">
          <p className="text-[13px] font-black text-slate-800">ID card photo</p>
          <p className="mt-0.5 text-[11.5px] text-slate-500">Passport-size, face to the camera, plain background. It is cropped to fit.</p>
          <p className="mt-1.5 inline-flex items-center rounded-md bg-amber-50 ring-1 ring-amber-300 px-2 py-0.5 text-[11.5px] font-black text-amber-800">Note: only passport-size photo</p>
          <div className="mt-3 flex items-center gap-3">
            <span className="w-16 h-20 rounded-md bg-slate-100 ring-1 ring-slate-200 overflow-hidden flex-shrink-0">
              {card.photo && <img src={card.photo} alt="" className="w-full h-full object-cover" />}
            </span>
            <div className="flex flex-col gap-2">
              <button type="button" onClick={() => fileRef.current?.click()} disabled={!!busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 px-3 py-1.5 text-[12.5px] font-black text-white disabled:opacity-50">
                {busy === 'photo' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                {card.photo ? 'Change photo' : 'Add photo'}
              </button>
              {card.photo && (
                <button type="button" onClick={() => void send({ method: 'DELETE' }, `${url}photo/`, 'photo')} disabled={!!busy}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-bold text-slate-500 hover:bg-rose-50 hover:text-rose-600">
                  <Trash2 className="w-3.5 h-3.5" />Remove
                </button>
              )}
            </div>
            <input ref={fileRef} type="file" accept="image/*" className="hidden"
              onChange={e => { upload(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
        </section>

        <section className="rounded-xl ring-1 ring-slate-200 p-4 space-y-3">
          <p className="text-[13px] font-black text-slate-800">Details</p>
          <label className="block">
            <span className="text-[11.5px] font-bold text-slate-500">Blood group</span>
            <select value={form.bloodGroup} onChange={e => setForm({ ...form, bloodGroup: e.target.value })}
              className="mt-1 w-full rounded-lg ring-1 ring-slate-200 px-2.5 py-2 text-[13px] bg-white">
              <option value="">{card.bloodGroupSource === 'hrms' ? `From HR records: ${card.bloodGroup}` : 'Choose…'}</option>
              {card.bloodGroups.map(b => <option key={b} value={b}>{b}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="text-[11.5px] font-bold text-slate-500">Emergency number</span>
            <input value={form.emergencyMobile} onChange={e => setForm({ ...form, emergencyMobile: e.target.value })}
              inputMode="tel" placeholder="Someone to call in an emergency"
              className="mt-1 w-full rounded-lg ring-1 ring-slate-200 px-2.5 py-2 text-[13px]" />
          </label>
          <label className="block">
            <span className="text-[11.5px] font-bold text-slate-500">Mobile on the card</span>
            <input value={form.mobile} onChange={e => setForm({ ...form, mobile: e.target.value })}
              inputMode="tel" placeholder={card.officeMobile ? `Work number: ${card.officeMobile}` : 'Their mobile number'}
              className="mt-1 w-full rounded-lg ring-1 ring-slate-200 px-2.5 py-2 text-[13px]" />
            <span className="mt-1 block text-[10.5px] text-slate-400">Leave blank to use the work number from HR records.</span>
          </label>
          {err && <p className="rounded-lg bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-700">{err}</p>}
          <button type="button" disabled={!dirty || !!busy} onClick={() => void send({ method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 px-3 py-2 text-[13px] font-black text-white disabled:opacity-40">
            {busy === 'save' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}Save details
          </button>
        </section>

        {missing.length
          ? <p className="rounded-lg bg-amber-50 ring-1 ring-amber-200 px-3 py-2 text-[12px] font-semibold text-amber-800">
              Still needed: {missing.join(', ')}. Only complete cards are listed and downloaded.
            </p>
          : <button type="button" onClick={onDone} disabled={dirty}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-amber-400 to-orange-500 px-3 py-2.5 text-[13px] font-black text-white shadow-sm disabled:opacity-50">
              <Check className="w-4 h-4" />Card complete, done
            </button>}
      </div>
    </div>
  );
}
