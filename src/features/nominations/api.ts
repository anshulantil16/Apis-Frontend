/* UPLIFT Stars - the server's shapes and the calls that fetch them.

   The rules (2 to 8 colleagues, 1 to 4 values each, never yourself) are the
   server's and arrive on the form answer. Nothing here hard-codes them: they
   are mirrored on screen so the Save button can say what is missing, and the
   server refuses anything that gets past it. */
import { apiFetch } from '../portal/session';
import { apiBase } from '../../apiBase';

const API = `${apiBase()}/api/nominations`;

/* ── What to call this round ──────────────────────────────────────────────
   `monthLabel` is the cycle's OWN name and is '' until a super admin sets
   one. It is **never** a calendar month: this is a company-wide exercise
   somebody opens and closes, not something that happens every December, and
   printing "December 2026" across the page said the opposite. See
   `period_label` in the backend, which is the one place it is decided.

   So every sentence carrying it has to read correctly with nothing there,
   which is what these three are for. Do not interpolate `monthLabel`
   directly into prose. */
export const forPeriod = (l?: string) => (l ? ` for ${l}` : '');
export const inPeriod = (l?: string) => (l ? ` in ${l}` : '');
/** For a heading: the round's name, or a neutral word when it has none. */
export const periodOr = (l: string | undefined, fallback: string) => (l || fallback);

export interface Value { key: string; letter: string; name: string; meaning: string; in_uplift: boolean }
export interface Person {
  id: number; name: string; employeeCode: string; department: string;
  designation: string; location?: string;
}
export interface CycleBlock {
  exists: boolean; title: string; opensOn: string | null; closesOn: string | null;
  isOpen: boolean; whyShut: string; announced: boolean;
  announcedAt: string | null; announcedBy: string;
}
/* Where somebody stands in the SECOND step.

   Five facts, not one string, because the two steps are two activities:
   `eligible` is "step 1 is sent, so step 2 is open to you", `answered` is
   "stop asking the yes/no question", `joined` is what they said, and
   `locked` is a submitted promise -- never the bare existence of a row,
   since a decline is an answer somebody may change their mind about. */
export interface ResolutionState {
  eligible: boolean; answered: boolean; joined: boolean;
  text: string; locked: boolean; max: number; answeredAt: string | null;
}
export interface ResolutionForm {
  month: string; monthLabel: string; cycle: CycleBlock; resolution: ResolutionState;
}

/** How the round is going, on the page every employee opens.

    Aggregates ONLY -- no names, no picks, and deliberately no list of who
    has not sent. A department smaller than `minDept` is counted into the
    company totals and ranked nowhere, including the reader's own: a
    three-person team reading "1 of 3" where you are the 1 has told you about
    the other two. The server is the one that applies that floor; nothing
    here may widen it. */
export interface PulseDept {
  department: string; people: number; sent: number; share: number; rank: number;
}
/** One value's share of the round's nominations.

    **These do NOT sum to 100.** Up to `maxValues` are ticked on every card,
    so `share` reads "this share of nominations mentioned it". Draw bars,
    never a pie: the parts are not parts of one whole. */
export interface PulseValue {
  key: string; name: string; letter: string; picks: number; share: number; rank: number;
}
export interface Pulse {
  eligible: number; sent: number; share: number;
  /** Sent today (IST), so the band can show the round moving. */
  today: number;
  top: PulseDept[];
  /** How many departments clear `minDept` at all. */
  departments: number;
  minDept: number;
  /** The reader's own department. `ranked` false means it is under the floor
      and carries a name and nothing else -- never render figures off it. */
  mine: ({ ranked: true } & PulseDept) | { ranked: false; department: string };
  /** All eight ranked by mentions, or EMPTY until `minVoices` people have
      sent. Empty means "not enough yet", never "these values have none" --
      a round with one sender showing a value at 100% is that person's own
      ticks read back out. */
  values: PulseValue[];
  /** The denominator of every `share` above: nomination rows, not people. */
  nominations: number;
  minVoices: number;
}

export interface Form {
  month: string; monthLabel: string; values: Value[];
  min: number; max: number; maxValues: number;
  maxReason: number; maxResolution: number;
  nominations: { person: Person; values: string[]; reason: string }[];
  /** The SECOND step's state, carried here so the page can offer it the
      moment step 1 locks. `locked` below is step one's lock; these are two
      different facts and the normal state right after sending is step 1
      locked with step 2 unanswered. */
  resolution: ResolutionState;
  savedAt: string | null; me: Person;
  /* True once this employee has sent their set. Sending is once a month, so
     the form goes read-only and the server refuses a second PUT. */
  locked: boolean;
  /* Three different answers, all the server's: canSeeResults is the grant,
     resultsPublic is true once the month has been announced to everybody,
     canManage is the superadmin who opens and closes the window. */
  canSeeResults: boolean; resultsPublic: boolean; canManage: boolean;
  cycle: CycleBlock;
  pulse: Pulse;
}

export interface ResultRow {
  person: Person; count: number; values: Record<string, number>;
  /* Absent entirely on the announced public view — see ResultData.withBy. */
  by?: { name: string; employeeCode: string; department: string; values: string[]; reason: string }[];
}
export interface Winner {
  value: Value; top: number; tied: boolean;
  people: { person: Person; count: number }[];
}
/** Sales / Head Office / Plant, grouped by employee code on the server. */
export interface Star {
  group: { key: string; name: string };
  top: number; tied: boolean; nominated: number;
  people: { person: Person; count: number }[];
}
/* Named ...Row, not `Resolution`: these are rows of a published list, and
   the bare name invites a clash with the DOM's own Resolution-ish globals and
   with a component called the same thing -- `Star` already has to be aliased
   at its import site for exactly that reason. */
export interface ResolutionRow {
  name: string; employeeCode: string; department: string; text: string;
}
/* The second step's winner. **Recorded, never computed** -- no figure here
   can rank one colleague's personal promise above another's, so a super
   admin writes down what the town hall decided and the row keeps who wrote
   it. `text` is the winner's own resolution, snapshotted on the server. */
export interface ResolutionAwardRow {
  name: string; employeeCode: string; department: string;
  text: string; note: string; decidedAt: string | null; decidedBy: string;
}
export interface ResolutionStepData {
  counts: { answered: number; took: number; declined: number };
  /* Everybody's promise: grant-only, so empty on the announced public view.
     The awards are NOT -- being named a winner is the announcement. */
  people: ResolutionRow[];
  awards: ResolutionAwardRow[];
  decided: boolean;
}

export interface ResultData {
  month: string; monthLabel: string; months: { key: string; label: string }[];
  values: Value[];
  counts: { nominators: number; nominees: number; nominations: number };
  valueTotals: Record<string, number>;
  winners: Winner[];
  stars: Star[];
  /* Personal promises, so they ride with `by`: empty on the public view.
     Kept for the Excel's sake and read by nothing on screen now -- the
     second step's own block below is what the screens render. */
  resolutions: ResolutionRow[];
  /* The second step, answered beside the first and never mixed into it. */
  resolutionStep: ResolutionStepData;
  /* False on the public, announced view: the counts are the announcement and
     who nominated whom is not, so `by` is absent from every row — dropped on
     the server, not hidden here. */
  withBy: boolean;
  cycle: CycleBlock;
  rows: ResultRow[];
}
export interface CycleRow extends CycleBlock {
  month: string; monthLabel: string; nominations: number;
  /* Step 2's rows. Counted separately so Reset can enable on a round whose
     nominations are already gone -- without these the button read "nothing
     to delete" over two full tables. */
  resolutions: number; awards: number;
}
export interface PartDept { department: string; people: number; nominated: number; share: number }
export interface Pick { person: Person; values: string[]; reason: string }
export interface PartPerson extends Person {
  submitted: boolean; sentAt: string | null; picks: Pick[];
  /* Three states in the second step, not two: `resolutionAnswered` false
     means never asked, true with `resolutionJoined` false means asked and
     declined, and a non-empty `resolution` means they took one. */
  resolution: string; resolutionAnswered: boolean; resolutionJoined: boolean;
}
export interface PartData {
  month: string; monthLabel: string; months: { key: string; label: string }[];
  counts: {
    eligible: number; nominated: number; yetToNominate: number;
    noEmail: number; share: number;
    /* Step 2, counted apart from step 1: `resolutions` is "took one",
       `resolutionAnswered` is "said yes or no". */
    resolutions: number; resolutionAnswered: number; resolutionDeclined: number;
  };
  departments: PartDept[];
  /* Everybody who can take part, submitted or not, each carrying what they
     sent. The screen filters this list rather than re-asking, so a search
     can never disagree with the counts above it. */
  people: PartPerson[];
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

/* Step 1 only. The resolution left this call when it became step 2 -- its
   own endpoint, its own send, its own winner. */
export const saveForm = (rows: { id: number; values: string[]; reason: string }[]) =>
  apiFetch(`${API}/me/`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nominations: rows }),
  }).then(r => body<Form>(r, 'Could not save your nominations'));

/* --- Step 2 -------------------------------------------------------------
   `join: false` records that they were asked and said no, which is what
   stops the page asking forever. `join: true` needs words with it; the
   server refuses a blank one before storing anything, so the question is
   still open when the page comes back. */
export const getResolution = () =>
  apiFetch(`${API}/resolution/`).then(r => body<ResolutionForm>(r, 'Could not load the resolution step'));

export const saveResolution = (join: boolean, text = '') =>
  apiFetch(`${API}/resolution/`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(join ? { join: true, text } : { join: false }),
  }).then(r => body<ResolutionState>(r, 'Could not save your resolution'));

/* The whole directory in one call. The picker filters it in the browser:
   ~690 rows is a small payload and typing then costs nothing, where a
   request per keystroke made choosing a colleague feel like running a
   query. */
export const getEveryone = () =>
  apiFetch(`${API}/people/?all=1`).then(r => body<Person[]>(r, 'Could not load the directory'));

export const getResults = (month: string) =>
  apiFetch(`${API}/results/?month=${month}`).then(r => body<ResultData>(r, 'Could not load the results'));

export const getParticipation = (month: string) =>
  apiFetch(`${API}/participation/?month=${month}`).then(r => body<PartData>(r, 'Could not load who has taken part'));

export async function downloadResults(month: string) {
  const r = await apiFetch(`${API}/results/download/?month=${month}`);
  if (!r.ok) throw new Error(`Could not build the file (${r.status}).`);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await r.blob());
  a.download = `UPLIFT-Stars_${month}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export const getCycles = () =>
  apiFetch(`${API}/cycles/`).then(r =>
    body<{ cycles: CycleRow[]; thisMonth: string; currentRound: string }>(r, 'Could not load the cycles'));

export const saveCycle = (c: { month: string; title: string; opensOn: string | null; closesOn: string | null }) =>
  apiFetch(`${API}/cycles/`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c),
  }).then(r => body<CycleRow>(r, 'Could not save the cycle'));

/* Record (or take back) the second step's winner. Superadmin only, and
   allowed on an announced round -- the town hall is in March, months after
   the counts went out. */
export const awardResolution = (month: string, personId: number, note = '') =>
  apiFetch(`${API}/cycles/award/`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ month, personId, note }),
  }).then(r => body<ResolutionStepData>(r, 'Could not record the award'));

export const removeAward = (month: string, personId: number) =>
  apiFetch(`${API}/cycles/award/`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ month, personId, remove: true }),
  }).then(r => body<ResolutionStepData>(r, 'Could not take back the award'));

export const announceMonth = (month: string, announce: boolean) =>
  apiFetch(`${API}/cycles/announce/`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ month, announce }),
  }).then(r => body<CycleRow>(r, 'Could not change the announcement'));

export const clearPerson = (month: string, personId: number) =>
  apiFetch(`${API}/cycles/clear/`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ month, personId }),
  }).then(r => body<{ cleared: number; person: Person; month: string }>(r, 'Could not clear that submission'));

/* `confirm` must be the literal word RESET — the server checks it too, and
   it is the only thing in front of a deletion that cannot be undone. */
export const resetCycle = (month: string, confirm: string) =>
  apiFetch(`${API}/cycles/reset/`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ month, confirm }),
  }).then(r => body<{ deleted: number; people: number; month: string }>(r, 'Could not reset the month'));
