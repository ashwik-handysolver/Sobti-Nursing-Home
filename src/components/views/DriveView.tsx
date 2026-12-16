import React, { useMemo } from 'react';
import { AlertCircle, FileAudio, Loader2, RefreshCw, UserSearch } from 'lucide-react';
import type { MeetingRecording } from '../../types/meeting';
import type { DriveFile } from '../../utils/driveImport';
import { Button, Card, PageHeader, Panel, muted } from '../ui';

export interface DriveStatus {
  configured: boolean | null; // null until the first check has answered
  problem?: string; // why Drive import is not set up on the server
  error?: string; // the last check failed
  checking: boolean;
  lastChecked?: number;
}

interface DriveViewProps {
  status: DriveStatus;
  files: DriveFile[]; // waiting to be imported
  importingIds: string[];
  recordings: MeetingRecording[];
  analyzingIds: string[];
  onSync: () => void;
  onImport: (file: DriveFile) => void;
  onSkip: (file: DriveFile) => void;
  onOpenRecording: (recordingId: string) => void;
}

// Google Drive's mark, to say where these recordings come from
export const DriveIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 87.3 78" className={className} aria-hidden="true">
    <path d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z" fill="#0066da" />
    <path d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0 -1.2 4.5h27.5z" fill="#00ac47" />
    <path d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z" fill="#ea4335" />
    <path d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z" fill="#00832d" />
    <path d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" fill="#2684fc" />
    <path d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z" fill="#ffba00" />
  </svg>
);

const checkedLabel = (status: DriveStatus) => {
  if (status.checking) return 'Checking the folder…';
  if (!status.lastChecked) return 'Recordings dropped into the clinic’s shared Drive folder';
  const minutes = Math.floor((Date.now() - status.lastChecked) / 60000);
  return `Last checked ${minutes < 1 ? 'just now' : `${minutes} min ago`} · checked every 2 minutes while the app is open`;
};

const sizeLabel = (bytes: number) => (bytes ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : '');

const addedLabel = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
};

const ImportState: React.FC<{ recording: MeetingRecording; analyzing: boolean }> = ({ recording: r, analyzing }) => {
  if (r.status === 'processing') {
    return analyzing ? (
      <span className="inline-flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400">
        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Analysing…
      </span>
    ) : (
      <span className={muted}>Analysis waiting</span>
    );
  }
  if (r.status === 'failed') return <span className="text-xs font-medium text-rose-600 dark:text-rose-400">Analysis failed</span>;
  if (r.needsPatient && !r.clientId) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
        <UserSearch className="w-3.5 h-3.5" /> Needs a patient
      </span>
    );
  }
  return <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">Filed under {r.clientName || 'a patient'}</span>;
};

// The clinic's Google Drive folder: what is waiting to be imported, and what this user has imported
export const DriveView: React.FC<DriveViewProps> = ({
  status,
  files,
  importingIds,
  recordings,
  analyzingIds,
  onSync,
  onImport,
  onSkip,
  onOpenRecording,
}) => {
  const imported = useMemo(
    () => recordings.filter((r) => r.importedFrom).sort((a, b) => b.uploadDate.localeCompare(a.uploadDate)),
    [recordings]
  );
  const waiting = files.filter((f) => !importingIds.includes(f.id));

  return (
    <div className="space-y-5">
      <PageHeader title="Google Drive" subtitle={checkedLabel(status)}>
        <Button variant="outline" onClick={onSync} disabled={status.checking || status.configured === false}>
          <RefreshCw className={`w-4 h-4 ${status.checking ? 'animate-spin' : ''}`} />
          Sync now
        </Button>
      </PageHeader>

      {status.configured === false ? (
        <Card className="p-5 space-y-2">
          <p className="flex items-center gap-2 text-sm font-medium text-gray-900 dark:text-gray-100">
            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" /> Drive import is not set up on the server yet
          </p>
          <p className={muted}>{status.problem}</p>
          <p className={muted}>
            Follow “Google Drive import” in the README: create a Google service account, share the Drive folder with it, and set
            GOOGLE_SERVICE_ACCOUNT_JSON and GOOGLE_DRIVE_FOLDER_ID on the server.
          </p>
        </Card>
      ) : (
        <>
          {status.error && (
            <Card className="p-4 flex items-start gap-2 text-sm text-rose-600 dark:text-rose-400">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> {status.error}
            </Card>
          )}

          <Panel
            title={`Waiting to import (${files.length})`}
            icon={FileAudio}
            subtitle="Importing transcribes and analyses a recording in the background, then files it under the patient with the same phone number, or creates a new patient."
            action={
              waiting.length > 1 ? (
                <Button size="sm" onClick={() => waiting.forEach(onImport)}>
                  Import all
                </Button>
              ) : undefined
            }
            flush
          >
            {files.length === 0 ? (
              <p className={`${muted} px-5 pb-5`}>No new recordings in the folder.</p>
            ) : (
              <ul className="divide-y divide-gray-100 dark:divide-gray-700/60 border-t border-gray-100 dark:border-gray-700/60">
                {files.map((file) => (
                  <li key={file.id} className="flex items-center gap-3 px-5 py-3">
                    <DriveIcon className="w-5 h-5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate" title={file.name}>
                        {file.name}
                      </p>
                      <p className={muted}>{[addedLabel(file.createdTime), sizeLabel(file.size)].filter(Boolean).join(' · ')}</p>
                    </div>
                    {importingIds.includes(file.id) ? (
                      <span className={`${muted} inline-flex items-center gap-1.5`} role="status">
                        <Loader2 className="w-4 h-4 animate-spin" /> Importing…
                      </span>
                    ) : (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button size="sm" variant="ghost" onClick={() => onSkip(file)} title="Don't offer this file again, to anyone">
                          Skip
                        </Button>
                        <Button size="sm" onClick={() => onImport(file)}>
                          Import
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title={`Imported by you (${imported.length})`} icon={DriveIcon} flush>
            {imported.length === 0 ? (
              <p className={`${muted} px-5 pb-5`}>Nothing imported yet. Recordings you import from Drive appear here.</p>
            ) : (
              <ul className="divide-y divide-gray-100 dark:divide-gray-700/60 border-t border-gray-100 dark:border-gray-700/60">
                {imported.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => onOpenRecording(r.id)}
                      className="w-full flex items-center gap-3 px-5 py-3 text-left cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700/40"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{r.title}</p>
                        <p className={`${muted} truncate`} title={r.importedFrom!.fileName}>
                          {r.importedFrom!.fileName}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-0.5 shrink-0">
                        <ImportState recording={r} analyzing={analyzingIds.includes(r.id)} />
                        <span className={`${muted} tabular-nums`}>{r.uploadDate}</span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </>
      )}
    </div>
  );
};
