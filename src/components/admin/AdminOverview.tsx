import React, { useMemo } from 'react';
import { ArrowRight, AudioLines, Filter, Scale, Target, UserRound, Users } from 'lucide-react';
import {
  buildConversionOverview,
  compareTreatments,
  concernsAmongLost,
  inPeriod,
  leadsInPeriod,
  PERIOD_OPTIONS,
  PeriodId,
} from '../../utils/conversion';
import { formatINR } from '../../utils/format';
import { averageScore, isActiveRecently, userAccounts } from '../../utils/accounts';
import { usePeriod } from '../../utils/usePeriod';
import { LossReasonsCard } from '../insights/LossReasonsCard';
import { Button, EmptyState, FunnelSteps, MeterList, muted, PageHeader, Panel, SegmentedControl, StatTile } from '../ui';
import { AccountsTable } from './AccountsTable';
import { AdminRecordingsTable } from './AdminRecordingsTable';
import type { AdminPageProps } from './adminNav';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

// The admin's home: every account, what came in during the period, and how it converted
export const AdminOverview: React.FC<AdminPageProps & { refreshButton?: React.ReactNode }> = ({
  data,
  accountName,
  onOpen,
  onGoTo,
  refreshButton,
}) => {
  const [period, setPeriod] = usePeriod();
  const leads = useMemo(() => leadsInPeriod(data.leads, period), [data.leads, period]);
  const recordings = useMemo(
    () => data.recordings.filter((r) => inPeriod(r.uploadDate, period)).sort((a, b) => b.uploadDate.localeCompare(a.uploadDate)),
    [data.recordings, period]
  );
  const overview = useMemo(() => buildConversionOverview(leads), [leads]);
  const byTreatment = useMemo(() => compareTreatments(leads).slice(0, 5), [leads]);
  const lostConcerns = useMemo(() => concernsAmongLost(leads, data.recordings), [leads, data.recordings]);
  const accounts = useMemo(() => userAccounts(data, period), [data, period]);
  const activeAccounts = accounts.filter((s) => isActiveRecently(s)).length;
  const avgScore = averageScore(recordings);

  const header = (
    <PageHeader
      title="Overview"
      subtitle={`${plural(accounts.length, 'account')} · ${plural(leads.length, 'lead')} and ${plural(
        recordings.length,
        'recording'
      )} in this period`}
      className="flex flex-col md:flex-row md:items-end justify-between gap-3"
    >
      <div className="flex items-center gap-2 flex-wrap">
        <SegmentedControl<PeriodId> value={period} onChange={setPeriod} options={PERIOD_OPTIONS} aria-label="Period" />
        {refreshButton}
      </div>
    </PageHeader>
  );

  if (accounts.length === 0) {
    return (
      <div className="space-y-5">
        {header}
        <EmptyState icon={Users} title="No accounts yet" hint="Accounts appear here as soon as someone signs up." />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-10">
      {header}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <StatTile
          label="Accounts"
          icon={UserRound}
          value={String(accounts.length)}
          note={`${activeAccounts} active in the last 7 days`}
          onClick={() => onGoTo('accounts')}
        />
        <StatTile
          label="Leads"
          icon={Users}
          value={String(leads.length)}
          note={`${overview.openLeads} open · ${formatINR(overview.pipelineValue)} pipeline`}
          onClick={() => onGoTo('leads')}
        />
        <StatTile
          label="Recordings analysed"
          icon={AudioLines}
          value={String(recordings.length)}
          note={avgScore === null ? 'No consultation reviews' : `Average review ${avgScore}/100`}
          onClick={() => onGoTo('recordings')}
        />
        <StatTile
          label="Conversion rate"
          icon={Scale}
          value={overview.conversionRate === null ? '—' : `${overview.conversionRate}%`}
          note={`${overview.converted} converted · ${formatINR(overview.wonValue)} booked`}
        />
      </div>

      <Panel
        title="Accounts"
        icon={UserRound}
        subtitle="Leads, recordings and conversions in this period"
        action={
          <Button variant="link" onClick={() => onGoTo('accounts')} className="text-sm">
            All accounts <ArrowRight className="w-4 h-4" />
          </Button>
        }
        flush
      >
        <AccountsTable accounts={accounts.slice(0, 8)} onOpen={(id) => onOpen({ kind: 'account', id })} />
      </Panel>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Panel
          title="Latest recordings"
          icon={AudioLines}
          action={
            <Button variant="link" onClick={() => onGoTo('recordings')} className="text-sm">
              All recordings <ArrowRight className="w-4 h-4" />
            </Button>
          }
          flush
          className="xl:col-span-2"
        >
          <AdminRecordingsTable
            recordings={recordings.slice(0, 6)}
            accountName={accountName}
            onOpen={(rec) => onOpen({ kind: 'recording', id: rec.id })}
            pageSize={6}
            compact
            emptyText="No recordings in this period."
          />
        </Panel>
        <LossReasonsCard overview={overview} concerns={lostConcerns} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Panel title="Where leads drop off" icon={Filter}>
          {overview.totalLeads === 0 ? <p className={muted}>No leads came in during this period.</p> : <FunnelSteps steps={overview.funnel} />}
        </Panel>
        <Panel title="Conversion by treatment" icon={Target}>
          {byTreatment.length === 0 ? (
            <p className={muted}>No leads came in during this period.</p>
          ) : (
            <MeterList
              rows={byTreatment.map((row) => ({
                label: row.label,
                percent: row.conversionRate,
                value: `${row.conversionRate}%`,
                detail: `${row.converted} of ${plural(row.leads, 'lead')}${row.lost ? ` · ${row.lost} lost` : ''}`,
                tone: 'good',
              }))}
            />
          )}
        </Panel>
      </div>
    </div>
  );
};
