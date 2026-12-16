// Reads recordings from one shared Google Drive folder, signed in as a Google service account.
// The folder is shared with the service account's email (Viewer is enough), so nobody signs in
// to Google from the app and the account can see nothing but that folder.
//
// Environment:
//   GOOGLE_SERVICE_ACCOUNT_JSON  the service account's key file: the JSON itself, or the same JSON base64-encoded
//   GOOGLE_DRIVE_FOLDER_ID       the folder's id, the last part of its link (drive.google.com/drive/folders/<id>)
//
// Server files are also compiled as a Vercel function, so their local imports need the ".js" extension.
import { createSign } from 'crypto';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const DRIVE = 'https://www.googleapis.com/drive/v3';
const SCOPE = 'https://www.googleapis.com/auth/drive.readonly';

export class DriveError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message);
  }
}

interface ServiceAccount {
  client_email: string;
  private_key: string;
}

function serviceAccount(): ServiceAccount | null {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;
  try {
    const json = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    const parsed = JSON.parse(json);
    if (!parsed.client_email || !parsed.private_key) return null;
    return { client_email: parsed.client_email, private_key: String(parsed.private_key).replace(/\\n/g, '\n') };
  } catch {
    return null;
  }
}

export const driveFolderId = () => process.env.GOOGLE_DRIVE_FOLDER_ID?.trim() || '';

// Why Drive import can't run, or '' when it is set up
export function driveSetupProblem(): string {
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim()) return 'GOOGLE_SERVICE_ACCOUNT_JSON is not set on the server.';
  if (!serviceAccount()) return 'GOOGLE_SERVICE_ACCOUNT_JSON is not a valid service account key.';
  if (!driveFolderId()) return 'GOOGLE_DRIVE_FOLDER_ID is not set on the server.';
  return '';
}

const base64url = (value: string | Buffer) => Buffer.from(value).toString('base64url');

let cachedToken: { value: string; expires: number } | null = null;

// A short-lived access token, made by signing a JWT with the service account's key
async function accessToken(): Promise<string> {
  if (cachedToken && cachedToken.expires > Date.now() + 60_000) return cachedToken.value;
  const account = serviceAccount();
  if (!account) throw new DriveError('The Google service account key is missing or invalid.', 500);

  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64url(
    JSON.stringify({ iss: account.client_email, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 })
  );
  const signature = createSign('RSA-SHA256').update(`${header}.${claims}`).sign(account.private_key);
  const assertion = `${header}.${claims}.${base64url(signature)}`;

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  const body: any = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) {
    throw new DriveError(`Google did not accept the service account key: ${body.error_description || body.error || res.statusText}`, 401);
  }
  cachedToken = { value: body.access_token, expires: Date.now() + (Number(body.expires_in) || 3600) * 1000 };
  return cachedToken.value;
}

async function driveFetch(path: string): Promise<Response> {
  const res = await fetch(`${DRIVE}${path}`, { headers: { authorization: `Bearer ${await accessToken()}` } });
  if (!res.ok) {
    const body: any = await res.json().catch(() => ({}));
    const message = body?.error?.message || res.statusText;
    if (res.status === 404) {
      throw new DriveError('The Drive folder or file was not found. Check GOOGLE_DRIVE_FOLDER_ID and that the folder is shared with the service account.', 404);
    }
    throw new DriveError(`Google Drive: ${message}`, res.status);
  }
  return res;
}

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  createdTime: string;
}

const AUDIO_EXTENSION = /\.(mp3|m4a|aac|wav|ogg|oga|opus|amr|3gp|3gpp|flac|webm|wma|mp4|mpeg|mpga|caf)$/i;
const isRecording = (f: { name: string; mimeType: string }) =>
  /^(audio|video)\//.test(f.mimeType) || AUDIO_EXTENSION.test(f.name);

const toFile = (f: any): DriveFile => ({
  id: String(f.id),
  name: String(f.name || 'recording'),
  mimeType: String(f.mimeType || 'application/octet-stream'),
  size: Number(f.size) || 0,
  createdTime: String(f.createdTime || ''),
});

const FIELDS = 'id,name,mimeType,size,createdTime';
const ALL_DRIVES = 'supportsAllDrives=true&includeItemsFromAllDrives=true';

// The recordings in the folder, newest first
export async function listRecordings(): Promise<DriveFile[]> {
  const q = `'${driveFolderId().replace(/'/g, "\\'")}' in parents and trashed = false`;
  const files: DriveFile[] = [];
  let pageToken = '';
  do {
    const params = new URLSearchParams({ q, fields: `nextPageToken,files(${FIELDS})`, orderBy: 'createdTime desc', pageSize: '200' });
    if (pageToken) params.set('pageToken', pageToken);
    const body: any = await (await driveFetch(`/files?${params}&${ALL_DRIVES}`)).json();
    files.push(...(body.files || []).map(toFile).filter(isRecording));
    pageToken = body.nextPageToken || '';
  } while (pageToken && files.length < 1000);
  return files;
}

// One file's details; only files in the import folder are handed out
export async function getRecording(fileId: string): Promise<DriveFile> {
  if (!/^[\w-]{10,200}$/.test(fileId)) throw new DriveError('That is not a Drive file id.', 400);
  const body: any = await (await driveFetch(`/files/${fileId}?fields=${FIELDS},parents&supportsAllDrives=true`)).json();
  if (!Array.isArray(body.parents) || !body.parents.includes(driveFolderId())) {
    throw new DriveError('That file is not in the recordings folder.', 403);
  }
  const file = toFile(body);
  if (!isRecording(file)) throw new DriveError(`"${file.name}" is not an audio recording.`, 415);
  return file;
}

export async function downloadRecording(fileId: string): Promise<Buffer> {
  const res = await driveFetch(`/files/${fileId}?alt=media&supportsAllDrives=true`);
  return Buffer.from(await res.arrayBuffer());
}
