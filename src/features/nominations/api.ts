/* Nominations - the server's shapes and the four calls that fetch them.

   The rules (2 to 6 colleagues, 1 to 4 values each, never yourself) are the
   server's and arrive on the form answer. Nothing here hard-codes them: they
   are mirrored on screen so the Save button can say what is missing, and the
   server refuses anything that gets past it. */
import { apiFetch } from '../portal/session';
import { apiBase } from '../../apiBase';

const API = `${apiBase()}/api/nominations`;

export interface Value { key: string; letter: string; name: string; meaning: string }
export interface Person {
  id: number; name: string; employeeCode: string; department: string;
  designation: string; location?: string;
}
export interface Form {
  month: string; monthLabel: string; values: Value[];
  min: number; max: number; maxValues: number;
  nominations: { person: Person; values: string[] }[];
  savedAt: string | null; canSeeResults: boolean; me: Person;
}
export interface Dept { name: string; count: number }
export interface ResultRow {
  person: Person; count: number; values: Record<string, number>;
  by: { name: string; employeeCode: string; department: string; values: string[] }[];
}
export interface ResultData {
  month: string; monthLabel: string; months: { key: string; label: string }[];
  values: Value[];
  counts: { nominators: number; nominees: number; nominations: number };
  valueTotals: Record<string, number>; rows: ResultRow[];
}
export interface PartDept { department: string; people: number; nominated: number; share: number }
export interface PartData {
  month: string; monthLabel: string; months: { key: string; label: string }[];
  counts: { eligible: number; nominated: number; yetToNominate: number; noEmail: number; share: number };
  departments: PartDept[]; yetTo: Person[];
}

/* One place that turns a non-OK answer into a readable sentence. Every panel
   here checks res.ok before rendering - an error body is {error} and feeding
   that to a renderer is how a 403 becomes a screen full of blanks. */
async function body<T>(res: Response, fallback: string): Promise<T> {
  let data: unknown = null;
  try { data = await res.json(); } catch { /* an empty or non-JSON body */ }
  if (!res.ok) {
    const msg = (data as { error?: string } | null)?.error;
    throw new Error(msg || `${fallback} (${res.status}).`);
  }
  return data as T;
}

export const getForm = () =>
  apiFetch(`${API}/me/`).then(r => body<Form>(r, 'Could not load the nominations'));

export const saveForm = (rows: { id: number; values: string[] }[]) =>
  apiFetch(`${API}/me/`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nominations: rows }),
  }).then(r => body<Form>(r, 'Could not save your nominations'));

export const getDepartments = () =>
  apiFetch(`${API}/departments/`).then(r => body<Dept[]>(r, 'Could not load the departments'));

export const findPeople = (q: string, department?: string) => {
  const p = new URLSearchParams();
  if (q) p.set('q', q);
  if (department) p.set('department', department);
  return apiFetch(`${API}/people/?${p}`).then(r => body<Person[]>(r, 'Could not search the directory'));
};

export const getResults = (month: string) =>
  apiFetch(`${API}/results/?month=${month}`).then(r => body<ResultData>(r, 'Could not load the results'));

export const getParticipation = (month: string) =>
  apiFetch(`${API}/participation/?month=${month}`).then(r => body<PartData>(r, 'Could not load who has taken part'));

export async function downloadResults(month: string) {
  const r = await apiFetch(`${API}/results/download/?month=${month}`);
  if (!r.ok) throw new Error(`Could not build the file (${r.status}).`);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await r.blob());
  a.download = `Nominations_${month}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
