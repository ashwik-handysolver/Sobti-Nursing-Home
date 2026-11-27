import type { AdminData } from '../../types/admin';

// The admin console: its pages, and the account, lead or recording opened on top of a page

export type AdminPage = 'overview' | 'accounts' | 'leads' | 'recordings' | 'follow-ups';

export const ADMIN_PAGE_TITLES: Record<AdminPage, string> = {
  overview: 'Overview',
  accounts: 'Accounts',
  leads: 'All leads',
  recordings: 'All recordings',
  'follow-ups': 'All follow-ups',
};

export type AccountTab = 'overview' | 'leads' | 'recordings' | 'follow-ups';

export type AdminFocus = {
  kind: 'account' | 'lead' | 'recording';
  id: string;
  transcriptQuery?: string; // a recording opened from a transcript search result
  tab?: AccountTab; // the tab an account was left on, so coming back returns to it
};

export interface AdminPageProps {
  data: AdminData;
  accountName: (accountId: string) => string;
  onOpen: (focus: AdminFocus) => void;
  onGoTo: (page: AdminPage) => void;
}
