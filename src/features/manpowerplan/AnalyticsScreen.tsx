/* How the plan and the ladder are actually behaving.
 *
 * Everything here is over the departments in scope, computed on the server, so
 * the figures match the lists on the other screens. Three honest emptinesses
 * are deliberate: an average with nothing to average over renders as a dash
 * and not a zero, a month with no requests is absent rather than plotted at
 * zero, and the funnel names every status even where the count is nil — a
 * quiet period and a broken screen must not look the same. */
import {
  AlertTriangle, ArrowDownRight, ArrowUpRight, CalendarX2, Hourglass, Timer, Users, Zap,
} from 'lucide-react';
import type { Analytics } from './api';
import { Banner, BarRow, Card, Chip, Empty, HUE, since, Tile, Trend } from './ui';

export default function AnalyticsScreen({ data }: { data: Analytics }) {
  const worstGap = Math.max(1, ...data.shortest.map((r) => r.gap));
  const worstOver = Math.max(1, ...data.over.map((r) => Math.abs(r.gap)));
  const slowest = Math.max(1, ...data.turnaround.map((t) => t.averageHours ?? 0));
  const decided = data.funnel.find((f) => f.status === 'approved')?.count ?? 0;
  const total = data.funnel.reduce((n, f) => n + f.count, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <Tile icon={Users} label="People asked for" value={data.peopleAsked}
          hint={`across ${total} request${total === 1 ? '' : 's'}`} tone="border-l-slate-400" />
        <Tile icon={ArrowUpRight} label="Approved" value={data.peopleApproved}
          hint={total ? `${decided} of ${total} requests` : 'nothing yet'}
          tone="border-l-teal-600" />
        <Tile icon={Users} label="Actually joined" value={data.peopleJoined}
          hint="recorded by HR against an approval" tone="border-l-violet-500" />
        <Tile icon={Timer} label="Raised to decided"
          value={data.endToEndHours != null ? since(data.endToEndHours) : '—'}
          hint={data.endToEndHours != null ? 'average, end to end' : 'nothing decided yet'}
          tone="border-l-amber-500" />
      </div>

      {/* The second row answers "what needs doing", which the first row does
          not: people asked for is a size, and an expired approval or a
          fortnight-old request is a job. */}
      <div className="flex flex-wrap gap-3">
        <Tile icon={Hourglass} label="Open over 2 weeks"
          value={data.ageing.find((a) => a.slug === 'd14')?.count ?? 0}
          hint="still waiting on a rung" tone="border-l-amber-500" />
        <Tile icon={Zap} label="Marked urgent" value={data.urgentPending}
          hint="open and flagged urgent" tone="border-l-rose-600" />
        <Tile icon={CalendarX2} label="Approvals that ran out"
          value={data.expired.requests}
          hint={data.expired.people
            ? `${data.expired.people} people never hired against them`
            : 'none with people outstanding'}
          tone="border-l-slate-400" />
        <Tile icon={Timer} label="Approved to joined"
          value={data.daysToFill != null ? `${data.daysToFill} d` : '—'}
          hint={data.fillsMeasured
            ? `over ${data.fillsMeasured} request${data.fillsMeasured === 1 ? '' : 's'}`
            : 'nobody recorded as joined yet'}
          tone="border-l-violet-500" />
      </div>

      {data.expired.requests > 0 && (
        <Banner kind="warn">
          {data.expired.requests} approved{' '}
          {data.expired.requests === 1 ? 'request has' : 'requests have'} passed the date
          {data.expired.requests === 1 ? ' it was' : ' they were'} needed to, with{' '}
          {data.expired.people} of the approved people never recorded as joined. They are still
          listed as Approved because expiry is a fact about today's date and not a status —
          filter the Requests screen by "Ran out" to see them.
        </Banner>
      )}

      {data.headcountPartial && (
        <Banner kind="warn">
          The gap figures below are built on an incomplete actual column — the punch feed could
          not be read, so only people with an intranet account are counted. The shortfalls will
          read larger than they are.
        </Banner>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="How long each rung takes"
          subtitle="From the moment a request reaches that rung to the moment it is decided.">
          {data.turnaround.every((t) => t.averageHours == null) ? (
            <Empty>No request has been decided yet, so there is nothing to time.</Empty>
          ) : (
            <div className="space-y-1">
              {data.turnaround.map((t) => (
                <BarRow key={t.role} label={t.label}
                  value={t.averageHours == null ? 0 : Math.round(t.averageHours)}
                  max={Math.round(slowest)} suffix=" h" hue={HUE.amber}
                  note={t.decisions ? `${t.decisions} decision${t.decisions === 1 ? '' : 's'}`
                    : 'none yet'} />
              ))}
            </div>
          )}
        </Card>

        <Card title="Requests raised" subtitle="Per month, over the last year.">
          <Trend data={data.byMonth.map((m) => ({ month: m.month, raised: m.raised }))} />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {data.funnel.map((f) => (
              <Chip key={f.status}>{f.label} · {f.count}</Chip>
            ))}
          </div>
        </Card>

        <Card title="How long the open ones have been open"
          subtitle="In bands, not averaged: one request parked for six weeks beside nine decided the same day averages to nothing.">
          {data.ageing.every((a) => a.count === 0) ? (
            <Empty>Nothing is waiting on anybody in scope.</Empty>
          ) : (
            <div className="space-y-1">
              {data.ageing.map((a) => (
                <BarRow key={a.slug} label={a.label} value={a.count}
                  max={Math.max(1, ...data.ageing.map((x) => x.count))}
                  hue={a.slug === 'd14' ? HUE.rose : a.slug === 'd7' ? HUE.amber : HUE.teal} />
              ))}
            </div>
          )}
        </Card>

        <Card title="Asked for, approved, joined"
          subtitle="Where the people go between a request and a start date.">
          <div className="space-y-1">
            <BarRow label="Asked for" value={data.peopleAsked}
              max={Math.max(1, data.peopleAsked)} hue={HUE.violet} suffix=" people" />
            <BarRow label="Approved" value={data.peopleApproved}
              max={Math.max(1, data.peopleAsked)} hue={HUE.teal} suffix=" people" />
            <BarRow label="Actually joined" value={data.peopleJoined}
              max={Math.max(1, data.peopleAsked)} hue={HUE.amber} suffix=" people" />
          </div>
          <p className="mt-3 text-[11px] text-slate-500 leading-relaxed">
            The last bar is HR's own column and moves after approval. A gap between the middle
            and the last one is hiring still to happen, not a figure that disagrees.
          </p>
        </Card>
      </div>

      {data.stuck.length > 0 && (
        <Card title="Sitting the longest"
          subtitle="Open requests, oldest at the top. The rung named is the one holding the pen.">
          <ul className="divide-y divide-slate-100">
            {data.stuck.map((s) => (
              <li key={s.number} className="flex flex-wrap items-center gap-2 py-2">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="text-[12.5px] font-bold text-slate-800">{s.department}</span>
                <span className="text-[11px] text-slate-400 tabular-nums">{s.number}</span>
                <span className="text-[11.5px] text-slate-500">
                  {s.count} {s.count === 1 ? 'person' : 'people'}
                </span>
                <div className="flex-1" />
                <Chip tone="bg-amber-50 text-amber-800 ring-amber-200">
                  {since(s.hours)} with the {s.stage}
                </Chip>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Biggest shortfalls"
          subtitle="Sanctioned plus approved, less who is on the roll today.">
          {data.shortest.length === 0 ? (
            <Empty>No department in scope is under its sanctioned number.</Empty>
          ) : (
            <div className="space-y-1">
              {data.shortest.map((r) => (
                <BarRow key={r.code} label={r.name} value={r.gap} max={worstGap}
                  hue={HUE.amber} note={`${r.actual} of ${r.sanctioned}`} />
              ))}
            </div>
          )}
        </Card>

        <Card title="Over the sanctioned number"
          subtitle="More people on the roll than the plan allows for.">
          {data.over.length === 0 ? (
            <Empty>No department in scope is over its number.</Empty>
          ) : (
            <div className="space-y-1">
              {data.over.map((r) => (
                <BarRow key={r.code} label={r.name} value={Math.abs(r.gap)} max={worstOver}
                  hue={HUE.rose} note={`${r.actual} of ${r.sanctioned}`} />
              ))}
            </div>
          )}
        </Card>
      </div>

      <p className="flex items-start gap-1.5 text-[11px] text-slate-500">
        <ArrowDownRight className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        A shortfall is room to hire, not a problem by itself: the budget is a ceiling, and most
        departments sit under it for most of the year.
      </p>
    </div>
  );
}
