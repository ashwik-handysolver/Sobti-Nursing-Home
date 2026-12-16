import type { LanguageMode, TranscriptSegment } from '../types/meeting';
import { supabase } from '../lib/supabase';

// Recordings dropped into the clinic's shared Google Drive folder are offered to everyone signed in.
// The `drive_imports` table (supabase/drive_imports.sql) records which have been taken in, so each
// file is imported once, by whoever presses Import first.

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  createdTime: string;
}

export interface DriveImportResult {
  file: DriveFile;
  audioPath: string;
  transcript: TranscriptSegment[];
  languageCode?: string | null;
  durationSeconds?: number | null;
}

// An import started this long ago and never finished (its tab was closed) is offered again
const STALE_IMPORT_MS = 15 * 60 * 1000;

const db = () => {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
};

async function authHeader(): Promise<Record<string, string>> {
  const { data } = await db().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('You are signed out. Log in again to import recordings.');
  return { authorization: `Bearer ${token}` };
}

async function readJson(response: Response, failure: string) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.success) throw new Error(body.error || `${failure} (${response.status})`);
  return body.data;
}

export interface DriveCheck {
  configured: boolean;
  problem?: string; // why Drive import is not set up on the server
  files: DriveFile[]; // in the folder, and not yet imported or skipped by anyone
}

// Files in the Drive folder that nobody has imported or skipped yet. Empty when Drive import is not
// set up on the server, so the app simply never offers anything.
export async function fetchNewDriveFiles(): Promise<DriveCheck> {
  const response = await fetch('/api/drive/files', { headers: await authHeader() });
  const data = await readJson(response, 'Google Drive could not be read');
  if (!data.configured) return { configured: false, problem: data.problem, files: [] };
  if (!Array.isArray(data.files) || data.files.length === 0) return { configured: true, files: [] };

  const files = data.files as DriveFile[];
  const { data: rows, error } = await db()
    .from('drive_imports')
    .select('file_id, status, updated_at')
    .in('file_id', files.map((f) => f.id));
  if (error) throw error;

  const handled = new Set(
    (rows as { file_id: string; status: string; updated_at: string }[])
      .filter(
        (r) =>
          r.status === 'imported' ||
          r.status === 'skipped' ||
          (r.status === 'importing' && Date.now() - new Date(r.updated_at).getTime() < STALE_IMPORT_MS)
      )
      .map((r) => r.file_id)
  );
  return { configured: true, files: files.filter((f) => !handled.has(f.id)) };
}

// Takes the file for this user. False when someone else is already importing or has imported it.
export async function claimDriveFile(file: DriveFile): Promise<boolean> {
  const { data, error } = await db().rpc('claim_drive_import', { p_file_id: file.id, p_file_name: file.name });
  if (error) throw error;
  return data === true;
}

// Copies the file into this user's storage and transcribes it, on the server
export async function importDriveFile(
  file: DriveFile,
  options: { recordingId: string; languageMode: LanguageMode }
): Promise<DriveImportResult> {
  const response = await fetch('/api/drive/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
    body: JSON.stringify({ fileId: file.id, recordingId: options.recordingId, languagePreference: options.languageMode }),
  });
  const data = await readJson(response, 'The recording could not be imported');
  return { ...data, transcript: Array.isArray(data.transcript) ? data.transcript : [] };
}

export async function markDriveImport(
  fileId: string,
  update: { status: 'imported'; recordingId: string } | { status: 'failed'; error: string }
): Promise<void> {
  const { error } = await db()
    .from('drive_imports')
    .update(
      update.status === 'imported'
        ? { status: 'imported', recording_id: update.recordingId, error: null }
        : { status: 'failed', error: update.error.slice(0, 500) }
    )
    .eq('file_id', fileId);
  if (error) console.warn('Could not update the Drive import record:', error);
}

// Never offer this file again, to anyone
export async function skipDriveFile(file: DriveFile): Promise<void> {
  const { error } = await db().from('drive_imports').insert({ file_id: file.id, file_name: file.name, status: 'skipped' });
  // Already handled by someone else: nothing left to skip
  if (error && error.code !== '23505') throw error;
}
