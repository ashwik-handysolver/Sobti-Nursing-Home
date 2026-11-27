import React from 'react';
import type { AccountStats } from '../../utils/accounts';
import { formatINR } from '../../utils/format';
import { Avatar, clickableRow, formatRecordingDate, muted, tableBody, tableHead, td, th } from '../ui';

const num = (n: number) => (n > 0 ? n : <span className="text-gray-400">0</span>);

// One row per account: who they are and how much they hold
export const AccountsTable: React.FC<{ accounts: AccountStats[]; onOpen: (accountId: string) => void }> = ({
  accounts,
  onOpen,
}) => (
  <div className="overflow-x-auto">
    <table className="w-full text-left text-sm">
      <thead>
        <tr className={tableHead}>
          <th className={`${th} pl-5`}>Account</th>
          <th className={th}>Phone</th>
          <th className={th}>Joined</th>
          <th className={th}>Last active</th>
          <th className={`${th} text-right`}>Leads</th>
          <th className={`${th} text-right`}>Recordings</th>
          <th className={`${th} text-right`}>Converted</th>
          <th className={`${th} text-right`}>Rate</th>
          <th className={`${th} text-right pr-5`}>Booked</th>
        </tr>
      </thead>
      <tbody className={tableBody}>
        {accounts.map((s) => (
          <tr key={s.account.id} onClick={() => onOpen(s.account.id)} className={clickableRow}>
            <td className={`${td} pl-5`}>
              <div className="flex items-center gap-3">
                <Avatar name={s.account.name} />
                <div className="min-w-0">
                  <div className="font-medium text-gray-900 dark:text-gray-100">{s.account.name}</div>
                  <div className={`${muted} mt-0.5`}>{s.account.email || '—'}</div>
                </div>
              </div>
            </td>
            <td className={`${td} tabular-nums text-gray-600 dark:text-gray-400`}>{s.account.phone || '—'}</td>
            <td className={`${td} text-gray-600 dark:text-gray-400`}>
              {s.account.joined ? formatRecordingDate(s.account.joined).date : '—'}
            </td>
            <td className={`${td} text-gray-600 dark:text-gray-400`}>
              {s.lastActive ? formatRecordingDate(s.lastActive).date : 'Never'}
            </td>
            <td className={`${td} text-right tabular-nums text-gray-700 dark:text-gray-300`}>{num(s.periodLeads.length)}</td>
            <td className={`${td} text-right tabular-nums text-gray-700 dark:text-gray-300`}>{num(s.periodRecordings.length)}</td>
            <td className={`${td} text-right tabular-nums text-gray-700 dark:text-gray-300`}>{num(s.overview.converted)}</td>
            <td className={`${td} text-right tabular-nums font-medium text-gray-900 dark:text-gray-100`}>
              {s.overview.conversionRate === null ? '—' : `${s.overview.conversionRate}%`}
            </td>
            <td className={`${td} text-right tabular-nums pr-5 text-gray-700 dark:text-gray-300`}>
              {s.overview.wonValue ? formatINR(s.overview.wonValue) : '—'}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
