import React, { useMemo, useState } from 'react';
import { Users } from 'lucide-react';
import { LEAD_FLAGS, LEAD_STAGES } from '../../utils/leads';
import { STALE_AFTER_DAYS, staleLeads } from '../../utils/priority';
import { Card, Dropdown, EmptyState, PageHeader, SearchInput } from '../ui';
import { AdminLeadsTable } from './AdminLeadsTable';
import type { AdminPageProps } from './adminNav';

const GOING_COLD = 'going-cold';

// Every lead across all accounts; filter by account and stage
export const AllLeadsView: React.FC<AdminPageProps> = ({ data, accountName, onOpen }) => {
  const [query, setQuery] = useState('');
  const [owner, setOwner] = useState('all');
  const [stage, setStage] = useState<string>('all');

  const coldIds = useMemo(() => new Set(staleLeads(data.leads, data.recordings).map(({ client }) => client.id)), [data]);
  const owners = useMemo(() => data.accounts.filter((a) => data.leads.some((l) => l.ownerId === a.id)), [data]);

  const leads = useMemo(() => {
    const q = query.toLowerCase().trim();
    return data.leads.filter(
      (l) =>
        (owner === 'all' || l.ownerId === owner) &&
        (stage === 'all' || (stage === GOING_COLD ? coldIds.has(l.id) : l.stage === stage || l.flag === stage)) &&
        (!q ||
          l.name.toLowerCase().includes(q) ||
          l.phone.toLowerCase().includes(q) ||
          l.procedureName.toLowerCase().includes(q) ||
          l.condition.toLowerCase().includes(q) ||
          accountName(l.ownerId).toLowerCase().includes(q))
    );
  }, [data.leads, query, owner, stage, coldIds, accountName]);

  return (
    <div className="space-y-5 pb-10">
      <PageHeader title="All leads" subtitle={`${leads.length} of ${data.leads.length} leads`} />

      {data.leads.length === 0 ? (
        <EmptyState icon={Users} title="No leads yet" hint="Leads added by any account will appear here." />
      ) : (
        <>
          <div className="flex flex-col sm:flex-row gap-3">
            <SearchInput
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search patients, treatments or accounts"
              aria-label="Search leads"
            />
            <Dropdown
              value={owner}
              onChange={setOwner}
              options={[{ value: 'all', label: 'All accounts' }, ...owners.map((a) => ({ value: a.id, label: a.name }))]}
              aria-label="Filter by account"
              className="sm:w-52"
            />
            <Dropdown
              value={stage}
              onChange={setStage}
              options={[
                { value: 'all', label: 'All stages' },
                { value: GOING_COLD, label: `Going cold (${STALE_AFTER_DAYS}+ days)` },
                ...LEAD_STAGES,
                ...LEAD_FLAGS,
              ]}
              aria-label="Filter by stage"
              className="sm:w-56"
            />
          </div>

          <Card className="overflow-hidden">
            <AdminLeadsTable
              leads={leads}
              recordings={data.recordings}
              accountName={accountName}
              onOpen={(lead) => onOpen({ kind: 'lead', id: lead.id })}
              emptyText="No leads match your filters."
            />
          </Card>
        </>
      )}
    </div>
  );
};
