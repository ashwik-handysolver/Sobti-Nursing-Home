import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  AudioLines,
  CalendarCheck,
  Check,
  Copy,
  Filter,
  GraduationCap,
  LayoutDashboard,
  Presentation,
  Scale,
  Target,
  Users,
} from 'lucide-react';
import type { Account } from '../../types/admin';
import { accountStats } from '../../utils/accounts';
import { concernsAmongLost, PERIOD_OPTIONS, PeriodId } from '../../utils/conversion';
import { formatINR } from '../../utils/format';
import { byUrgency } from '../../utils/tasks';
import { usePeriod } from '../../utils/usePeriod';
import { LossReasonsCard } from '../insights/LossReasonsCard';
import {
  Avatar,
  Card,
  formatRecordingDate,
  FunnelSteps,
  IconButton,
  MeterList,
  muted,
  Panel,
  RoleBadge,
  SegmentedControl,
  StatTile,
  TabOption,
  Tabs,
  TaskRow,
} from '../ui';
import { AdminLeadsTable } from './AdminLeadsTable';
import { AdminRecordingsTable } from './AdminRecordingsTable';
import type { AccountTab, AdminPageProps } from './adminNav';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const Detail: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="min-w-0">
    <dt className={muted}>{label}</dt>
    <dd className="mt-0.5 text-sm text-gray-900 dark:text-gray-100 truncate">{children}</dd>
  </div>
);

// The account id, with a button to copy it (handy when looking the account up in Supabase)
const AccountId: React.FC<{ id: string }> = ({ id }) => {
  const [copied, setCopied] = useState(false);
  return (
    <span className="flex items-center gap-1 min-w-0">
      <code className="text-xs text-gray-600 dark:text-gray-300 truncate">{id}</code>
      <IconButton
        onClick={() => {
          navigator.clipboard?.writeText(id).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          });
        }}
        title="Copy account id"
        aria-label="Copy account id"
        className="p-1! shrink-0"
      >
        {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
      </IconButton>
    </span>
  );
};

interface AccountProfileProps extends AdminPageProps {
  account: Account;
  tab: AccountTab;
  onTabChange: (tab: AccountTab) => void;
  backLabel: string;
  onBack: () => void;
}

// One account as the admin sees it: the profile, and everything it holds
export const AccountProfile: React.FC<AccountProfileProps> = ({
  data,
  account,
  tab,
  onTabChange,
  backLabel,
  onBack,
  onOpen,
}) => {
  const [period, setPeriod] = usePeriod();
  const stats = useMemo(() => accountStats(data, account, period), [data, account, period]);
  const { overview } = stats;
  const lostConcerns = useMemo(() => concernsAmongLost(stats.periodLeads, stats.allRecordings), [stats]);
  const recordings = useMemo(
    () => [...stats.allRecordings].sort((a, b) => b.uploadDate.localeCompare(a.uploadDate)),
    [stats]
  );
  // Pending first (most pressing at the top), then the completed ones
  const tasks = useMemo(
    () => [
      ...stats.allTasks.filter((t) => t.status !== 'Completed').sort(byUrgency),
      ...stats.allTasks.filter((t) => t.status === 'Completed'),
    ],
    [stats]
  );
  const pending = stats.allTasks.filter((t) => t.status !== 'Completed').length;

  const tabs: TabOption<AccountTab>[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'leads', label: 'Leads', icon: Users, badge: stats.allLeads.length || undefined },
    { id: 'recordings', label: 'Recordings', icon: AudioLines, badge: stats.allRecordings.length || undefined },
    { id: 'follow-ups', label: 'Follow-ups', icon: CalendarCheck, badge: pending || undefined },
  ];

  return (
    <div className="space-y-5 pb-10">
      <button
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{backLabel}</span>
      </button>

      <Card className="p-5">
        <div className="flex items-center gap-4 min-w-0">
          <Avatar name={account.name} size="lg" />
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100 truncate">{account.name}</h1>
              <RoleBadge role={account.role} />
            </div>
            <p className={`${muted} mt-0.5`}>
              {plural(stats.allLeads.length, 'lead')} · {plural(stats.allRecordings.length, 'recording')} ·{' '}
              {plural(stats.allTasks.length, 'follow-up')}
            </p>
          </div>
        </div>
        <dl className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 mt-5 pt-4 border-t border-gray-100 dark:border-gray-700/60">
          <Detail label="Email">{account.email || '—'}</Detail>
          <Detail label="Phone">{account.phone || '—'}</Detail>
          <Detail label="Joined">{account.joined ? formatRecordingDate(account.joined).date : '—'}</Detail>
          <Detail label="Last active">{stats.lastActive ? formatRecordingDate(stats.lastActive).date : 'Never'}</Detail>
          <Detail label="Pending follow-ups">
            {pending}
            {stats.overdue > 0 && <span className="text-rose-600 dark:text-rose-400"> · {stats.overdue} overdue</span>}
          </Detail>
          <Detail label="Account id">
            <AccountId id={account.id} />
          </Detail>
        </dl>
      </Card>

      <Tabs<AccountTab> value={tab} onChange={onTabChange} options={tabs} aria-label="Account sections" />

      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="flex justify-end">
            <SegmentedControl<PeriodId> value={period} onChange={setPeriod} options={PERIOD_OPTIONS} aria-label="Period" />
          </div>

          <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
            <StatTile label="Leads" icon={Users} value={String(stats.periodLeads.length)} note={`${overview.openLeads} still open`} />
            <StatTile
              label="Booked"
              icon={Target}
              value={formatINR(overview.wonValue)}
              note={`${plural(overview.converted, 'treatment')} converted`}
            />
            <StatTile
              label="Conversion rate"
              icon={Scale}
              value={overview.conversionRate === null ? '—' : `${overview.conversionRate}%`}
              note={`${overview.lost} lost · ${formatINR(overview.lostValue)}`}
            />
            <StatTile
              label="Consultation quality"
              icon={Presentation}
              value={stats.avgScore === null ? '—' : `${stats.avgScore}/100`}
              note={plural(stats.periodRecordings.length, 'recording')}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-5">
            <Panel
              title="Consultation skills"
              icon={GraduationCap}
              subtitle={stats.weakestSkill ? `Weakest: ${stats.weakestSkill.label.toLowerCase()}` : 'Average rating out of 5'}
            >
              {stats.skills.length === 0 ? (
                <p className={muted}>No reviewed consultations in this period.</p>
              ) : (
                <MeterList
                  rows={stats.skills.map((s) => ({
                    label: s.label,
                    percent: (s.value / 5) * 100,
                    value: `${s.value}/5`,
                    tone: s.value < 3 ? 'bad' : s.value >= 4 ? 'good' : 'brand',
                  }))}
                />
              )}
            </Panel>
            <Panel title="Where leads drop off" icon={Filter}>
              {overview.totalLeads === 0 ? <p className={muted}>No leads in this period.</p> : <FunnelSteps steps={overview.funnel} />}
            </Panel>
            <LossReasonsCard overview={overview} concerns={lostConcerns} className="lg:col-span-2 xl:col-span-1" />
          </div>
        </div>
      )}

      {tab === 'leads' && (
        <Card className="overflow-hidden">
          <AdminLeadsTable
            leads={stats.allLeads}
            recordings={stats.allRecordings}
            onOpen={(lead) => onOpen({ kind: 'lead', id: lead.id })}
            emptyText="This account has no leads yet."
          />
        </Card>
      )}

      {tab === 'recordings' && (
        <Card className="overflow-hidden">
          <AdminRecordingsTable
            recordings={recordings}
            onOpen={(rec) => onOpen({ kind: 'recording', id: rec.id })}
            emptyText="This account has no recordings yet."
          />
        </Card>
      )}

      {tab === 'follow-ups' && (
        <Card className="overflow-hidden">
          {tasks.length === 0 ? (
            <p className={`${muted} px-5 py-10 text-center`}>This account has no follow-ups yet.</p>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-gray-700/60">
              {tasks.map((task) => (
                <div key={task.id} className="px-5">
                  <TaskRow
                    task={task}
                    context={task.patientName}
                    avatarName={task.patientName}
                    due={task.due}
                    onOpen={() => onOpen({ kind: 'recording', id: task.recordingId })}
                  />
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
};
