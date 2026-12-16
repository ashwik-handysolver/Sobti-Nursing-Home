import React from 'react';
import { FileAudio, HardDriveDownload, Loader2 } from 'lucide-react';
import type { DriveFile } from '../utils/driveImport';
import { Button, Modal, muted } from './ui';

interface DriveImportDialogProps {
  files: DriveFile[];
  importingIds: string[];
  onImport: (file: DriveFile) => void;
  onSkip: (file: DriveFile) => void;
  onClose: () => void; // "Not now": offered again next time the app is opened
}

const sizeLabel = (bytes: number) => (bytes ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : '');

const addedLabel = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
};

// Offers the recordings that have arrived in the clinic's Google Drive folder
export const DriveImportDialog: React.FC<DriveImportDialogProps> = ({ files, importingIds, onImport, onSkip, onClose }) => {
  const waiting = files.filter((f) => !importingIds.includes(f.id));
  const title = files.length === 1 ? 'New recording ready to import' : `${files.length} new recordings ready to import`;

  return (
    <Modal title={title} icon={HardDriveDownload} onClose={onClose} className="max-w-xl">
      <p className={`${muted} mb-4`}>
        From the clinic's Google Drive folder. Importing transcribes and analyses the recording in the background, then files
        it under the patient with the same phone number, or creates a new patient.
      </p>

      <ul className="space-y-2 max-h-[50vh] overflow-y-auto">
        {files.map((file) => {
          const importing = importingIds.includes(file.id);
          return (
            <li
              key={file.id}
              className="flex items-center gap-3 rounded-lg border border-gray-200 dark:border-gray-700 px-3 py-2.5"
            >
              <FileAudio className="w-5 h-5 shrink-0 text-blue-600 dark:text-blue-400" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate" title={file.name}>
                  {file.name}
                </p>
                <p className={muted}>{[addedLabel(file.createdTime), sizeLabel(file.size)].filter(Boolean).join(' · ')}</p>
              </div>
              {importing ? (
                <span className={`${muted} inline-flex items-center gap-1.5`} role="status">
                  <Loader2 className="w-4 h-4 animate-spin" /> Importing…
                </span>
              ) : (
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button variant="ghost" size="sm" onClick={() => onSkip(file)} title="Don't offer this file again, to anyone">
                    Skip
                  </Button>
                  <Button size="sm" onClick={() => onImport(file)}>
                    Import
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <div className="flex items-center justify-end gap-2 mt-4">
        {waiting.length > 1 && (
          <Button variant="outline" onClick={() => waiting.forEach(onImport)}>
            Import all
          </Button>
        )}
        <Button variant={waiting.length ? 'ghost' : 'primary'} onClick={onClose}>
          {waiting.length ? 'Not now' : 'Done'}
        </Button>
      </div>
      {importingIds.length > 0 && (
        <p className={`${muted} mt-3 text-right`}>You can close this and keep working; the import carries on.</p>
      )}
    </Modal>
  );
};
