import React, { useMemo, useState } from 'react';
import { AudioLines } from 'lucide-react';
import { averageScore } from '../../utils/accounts';
import { Card, Dropdown, EmptyState, PageHeader, SearchInput, SegmentedControl } from '../ui';
import { AdminRecordingsTable } from './AdminRecordingsTable';
import type { AdminPageProps } from './adminNav';

type Sort = 'newest' | 'lowest' | 'highest';

const SORTS: { id: Sort; label: string }[] = [
  { id: 'newest', label: 'Newest' },
  { id: 'lowest', label: 'Lowest score' },
  { id: 'highest', label: 'Highest score' },
];

const scoreOf = (r: { pitchAnalysis?: { overallScore: number } }) => r.pitchAnalysis?.overallScore;

// Every analyzed recording across all accounts; open one for its full analysis
export const AllRecordingsView: React.FC<AdminPageProps> = ({ data, accountName, onOpen }) => {
  const [query, setQuery] = useState('');
  const [owner, setOwner] = useState('all');
  const [sort, setSort] = useState<Sort>('newest');

  const owners = useMemo(() => data.accounts.filter((a) => data.recordings.some((r) => r.ownerId === a.id)), [data]);

  const recordings = useMemo(() => {
    const q = query.toLowerCase().trim();
    const list = data.recordings.filter(
      (r) =>
        (owner === 'all' || r.ownerId === owner) &&
        (!q ||
          r.title.toLowerCase().includes(q) ||
          (r.clientName || '').toLowerCase().includes(q) ||
          (r.salespersonName || '').toLowerCase().includes(q) ||
          accountName(r.ownerId).toLowerCase().includes(q))
    );
    return list.sort((a, b) => {
      if (sort !== 'newest') {
        // Recordings without a review go last either way
        const sa = scoreOf(a);
        const sb = scoreOf(b);
        if (sa === undefined || sb === undefined) return (sa === undefined ? 1 : 0) - (sb === undefined ? 1 : 0);
        if (sa !== sb) return sort === 'lowest' ? sa - sb : sb - sa;
      }
      return b.uploadDate.localeCompare(a.uploadDate);
    });
  }, [data.recordings, query, owner, sort, accountName]);

  const avg = averageScore(recordings);

  return (
    <div className="space-y-5 pb-10">
      <PageHeader
        title="All recordings"
        subtitle={[
          `${recordings.length} of ${data.recordings.length} recordings`,
          avg !== null ? `average review ${avg}/100` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      />

      {data.recordings.length === 0 ? (
        <EmptyState icon={AudioLines} title="No recordings yet" hint="Recordings analysed by any account will appear here." />
      ) : (
        <>
          <div className="flex flex-col lg:flex-row gap-3">
            <SearchInput
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search recordings, patients or accounts"
              aria-label="Search recordings"
            />
            <div className="flex flex-col sm:flex-row gap-3">
              <Dropdown
                value={owner}
                onChange={setOwner}
                options={[{ value: 'all', label: 'All accounts' }, ...owners.map((a) => ({ value: a.id, label: a.name }))]}
                aria-label="Filter by account"
                className="sm:w-52"
              />
              <SegmentedControl<Sort> value={sort} onChange={setSort} options={SORTS} aria-label="Sort" className="shrink-0" />
            </div>
          </div>

          <Card className="overflow-hidden">
            <AdminRecordingsTable
              recordings={recordings}
              accountName={accountName}
              onOpen={(rec) => onOpen({ kind: 'recording', id: rec.id })}
              emptyText="No recordings match your filters."
            />
          </Card>
        </>
      )}
    </div>
  );
};
