/* Who joined, and how long people stay.
 *
 * Every other screen in this tool describes a moment: sanctioned today, on
 * the floor today, waiting on a rung today. Whether a department filled its
 * ten vacancies last month or has been ten short since April reads as the
 * same number on the Overview, and that is the question a plan is actually
 * about.
 *
 * **Two caveats on this screen are the product, not small print.**
 *
 * There are no leavers, and there cannot be: HRMS is asked for active
 * employees only and the portal holds no date of leaving anywhere, so an
 * attrition figure would be invented out of whichever month HRMS last
 * corrected somebody's designation. Saying so is the honest version, and it
 * is also the only thing that will ever get the field added in HRMS.
 *
 * And these counts are of the intranet directory, which is the on-roll
 * population — most of the 271 contract workers in the signed budget have no
 * account at all. The figure is therefore a floor, and the panel says it. */
import {
  Award, CalendarClock, CalendarDays, HelpCircle, TrendingUp, UserPlus,
} from 'lucide-react';
import type { Movement } from './api';
import { Banner, BarRow, Card, Chip, dmy, Empty, Hero, HUE, Spark } from './ui';

/* '2026-07' as 'Jul'. Built from the string, never from `new Date(month)` —
   that parses as UTC midnight and in IST renders the month before. */
function monthLabel(ym: string) {
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const [y, m] = ym.split('-');
  const name = names[Number(m) - 1] ?? ym;
  return Number(m) === 1 ? `${name} ${y.slice(2)}` : name;
}

export default function MovementScreen({ data }: { data: Movement }) {
  const months = data.months.map((m) => ({ label: monthLabel(m.month), value: m.joiners }));
  const lastThree = data.months.slice(-3).reduce((n, m) => n + m.joiners, 0);
  const perMonth = data.monthsCovered
    ? Math.round((data.joinersInWindow / data.monthsCovered) * 10) / 10 : 0;
  const widest = Math.max(1, ...data.bands.map((b) => b.people));
  const busiest = Math.max(1, ...data.byDepartment.map((d) => d.joiners));

  return (
    <div className="space-y-4">
      <Hero
        figure={data.joinersInWindow}
        unit={`in ${data.monthsCovered} months`}
        label="People who joined"
        tone={HUE.violet}
        note={'Counted from the joining date on each person’s own HRMS record. '
          + 'The intranet directory is the on-roll population, so this is a floor: '
          + 'most contract workers have no account to be counted in.'}
        stats={[
          { label: 'Last 3 months', value: lastThree, hint: 'joiners' },
          { label: 'Monthly average', value: perMonth, hint: 'over the window' },
          { label: 'People counted', value: data.people, hint: 'in scope today' },
        ]}
      />

      {!data.leaversKnown && (
        <Banner kind="info">
          <p className="font-bold">There are no leavers on this screen, and that is deliberate.</p>
          <p className="mt-1 font-semibold">
            HRMS is asked for active employees only, so somebody who leaves simply stops arriving,
            and the portal holds no date of leaving anywhere. An attrition figure built from the
            record’s last-updated date would file a departure in whichever month HRMS last
            corrected a designation — wrong in a way nobody could see. If a leaving date is ever
            added in HRMS, joiners and leavers can sit side by side here.
          </p>
        </Banner>
      )}

      {data.noJoiningDate > 0 && (
        <Banner kind="warn">
          {data.noJoiningDate} {data.noJoiningDate === 1 ? 'person has' : 'people have'} no
          joining date on their HRMS record, so they are in the headcount and in none of the
          figures below. They are counted here rather than quietly dropped, which would shrink
          every band on this screen without saying so.
        </Banner>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Card icon={CalendarDays} tone="violet" title="Joiners, month by month"
          subtitle="The month each person’s record says they started.">
          <Spark data={months} hue={HUE.violet} />
          <p className="mt-3 flex items-start gap-1.5 text-[11px] text-slate-500">
            <CalendarClock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            A month with nobody is drawn as a flat tick rather than left out — a quiet month and
            a missing month must not look the same.
          </p>
        </Card>

        <Card icon={Award} tone="teal" title="How long people have been here"
          subtitle="Everybody on the roll in scope today, by tenure.">
          {data.people === 0 ? (
            <Empty>Nobody in scope has a joining date on record.</Empty>
          ) : (
            <div className="space-y-1">
              {data.bands.map((b) => (
                <BarRow key={b.slug} label={b.label} value={b.people} max={widest}
                  hue={b.slug === 'under6m' ? HUE.amber : HUE.teal}
                  note={data.people
                    ? `${Math.round((100 * b.people) / data.people)}%` : undefined} />
              ))}
            </div>
          )}
          <p className="mt-3 text-[11px] text-slate-500 leading-relaxed">
            The first six months is the band worth watching: it is the one that turns into a
            replacement request.
          </p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card icon={TrendingUp} tone="teal" title="Which departments grew"
          subtitle={`Joiners over the last ${data.monthsCovered} months.`}>
          {data.byDepartment.length === 0 ? (
            <Empty>Nobody has joined a department in scope over this window.</Empty>
          ) : (
            <div className="space-y-1">
              {data.byDepartment.map((d) => (
                <BarRow key={d.id} label={d.name} value={d.joiners} max={busiest}
                  hue={HUE.violet} note={`${d.people} on the roll`} />
              ))}
            </div>
          )}
        </Card>

        <Card icon={UserPlus} tone="amber" title="Most recent joiners" subtitle="Newest first.">
          {data.recent.length === 0 ? (
            <Empty>Nobody has joined in scope over this window.</Empty>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.recent.map((p) => (
                <li key={`${p.code}-${p.date}`}
                  className="flex flex-wrap items-center gap-2 py-1.5">
                  <UserPlus className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                  <span className="text-[12.5px] font-bold text-slate-800">{p.name}</span>
                  <span className="text-[11px] text-slate-400 tabular-nums">{p.code}</span>
                  <span className="text-[11.5px] text-slate-500 truncate">{p.department}</span>
                  <div className="flex-1" />
                  <Chip>{dmy(p.date)}</Chip>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {data.unmatched.length > 0 && (
        <Banner kind="warn">
          <p>
            {data.unmatched.reduce((n, u) => n + u.people, 0)} people are filed under a department
            name that matches nothing in the master, so their joining dates count towards the
            plant totals above and towards no department. The fix is the spelling in HRMS.
          </p>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {data.unmatched.map((u) => (
              <li key={u.department}>
                <Chip tone="bg-white text-amber-900 ring-amber-300">
                  {u.department} · {u.people}
                </Chip>
              </li>
            ))}
          </ul>
        </Banner>
      )}

      <p className="flex items-start gap-1.5 text-[11px] text-slate-500">
        <HelpCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        Somebody with a joining date in the future is not counted: HR enters them ahead of time
        and they are not on the floor yet. They appear in the month they actually start.
      </p>
    </div>
  );
}
