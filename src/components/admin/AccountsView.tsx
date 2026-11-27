import React, { useMemo, useState } from 'react';
import { UserRound } from 'lucide-react';
import { PERIOD_OPTIONS, PeriodId } from '../../utils/conversion';
import { userAccounts } from '../../utils/accounts';
import { usePeriod } from '../../utils/usePeriod';
import { Card, EmptyState, muted, PageHeader, SearchInput, SegmentedControl } from '../ui';
import { AccountsTable } from './AccountsTable';
import type { AdminPageProps } from './adminNav';

// Every account that has signed up; open one to see all of its data
export const AccountsView: React.FC<AdminPageProps> = ({ data, onOpen }) => {
  const [period, setPeriod] = usePeriod();
  const [query, setQuery] = useState('');
  const all = useMemo(() => userAccounts(data, period), [data, period]);
  const accounts = useMemo(() => {
    const q = query.toLowerCase().trim();
    return q
      ? all.filter(
          ({ account }) =>
            account.name.toLowerCase().includes(q) ||
            account.email.toLowerCase().includes(q) ||
            (account.phone || '').includes(q)
        )
      : all;
  }, [all, query]);

  return (
    <div className="space-y-5 pb-10">
      <PageHeader
        title="Accounts"
        subtitle={`${all.length} ${all.length === 1 ? 'account' : 'accounts'} · counts are for the chosen period`}
        className="flex flex-col md:flex-row md:items-end justify-between gap-3"
      >
        <SegmentedControl<PeriodId> value={period} onChange={setPeriod} options={PERIOD_OPTIONS} aria-label="Period" />
      </PageHeader>

      {all.length === 0 ? (
        <EmptyState icon={UserRound} title="No accounts yet" hint="Accounts appear here as soon as someone signs up." />
      ) : (
        <>
          <SearchInput
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, email or phone"
            aria-label="Search accounts"
            wrapperClassName="w-full sm:w-96"
          />
          <Card className="overflow-hidden">
            {accounts.length === 0 ? (
              <p className={`${muted} px-5 py-10 text-center`}>No accounts match your search.</p>
            ) : (
              <AccountsTable accounts={accounts} onOpen={(id) => onOpen({ kind: 'account', id })} />
            )}
          </Card>
        </>
      )}
    </div>
  );
};
