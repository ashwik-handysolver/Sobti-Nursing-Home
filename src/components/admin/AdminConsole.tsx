import React, { useCallback, useEffect, useMemo } from 'react';
import { Eye, Loader2, RefreshCw, SearchX } from 'lucide-react';
import type { AdminData } from '../../types/admin';
import { MeetingDetailsView } from '../views/MeetingDetailsView';
import { PatientProfile } from '../patients/PatientProfile';
import { Button, EmptyState } from '../ui';
import { AccountProfile } from './AccountProfile';
import { AccountsView } from './AccountsView';
import { AdminOverview } from './AdminOverview';
import { AllFollowUpsView } from './AllFollowUpsView';
import { AllLeadsView } from './AllLeadsView';
import { AllRecordingsView } from './AllRecordingsView';
import { ADMIN_PAGE_TITLES, AdminFocus, AdminPage, AdminPageProps } from './adminNav';

interface AdminConsoleProps {
  data: AdminData | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  page: AdminPage;
  stack: AdminFocus[]; // what is open on top of the page, latest last
  onOpen: (focus: AdminFocus) => void;
  onBack: () => void;
  onGoTo: (page: AdminPage) => void;
  onUpdateTop: (patch: Partial<AdminFocus>) => void;
}

// A slim reminder that this is someone else's data and cannot be changed from here
const ViewOnlyNote: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="mb-4 flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-50 dark:bg-blue-500/10 border border-blue-100 dark:border-blue-500/20 text-xs text-blue-800 dark:text-blue-200">
    <Eye className="w-4 h-4 shrink-0" />
    <span>{children}</span>
  </p>
);

// The admin's read-only view of every account and everything in it
export const AdminConsole: React.FC<AdminConsoleProps> = ({
  data,
  loading,
  error,
  onRefresh,
  page,
  stack,
  onOpen,
  onBack,
  onGoTo,
  onUpdateTop,
}) => {
  const accounts = useMemo(() => new Map((data?.accounts || []).map((a) => [a.id, a])), [data]);
  const accountName = useCallback((id: string) => accounts.get(id)?.name || 'Unknown account', [accounts]);
  const top = stack[stack.length - 1];

  const labelOf = (focus: AdminFocus) =>
    focus.kind === 'lead'
      ? data?.leads.find((l) => l.id === focus.id)?.name
      : focus.kind === 'account'
      ? accounts.get(focus.id)?.name
      : data?.recordings.find((r) => r.id === focus.id)?.title;
  const backLabel = (stack.length > 1 && labelOf(stack[stack.length - 2])) || ADMIN_PAGE_TITLES[page];

  useEffect(() => {
    document.title = `${(top && labelOf(top)) || ADMIN_PAGE_TITLES[page]} – MeetMind Admin`;
  });

  if (!data) {
    return error ? (
      <EmptyState
        icon={SearchX}
        title="The data could not be loaded"
        hint={`${error}. Check that supabase/admin.sql has been run and that this account is the admin.`}
        action={<Button onClick={onRefresh}>Try again</Button>}
      />
    ) : (
      <div role="status" className="py-24 flex flex-col items-center gap-3 text-sm text-gray-500 dark:text-gray-400">
        <Loader2 className="w-6 h-6 animate-spin text-blue-600 dark:text-blue-400" />
        Loading every account's data…
      </div>
    );
  }

  const pageProps: AdminPageProps = { data, accountName, onOpen, onGoTo };
  const ownerNote = (ownerId: string, what: string) => {
    const owner = accounts.get(ownerId);
    return (
      <ViewOnlyNote>
        {owner?.name || 'Unknown account'}'s {what}
        {owner?.email ? ` (${owner.email})` : ''}. Admin access is view-only.
      </ViewOnlyNote>
    );
  };

  if (top) {
    const missing = (
      <EmptyState
        icon={SearchX}
        title="This is no longer available"
        hint="It may have been deleted since the data was loaded. Refresh to see the latest."
        action={<Button onClick={onBack}>Back</Button>}
      />
    );

    if (top.kind === 'account') {
      const account = accounts.get(top.id);
      return account ? (
        <AccountProfile
          {...pageProps}
          key={account.id}
          account={account}
          tab={top.tab || 'overview'}
          onTabChange={(tab) => onUpdateTop({ tab })}
          backLabel={backLabel}
          onBack={onBack}
        />
      ) : (
        missing
      );
    }

    if (top.kind === 'lead') {
      const lead = data.leads.find((l) => l.id === top.id);
      if (!lead) return missing;
      return (
        <div className="pb-12">
          {ownerNote(lead.ownerId, 'lead')}
          <PatientProfile
            client={lead}
            recordings={data.recordings}
            onBack={onBack}
            backLabel={backLabel}
            ownerName={accountName(lead.ownerId)}
            onSelectRecording={(id) => onOpen({ kind: 'recording', id })}
          />
        </div>
      );
    }

    const recording = data.recordings.find((r) => r.id === top.id);
    if (!recording) return missing;
    const client = data.leads.find((c) => c.id === recording.clientId || c.recordingIds.includes(recording.id));
    return (
      <>
        {ownerNote(recording.ownerId, 'recording')}
        <MeetingDetailsView
          key={recording.id}
          recording={recording}
          client={client}
          ownerName={accountName(recording.ownerId)}
          onBack={onBack}
          onNavigateToPatient={(id) => onOpen({ kind: 'lead', id })}
          initialTranscriptSearch={top.transcriptQuery}
        />
      </>
    );
  }

  switch (page) {
    case 'accounts':
      return <AccountsView {...pageProps} />;
    case 'leads':
      return <AllLeadsView {...pageProps} />;
    case 'recordings':
      return <AllRecordingsView {...pageProps} />;
    case 'follow-ups':
      return <AllFollowUpsView {...pageProps} />;
    default:
      return (
        <AdminOverview
          {...pageProps}
          refreshButton={
            <Button variant="outline" onClick={onRefresh} disabled={loading} title="Load the latest data from every account">
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Refreshing…' : 'Refresh'}</span>
            </Button>
          }
        />
      );
  }
};
