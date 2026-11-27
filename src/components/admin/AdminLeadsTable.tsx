import React, { useEffect, useMemo, useState } from 'react';
import type { OwnedLead, OwnedRecording } from '../../types/admin';
import { formatINR } from '../../utils/format';
import { lastContactDate } from '../../utils/priority';
import {
  Avatar,
  clickableRow,
  ConversionBadge,
  formatRecordingDate,
  LeadFlagBadge,
  muted,
  paginate,
  Pagination,
  StageBadge,
  tableBody,
  tableHead,
  td,
  th,
} from '../ui';

interface AdminLeadsTableProps {
  leads: OwnedLead[];
  recordings: OwnedRecording[];
  accountName?: (accountId: string) => string; // adds an "Account" column
  onOpen: (lead: OwnedLead) => void;
  pageSize?: number;
  emptyText?: string;
}

// Read-only list of leads, most recently contacted first
export const AdminLeadsTable: React.FC<AdminLeadsTableProps> = ({
  leads,
  recordings,
  accountName,
  onOpen,
  pageSize = 12,
  emptyText = 'No leads match.',
}) => {
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [leads]);

  const sorted = useMemo(
    () =>
      leads
        .map((lead) => ({ lead, lastContact: lastContactDate(lead, recordings) }))
        .sort((a, b) => (b.lastContact || '').localeCompare(a.lastContact || '')),
    [leads, recordings]
  );
  const { rows, totalPages, page: current } = paginate(sorted, page, pageSize);

  if (leads.length === 0) return <p className={`${muted} px-5 py-10 text-center`}>{emptyText}</p>;

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className={tableHead}>
              <th className={`${th} pl-5`}>Patient</th>
              {accountName && <th className={th}>Account</th>}
              <th className={th}>Stage</th>
              <th className={th}>Value</th>
              <th className={th}>Likelihood</th>
              <th className={th}>Recordings</th>
              <th className={`${th} pr-5`}>Last contact</th>
            </tr>
          </thead>
          <tbody className={tableBody}>
            {rows.map(({ lead, lastContact }) => (
              <tr key={lead.id} onClick={() => onOpen(lead)} className={clickableRow}>
                <td className={`${td} pl-5 max-w-[18rem]`}>
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={lead.name} />
                    <div className="min-w-0">
                      <div className="font-medium text-gray-900 dark:text-gray-100 truncate">{lead.name}</div>
                      <div className={`${muted} mt-0.5 truncate`}>{lead.procedureName}</div>
                    </div>
                  </div>
                </td>
                {accountName && <td className={`${td} text-gray-700 dark:text-gray-300`}>{accountName(lead.ownerId)}</td>}
                <td className={td}>
                  <div className="flex items-center gap-2">
                    <StageBadge stage={lead.stage} />
                    <LeadFlagBadge flag={lead.flag} />
                  </div>
                </td>
                <td className={`${td} tabular-nums text-gray-700 dark:text-gray-300`}>
                  {lead.numericValue ? formatINR(lead.numericValue) : '—'}
                </td>
                <td className={td}>
                  <ConversionBadge value={lead.conversionChance} />
                </td>
                <td className={`${td} tabular-nums text-gray-600 dark:text-gray-400`}>{lead.recordingIds.length || '—'}</td>
                <td className={`${td} pr-5 text-gray-600 dark:text-gray-400`}>
                  {lastContact ? formatRecordingDate(lastContact).date : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={current} totalPages={totalPages} onChange={setPage} />
    </>
  );
};
