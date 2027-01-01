/* Company Mailer - one personally addressed mail to every employee.
 *
 * The screen is deliberately one column in the order the job is done:
 * the letter, the video, the people, then the send. A tabbed layout was
 * the obvious alternative and is wrong here - this is a thing somebody
 * does once, under time pressure, and every step has to be visible at
 * the moment they decide to press the button.
 *
 * Three rules it keeps:
 *
 * - **Nothing on this page works out who gets the mail.** Every count and
 *   every warning arrives from the server, which is also what the send
 *   reads, so the number above the button is the number that will go.
 * - **The two irreversible actions are guarded differently.** Send asks
 *   for the word typed out; Schedule just takes a time, because it can be
 *   unscheduled right up to the moment.
 * - **The test send is the loudest control on the page.** Sending is once
 *   per person and cannot be undone, so reading the real letter in your
 *   own inbox first is the only safety there is.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle, ArrowLeft, Calendar, CheckCircle2, Clock, FileSpreadsheet,
  Loader2, Mail, Paperclip, Send, Trash2, Users, Video, X,
} from 'lucide-react';

import * as api from './api';
import type { Campaign, Domain, LogRow } from './api';

/* How often the screen re-reads a run in progress. A send is hundreds of
   mails over minutes or hours; five seconds is often enough to watch and
   rare enough not to hammer the box doing the sending. */
const POLL_MS = 5000;

const DOMAINS: { key: Domain; label: string; hint: string }[] = [
  { key: 'all', label: 'Everyone', hint: 'Company and personal addresses' },
  { key: 'official', label: 'Company only', hint: 'Just @apisindia.com' },
  { key: 'personal', label: 'Personal only', hint: 'Everyone else' },
];

export function CompanyMailerPage({ onBack }: { onBack?: () => void }) {
  const [c, setC] = useState<Campaign | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [said, setSaid] = useState('');
  const [busy, setBusy] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');
  const [when, setWhen] = useState('');
  const [log, setLog] = useState<LogRow[] | null>(null);

  const load = useCallback(async () => {
    try {
      const next = await api.getCampaign();
      setC(next);
      setWhen(w => w || api.toLocalInput(next.scheduledFor));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read the mailer.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  /* While it is going out, keep reading. The run is on a thread on the
     server, so the page is the only thing that knows to ask again. */
  const sending = c?.status === 'sending';
  useEffect(() => {
    if (!sending) return;
    const t = setInterval(() => { void load(); }, POLL_MS);
    return () => clearInterval(t);
  }, [sending, load]);

  const run = async (what: string, fn: () => Promise<Campaign>) => {
    setBusy(what); setError(''); setSaid('');
    try { setC(await fn()); } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work.');
    } finally { setBusy(''); }
  };

  if (loading) return <Loading />;
  if (!c) return <Problem text={error || 'The mailer is not available.'} onBack={onBack} />;

  const counts = c.counts;
  const blocking = c.problems.filter(p => !p.includes('no video'));
  const canSend = !sending && counts.toMail > 0 && blocking.length === 0;

  return (
    <div className="min-h-full bg-slate-50">
      <div className="mx-auto max-w-5xl px-4 py-6 space-y-5">

        {/* ── Heading. Every full-page screen needs a way out. ───────── */}
        <header className="flex items-start gap-3">
          {onBack && (
            <button onClick={onBack}
              className="mt-1 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px]
                         font-semibold text-slate-600 hover:bg-slate-200/70 hover:text-slate-900">
              <ArrowLeft className="h-4 w-4" />Back
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="text-[22px] font-bold leading-tight text-slate-900">Company Mailer</h1>
            <p className="mt-0.5 text-[13px] text-slate-600">
              One mail to every employee, each addressed to them by name.
            </p>
          </div>
          <StatusChip status={c.status} label={c.statusLabel} />
        </header>

        {error && <Banner tone="bad" icon={<AlertTriangle className="h-4 w-4" />} text={error} />}
        {said && <Banner tone="good" icon={<CheckCircle2 className="h-4 w-4" />} text={said} />}
        {c.note && <Banner tone="warn" icon={<AlertTriangle className="h-4 w-4" />} text={c.note} />}

        {/* ── While it is going out ──────────────────────────────────── */}
        {sending && (
          <Card>
            <div className="flex items-center gap-3">
              <Loader2 className="h-5 w-5 animate-spin text-teal-700" />
              <div className="flex-1">
                <p className="text-[14px] font-bold text-slate-900">Going out now</p>
                <p className="text-[12.5px] text-slate-600">
                  {counts.sent} sent{counts.failed > 0 && `, ${counts.failed} failed`}
                  {counts.toMail > 0 && ` · ${counts.toMail} still to go`}.
                  You can close this page; it carries on without you.
                </p>
              </div>
            </div>
            <Bar done={counts.sent} left={counts.toMail} />
          </Card>
        )}

        {/* ── 1. The video ───────────────────────────────────────────── */}
        <Section n="1" title="The video" icon={<Video className="h-4 w-4" />}>
          <p className="text-[12.5px] text-slate-600">
            Attached to every mail. It has to be under {c.maxAttachmentMb} MB — Gmail
            refuses a message over 25 MB and encoding adds about a third. A bigger
            file goes as a link instead.
          </p>
          <FileRow
            file={c.video ? `${c.video.name} · ${c.video.sizeMb} MB` : ''}
            accept="video/mp4,video/quicktime,.mp4,.mov,.m4v,.webm"
            label="Choose a video"
            busy={busy === 'video'}
            disabled={sending}
            onPick={f => run('video', () => api.uploadFile('video', f))}
            onRemove={() => run('video', () => api.removeFile('video'))}
          />
          <label className="block">
            <span className="text-[12px] font-bold text-slate-700">Or a link to it</span>
            <input
              defaultValue={c.videoUrl} disabled={sending}
              placeholder="https://drive.google.com/..."
              onBlur={e => e.target.value !== c.videoUrl
                && run('url', () => api.saveCampaign({ videoUrl: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-[13px]
                         focus:border-teal-600 focus:outline-none disabled:bg-slate-100" />
            <span className="mt-1 block text-[11.5px] text-slate-500">
              Set both and the mail carries the file and the link. A link alone keeps
              the mail small, which is the difference between minutes and hours.
            </span>
          </label>
        </Section>

        {/* ── 2. Who it goes to ──────────────────────────────────────── */}
        <Section n="2" title="Who it goes to" icon={<Users className="h-4 w-4" />}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Tile n={counts.toMail} label="will be mailed" tone="teal" />
            <Tile n={counts.official} label="company address" />
            <Tile n={counts.personal} label="personal address" />
            <Tile n={counts.sent} label="already sent" />
          </div>

          <div className="flex flex-wrap gap-2">
            {DOMAINS.map(d => (
              <button key={d.key} disabled={sending}
                onClick={() => run('domain', () => api.saveCampaign({ domain: d.key }))}
                title={d.hint}
                className={`rounded-lg px-3 py-1.5 text-[12.5px] font-bold transition
                  ${c.domain === d.key
                    ? 'bg-teal-700 text-white'
                    : 'bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-100'}`}>
                {d.label}
              </button>
            ))}
          </div>

          {counts.noAddress > 0 && (
            <Banner tone="warn" icon={<AlertTriangle className="h-4 w-4" />}
              text={`${counts.noAddress} employees have no address in HRMS and cannot be
                     mailed at all. That needs an address adding in HRMS — nothing here
                     can reach them.`} />
          )}

          <div className="space-y-2 border-t border-slate-200 pt-3">
            <p className="text-[12px] font-bold text-slate-700">
              New joiners HRMS has not got yet
            </p>
            <p className="text-[12.5px] text-slate-600">
              A spreadsheet with <strong>Code</strong>, <strong>Name</strong> and
              <strong> Personal E Mail</strong> columns. They are mailed alongside
              the directory and are not added to it.
            </p>
            <FileRow
              file={c.joiners?.name || ''}
              accept=".xlsx,.xlsm,.csv"
              label="Choose a spreadsheet"
              busy={busy === 'joiners'}
              disabled={sending}
              icon={<FileSpreadsheet className="h-4 w-4" />}
              onPick={f => run('joiners', () => api.uploadFile('joiners', f))}
              onRemove={() => run('joiners', () => api.removeFile('joiners'))}
            />
            {c.sheetProblems.length > 0 && (
              <Banner tone="warn" icon={<AlertTriangle className="h-4 w-4" />}
                text={`Rows that could not be read, and whose people will NOT be mailed: ${
                  c.sheetProblems.join('; ')}`} />
            )}
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-3">
            <p className="text-[12px] font-bold text-slate-700">Leave these out</p>
            <p className="text-[12.5px] text-slate-600">
              Employee codes or addresses, one per line — the people you are writing
              to yourself. They are held back and not recorded as sent.
            </p>
            <textarea
              defaultValue={c.skip} rows={3} disabled={sending}
              placeholder={'A001\nsomeone@apisindia.com'}
              onBlur={e => e.target.value !== c.skip
                && run('skip', () => api.saveCampaign({ skip: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-[12.5px]
                         focus:border-teal-600 focus:outline-none disabled:bg-slate-100" />
            {c.heldBack.length > 0 && (
              <p className="text-[12px] text-slate-600">
                Holding back {counts.heldBack}:{' '}
                {c.heldBack.map(p => `${p.code} ${p.name}`).join(', ')}
              </p>
            )}
          </div>
        </Section>

        {/* ── 3. Read it first ───────────────────────────────────────── */}
        <Section n="3" title="Read it first" icon={<Mail className="h-4 w-4" />}>
          <p className="text-[12.5px] text-slate-600">
            Sending is once per person and cannot be taken back. Send yourself the
            real letter, attachment and all — it is not recorded, so do it as often
            as you like.
          </p>
          <button
            disabled={!!busy || sending}
            onClick={async () => {
              setBusy('test'); setError(''); setSaid('');
              try {
                const t = await api.sendTest();
                setSaid(`Sent to ${t.sentTo} in ${t.seconds}s — check your inbox.`
                  + (counts.toMail
                      ? ` At that rate, ${api.runEstimate(t.seconds, counts.toMail)}.`
                      : ''));
              }
              catch (e) { setError(e instanceof Error ? e.message : 'It did not send.'); }
              finally { setBusy(''); }
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5
                       text-[13px] font-bold text-white hover:bg-slate-800 disabled:opacity-50">
            {busy === 'test' ? <Loader2 className="h-4 w-4 animate-spin" />
                             : <Mail className="h-4 w-4" />}
            Send a test to {c.testTo || 'me'}
          </button>
          <details className="rounded-lg border border-slate-200 bg-white">
            <summary className="cursor-pointer px-3 py-2 text-[12.5px] font-bold text-slate-700">
              Preview the letter
            </summary>
            <iframe title="The letter" srcDoc={c.preview} sandbox=""
              className="h-[460px] w-full rounded-b-lg border-0 bg-white" />
          </details>
        </Section>

        {/* ── 4. Send it ─────────────────────────────────────────────── */}
        <Section n="4" title="Send it" icon={<Send className="h-4 w-4" />}>
          {c.problems.length > 0 && (
            <ul className="space-y-1">
              {c.problems.map(p => (
                <li key={p} className="flex gap-2 text-[12.5px] text-amber-800">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{p}
                </li>
              ))}
            </ul>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            {/* Now */}
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[13px] font-bold text-slate-900">Send now</p>
              <p className="mt-0.5 text-[12px] text-slate-600">
                Starts immediately and mails {counts.toMail} people.
              </p>
              {!confirming ? (
                <button disabled={!canSend} onClick={() => setConfirming(true)}
                  className="mt-2.5 w-full rounded-lg bg-teal-700 px-4 py-2.5 text-[13px]
                             font-bold text-white hover:bg-teal-800 disabled:opacity-40">
                  Send to {counts.toMail} people
                </button>
              ) : (
                <div className="mt-2.5 space-y-2 rounded-lg bg-rose-50 p-2.5 ring-1 ring-rose-200">
                  <p className="text-[12.5px] font-semibold text-rose-900">
                    This cannot be undone. Type <strong>SEND</strong> to confirm.
                  </p>
                  <input value={typed} onChange={e => setTyped(e.target.value)}
                    autoFocus placeholder="SEND"
                    className="w-full rounded-lg border border-rose-300 px-3 py-2 text-[13px]
                               font-bold tracking-wide focus:outline-none" />
                  <div className="flex gap-2">
                    <button disabled={typed !== 'SEND' || !!busy}
                      onClick={() => { setTyped(''); setConfirming(false);
                                       void run('send', api.sendNow); }}
                      className="flex-1 rounded-lg bg-rose-700 px-3 py-2 text-[13px] font-bold
                                 text-white hover:bg-rose-800 disabled:opacity-40">
                      Send it
                    </button>
                    <button onClick={() => { setTyped(''); setConfirming(false); }}
                      className="rounded-lg px-3 py-2 text-[13px] font-bold text-slate-700
                                 hover:bg-slate-200">
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Later */}
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[13px] font-bold text-slate-900">Or at a set time</p>
              <p className="mt-0.5 text-[12px] text-slate-600">
                It goes on its own, within five minutes of the time you pick.
              </p>
              <input type="datetime-local" value={when} disabled={sending}
                onChange={e => setWhen(e.target.value)}
                className="mt-2.5 w-full rounded-lg border border-slate-300 px-3 py-2
                           text-[13px] focus:border-teal-600 focus:outline-none" />
              <div className="mt-2 flex gap-2">
                <button disabled={!when || !!busy || sending}
                  onClick={() => run('schedule', () => api.schedule(when))}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg
                             bg-slate-900 px-3 py-2 text-[13px] font-bold text-white
                             hover:bg-slate-800 disabled:opacity-40">
                  <Calendar className="h-4 w-4" />Schedule
                </button>
                {c.scheduledFor && (
                  <button onClick={() => { setWhen(''); void run('schedule', () => api.schedule(null)); }}
                    className="rounded-lg px-3 py-2 text-[13px] font-bold text-slate-700
                               hover:bg-slate-200">
                    Clear
                  </button>
                )}
              </div>
              {c.scheduledFor && (
                <p className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] font-semibold
                              text-teal-800">
                  <Clock className="h-3.5 w-3.5" />
                  Set for {api.readableWhen(c.scheduledFor)}
                </p>
              )}
            </div>
          </div>
        </Section>

        {/* ── Who it reached ─────────────────────────────────────────── */}
        {(counts.sent > 0 || counts.failed > 0) && (
          <Section n="" title="Who it reached" icon={<CheckCircle2 className="h-4 w-4" />}>
            <div className="flex flex-wrap items-center gap-2">
              <Tile n={counts.sent} label="delivered" tone="teal" />
              <Tile n={counts.failed} label="failed" tone={counts.failed ? 'rose' : undefined} />
              <button onClick={async () => setLog(log ? null : await api.getLog())}
                className="ml-auto rounded-lg px-3 py-1.5 text-[12.5px] font-bold text-slate-700
                           ring-1 ring-slate-300 hover:bg-slate-100">
                {log ? 'Hide the list' : 'Show the list'}
              </button>
            </div>
            {counts.failed > 0 && (
              <p className="text-[12.5px] text-slate-600">
                Press Send again to retry just the ones that failed — nobody who already
                has it is mailed twice.
              </p>
            )}
            {log && (
              <div className="max-h-80 overflow-y-auto rounded-lg border border-slate-200">
                <table className="w-full text-[12.5px]">
                  <tbody>
                    {log.map(r => (
                      <tr key={r.address} className="border-b border-slate-100 last:border-0">
                        <td className="px-2.5 py-1.5 font-semibold text-slate-800">{r.name}</td>
                        <td className="px-2.5 py-1.5 text-slate-500">{r.address}</td>
                        <td className="px-2.5 py-1.5 text-right">
                          {r.ok ? <span className="text-teal-700">sent</span>
                                : <span className="text-rose-700">{r.error || 'failed'}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>
        )}
      </div>
    </div>
  );
}

/* ── Small pieces ───────────────────────────────────────────────────────── */

function Section({ n, title, icon, children }: {
  n: string; title: string; icon: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <h2 className="mb-3 flex items-center gap-2 text-[15px] font-bold text-slate-900">
        {n && (
          <span className="grid h-6 w-6 place-items-center rounded-full bg-slate-900
                           text-[12px] font-bold text-white">{n}</span>
        )}
        <span className="text-teal-700">{icon}</span>{title}
      </h2>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200
                         space-y-3">{children}</div>;
}

function Tile({ n, label, tone }: { n: number; label: string; tone?: 'teal' | 'rose' }) {
  const colour = tone === 'teal' ? 'text-teal-700'
               : tone === 'rose' ? 'text-rose-700' : 'text-slate-900';
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-slate-200">
      <p className={`text-[20px] font-bold leading-none tabular-nums ${colour}`}>{n}</p>
      <p className="mt-1 text-[11.5px] font-semibold text-slate-600">{label}</p>
    </div>
  );
}

function FileRow({ file, accept, label, busy, disabled, icon, onPick, onRemove }: {
  file: string; accept: string; label: string; busy: boolean; disabled: boolean;
  icon?: React.ReactNode; onPick: (f: File) => void; onRemove: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input ref={input} type="file" accept={accept} className="hidden"
        onChange={e => {
          const f = e.target.files?.[0];
          // Cleared so picking the same file twice still fires a change.
          e.target.value = '';
          if (f) onPick(f);
        }} />
      <button disabled={busy || disabled} onClick={() => input.current?.click()}
        className="inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-[13px]
                   font-bold text-slate-800 ring-1 ring-slate-300 hover:bg-slate-100
                   disabled:opacity-50">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : icon || <Paperclip className="h-4 w-4" />}
        {label}
      </button>
      {file && (
        <span className="inline-flex items-center gap-2 rounded-lg bg-teal-50 px-3 py-2
                         text-[12.5px] font-semibold text-teal-900 ring-1 ring-teal-200">
          {file}
          <button onClick={onRemove} disabled={disabled} title="Remove"
            className="text-teal-700 hover:text-rose-700 disabled:opacity-50">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </span>
      )}
    </div>
  );
}

function Banner({ tone, icon, text }: {
  tone: 'good' | 'bad' | 'warn'; icon: React.ReactNode; text: string;
}) {
  const skin = tone === 'good' ? 'bg-teal-50 text-teal-900 ring-teal-200'
             : tone === 'bad' ? 'bg-rose-50 text-rose-900 ring-rose-200'
             : 'bg-amber-50 text-amber-900 ring-amber-200';
  return (
    <div className={`flex items-start gap-2 rounded-xl px-3 py-2.5 text-[12.5px]
                     font-medium ring-1 ${skin}`}>
      <span className="mt-0.5 shrink-0">{icon}</span>{text}
    </div>
  );
}

function StatusChip({ status, label }: { status: string; label: string }) {
  const skin = status === 'sent' ? 'bg-teal-100 text-teal-900'
             : status === 'sending' ? 'bg-sky-100 text-sky-900'
             : status === 'scheduled' ? 'bg-violet-100 text-violet-900'
             : status === 'failed' ? 'bg-rose-100 text-rose-900'
             : 'bg-slate-200 text-slate-700';
  return <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11.5px]
                           font-bold ${skin}`}>{label}</span>;
}

function Bar({ done, left }: { done: number; left: number }) {
  const total = done + left;
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
      <div className="h-full rounded-full bg-teal-600 transition-all"
           style={{ width: `${pct}%` }} />
    </div>
  );
}

function Loading() {
  return (
    <div className="grid min-h-[50vh] place-items-center text-slate-500">
      <Loader2 className="h-6 w-6 animate-spin" />
    </div>
  );
}

function Problem({ text, onBack }: { text: string; onBack?: () => void }) {
  return (
    <div className="mx-auto max-w-lg px-4 py-10 text-center">
      <X className="mx-auto h-8 w-8 text-rose-600" />
      <p className="mt-3 text-[14px] font-semibold text-slate-800">{text}</p>
      {onBack && (
        <button onClick={onBack}
          className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-[13px] font-bold text-white">
          Back
        </button>
      )}
    </div>
  );
}
