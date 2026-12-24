/* How the plan and the ladder are actually behaving.
 *
 * Everything here is over the departments in scope, computed on the server, so
 * the figures match the lists on the other screens. Three honest emptinesses
 * are deliberate: an average with nothing to average over renders as a dash
 * and not a zero, a month with no requests is absent rather than plotted at
 * zero, and the funnel names every status even where the count is nil — a
 * quiet period and a broken screen must not look the same. */
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Timer, Users } from 'lucide-react';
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
