/* Manpower Planning — the shapes the API answers with.
 *
 * Two things in here are load-bearing and easy to undo by accident.
 *
 * **Rights come from the server and are never decided here.** `Me.rights` is
 * the list of what this person may do; the page draws screens from it. The
 * server checks the same right again on every call, so a tab shown by mistake
 * is a 403 and not a leak — but the reverse is not true, and nothing in this
 * file should ever infer a right from a level, a department or a job title.
 *
 * **Fields a person may not see are absent, not blank.** A supervisor without
 * the attendance right gets workforce rows with no `inTime` key at all, which
 * is why the punch fields are optional below. Do not give them defaults:
 * `?? ''` turns "you may not see this" into "they did not swipe".
 *
 * Headcount carries its own health with it (`source`, `partial`, `unmatched`):
 * the actual column is read from the punch feed and a department the feed
 * spells differently is counted nowhere. The page prints that rather than
 * drawing a gap that is really a missing data source. */
import { apiFetch } from '../portal/session';

export type Role = 'rm' | 'hod' | 'plant_head' | 'hr';
export type Decision = 'waiting' | 'approved' | 'rejected' | 'skipped';
export type ReqStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn';
export type Level = 'viewer' | 'supervisor' | 'manager' | 'head' | 'hr' | 'admin';
export type Scope = 'own' | 'listed' | 'plant';

export type Right =
  | 'view_plan' | 'raise_request' | 'view_people' | 'view_attendance'
  | 'view_analytics' | 'manage_budget' | 'manage_ladder' | 'manage_access' | 'export';

export interface Person {
  id: number; code: string; name: string; designation: string; department: string;
}

export interface Me {
  me: Person; isSuperadmin: boolean;
  level: Level; levelLabel: string;
  scope: Scope; scopeLabel: string;
  plantWide: boolean; departments: number[] | null;
  rights: Right[];
  source: 'superadmin' | 'row' | 'default';
  allRights: { value: Right; label: string }[];
  scopeDepartments: string[];
  rungs: { role: Role; roleLabel: string; department: string }[];
  waitingOnMe: number; myOpen: number;
  fy: string; today: string;
}

export interface SubDeptLine {
  id: number; subDept: string; sanctioned: number;
  onRollStaff: number; onRollWorker: number; contractWorker: number;
  contractStaff: number; upcomingStaff: number;
  /* False where the signed Total is not the sum of its own columns — shown,
     never silently corrected. */
  addsUp: boolean; note: string;
}

export interface DeptRow {
  id: number; code: string; name: string; inHrms: boolean;
  sanctioned: number; approvedExtra: number; effective: number; actual: number;
  vacancies: number; pendingRequests: number; joinedAgainstRequests: number;
  fillRate: number | null;
  onRoll: {
    staff: number; worker: number; contractWorker: number;
    contractStaff: number; upcomingStaff: number;
  };
  subDepartments: SubDeptLine[];
}

export interface Overview {
  fy: string; today: string;
  departments: DeptRow[];
  totals: {
    sanctioned: number; approvedExtra: number; actual: number;
    vacancies: number; pendingRequests: number; departments: number;
  };
  headcount: {
    source: 'api' | 'directory'; partial: boolean;
    total: number; matched: number; noDepartment: number;
    unmatched: { department: string; people: number }[];
  };
  myPending: number; scopeIsPlant: boolean;
}

export interface Step {
  order: number; role: Role; roleLabel: string; decision: Decision;
  by: string; note: string; at: string | null;
}

export interface Requisition {
  id: number; number: string;
  department: string; departmentCode: string; departmentId: number; subDept: string;
  kind: string; kindLabel: string; count: number;
  priority: 'normal' | 'urgent'; shift: string; shiftLabel: string;
  filled: number; outstanding: number;
  fromDate: string; toDate: string; days: number;
  justification: string;
  raisedBy: string; raisedById: number | null;
  status: ReqStatus; statusLabel: string;
  stage: Role | ''; stageLabel: string;
  createdAt: string; closedAt: string | null; live: boolean;
  /* Approved, but its period has passed. Not a status and deliberately not
     one — expiry is a fact about today's date, so nothing has to come along
     and change a column. An expired approval with people still unhired is
     the one a department has to ask for again. */
  expired: boolean;
  filledAt: string | null; remindedAt: string | null;
  waitingHours: number | null;
  steps: Step[];
  canAct?: boolean; canWithdraw?: boolean; canFill?: boolean; canRemind?: boolean;
}

export interface RequisitionList {
  requisitions: Requisition[]; myPending: number; canRaise: boolean;
  kinds: { value: string; label: string }[];
  shifts: { value: string; label: string }[];
  priorities: { value: string; label: string }[];
  remindCooldownHours: number;
  ladder: { role: Role; label: string }[];
}

export interface DepartmentRow {
  id: number; code: string; name: string; roName: string;
  inHrms: boolean; active: boolean; sanctioned: number;
  subDepartments: string[]; rm: Person[]; hod: Person[];
}

export interface Departments {
  fy: string; departments: DepartmentRow[];
  plantHead: Person[]; hr: Person[];
  canManageLadder: boolean; canManageBudget: boolean;
}

export interface RoleRow {
  id: number; role: Role; roleLabel: string;
  departmentId: number | null; department: string; user: Person;
}

/* The punch fields are optional on purpose — see the header. */
export interface WorkerRow {
  code: string; name: string;
  department: string; departmentId: number | null; departmentCode: string;
  designation: string; shift: string; category: string;
  inTime?: string; outTime?: string; shiftEnd?: string;
  hours?: number | null; present?: boolean | null;
  late?: boolean; lateAssumed?: boolean;
}

export interface WorkforceBoard {
  date: string; source: 'api' | 'directory'; partial: boolean;
  hasShiftColumn: boolean; canSeeTimes: boolean;
  people: WorkerRow[]; count: number;
  summary: {
    total: number; present: number; absent: number; late: number;
    onFloor: number; completed: number; averageHours: number | null;
    arrivals: { time: string; people: number }[];
    shifts: { shift: string; people: number }[];
  } | null;
  unmatched: { department: string; people: number }[];
}

export interface Analytics {
  fy: string; today: string;
  funnel: { status: ReqStatus; label: string; count: number }[];
  turnaround: { role: Role; label: string; decisions: number; averageHours: number | null }[];
  endToEndHours: number | null;
  byMonth: { month: string; raised: number; people: number; approved: number }[];
  stuck: { number: string; department: string; stage: string; count: number; hours: number | null }[];
  shortest: { code: string; name: string; gap: number; sanctioned: number; actual: number }[];
  over: { code: string; name: string; gap: number; sanctioned: number; actual: number }[];
  peopleAsked: number; peopleApproved: number; peopleJoined: number;
  /* Bands, not an average: one request parked for six weeks beside nine
     decided the same day averages to a sentence about nothing. */
  ageing: { slug: string; label: string; count: number }[];
  expired: { requests: number; people: number };
  urgentPending: number;
  daysToFill: number | null; fillsMeasured: number;
  headcountPartial: boolean;
}

/* Who joined and how long people stay.
 *
 * **`leaversKnown` is always false and the screen must say so.** HRMS is
 * asked for active employees only and the portal holds no date of leaving
 * anywhere, so an attrition figure would be invented from `updated_at` —
 * i.e. from whenever HRMS last corrected somebody's designation. `basis` is
 * `directory`, which is the on-roll population and not the floor: most
 * contract workers have no intranet account. */
export interface Movement {
  basis: 'directory'; asOf: string;
  months: { month: string; joiners: number }[];
  bands: { slug: string; label: string; people: number }[];
  people: number; noJoiningDate: number;
  joinersInWindow: number; monthsCovered: number;
  byDepartment: { id: number; code: string; name: string; joiners: number; people: number }[];
  recent: { name: string; code: string; department: string; departmentId: number | null; date: string }[];
  leaversKnown: boolean;
  scopeIsPlant: boolean;
  unmatched: { department: string; people: number }[];
}

export interface AccessRow {
  id: number; user: Person;
  level: Level; levelLabel: string;
  scope: Scope; scopeLabel: string;
  departments: { id: number; name: string }[];
  overrides: Partial<Record<Right, boolean>>;
  note: string; updatedBy: string; updatedAt: string;
  effectiveRights: Right[]; effectivePlantWide: boolean;
}

export interface AccessList {
  canManage: boolean;
  levels: { value: Level; label: string; rights: Right[] }[];
  scopes: { value: Scope; label: string }[];
  allRights: { value: Right; label: string }[];
  rows: AccessRow[];
  defaults: { level: Level; scope: Scope; rights: Right[] };
  me: Pick<Me, 'level' | 'levelLabel' | 'scope' | 'scopeLabel' | 'plantWide' | 'rights' | 'source'>;
}

/* The named roster: who the signed headcount is actually made of.

   `/overview/` answers how many a department is *allowed*; this answers which
   people those are. Two fields are the honest caveats and both must stay on
   screen: `sheetLoaded` false means the roster is the intranet directory
   alone, which is the on-roll population and misses most of the ~400 contract
   workers in the signed budget; `punchFeedPartial` true means every `present`
   is null and nobody may be called absent on the strength of it. */
export interface RosterPerson {
  code: string;
  name: string;
  designation: string;
  roll: 'on' | 'off';
  source: 'directory' | 'sheet' | 'manual';
  nameConfirmed: boolean;
  inDirectory: boolean;
  inTime: string;
  present: boolean | null;
}

export interface RosterSubDept {
  subDept: string;
  named: number;
  onRoll: number;
  contract: number;
  present: number | null;
  people: RosterPerson[];
}

export interface RosterDept {
  id: number;
  code: string;
  name: string;
  named: number;
  onRoll: number;
  contract: number;
  present: number | null;
  matchedDirectory: number;
  unconfirmedNames: number;
  noCode: number;
  subDepartments: RosterSubDept[];
}

export interface RosterConflict {
  code: string;
  sheetName: string;
  directoryName: string;
  sheetDepartment: string;
  directoryDepartment: string;
}

export interface Roster {
  fy: string;
  asOf: string | null;
  today: string;
  departments: RosterDept[];
  totals: {
    named: number; onRoll: number; contract: number; matchedDirectory: number;
    unconfirmedNames: number; noCode: number; present: number | null;
    departments: number;
  };
  punchFeedPartial: boolean;
  sheetLoaded: boolean;
  /* Administrators only — a data-quality list for whoever fixes HRMS. */
  conflicts?: RosterConflict[];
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

const del = (b: unknown) => ({
  method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b),
});

export const getMe = () => apiFetch(`${base}/me/`).then(body<Me>);

export const getOverview = (refresh = false) =>
  apiFetch(`${base}/overview/${refresh ? '?refresh=1' : ''}`).then(body<Overview>);

export const getWorkforce = (q: string) =>
  apiFetch(`${base}/workforce/${q}`).then(body<WorkforceBoard>);

export const getAnalytics = () => apiFetch(`${base}/analytics/`).then(body<Analytics>);

export const getMovement = () => apiFetch(`${base}/movement/`).then(body<Movement>);

export const getRequisitions = (q: string) =>
  apiFetch(`${base}/requisitions/${q}`).then(body<RequisitionList>);

export const raiseRequisition = (payload: {
  departmentId: number; subDept: string; kind: string; count: number;
  shift: string; priority: string;
  fromDate: string; toDate: string; justification: string;
}) => apiFetch(`${base}/requisitions/`, json(payload)).then(body<Requisition>);

export const actOnRequisition = (id: number, decision: 'approved' | 'rejected', note: string) =>
  apiFetch(`${base}/requisitions/${id}/act/`, json({ decision, note })).then(body<Requisition>);

export const withdrawRequisition = (id: number) =>
  apiFetch(`${base}/requisitions/${id}/withdraw/`, { method: 'POST' }).then(body<Requisition>);

export const fillRequisition = (id: number, filled: number) =>
  apiFetch(`${base}/requisitions/${id}/fill/`, json({ filled })).then(body<Requisition>);

/* Nudge whoever is holding it. The server keeps a cooldown, so the button
   this comes from is hidden rather than retried — `canRemind` on the row is
   the same answer the endpoint would give. */
export const remindRequisition = (id: number) =>
  apiFetch(`${base}/requisitions/${id}/remind/`, { method: 'POST' })
    .then(body<{ ok: boolean; reminded: string[]; requisition: Requisition }>);

export const getRoster = (refresh = false) =>
  apiFetch(`${base}/roster/${refresh ? '?refresh=1' : ''}`).then(body<Roster>);

export const getDepartments = () => apiFetch(`${base}/departments/`).then(body<Departments>);

export const saveBudgetLine = (payload: {
  id: number; reason: string; sanctioned?: number; onRollStaff?: number;
  onRollWorker?: number; contractWorker?: number; contractStaff?: number;
  upcomingStaff?: number; note?: string;
}) => apiFetch(`${base}/budget/`, json(payload))
  .then(body<{ id: number; changed: Record<string, [number, number]>; addsUp: boolean }>);

export const getRoles = () =>
  apiFetch(`${base}/roles/`).then(body<{
    roles: RoleRow[]; canManage: boolean;
    roleChoices: { value: Role; label: string }[]; plantWide: Role[];
  }>);

export const addRole = (role: Role, userId: number, departmentId: number | null) =>
  apiFetch(`${base}/roles/`, json({ role, userId, departmentId })).then(body<{ roles: RoleRow[] }>);

export const removeRole = (id: number) =>
  apiFetch(`${base}/roles/`, del({ id })).then(body<{ roles: RoleRow[] }>);

export const getAccess = () => apiFetch(`${base}/access/`).then(body<AccessList>);

export const saveAccess = (payload: {
  userId: number; level: Level; scope: Scope;
  departmentIds?: number[]; overrides?: Partial<Record<Right, boolean>>; note?: string;
}) => apiFetch(`${base}/access/`, json(payload)).then(body<{ rows: AccessRow[] }>);

export const removeAccess = (id: number) =>
  apiFetch(`${base}/access/`, del({ id })).then(body<{ rows: AccessRow[] }>);

export const searchPeople = (search: string) =>
  apiFetch(`${base}/people/?search=${encodeURIComponent(search)}`).then(body<Person[]>);

/* The export is a file, so it is fetched and saved rather than linked: a bare
   <a href> would carry no session header and come back a 401. */
export async function downloadCsv(what: 'plan' | 'requests' | 'workforce') {
  const r = await apiFetch(`${base}/export/?what=${what}`);
  if (!r.ok) throw new Error('The export could not be prepared.');
  const blob = await r.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `manpower-${what}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
