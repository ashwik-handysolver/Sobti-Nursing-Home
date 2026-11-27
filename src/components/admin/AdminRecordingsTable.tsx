import React, { useEffect, useState } from 'react';
import type { OwnedRecording } from '../../types/admin';
import {
  clickableRow,
  ConversionBadge,
  formatRecordingDate,
  muted,
  paginate,
  Pagination,
  ScoreBadge,
  tableBody,
  tableHead,
  td,
  th,
} from '../ui';

interface AdminRecordingsTableProps {
  recordings: OwnedRecording[]; // already in the order to show
  accountName?: (accountId: string) => string; // adds an "Account" column
  onOpen: (recording: OwnedRecording) => void;
  pageSize?: number;
  emptyText?: string;
  compact?: boolean; // leaves out likelihood and follow-ups, for narrow panels
}

// Read-only list of analyzed recordings with the headline results of each analysis
export const AdminRecordingsTable: React.FC<AdminRecordingsTableProps> = ({
  recordings,
  accountName,
  onOpen,
  pageSize = 12,
  emptyText = 'No recordings match.',
  compact = false,
}) => {
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [recordings]);
  const { rows, totalPages, page: current } = paginate(recordings, page, pageSize);

  if (recordings.length === 0) return <p className={`${muted} px-5 py-10 text-center`}>{emptyText}</p>;

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className={tableHead}>
              <th className={`${th} pl-5`}>Recording</th>
              {accountName && <th className={th}>Account</th>}
              <th className={th}>Date</th>
              <th className={th} title="Consultation review score, out of 100">
                Review
              </th>
              {!compact && <th className={th}>Likelihood</th>}
              {!compact && <th className={`${th} pr-5`}>Follow-ups</th>}
            </tr>
          </thead>
          <tbody className={tableBody}>
            {rows.map((rec) => {
              const done = rec.tasks.filter((t) => t.status === 'Completed').length;
              return (
                <tr key={rec.id} onClick={() => onOpen(rec)} className={clickableRow}>
                  <td className={`${td} pl-5 max-w-[20rem]`}>
                    <div className="font-medium text-gray-900 dark:text-gray-100 truncate">{rec.title}</div>
                    <div className={`${muted} mt-0.5 truncate`}>
                      {[rec.clientName, rec.durationFormatted, rec.detectedLanguage].filter(Boolean).join(' · ')}
                    </div>
                  </td>
                  {accountName && <td className={`${td} text-gray-700 dark:text-gray-300`}>{accountName(rec.ownerId)}</td>}
                  <td className={`${td} text-gray-600 dark:text-gray-400`}>{formatRecordingDate(rec.uploadDate).date}</td>
                  <td className={td}>
                    <ScoreBadge score={rec.pitchAnalysis?.overallScore} />
                  </td>
                  {!compact && (
                    <td className={td}>
                      <ConversionBadge value={rec.estimatedConversionChance} />
                    </td>
                  )}
                  {!compact && (
                    <td className={`${td} pr-5 tabular-nums text-gray-600 dark:text-gray-400`}>
                      {rec.tasks.length ? `${done} of ${rec.tasks.length} done` : '—'}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pagination page={current} totalPages={totalPages} onChange={setPage} />
    </>
  );
};
