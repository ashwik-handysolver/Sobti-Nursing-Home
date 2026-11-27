import React from 'react';
import { Button } from './Button';
import { muted } from './styles';

// Shared pieces for the app's data tables, so every table has the same header, rows and paging

export const tableHead =
  'text-xs text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-850 border-y border-gray-100 dark:border-gray-700/60 select-none';
export const th = 'py-2.5 px-4 font-medium whitespace-nowrap';
export const td = 'py-3 px-4 whitespace-nowrap';
export const tableBody = 'divide-y divide-gray-100 dark:divide-gray-700/60';
export const clickableRow = 'hover:bg-gray-50 dark:hover:bg-gray-750/50 transition-colors cursor-pointer';

// Prev / page x of y / Next, under a table; nothing when everything fits on one page
export const Pagination: React.FC<{
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}> = ({ page, totalPages, onChange }) =>
  totalPages > 1 ? (
    <div className={`${muted} px-4 py-2.5 border-t border-gray-200 dark:border-gray-700 flex items-center justify-end gap-2`}>
      <Button variant="ghost" size="sm" onClick={() => onChange(Math.max(1, page - 1))} disabled={page === 1}>
        Prev
      </Button>
      <span className="tabular-nums">
        {page} / {totalPages}
      </span>
      <Button variant="ghost" size="sm" onClick={() => onChange(Math.min(totalPages, page + 1))} disabled={page === totalPages}>
        Next
      </Button>
    </div>
  ) : null;

// One page of a list, plus how many pages there are
export function paginate<T>(items: T[], page: number, pageSize: number) {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(page, totalPages);
  return { rows: items.slice((current - 1) * pageSize, current * pageSize), totalPages, page: current };
}
