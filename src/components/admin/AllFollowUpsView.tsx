import React, { useMemo, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { byUrgency } from '../../utils/tasks';
import { allTasks, OwnedTask } from '../../utils/accounts';
import { Card, Dropdown, EmptyState, muted, PageHeader, SearchInput, TabOption, Tabs, TaskRow } from '../ui';
import type { AdminPageProps } from './adminNav';

type View = 'overdue' | 'today' | 'upcoming' | 'done';

const EMPTY_TEXT: Record<View, string> = {
  overdue: 'Nothing overdue.',
  today: 'Nothing due today.',
  upcoming: 'No upcoming follow-ups.',
  done: 'No follow-ups have been completed yet.',
};

const belongsTo = (task: OwnedTask, view: View) =>
  view === 'done'
    ? task.status === 'Completed'
    : task.status !== 'Completed' &&
      (view === 'upcoming' ? task.urgency === 'upcoming' || task.urgency === 'none' : task.urgency === view);

// Every account's follow-ups in one place, read-only
export const AllFollowUpsView: React.FC<AdminPageProps> = ({ data, accountName, onOpen }) => {
  const all = useMemo(() => allTasks(data).sort(byUrgency), [data]);
  const [owner, setOwner] = useState('all');
  const [query, setQuery] = useState('');
  const [view, setView] = useState<View>(
    () => (['overdue', 'today', 'upcoming'] as View[]).find((v) => all.some((t) => belongsTo(t, v))) || 'upcoming'
  );

  const owners = useMemo(() => data.accounts.filter((a) => all.some((t) => t.ownerId === a.id)), [data.accounts, all]);
  const ofOwner = useMemo(() => all.filter((t) => owner === 'all' || t.ownerId === owner), [all, owner]);
  const tasks = useMemo(() => {
    const q = query.toLowerCase().trim();
    return ofOwner.filter(
      (t) =>
        belongsTo(t, view) &&
        (!q ||
          t.description.toLowerCase().includes(q) ||
          t.patientName.toLowerCase().includes(q) ||
          accountName(t.ownerId).toLowerCase().includes(q))
    );
  }, [ofOwner, view, query, accountName]);

  const pending = ofOwner.filter((t) => t.status !== 'Completed');
  const countOf = (v: View) => ofOwner.filter((t) => belongsTo(t, v)).length || undefined;
  const tabs: TabOption<View>[] = [
    { id: 'overdue', label: 'Overdue', badge: countOf('overdue') },
    { id: 'today', label: 'Today', badge: countOf('today') },
    { id: 'upcoming', label: 'Upcoming', badge: countOf('upcoming') },
    { id: 'done', label: 'Done', badge: countOf('done') },
  ];

  if (all.length === 0) {
    return (
      <div className="space-y-5">
        <PageHeader title="All follow-ups" />
        <EmptyState icon={CalendarDays} title="No follow-ups yet" hint="Follow-ups come out of each analysed recording." />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-10">
      <PageHeader
        title="All follow-ups"
        subtitle={pending.length ? `${pending.length} pending` : 'Everything is done'}
        className="flex flex-col md:flex-row md:items-end justify-between gap-3"
      >
        <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
          <SearchInput
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search follow-ups or patients"
            aria-label="Search follow-ups"
            wrapperClassName="w-full md:w-72"
          />
          <Dropdown
            value={owner}
            onChange={setOwner}
            options={[{ value: 'all', label: 'All accounts' }, ...owners.map((a) => ({ value: a.id, label: a.name }))]}
            aria-label="Filter by account"
            className="sm:w-48"
          />
        </div>
      </PageHeader>

      <Card className="overflow-hidden">
        <Tabs<View> value={view} onChange={setView} options={tabs} aria-label="Follow-ups by due date" className="px-3" />
        {tasks.length === 0 ? (
          <p className={`${muted} px-5 py-10 text-center`}>{query ? 'No follow-ups match your search.' : EMPTY_TEXT[view]}</p>
        ) : (
          <div className="divide-y divide-gray-100 dark:divide-gray-700/60">
            {tasks.map((task) => (
              <div key={task.id} className="px-5">
                <TaskRow
                  task={task}
                  context={[task.patientName, accountName(task.ownerId)].filter(Boolean).join(' · ')}
                  avatarName={task.patientName}
                  due={task.due}
                  onOpen={() => onOpen({ kind: 'recording', id: task.recordingId })}
                />
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
