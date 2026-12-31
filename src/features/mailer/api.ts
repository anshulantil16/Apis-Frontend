/* Company Mailer - the server's shapes and the calls that fetch them.

   Every rule about who gets mailed lives on the server. This file carries
   no list of recipients, no size limit of its own and no idea which
   addresses are company ones: `counts` and `problems` arrive already
   worked out, so the screen and the send can never disagree about who is
   in. The one number mirrored here is `maxAttachmentMb`, and it arrives on
   the payload too. */
import { apiBase } from '../../apiBase';
import { apiFetch } from '../portal/session';

const API = `${apiBase()}/api/broadcast`;

export type Status = 'draft' | 'scheduled' | 'sending' | 'sent' | 'failed';
export type Domain = 'all' | 'official' | 'personal';

export interface Counts {
  toMail: number; official: number; personal: number;
  heldBack: number; noAddress: number; sent: number; failed: number;
}

export interface Campaign {
  key: string;
  title: string;
  status: Status;
  statusLabel: string;
  video: { name: string; sizeMb: number } | null;
  videoUrl: string;
  joiners: { name: string } | null;
  domain: Domain;
  skip: string;
  scheduledFor: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  note: string;
  counts: Counts;
  heldBack: { code: string; name: string }[];
  /** Rows of the joiners sheet that could not be read, by line number. */
  sheetProblems: string[];
  /** What stands between this and a send, in plain sentences. */
  problems: string[];
  maxAttachmentMb: number;
  testTo: string;
  /** The letter as the reader will get it, with the caller's own name in it. */
  preview: string;
}

export interface LogRow {
  name: string; code: string; address: string;
  ok: boolean; error: string; sentAt: string;
}

/** Every call answers with the whole campaign, so one shape refreshes the
    screen whatever was pressed - there is no partial update to get wrong. */
async function send(path: string, init: RequestInit = {}): Promise<Campaign> {
  const r = await apiFetch(`${API}${path}`, init);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error || 'That did not work.');
  return body as Campaign;
}

export const getCampaign = () => send('/');

export const saveCampaign = (patch: Partial<
  Pick<Campaign, 'title' | 'videoUrl' | 'domain' | 'skip'>>) =>
  send('/', { method: 'PATCH', body: JSON.stringify(patch) });

/** `which` is 'video' or 'joiners'. FormData, so apiFetch leaves the
    Content-Type to the browser - setting it by hand drops the boundary. */
export function uploadFile(which: 'video' | 'joiners', file: File) {
  const form = new FormData();
  form.append('file', file);
  return send(`/${which}/file/`, { method: 'POST', body: form });
}

export const removeFile = (which: 'video' | 'joiners') =>
  send(`/${which}/file/`, { method: 'DELETE' });

/** Sends the real letter to the signed-in person and nobody else. The
    address comes from their session on the server; nothing is passed.

    `seconds` is how long that one real mail took. With a video attached it
    is the most useful number on the page - one mail times seven hundred is
    the difference between a ten-minute run and an overnight one, and this
    measures it before anybody is committed to it. */
export async function sendTest(): Promise<{ sentTo: string; seconds: number }> {
  const r = await apiFetch(`${API}/test/`, { method: 'POST', body: '{}' });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error || 'The test mail did not go.');
  return { sentTo: body.sentTo as string, seconds: Number(body.seconds) || 0 };
}

/** One mail's measured time x everybody still to go, in plain words. */
export function runEstimate(seconds: number, people: number): string {
  const mins = Math.round((seconds * people) / 60);
  if (mins < 1) return 'under a minute for all of them';
  if (mins < 90) return `about ${mins} minutes for all ${people}`;
  const hours = Math.round(mins / 6) / 10;
  return `about ${hours} hours for all ${people}`;
}

export const sendNow = () =>
  send('/send/', { method: 'POST', body: JSON.stringify({ confirm: 'SEND' }) });

/** `at` is a local datetime string, or null to unschedule. */
export const schedule = (at: string | null) =>
  send('/schedule/', { method: 'POST', body: JSON.stringify({ at }) });

export async function getLog(failedOnly = false): Promise<LogRow[]> {
  const r = await apiFetch(`${API}/log/${failedOnly ? '?failed=1' : ''}`);
  if (!r.ok) return [];
  return (await r.json()).rows as LogRow[];
}

/* ── Dates ────────────────────────────────────────────────────────────────
   Built field by field, never through `toISOString()`: that converts to UTC
   and in IST returns the day before for anything up to 05:30 - the exact
   window a New Year mail is scheduled in. The same rule the attendance and
   manpower screens keep. */
export function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
       + `T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function readableWhen(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false,
  });
}
