/* Identity Card - the signed-in person's own employee ID card, front and back.

   Opened from the profile menu (IntranetShell). Reads /api/idcard/me/; the
   server answers only for the caller, never for an employee code.

   The card is DRAWN ON A CANVAS, and that one drawing is both what is shown
   and what is downloaded, so the screen and the file cannot disagree. The
   photo arrives as a data URI and the logo is same-origin, so the canvas is
   never tainted and toBlob always works (the trap shareSheet.ts documents).

   Name, code, department, designation and joining date are HR's data,
   read-only here like My Profile. The person adds the photo, blood group,
   emergency number and (where HRMS has no work number) a mobile.

   The back carries the issuing authority's real signature
   (public/signature.png, supplied by the company) - drawn by drawBack(),
   never imitated in code. */
import { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Camera, Check, Download, IdCard, Loader2, Pencil, Save, Trash2, X } from 'lucide-react';

import { apiFetch } from '../portal/session';
import { apiBase } from '../../apiBase';
import { H, W, drawBack, drawFront, loadImage, loadSignature, qrText, type Card } from './idCardDraw';

const API = `${apiBase()}/api/idcard/me/`;

/* Mirrors idcard.views.complete(): what HR's Identity Cards tool needs. */
const missingOf = (c: Card) => [!c.photo && 'photo', !c.bloodGroup && 'blood group',
  !c.emergencyMobile && 'emergency number', !c.mobile && 'mobile'].filter(Boolean) as string[];


export function MyIdCard({ onClose }: { onClose: () => void }) {
  const [card, setCard] = useState<Card | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [form, setForm] = useState({ bloodGroup: '', emergencyMobile: '', mobile: '' });
  const [sides, setSides] = useState<{ front: string; back: string } | null>(null);
  const canvases = useRef<{ front: HTMLCanvasElement; back: HTMLCanvasElement } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  /* The photo / details panel: open until the card is complete, then hidden
     behind the pencil on the card. null until the first answer decides it. */
  const [editing, setEditing] = useState<boolean | null>(null);

  const take = useCallback((d: Card) => {
    setCard(d);
    setEditing(e => (e === null ? missingOf(d).length > 0 : e));
    setForm({ bloodGroup: d.bloodGroupSource === 'self' ? d.bloodGroup : '', emergencyMobile: d.emergencyMobile,
      mobile: d.mobileSource === 'self' ? d.mobile : '' });
  }, []);

  useEffect(() => {
    let live = true;
    apiFetch(API).then(async r => {
      const d = await r.json();
      if (!live) return;
      if (!r.ok) setErr(d.error || 'Could not load your card.'); else take(d);
    }).catch(() => { if (live) setErr('Could not reach the server.'); });
    return () => { live = false; };
  }, [take]);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Draw both sides whenever the details change.
  useEffect(() => {
    if (!card) return;
    let live = true;
    void (async () => {
      const [photo, logo, qrUrl] = await Promise.all([
        card.photo ? loadImage(card.photo) : Promise.resolve(null),
        loadImage('/logo.png'),
        QRCode.toDataURL(qrText(card), { margin: 1, width: 300, errorCorrectionLevel: 'M' }).catch(() => ''),
      ]);
      const [qr, sig] = await Promise.all([qrUrl ? loadImage(qrUrl) : Promise.resolve(null), loadSignature()]);
      if (!live) return;
      const front = drawFront(card, photo, logo);
      const back = drawBack(card, qr, sig);
      canvases.current = { front, back };
      setSides({ front: front.toDataURL('image/png'), back: back.toDataURL('image/png') });
    })();
    return () => { live = false; };
  }, [card]);

  const send = async (init: RequestInit, url = API, what = 'save') => {
    setBusy(what); setErr('');
    try {
      const r = await apiFetch(url, init);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'That did not save.');
      take(d);
      // Saved and complete: put the panel away; the pencil brings it back.
      if (what === 'save' && missingOf(d).length === 0) setEditing(false);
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
    void send({ method: 'POST', body: fd }, `${API}photo/`, 'photo');
  };

  const download = () => {
    const cv = canvases.current;
    if (!cv || !card) return;
    const gap = 60;
    const out = document.createElement('canvas');
    out.width = W * 2 + gap * 3; out.height = H + gap * 2;
    const ctx = out.getContext('2d')!;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(cv.front, gap, gap);
    ctx.drawImage(cv.back, W + gap * 2, gap);
    out.toBlob(b => {
      if (!b) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = `ID-Card-${card.employeeCode}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
  };

  const dirty = card && (form.bloodGroup !== (card.bloodGroupSource === 'self' ? card.bloodGroup : '')
    || form.emergencyMobile !== card.emergencyMobile
    || form.mobile !== (card.mobileSource === 'self' ? card.mobile : ''));

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose} />
      <div className="ih-pop-in relative w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200">
        <div className="sticky top-0 z-10 flex items-center gap-3 px-5 py-4 bg-gradient-to-r from-amber-100 via-amber-50 to-orange-50 border-b border-amber-100">
          <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shadow-sm"><IdCard className="w-5 h-5" /></span>
          <div>
            <p className="text-[17px] font-black text-slate-900 leading-tight">Identity Card</p>
            <p className="text-[12px] font-semibold text-amber-800/80">Your employee ID card, front and back</p>
          </div>
          <button type="button" onClick={download} disabled={!sides}
            className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-2 text-[13px] font-black text-white shadow-sm disabled:opacity-50">
            <Download className="w-4 h-4" />Download
          </button>
          <button type="button" onClick={onClose} title="Close" className="w-9 h-9 rounded-lg hover:bg-white/70 flex items-center justify-center text-slate-500"><X className="w-5 h-5" /></button>
        </div>

        {!card ? (
          <div className="py-20 text-center text-slate-500">
            {err ? <p className="text-rose-700 font-semibold">{err}</p> : <Loader2 className="w-7 h-7 animate-spin mx-auto text-amber-500" />}
          </div>
        ) : (
          <div className={editing ? 'grid grid-cols-1 lg:grid-cols-[1fr_20rem] gap-5 p-5' : 'p-5'}>
            <div className={`grid grid-cols-2 gap-4 items-start ${editing ? '' : 'max-w-2xl mx-auto'}`}>
              {(['front', 'back'] as const).map(side => (
                <figure key={side} className="relative text-center">
                  {side === 'front' && !editing && (
                    <button type="button" onClick={() => setEditing(true)} title="Edit photo and details"
                      aria-label="Edit photo and details"
                      className="absolute -top-2 -right-2 z-[1] w-8 h-8 rounded-full bg-white shadow-md ring-1 ring-amber-300 text-amber-700 hover:bg-amber-50 flex items-center justify-center">
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {sides
                    ? <img src={sides[side]} alt={`ID card ${side}`} className="w-full rounded-xl shadow-lg ring-1 ring-slate-200" />
                    : <div className="aspect-[54/86] rounded-xl bg-slate-100 animate-pulse" />}
                  <figcaption className="mt-2 text-[11.5px] font-bold uppercase tracking-wide text-slate-400">{side}</figcaption>
                </figure>
              ))}
            </div>

            {editing && <div className="space-y-4">
              <section className="rounded-xl ring-1 ring-slate-200 p-4">
                <p className="text-[13px] font-black text-slate-800">ID card photo</p>
                <p className="mt-0.5 text-[11.5px] text-slate-500">A passport-size photo: face the camera, plain background. It is cropped to fit.</p>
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
                      <button type="button" onClick={() => void send({ method: 'DELETE' }, `${API}photo/`, 'photo')} disabled={!!busy}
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
                <p className="text-[13px] font-black text-slate-800">Details you add</p>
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
                    inputMode="tel" placeholder={card.officeMobile ? `Work number: ${card.officeMobile}` : 'Your mobile number'}
                    className="mt-1 w-full rounded-lg ring-1 ring-slate-200 px-2.5 py-2 text-[13px]" />
                  <span className="mt-1 block text-[10.5px] text-slate-400">Leave blank to use your work number from HR records.</span>
                </label>
                {err && <p className="rounded-lg bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-700">{err}</p>}
                {/* Nothing to save on a complete card: the same button closes the panel. */}
                {!dirty && missingOf(card).length === 0 ? (
                  <button type="button" disabled={!!busy} onClick={() => setEditing(false)}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 px-3 py-2 text-[13px] font-black text-white disabled:opacity-40">
                    <Check className="w-4 h-4" />Done
                  </button>
                ) : (
                  <button type="button" disabled={!dirty || !!busy} onClick={() => void send({ method: 'PATCH', body: JSON.stringify(form) })}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 px-3 py-2 text-[13px] font-black text-white disabled:opacity-40">
                    {busy === 'save' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}Save details
                  </button>
                )}
              </section>

              {/* Mirrors idcard.views.complete(): only a complete card reaches
                  the Identity Cards tool, where HR downloads it for printing. */}
              {missingOf(card).length > 0 && (
                <p className="rounded-lg bg-amber-50 ring-1 ring-amber-200 px-3 py-2 text-[12px] font-semibold text-amber-800">
                  Add your {missingOf(card).join(', ')} to complete the card. Only complete cards go to HR for printing.
                </p>
              )}

              <p className="text-[11px] text-slate-400 leading-relaxed">
                Name, employee code, department, designation and joining date come from HR records.
                If one is wrong, ask People &amp; Culture to correct it in HRMS.
              </p>
            </div>}
          </div>
        )}
      </div>
    </div>
  );
}
