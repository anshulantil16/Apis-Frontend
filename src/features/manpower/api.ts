/* Plant Manpower — calls to the `manpower` Django app (see its views module). */
import { apiFetch } from '../portal/session';
import { apiBase } from '../../apiBase';
import { downloadFile } from '../../utils/downloadFile';

const API = `${apiBase()}/api/manpower`;

export interface ManpowerUpload {
  id: number; fileName: string; unit: string; rowCount: number;
  uploadedBy: string; uploadedAt: string | null;
  firstDate: string | null; lastDate: string | null;
  canDelete: boolean;
}

export interface Headline {
  people: number; rows: number; days: number; departments: number;
  totalHours: number; extraHours: number; shiftHours: number;
  /* What share of the hours worked was beyond the rostered shift. */
  extraShare: number;
  avgHoursPerDay: number;
  /* Days somebody came in on their weekly off — the cost a monthly hours
     figure hides. */
  /* `weekOffRows` is days somebody CAME IN on their own weekly off — the
     row is marked as an off day and has hours on it. `restDays` is the
     off day itself, taken. The two are never added together. */
  weekOffRows: number; weekOffHours: number; restDays?: number;
  flagged: number;
  from: string | null; to: string | null;
}

export interface DeptRow {
  department: string; people: number; rows: number;
  totalHours: number; extraHours: number; extraShare: number;
  hoursPerPerson: number; weekOffRows: number; flagged: number;
}

export interface DayPoint {
  date: string; people: number; totalHours: number; extraHours: number;
  weekOffRows: number; isSunday: boolean;
}

export interface PersonRow {
  name: string; code: string; department: string; designation: string;
  days: number; totalHours: number; extraHours: number;
  weekOffDays: number; longestDay: number; nights: number; flagged: number;
}

export interface Shifts {
  night: number; day: number;
  /* Rows whose shift text could not be read — reported, never folded into
     one side. */
  unknown: number;
  nightHours: number;
  startHours: { hour: number; rows: number }[];
  longestSpan: number | null;
}

export interface IssueKind {
  key: string; label: string; why: string; rows: number;
}

export interface Dashboard {
  empty: boolean;
  headline: Headline;
  byDepartment: DeptRow[];
  byDate: DayPoint[];
  byPerson: PersonRow[];
  byDesignation: { designation: string; people: number; rows: number; totalHours: number; extraHours: number }[];
  shifts: Shifts;
  issues: IssueKind[];
  uploads: ManpowerUpload[];
  /* What the loaded registers actually contain. The rail offers nothing
     outside this, so no control can be set to something that answers
     nothing. Measured over every visible row, not the filtered ones. */
  /* The shift spellings the parser did not recognise, commonest first.
     Printed on the Shifts screen, because "3,194 rows unreadable" with no
     way to see which spelling did it is a dead end. */
  unreadShifts?: { text: string; rows: number }[];
  filters: {
    departments: string[]; designations: string[]; units: string[];
    /* Optional: a backend older than this field simply leaves the rail
       behaving as it did, rather than the page failing to render. */
    span?: { first: string | null; last: string | null };
    shifts?: { day: boolean; night: boolean; unknown: boolean };
    daytypes?: { working: boolean; off: boolean };
  };
}

export interface RegisterRow {
  id: number; uploadId: number; rowNumber: number;
  date: string; department: string; name: string; code: string;
  designation: string; shiftText: string;
  shiftStart: string | null; shiftEnd: string | null; spanMinutes: number | null;
  /* Decided once at parse time from the shift's start hour and stored on
     the row — a shift that could not be read is neither day nor night. */
  night: boolean;
  shiftHours: number; extraHours: number; totalHours: number;
  remark: string; weekOff: boolean; issues: string[];
}

export interface Filters {
  from?: string; to?: string; department?: string; unit?: string;
  designation?: string;
  /* A name or an employee number — one box, because nobody knows which of
     the two they have in front of them. */
  q?: string;
  /* 'day' | 'night' | 'unknown'. Reads the stored flag on the row, never a
     SQL hour expression. */
  shift?: string;
  /* 'working' | 'off'. */
  daytype?: string;
  upload?: number | ''; flagged?: boolean;
}

/* Upload refusals carry a message, and for bad rows a list of them. */
export class ManpowerUploadError extends Error {
  problems: string[];
  constructor(message: string, problems: string[] = []) {
    super(message);
    this.problems = problems;
  }
}

function query(f: Filters) {
  const q = new URLSearchParams();
  if (f.from) q.set('from', f.from);
  if (f.to) q.set('to', f.to);
  if (f.department) q.set('department', f.department);
  if (f.unit) q.set('unit', f.unit);
  if (f.designation) q.set('designation', f.designation);
  if (f.q) q.set('q', f.q);
  if (f.shift) q.set('shift', f.shift);
  if (f.daytype) q.set('daytype', f.daytype);
  if (f.upload) q.set('upload', String(f.upload));
  if (f.flagged) q.set('flagged', '1');
  const s = q.toString();
  return s ? `?${s}` : '';
}

export function downloadManpowerTemplate() {
  return downloadFile(`${API}/template/`, 'Manpower_Register_Template.xlsx');
}

async function get<T>(path: string, whatFailed: string): Promise<T> {
  const r = await apiFetch(`${API}/${path}`);
  if (!r.ok) {
    const data = await r.json().catch(() => ({}));
    throw new Error(r.status === 401 ? 'Your session has ended. Please sign in again.'
                                     : (data.error || whatFailed));
  }
  return r.json();
}

export const loadDashboard = (f: Filters = {}) =>
  get<Dashboard>(`dashboard/${query(f)}`, 'Could not load the manpower figures.');

export const loadRows = (f: Filters = {}) =>
  get<{ rows: RegisterRow[]; total: number; truncated: boolean; limit: number }>(
    `rows/${query(f)}`, 'Could not load the register.');

export async function uploadRegister(file: File, unit: string) {
  const body = new FormData();
  body.append('file', file);
  if (unit) body.append('unit', unit);
  const r = await apiFetch(`${API}/uploads/`, { method: 'POST', body });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new ManpowerUploadError(data.error || 'Upload failed. Please try again.',
                                           data.problems || []);
  return data as ManpowerUpload & { message: string; flagged: number };
}

export async function deleteUpload(id: number): Promise<string> {
  const r = await apiFetch(`${API}/uploads/${id}/`, { method: 'DELETE' });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Could not remove that upload.');
  return data.message || 'Upload removed.';
}
