/* NPD Master Tracker — stages, types and the calls to /api/npd (see the
   backend's npd/views.py). The products themselves live on the server now;
   the NPD team's Excel tracker (status as of 19-11-26) was loaded into it
   by migration npd/0002.

   The eleven stages of the NPD Product Development Process Roadmap.
   `short` labels the tracker circles; `label` is the stage's full name.
   Must match PHASES in npd/models.py — same order, same count. Each
   stage's activities (its Add form's dropdown) come from the server. */
import { apiFetch } from '../portal/session';
import { apiBase } from '../../apiBase';

export const PHASES = [
  { short: 'Brief',       label: 'Product Brief for Marketing' },
  { short: 'Mfg Mode',    label: 'Manufacturing Mode Division' },
  { short: 'Feasibility', label: 'Feasibility Choice' },
  { short: 'Recipe',      label: 'Recipe Finalization' },
  { short: 'CLT',         label: 'CLT (Central Location Test)' },
  { short: 'Lab Test',    label: 'Lab Test' },
  { short: 'Packaging',   label: 'Packaging Development' },
  { short: 'Artwork',     label: 'Artwork Development & Finalization' },
  { short: 'Costing',     label: 'Costing Finalization' },
  { short: 'Launch',      label: 'Launch Readiness' },
  { short: 'Production',  label: 'Final Production' },
] as const;

export interface NpdPerson { id: number; name: string; designation: string; department: string; hasAccess?: boolean }

export interface NpdUpdate {
  id: number;
  /** Which form wrote it: the Update form, a stage popup's Add (details +
   *  status), or View details' Add (brief details, no stage). */
  /** progress = the Update form: shown in View details only, not in the stage popups. */
  kind: 'update' | 'stage' | 'brief' | 'progress';
  /** The Status picked on a stage popup's Add form; '' otherwise. */
  status: string;
  /** Primary / Secondary / Tertiary -- Packaging Development only; '' otherwise. */
  packLevel?: string;
  /** accept / reject -- the three proofs at Artwork Development only; '' otherwise. */
  decision?: '' | 'accept' | 'reject';
  /** The stage it was written at; null for history imported from the Excel tracker. */
  phase: number | null;
  note: string;
  completedStage: boolean;
  by: string;
  onDate: string;        // ISO
}

export interface NpdProject {
  id: number; sr: number;
  startDate: string;     // ISO
  product: string; pmCategory: string; sku: string; details: string;
  /** Existing product being changed, or a new one; '' for products added before it was asked. */
  productType: '' | 'existing' | 'new';
  /** From the server's brands / categories lists, and free-text version; '' on older products. */
  brand?: string; category?: string; version?: string;
  /** The first stage not yet complete (index into PHASES). */
  phase: number;
  /** Every stage complete. */
  done: boolean;
  /** Which stages are complete — in any order, e.g. [0, 1, 4]. */
  completedStages: number[];
  owner: NpdPerson | null;
  /** The server's answer: designated employee or super admin. */
  canUpdate: boolean;
  /** Stages this person may write at (all of them for whole-product rights); [] = view only. */
  editStages?: number[];
  /** View / edit rights given on this product -- sent to the NPD HOD and super admins only. */
  access?: NpdAccessRow[];
  /** A finished product taken off the tracker; it is shown in the Done tab. */
  removed?: boolean; removedOn?: string | null; removedBy?: string;
  /** Stopped mid-way by the NPD HOD: 'hold' (paused) or 'dropped'. '' = running. */
  halt?: '' | 'hold' | 'dropped'; haltedOn?: string | null; haltedBy?: string; haltReason?: string;
  updates: NpdUpdate[];
  /** Where each accept/reject proof stands, worked out by the server. */
  proofs?: NpdProof[];
  /** Stages that take attachments (Recipe, CLT, Lab Test, Packaging, Artwork, Costing). */
  attachStages?: number[];
  attachments?: NpdAttachment[];
}

/** A file attached at one stage (jpg, png, pdf, pptx). */
export interface NpdAttachment {
  id: number; phase: number; updateId: number | null; name: string; size: number; by: string; onDate: string; canDelete: boolean;
}

export const ATTACH_ACCEPT = '.jpg,.jpeg,.png,.pdf,.pptx';

export const uploadNpdAttachment = (id: number, stage: number, file: File, updateId?: number) => {
  const fd = new FormData();
  fd.append('file', file);
  if (updateId) fd.append('updateId', String(updateId));
  return call<NpdProject>(`/products/${id}/stages/${stage}/files/`, { method: 'POST', body: fd });
};

export const deleteNpdAttachment = (id: number, fileId: number) =>
  call<NpdProject>(`/products/${id}/files/${fileId}/`, { method: 'DELETE' });

/** An attachment's bytes, fetched with the session token. */
export async function fetchNpdAttachment(id: number, a: NpdAttachment): Promise<Blob> {
  const r = await apiFetch(`${NPD_API}/products/${id}/files/${a.id}/`);
  if (!r.ok) {
    const d = await r.json().catch(() => ({}));
    throw new Error(d.error || 'Could not open the file.');
  }
  return r.blob();
}

/** Fetch an attachment and save it under its own name. */
export async function downloadNpdAttachment(id: number, a: NpdAttachment) {
  const url = URL.createObjectURL(await fetchNpdAttachment(id, a));
  const link = document.createElement('a');
  link.href = url; link.download = a.name;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** One accept/reject proof at Artwork Development. A rejection starts a day
 *  count that runs until it is accepted; `days` is that count (to today while
 *  still rejected). */
export interface NpdProof {
  status: string;
  state: 'pending' | 'rejected' | 'accepted';
  rejectedOn: string | null; acceptedOn: string | null;
  days: number; rejections: number;
}

const NPD_API = `${apiBase()}/api/npd`;

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await apiFetch(`${NPD_API}${path}`, init);
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    throw new Error(d.error || (r.status === 401 ? 'Your session has ended. Please sign in again.'
                                                 : 'Something went wrong. Please try again.'));
  }
  return d as T;
}

/** stageStatuses: the Status dropdown for each stage, same order as PHASES.
 *  Owned by the server (npd/models.py STAGE_STATUSES), which accepts only these. */
export const listNpd = () =>
  call<{ canManage: boolean; products: NpdProject[]; stageStatuses: string[][];
    /** The one stage (Packaging Development) whose Add form first asks the packaging level. */
    packLevelStage?: number; packLevels?: string[];
    /** The stage (Artwork Development) whose proofs are accepted or rejected, and which. */
    proofStage?: number; proofStatuses?: string[];
    /** The Add-product form's Brand and Category dropdowns (npd/models.py BRANDS, CATEGORIES). */
    brands?: string[]; categories?: string[];
    /** Whether the caller may name NPD HODs (super admin), and who they are. */
    canSetManagers?: boolean; canReset?: boolean; managers?: NpdPerson[] }>('/products/');

export const addNpdStageNote = (id: number, stage: number, body: { note: string; status?: string; complete: boolean; packLevel?: string; decision?: string; progress?: boolean }) =>
  call<NpdProject>(`/products/${id}/stages/${stage}/`, { method: 'POST', body: JSON.stringify(body) });

export const addNpdBrief = (id: number, note: string) =>
  call<NpdProject>(`/products/${id}/briefs/`, { method: 'POST', body: JSON.stringify({ note }) });

export const postNpdUpdate = (id: number, body: { note: string; complete: boolean; phase: number }) =>
  call<NpdProject>(`/products/${id}/updates/`, { method: 'POST', body: JSON.stringify(body) });

/** Super admin: move a DONE product to the Done tab (true), or back (false). */
export const setNpdRemoved = (id: number, removed: boolean) =>
  call<NpdProject>(`/products/${id}/remove/`, { method: 'POST', body: JSON.stringify({ removed }) });

/** NPD HOD: put a product on hold, drop it, or resume it (''). */
export const setNpdHalt = (id: number, halt: '' | 'hold' | 'dropped', reason = '') =>
  call<NpdProject>(`/products/${id}/halt/`, { method: 'POST', body: JSON.stringify({ halt, reason }) });

export type NpdAccessRow = NpdPerson & { level: 'view' | 'edit'; stages: number[] };

/** NPD HOD: give or change one person's rights on a product. stages only with edit; [] = whole product. */
export const setNpdAccess = (id: number, who: { userId?: number | null; employeeCode?: string }, level: 'view' | 'edit', stages: number[]) =>
  call<NpdProject>(`/products/${id}/access/`, { method: 'POST', body: JSON.stringify({ ...who, level, stages }) });

/** One employee from the punch-in API, for the Rights picker. `id` is their
 *  intranet account (null = none, so they cannot be given rights). */
export interface NpdEmployee {
  code: string; name: string; designation: string;
  id: number | null; canSignIn: boolean; hasAccess: boolean;
}
export const searchNpdEmployees = (q: string) =>
  call<{ source: 'api' | 'directory'; employees: NpdEmployee[] }>(`/employees/?search=${encodeURIComponent(q)}`);

export const removeNpdAccess = (id: number, userId: number) =>
  call<NpdProject>(`/products/${id}/access/?userId=${userId}`, { method: 'DELETE' });

/** NPD HOD only: remove every product, update and right. Cannot be undone. */
export const resetNpd = () =>
  call<{ removed: { products: number; updates: number } }>('/reset/', { method: 'POST', body: JSON.stringify({ confirm: 'RESET' }) });

export const setNpdOwner = (id: number, ownerId: number | null) =>
  call<NpdProject>(`/products/${id}/`, { method: 'PATCH', body: JSON.stringify({ ownerId }) });

export const addNpdProduct = (body: { product: string; pmCategory: string; sku: string; details: string; productType: 'existing' | 'new'; startDate: string; ownerId: number | null;
  brand: string; category: string; version: string }) =>
  call<NpdProject>('/products/', { method: 'POST', body: JSON.stringify(body) });

export const searchNpdPeople = (q: string) =>
  call<NpdPerson[]>(`/people/?search=${encodeURIComponent(q)}`);

/** The NPD HODs (super admin only). Both answer the whole list as it now stands. */
export const addNpdManager = (userId: number) =>
  call<NpdPerson[]>('/managers/', { method: 'POST', body: JSON.stringify({ userId }) });
export const removeNpdManager = (userId: number) =>
  call<NpdPerson[]>(`/managers/?userId=${userId}`, { method: 'DELETE' });

/** ISO → dd-mm-yy, the way the NPD sheet writes dates. */
export function fmtDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}-${m}-${y.slice(2)}`;
}

/** Days from the start date to today — the sheet's "No of days" column. */
export function daysSince(iso: string, today = new Date()): number {
  const [y, m, d] = iso.split('-').map(Number);
  const start = new Date(y, m - 1, d);
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((t.getTime() - start.getTime()) / 86_400_000);
}

/** When a stage started and ended, read off its updates.
 *   start -- Stage 1: the product's start date (from the Add-product form);
 *            other stages: the first update written at that stage;
 *   end   -- the latest update that completed it; null while open, or for a
 *            stage marked complete with no dated entry (history imported
 *            from the Excel tracker did not record stages);
 *   days  -- start to end, or start to today while still open. */
export function stageDates(p: NpdProject, stage: number): {
  start: string | null; end: string | null; days: number | null; complete: boolean;
} {
  const here = p.updates.filter(u => u.phase === stage && u.kind !== 'brief').map(u => u.onDate).sort();
  // Stage 1 starts on the start date picked in the Add-product form.
  const start = stage === 0 ? p.startDate : here[0] ?? null;
  const complete = p.completedStages.includes(stage);
  const end = complete
    ? p.updates.filter(u => u.phase === stage && u.completedStage).map(u => u.onDate).sort().pop() ?? null
    : null;
  const span = (a: string, b: string) => {
    const t = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
    return Math.round((t(b) - t(a)) / 86_400_000);
  };
  const days = start && end ? span(start, end) : start && !complete ? daysSince(start) : null;
  return { start, end, days, complete };
}

/** The newest update, or null. */
export function latestUpdate(p: NpdProject): NpdUpdate | null {
  return p.updates.length ? p.updates[p.updates.length - 1] : null;
}
