// AssemblyAI's speech-to-text turns a recording into a transcript with speakers and timestamps.
// Gemini then analyses that transcript (see gemini.ts).
//
// Server files are also compiled as a Vercel function, so their local imports need the ".js" extension.

const API = 'https://api.assemblyai.com/v2';
const SPEECH_MODEL = 'assemblyai-stt-3-7';
const POLL_MS = 3000;

export class AssemblyAIError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message);
  }
}

async function call(url: string, key: string, init: RequestInit = {}): Promise<any> {
  const res = await fetch(url, { ...init, headers: { authorization: key, ...(init.headers || {}) } });
  const text = await res.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!res.ok) {
    // The useful part of a 400 can be in metadata.errors, under a generic "invalid request body"
    const specific = Array.isArray(body?.metadata?.errors) ? body.metadata.errors.join('; ') : '';
    const detail = specific || body?.error?.message || body?.error || body?.message || text.slice(0, 300) || res.statusText;
    throw new AssemblyAIError(typeof detail === 'string' ? detail : JSON.stringify(detail), res.status);
  }
  return body;
}

// Checks the key without transcribing anything
export const checkKey = (key: string) => call(`${API}/transcript?limit=1`, key);

export interface Utterance {
  speaker: string;
  text: string;
  start: number; // ms
  end: number;
  confidence?: number;
}

export interface Transcription {
  id: string;
  utterances: Utterance[];
  languageCode?: string;
  durationSeconds?: number;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// What the clinic chose: English only, or Hindi and English mixed in any proportion
function languageOptions(preference: string): Record<string, unknown> {
  return preference === 'en' ? { language_code: 'en' } : { language_codes: ['hi', 'en'] };
}

export async function transcribe(
  key: string,
  audio: Buffer,
  preference: string,
  deadline: number,
  onStarted: (transcriptId: string) => void = () => {}
): Promise<Transcription> {
  const { upload_url: audioUrl } = await call(`${API}/upload`, key, {
    method: 'POST',
    headers: { 'content-type': 'application/octet-stream' },
    body: new Uint8Array(audio),
  });

  const submit = (options: Record<string, unknown>) =>
    call(`${API}/transcript`, key, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ audio_url: audioUrl, speaker_labels: true, ...options }),
    });

  let job: any;
  try {
    job = await submit({ speech_models: [SPEECH_MODEL], ...languageOptions(preference) });
  } catch (err) {
    // Settings the account does not accept: fall back to AssemblyAI's own defaults and detection
    if (!(err instanceof AssemblyAIError) || err.status !== 400) throw err;
    console.warn('AssemblyAI declined the transcription settings; retrying with its defaults:', err.message);
    job = await submit({ language_detection: true });
  }
  // From here on there is something at AssemblyAI to delete, even if transcription fails
  onStarted(job.id);

  while (job.status !== 'completed') {
    if (job.status === 'error') throw new AssemblyAIError(job.error || 'The recording could not be transcribed.', 422);
    if (Date.now() + POLL_MS > deadline) throw new AssemblyAIError('Transcription took too long.', 504);
    await sleep(POLL_MS);
    job = await call(`${API}/transcript/${job.id}`, key);
  }

  let utterances: Utterance[] = (job.utterances || []).filter((u: any) => u && String(u.text || '').trim());
  if (!utterances.length && String(job.text || '').trim()) {
    // No speaker turns: one speaker throughout, split below like any long turn
    utterances = [{ speaker: 'A', text: job.text, start: 0, end: (job.audio_duration || 0) * 1000, words: job.words } as Utterance];
  }
  return {
    id: job.id,
    utterances: utterances.flatMap(splitLongTurn),
    languageCode: job.language_code,
    durationSeconds: job.audio_duration,
  };
}

interface Word {
  text: string;
  start: number;
  end: number;
  confidence?: number;
}

// Past this, a turn is broken at the end of its sentences, each with its own time. One voice talking for
// a minute would otherwise be a single line, and moments could not be pointed to within it.
const LONG_TURN_MS = 20_000;
// A line is closed at a sentence end once it is this long, so very short sentences stay together
const MIN_LINE_MS = 5_000;
const SENTENCE_END = /[.?!।]["')\]]*$/;
// "Dr." and "Mrs." end in a full stop but not a sentence
const ABBREVIATION = /^(dr|mr|mrs|ms|prof|sr|jr|st|no|vs|etc|e\.g|i\.e|[a-z])\.$/i;

function splitLongTurn(turn: Utterance & { words?: Word[] }): Utterance[] {
  const words = (turn.words || []).filter((w) => w && typeof w.text === 'string' && typeof w.start === 'number');
  if (turn.end - turn.start <= LONG_TURN_MS || !words.length) return [turn];
  const lines: Utterance[] = [];
  let current: Word[] = [];
  const close = () => {
    if (!current.length) return;
    const scored = current.filter((w) => typeof w.confidence === 'number');
    lines.push({
      speaker: turn.speaker,
      text: current.map((w) => w.text).join(' '),
      start: current[0]!.start,
      end: current[current.length - 1]!.end,
      confidence: scored.length ? scored.reduce((sum, w) => sum + w.confidence!, 0) / scored.length : turn.confidence,
    });
    current = [];
  };
  for (const word of words) {
    current.push(word);
    const sentenceEnds = SENTENCE_END.test(word.text) && !ABBREVIATION.test(word.text);
    if (sentenceEnds && word.end - current[0]!.start >= MIN_LINE_MS) close();
  }
  close();
  return lines;
}

// Removes the recording and transcript from AssemblyAI once MeetMind has its own copy
export async function forget(key: string, transcriptId: string) {
  try {
    await call(`${API}/transcript/${transcriptId}`, key, { method: 'DELETE' });
  } catch (err) {
    console.warn('Could not delete the transcript from AssemblyAI:', err);
  }
}

// "00:15" for 15 s, "1:02:03" past an hour
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const two = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  return h ? `${h}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : `${two(Math.floor(s / 60))}:${two(s % 60)}`;
}

// The transcript as MeetMind stores it: "Speaker 1", "Speaker 2" in order of first speaking. The
// analysis later puts names to them where they were said.
export function transcriptForApp(utterances: Utterance[]) {
  const order = [...new Set(utterances.map((u) => u.speaker))];
  return utterances.map((u, i) => ({
    id: `t${i + 1}`,
    speaker: `Speaker ${order.indexOf(u.speaker) + 1}`,
    timestamp: clock(u.start / 1000),
    startSeconds: Math.floor(u.start / 1000),
    text: u.text.trim(),
    isUnclear: typeof u.confidence === 'number' && u.confidence < 0.5,
  }));
}
