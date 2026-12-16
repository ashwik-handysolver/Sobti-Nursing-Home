// Acts on Supabase as the signed-in user who made the request, with their own access token, so the
// database and storage rules apply exactly as they do in the browser. The server holds no admin key.
//
// Server files are also compiled as a Vercel function, so their local imports need the ".js" extension.
import type { IncomingMessage } from 'http';

const supabaseUrl = () => (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/$/, '');
const anonKey = () => (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();

export interface RequestUser {
  id: string;
  token: string;
}

// The user behind the request's "Authorization: Bearer <access token>", or null if it is missing or invalid
export async function requestUser(req: IncomingMessage): Promise<RequestUser | null> {
  const header = String(req.headers.authorization || '');
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token || !supabaseUrl() || !anonKey()) return null;
  try {
    const res = await fetch(`${supabaseUrl()}/auth/v1/user`, { headers: { apikey: anonKey(), authorization: `Bearer ${token}` } });
    if (!res.ok) return null;
    const user: any = await res.json();
    return user?.id ? { id: String(user.id), token } : null;
  } catch {
    return null;
  }
}

// Saves audio where the app keeps it: <user id>/<recording id> in the private recording-audio bucket
export async function saveAudioAs(user: RequestUser, recordingId: string, audio: Buffer, mimeType: string): Promise<string> {
  const path = `${user.id}/${recordingId}`;
  const res = await fetch(`${supabaseUrl()}/storage/v1/object/recording-audio/${path}`, {
    method: 'POST',
    headers: {
      apikey: anonKey(),
      authorization: `Bearer ${user.token}`,
      'content-type': mimeType || 'application/octet-stream',
      'x-upsert': 'true',
    },
    body: new Uint8Array(audio),
  });
  if (!res.ok) {
    const body: any = await res.json().catch(() => ({}));
    throw new Error(`The audio could not be saved: ${body.message || body.error || res.statusText}`);
  }
  return path;
}
