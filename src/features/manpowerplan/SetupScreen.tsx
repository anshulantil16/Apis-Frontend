/* The administrator's two tables: who approves for whom, and what each person
 * may do.
 *
 * **The level is a preset and the ticks are the exception.** Changing what
 * "Manager" means reaches everybody who is one; storing a flat list of rights
 * against each person would leave a hundred stale copies behind. So the editor
 * shows the level's own rights greyed in, and a tick only records a departure
 * from it.
 *
 * **Somebody with no row here is a viewer of their own department.** That is
 * printed on the screen rather than left implied: it is what every person
 * looks like on the day the tool is granted, and the thing an administrator
 * needs to know before deciding whether a row is worth adding. */
import { useEffect, useMemo, useState } from 'react';
import {
  Check, Factory, KeyRound, Layers, Loader2, Network, Search, ShieldCheck, Trash2, UserPlus, Users, X,
} from 'lucide-react';
import {
  addRole, removeAccess, removeRole, saveAccess, searchPeople,
} from './api';
import type {
  AccessList, AccessRow, DepartmentRow, Departments, Level, Me, Person, Right, Role,
  RoleRow, Scope,
} from './api';
import { Banner, Card, Chip, Empty, FIELD, GhostButton, PrimaryButton } from './ui';

export default function SetupScreen({ me, departments, roles, access, onReload }: {
  me: Me; departments: Departments;
  roles: { roles: RoleRow[]; canManage: boolean; roleChoices: { value: Role; label: string }[];
    plantWide: Role[] };
  access: AccessList; onReload: () => void;
}) {
  const [tab, setTab] = useState<'ladder' | 'rights'>('ladder');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setTab('ladder')}
          className={`rounded-lg px-3 py-1.5 text-[12px] font-bold ring-1
            ${tab === 'ladder' ? 'bg-slate-900 text-white ring-slate-900'
              : 'bg-white text-slate-600 ring-slate-200'}`}>
          Who approves for whom
        </button>
        <button type="button" onClick={() => setTab('rights')}
          className={`rounded-lg px-3 py-1.5 text-[12px] font-bold ring-1
            ${tab === 'rights' ? 'bg-slate-900 text-white ring-slate-900'
              : 'bg-white text-slate-600 ring-slate-200'}`}>
          What people may do
        </button>
      </div>

      {tab === 'ladder'
        ? <LadderSetup departments={departments} roles={roles} onReload={onReload} />
        : <RightsSetup me={me} access={access} departments={departments.departments}
            onReload={onReload} />}
    </div>
  );
}

/* ─────────────────────── the approval ladder ─────────────────────── */

function LadderSetup({ departments, roles, onReload }: {
  departments: Departments;
  roles: { roles: RoleRow[]; canManage: boolean; roleChoices: { value: Role; label: string }[];
    plantWide: Role[] };
  onReload: () => void;
}) {
  const [error, setError] = useState('');
  const may = roles.canManage;

  const gaps = useMemo(() => {
    const out: string[] = [];
    if (!departments.plantHead.length) out.push('Plant Head');
    if (!departments.hr.length) out.push('HR');
    const missing = departments.departments.filter((d) => !d.rm.length || !d.hod.length);
    if (missing.length) {
      out.push(`${missing.length} department${missing.length === 1 ? '' : 's'} with no Reporting Manager or HOD`);
    }
    return out;
  }, [departments]);

  async function act(fn: () => Promise<unknown>) {
    setError('');
    try { await fn(); onReload(); } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work.');
    }
  }

  return (
    <div className="space-y-4">
      {gaps.length > 0 && (
        <Banner kind="warn">
          A request cannot be raised at all while any rung is empty — better a refusal at the
          point of asking than a request parked forever on a role nobody holds. Still to fill:
          {' '}{gaps.join('; ')}.
        </Banner>
      )}
      {error && <Banner kind="error">{error}</Banner>}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card icon={Factory} tone="teal" title="Plant Head" subtitle="Signs for every department. More than one may be named.">
          <PlantRung role="plant_head" people={departments.plantHead} may={may}
            onAdd={(id) => act(() => addRole('plant_head', id, null))}
            onRemove={(userId) => {
              const row = roles.roles.find((r) => r.role === 'plant_head' && r.user.id === userId);
              return row ? act(() => removeRole(row.id)) : undefined;
            }} />
        </Card>
        <Card icon={Users} tone="violet" title="HR" subtitle="The last rung, and the only one that records who has joined.">
          <PlantRung role="hr" people={departments.hr} may={may}
            onAdd={(id) => act(() => addRole('hr', id, null))}
            onRemove={(userId) => {
              const row = roles.roles.find((r) => r.role === 'hr' && r.user.id === userId);
              return row ? act(() => removeRole(row.id)) : undefined;
            }} />
        </Card>
      </div>

      <Card icon={Network} tone="teal" title="Reporting Manager and HOD, department by department"
        subtitle="Naming somebody grants them the tool automatically — an approver who cannot open it can never approve.">
        <div className="overflow-x-auto overflow-y-hidden">
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="text-left text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
                <th className="pb-2 pr-2">Department</th>
                <th className="pb-2 px-2">Reporting Manager</th>
                <th className="pb-2 pl-2">HOD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {departments.departments.map((d) => (
                <tr key={d.id}>
                  <td className="py-2 pr-2 align-top">
                    <span className="font-bold text-slate-800">{d.name}</span>
                    <span className="ml-1.5 text-[10.5px] text-slate-400">{d.code}</span>
                    {!d.inHrms && <Chip>not in HRMS</Chip>}
                    {d.roName && (
                      <p className="text-[10.5px] text-slate-400 mt-0.5">
                        HRMS names {d.roName} as the Reporting Officer
                      </p>
                    )}
                  </td>
                  <td className="py-2 px-2 align-top">
                    <RungCell people={d.rm} may={may}
                      onAdd={(id) => act(() => addRole('rm', id, d.id))}
                      onRemove={(userId) => {
                        const row = roles.roles.find(
                          (r) => r.role === 'rm' && r.departmentId === d.id && r.user.id === userId);
                        return row ? act(() => removeRole(row.id)) : undefined;
                      }} />
                  </td>
                  <td className="py-2 pl-2 align-top">
                    <RungCell people={d.hod} may={may}
                      onAdd={(id) => act(() => addRole('hod', id, d.id))}
                      onRemove={(userId) => {
                        const row = roles.roles.find(
                          (r) => r.role === 'hod' && r.departmentId === d.id && r.user.id === userId);
                        return row ? act(() => removeRole(row.id)) : undefined;
                      }} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function PlantRung({ people, may, onAdd, onRemove }: {
  role: Role; people: Person[]; may: boolean;
  onAdd: (id: number) => void; onRemove: (userId: number) => void;
}) {
  return <RungCell people={people} may={may} onAdd={onAdd} onRemove={onRemove} />;
}

function RungCell({ people, may, onAdd, onRemove }: {
  people: Person[]; may: boolean;
  onAdd: (id: number) => void; onRemove: (userId: number) => void;
}) {
  const [picking, setPicking] = useState(false);
  return (
    <div className="space-y-1.5">
      {people.length === 0 && (
        <span className="text-[11.5px] font-semibold text-amber-700">nobody named</span>
      )}
      {people.map((p) => (
        <div key={p.id} className="flex items-center gap-1.5">
          <span className="text-[12px] font-semibold text-slate-700">{p.name}</span>
          <span className="text-[10.5px] text-slate-400">{p.designation}</span>
          {may && (
            <button type="button" onClick={() => onRemove(p.id)}
              className="text-slate-300 hover:text-rose-600" aria-label={`Remove ${p.name}`}>
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ))}
      {may && (picking ? (
        <PersonPicker onPick={(p) => { setPicking(false); onAdd(p.id); }}
          onCancel={() => setPicking(false)} />
      ) : (
        <button type="button" onClick={() => setPicking(true)}
          className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500
            hover:text-slate-800">
          <UserPlus className="w-3 h-3" />Add
        </button>
      ))}
    </div>
  );
}

function PersonPicker({ onPick, onCancel }: { onPick: (p: Person) => void; onCancel: () => void }) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<Person[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const found = await searchPeople(q);
        if (live) setRows(found);
      } catch { if (live) setRows([]); } finally { if (live) setBusy(false); }
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [q]);

  return (
    <div className="rounded-2xl ring-1 ring-slate-200 bg-white p-2.5 w-[290px]
      shadow-[0_18px_40px_-16px_rgba(15,23,42,0.35)] animate-pop">
      <div className="relative">
        <Search className="w-4 h-4 text-teal-600 absolute left-3 top-1/2 -translate-y-1/2" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)}
          placeholder="Name, number or department"
          className={`${FIELD} pl-9`} />
      </div>
      <div className="mt-1.5 max-h-48 overflow-y-auto divide-y divide-slate-100">
        {busy && <p className="py-2 text-[11.5px] text-slate-400 flex items-center gap-1.5">
          <Loader2 className="w-3 h-3 animate-spin" />Looking…</p>}
        {!busy && rows.length === 0 && (
          <p className="py-2 text-[11.5px] text-slate-400">Nobody matches that.</p>
        )}
        {rows.map((p) => (
          <button key={p.id} type="button" onClick={() => onPick(p)}
            className="w-full text-left py-2 px-1.5 rounded-xl flex items-center gap-2.5
              hover:bg-teal-50/70 transition-colors">
            <span className="w-8 h-8 shrink-0 rounded-full bg-gradient-to-br from-teal-400
              to-violet-500 text-white text-[11px] font-black inline-flex items-center
              justify-center shadow" aria-hidden>
              {initials(p.name)}
            </span>
            <span className="min-w-0">
              <span className="block text-[12.5px] font-bold text-slate-800 truncate">{p.name}</span>
              <span className="block text-[10.5px] text-slate-400 truncate">
                {[p.code, p.designation, p.department].filter(Boolean).join(' · ')}
              </span>
            </span>
          </button>
        ))}
      </div>
      <button type="button" onClick={onCancel}
        className="mt-1 text-[11px] font-bold text-slate-400 hover:text-slate-700">Cancel</button>
    </div>
  );
}

/* ─────────────────────────── the rights ─────────────────────────── */

function RightsSetup({ me, access, departments, onReload }: {
  me: Me; access: AccessList; departments: DepartmentRow[]; onReload: () => void;
}) {
  const [editing, setEditing] = useState<AccessRow | 'new' | null>(null);
  const [error, setError] = useState('');

  if (!access.canManage) {
    return (
      <Card icon={KeyRound} tone="amber" title="What you may do" subtitle="Set by an administrator.">
        <div className="space-y-2">
          <p className="text-[12.5px] text-slate-700">
            You are <strong>{me.levelLabel}</strong> over{' '}
            {me.plantWide ? 'the whole plant'
              : me.scopeDepartments.length ? me.scopeDepartments.join(', ')
                : 'no department the master recognises'}.
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {me.allRights.map((r) => (
              <li key={r.value}>
                <Chip tone={me.rights.includes(r.value)
                  ? 'bg-teal-50 text-teal-700 ring-teal-200'
                  : 'bg-slate-50 text-slate-400 ring-slate-200'}>
                  {me.rights.includes(r.value) ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                  {r.label}
                </Chip>
              </li>
            ))}
          </ul>
          {me.rungs.length > 0 && (
            <p className="text-[11.5px] text-slate-500">
              You are also named on the ladder as{' '}
              {me.rungs.map((r) => `${r.roleLabel} for ${r.department}`).join(', ')}, which is why
              you can raise and read for{' '}
              {me.plantWide ? 'every department' : 'those departments'}.
            </p>
          )}
        </div>
      </Card>
    );
  }

  async function act(fn: () => Promise<unknown>) {
    setError('');
    try { await fn(); setEditing(null); onReload(); } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work.');
    }
  }

  return (
    <div className="space-y-4">
      <Banner kind="info">
        Anybody granted Manpower Planning and not listed below is a{' '}
        <strong>{access.levels.find((l) => l.value === access.defaults.level)?.label}</strong> of
        their own department — they can read the plan and nothing else. A row here is the only
        thing that widens somebody.
      </Banner>
      {error && <Banner kind="error">{error}</Banner>}

      <Card icon={Layers} tone="violet" title="What each level means"
        subtitle="Change a level and it reaches everybody who holds it. The ticks on a person are the exception, not the rule.">
        <div className="overflow-x-auto overflow-y-hidden">
          <table className="w-full text-[12px]">
            <thead>
              <tr className="text-left text-[10px] font-bold uppercase tracking-wide text-slate-500">
                <th className="pb-2 pr-2">Level</th>
                {access.allRights.map((r) => (
                  <th key={r.value} className="pb-2 px-1.5 text-center font-bold">{r.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {access.levels.map((l) => (
                <tr key={l.value}>
                  <td className="py-1.5 pr-2 font-bold text-slate-800">{l.label}</td>
                  {access.allRights.map((r) => (
                    <td key={r.value} className="py-1.5 px-1.5 text-center">
                      {l.rights.includes(r.value)
                        ? <Check className="w-3.5 h-3.5 text-teal-600 inline" />
                        : <span className="text-slate-200">·</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title={`${access.rows.length} people with a row of their own`}
        subtitle="Everybody else is on the default above."
        right={(
          <button type="button" onClick={() => setEditing('new')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5
              text-[12px] font-bold text-white hover:bg-slate-800">
            <UserPlus className="w-3.5 h-3.5" />Give somebody access
          </button>
        )}
      >
        {editing && (
          <div className="mb-4">
            <AccessEditor row={editing === 'new' ? null : editing} access={access}
              departments={departments}
              onSave={(payload) => act(() => saveAccess(payload))}
              onCancel={() => setEditing(null)} />
          </div>
        )}
        {access.rows.length === 0 ? (
          <Empty>Nobody has been widened yet. Everyone with the tool can read their own department.</Empty>
        ) : (
          <div className="overflow-x-auto overflow-y-hidden">
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="text-left text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
                  <th className="pb-2 pr-2">Person</th>
                  <th className="pb-2 px-2">Level</th>
                  <th className="pb-2 px-2">Sees</th>
                  <th className="pb-2 px-2">What they may do</th>
                  <th className="pb-2 pl-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {access.rows.map((row) => (
                  <tr key={row.id} className="align-top">
                    <td className="py-2 pr-2">
                      <span className="font-bold text-slate-800">{row.user.name}</span>
                      <span className="block text-[10.5px] text-slate-400">
                        {[row.user.code, row.user.department].filter(Boolean).join(' · ')}
                      </span>
                    </td>
                    <td className="py-2 px-2">
                      <Chip tone="bg-slate-900 text-white ring-slate-900">{row.levelLabel}</Chip>
                      {Object.keys(row.overrides).length > 0 && (
                        <span className="block mt-1 text-[10.5px] text-amber-700 font-semibold">
                          with exceptions
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-2 text-slate-600">
                      {row.effectivePlantWide ? 'the whole plant'
                        : row.departments.length ? row.departments.map((d) => d.name).join(', ')
                          : row.scopeLabel}
                    </td>
                    <td className="py-2 px-2">
                      <div className="flex flex-wrap gap-1">
                        {access.allRights.filter((r) => row.effectiveRights.includes(r.value))
                          .map((r) => <Chip key={r.value}>{r.label}</Chip>)}
                      </div>
                    </td>
                    <td className="py-2 pl-2 text-right whitespace-nowrap">
                      <button type="button" onClick={() => setEditing(row)}
                        className="text-[11px] font-bold text-slate-500 hover:text-slate-900">
                        Change
                      </button>
                      <button type="button" onClick={() => act(() => removeAccess(row.id))}
                        className="ml-2 text-slate-300 hover:text-rose-600"
                        aria-label={`Remove ${row.user.name}`}>
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function AccessEditor({ row, access, departments, onSave, onCancel }: {
  row: AccessRow | null; access: AccessList; departments: DepartmentRow[];
  onSave: (payload: {
    userId: number; level: Level; scope: Scope;
    departmentIds?: number[]; overrides?: Partial<Record<Right, boolean>>; note?: string;
  }) => void;
  onCancel: () => void;
}) {
  const [who, setWho] = useState<Person | null>(row?.user ?? null);
  const [level, setLevel] = useState<Level>(row?.level ?? 'supervisor');
  const [scope, setScope] = useState<Scope>(row?.scope ?? 'own');
  const [depts, setDepts] = useState<number[]>(row?.departments.map((d) => d.id) ?? []);
  const [overrides, setOverrides] = useState<Partial<Record<Right, boolean>>>(row?.overrides ?? {});
  const [note, setNote] = useState(row?.note ?? '');

  const fromLevel = useMemo(
    () => new Set(access.levels.find((l) => l.value === level)?.rights ?? []),
    [access.levels, level]);

  /* What the row works out to, drawn the same way the server computes it: the
     level, then the exceptions on top. Showing the level's own rights as the
     baseline is what stops an administrator ticking nine boxes by hand. */
  const effective = (r: Right) => (r in overrides ? overrides[r]! : fromLevel.has(r));

  function toggle(r: Right) {
    const now = effective(r);
    const base = fromLevel.has(r);
    const next = { ...overrides };
    if (!now === base) delete next[r];       // back to what the level says
    else next[r] = !now;
    setOverrides(next);
  }

  return (
    <div className="rounded-xl ring-1 ring-slate-200 bg-slate-50/60 p-4 space-y-3">
      <div className="flex flex-wrap items-start gap-4">
        <div>
          <p className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500 mb-1">Person</p>
          {who ? (
            <div className="flex items-center gap-2">
              <span className="text-[13px] font-bold text-slate-800">{who.name}</span>
              {!row && (
                <button type="button" onClick={() => setWho(null)}
                  className="text-slate-400 hover:text-slate-700"><X className="w-3.5 h-3.5" /></button>
              )}
            </div>
          ) : (
            <PersonPicker onPick={setWho} onCancel={onCancel} />
          )}
        </div>
        <label className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
          Level
          <select value={level} onChange={(e) => setLevel(e.target.value as Level)}
            className={`${FIELD} block mt-1 !w-auto normal-case tracking-normal`}>
            {access.levels.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
          </select>
        </label>
        <label className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
          Sees
          <select value={scope} onChange={(e) => setScope(e.target.value as Scope)}
            className={`${FIELD} block mt-1 !w-auto normal-case tracking-normal`}>
            {access.scopes.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
      </div>

      {scope === 'own' && (
        <p className="text-[11.5px] text-slate-500">
          Matched from the department on their own HRMS record. Where HRMS spells it differently
          from the master they will see no department at all — name the departments instead.
        </p>
      )}

      {scope === 'listed' && (
        <div>
          <p className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500 mb-1">
            Which departments
          </p>
          <div className="flex flex-wrap gap-1.5">
            {departments.map((d) => {
              const on = depts.includes(d.id);
              return (
                <button key={d.id} type="button"
                  onClick={() => setDepts(on ? depts.filter((x) => x !== d.id) : [...depts, d.id])}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold ring-1
                    ${on ? 'bg-slate-900 text-white ring-slate-900'
                      : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50'}`}>
                  {on && <Check className="w-3 h-3 inline mr-1" />}{d.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <p className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500 mb-1">
          What they may do — the level decides, tick only an exception
        </p>
        <div className="flex flex-wrap gap-1.5">
          {access.allRights.map((r) => {
            const on = effective(r.value);
            const exception = r.value in overrides;
            const locked = (r.value === 'manage_access' || r.value === 'manage_ladder')
              && level !== 'admin';
            return (
              <button key={r.value} type="button" disabled={locked}
                onClick={() => toggle(r.value)}
                title={locked ? 'Only the Administrator level carries this one.' : undefined}
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold ring-1
                  ${locked ? 'bg-slate-50 text-slate-300 ring-slate-200 cursor-not-allowed'
                    : on ? 'bg-teal-50 text-teal-800 ring-teal-300'
                      : 'bg-white text-slate-400 ring-slate-200'}
                  ${exception && !locked ? 'ring-2 ring-amber-400' : ''}`}>
                {on ? <Check className="w-3 h-3 inline mr-1" /> : <X className="w-3 h-3 inline mr-1" />}
                {r.label}
              </button>
            );
          })}
        </div>
        {Object.keys(overrides).length > 0 && (
          <p className="mt-1.5 text-[11px] text-amber-800 font-semibold">
            {Object.keys(overrides).length} exception
            {Object.keys(overrides).length === 1 ? '' : 's'} to the level, ringed in amber.{' '}
            <button type="button" onClick={() => setOverrides({})}
              className="underline">Back to the level</button>
          </p>
        )}
      </div>

      <label className="block text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
        Note (optional)
        <input value={note} onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. Covering Filling while the HOD is on leave."
          className={`${FIELD} block mt-1 normal-case tracking-normal`} />
      </label>

      <div className="flex gap-2">
        <PrimaryButton disabled={!who} icon={ShieldCheck}
          onClick={() => who && onSave({
            userId: who.id, level, scope,
            departmentIds: scope === 'listed' ? depts : [],
            overrides, note,
          })}>
          {row ? 'Save the change' : 'Give them access'}
        </PrimaryButton>
        <GhostButton onClick={onCancel}>Cancel</GhostButton>
      </div>
      <p className="text-[11px] text-slate-500 flex items-start gap-1.5">
        <Users className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        Saving also grants them Manpower Planning itself, if they do not have it — rights without
        the tool is a row nobody can use.
      </p>
    </div>
  );
}

/* "NEHA VERMA" → "NV". There are no employee photographs anywhere in this
   system, so a picker shows initials and never implies a missing face. */
function initials(name: string) {
  return (name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');
}
