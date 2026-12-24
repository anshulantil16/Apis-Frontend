/* Manpower Planning — the shapes the API answers with.
 *
 * Headcount deliberately carries its own health with it (`source`, `partial`,
 * `unmatched`): the actual column is read from the punch feed and a department
 * the feed spells differently is counted nowhere. The page prints that rather
 * than drawing a gap that is really a missing data source. */
import { apiFetch } from '../portal/session';

export type Role = 'rm' | 'hod' | 'plant_head' | 'hr';
export type Decision = 'waiting' | 'approved' | 'rejected' | 'skipped';
export type ReqStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn';

export interface Person {
  id: number; code: string; name: string; designation: string; department: string;
}

export interface SubDeptLine {
  subDept: string; sanctioned: number;
  onRollStaff: number; onRollWorker: number; contractWorker: number;
  contractStaff: number; upcomingStaff: number;
  /* False where the signed Total is not the sum of its own columns — shown,
     never silently corrected. */
  addsUp: boolean; note: string;
}

export interface DeptRow {
  id: number; code: string; name: string; inHrms: boolean;
  sanctioned: number; approvedExtra: number; effective: number; actual: number;
  vacancies: number; pendingRequests: number;
  subDepartments: SubDeptLine[];
}

export interface Overview {
  fy: string; today: string;
  departments: DeptRow[];
  totals: { sanctioned: number; approvedExtra: number; actual: number; vacancies: number };
  headcount: {
    source: 'api' | 'directory'; partial: boolean;
    total: number; matched: number; noDepartment: number;
    unmatched: { department: string; people: number }[];
  };
  myPending: number;
}

export interface Step {
  order: number; role: Role; roleLabel: string; decision: Decision;
  by: string; note: string; at: string | null;
}

export interface Requisition {
  id: number; number: string;
  department: string; departmentCode: string; departmentId: number; subDept: string;
  kind: string; kindLabel: string; count: number;
  fromDate: string; toDate: string; days: number;
  justification: string;
  raisedBy: string; raisedById: number | null;
  status: ReqStatus; statusLabel: string;
  stage: Role | ''; stageLabel: string;
  createdAt: string; closedAt: string | null; live: boolean;
  steps: Step[];
  canAct?: boolean; canWithdraw?: boolean;
}

export interface RequisitionList {
  requisitions: Requisition[]; myPending: number;
  kinds: { value: string; label: string }[];
  ladder: { role: Role; label: string }[];
}

export interface DepartmentRow {
  id: number; code: string; name: string; roName: string;
  inHrms: boolean; active: boolean; sanctioned: number;
  subDepartments: string[]; rm: Person[]; hod: Person[];
}

export interface Departments {
  fy: string; departments: DepartmentRow[];
  plantHead: Person[]; hr: Person[]; canManage: boolean;
}

export interface RoleRow {
  id: number; role: Role; roleLabel: string;
  departmentId: number | null; department: string; user: Person;
}

const base = '/api/manpowerplan';

async function body<T>(r: Response): Promise<T> {
  const text = await r.text();
  const data = text ? JSON.parse(text) : {};
  if (!r.ok) throw new Error(data.error || 'Something went wrong. Try again.');
  return data as T;
}

const json = (b: unknown) => ({
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b),
});

export const getOverview = (refresh = false) =>
  apiFetch(`${base}/overview/${refresh ? '?refresh=1' : ''}`).then(body<Overview>);

export const getRequisitions = (q: string) =>
  apiFetch(`${base}/requisitions/${q}`).then(body<RequisitionList>);

export const raiseRequisition = (payload: {
  departmentId: number; subDept: string; kind: string; count: number;
  fromDate: string; toDate: string; justification: string;
}) => apiFetch(`${base}/requisitions/`, json(payload)).then(body<Requisition>);

export const actOnRequisition = (id: number, decision: 'approved' | 'rejected', note: string) =>
  apiFetch(`${base}/requisitions/${id}/act/`, json({ decision, note })).then(body<Requisition>);

export const withdrawRequisition = (id: number) =>
  apiFetch(`${base}/requisitions/${id}/withdraw/`, { method: 'POST' }).then(body<Requisition>);

export const getDepartments = () => apiFetch(`${base}/departments/`).then(body<Departments>);

export const getRoles = () =>
  apiFetch(`${base}/roles/`).then(body<{ roles: RoleRow[]; canManage: boolean;
    roleChoices: { value: Role; label: string }[]; plantWide: Role[] }>);

export const addRole = (role: Role, userId: number, departmentId: number | null) =>
  apiFetch(`${base}/roles/`, json({ role, userId, departmentId })).then(body<{ roles: RoleRow[] }>);

export const removeRole = (id: number) =>
  apiFetch(`${base}/roles/`, {
    method: 'DELETE', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id }),
  }).then(body<{ roles: RoleRow[] }>);

export const searchPeople = (search: string) =>
  apiFetch(`${base}/people/?search=${encodeURIComponent(search)}`).then(body<Person[]>);
