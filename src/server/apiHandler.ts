import type { IncomingMessage, ServerResponse } from 'http';
import { ANALYSIS_SCHEMA } from './analysisSchema.js';
import { AssemblyAIError, checkKey as checkAssemblyAIKey, forget, transcribe, transcriptForApp } from './assemblyai.js';
import { checkKey as checkGeminiKey, GeminiError, generate } from './gemini.js';
import { downloadRecording, DriveError, driveSetupProblem, getRecording, listRecordings } from './drive.js';
import { requestUser, saveAudioAs } from './supabaseUser.js';

// A recording is handled in two requests, so the app can show the transcript while the analysis runs:
// /api/transcribe (AssemblyAI speech-to-text) and /api/analyze (Gemini, from that transcript).

// The Gemini models to try, in order. The busiest one goes last, so a busy spell costs as little time as
// possible. Set GEMINI_MODELS (comma-separated) to change them; GEMINI_MODEL and GEMINI_FALLBACK_MODEL,
// if set instead, still work as a first and second choice.
const DEFAULT_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-flash-lite-latest', // an alias Google keeps current, so it survives model retirements
  'gemini-3.5-flash',
];
const fromEnv = (value?: string) => (value || '').split(',').map((m) => m.trim()).filter(Boolean);
const MODELS = [
  ...new Set(
    fromEnv(process.env.GEMINI_MODELS).length
      ? fromEnv(process.env.GEMINI_MODELS)
      : process.env.GEMINI_MODEL?.trim()
        ? [...fromEnv(process.env.GEMINI_MODEL), ...fromEnv(process.env.GEMINI_FALLBACK_MODEL)]
        : DEFAULT_MODELS
  ),
];
const MODEL = MODELS[0];

// The keys come only from the server's environment (.env.local), never from the browser
const assemblyAIKey = () => process.env.ASSEMBLYAI_API_KEY?.trim() || '';
const geminiKey = () => process.env.GEMINI_API_KEY?.trim() || '';
const NO_ASSEMBLYAI_KEY = 'No AssemblyAI API key is set. Add ASSEMBLYAI_API_KEY to .env.local on the server and restart the app.';
const NO_GEMINI_KEY = 'No Gemini API key is set. Add GEMINI_API_KEY to .env.local on the server and restart the app.';

// Busy or briefly failing; worth retrying
function isTemporaryError(err: any): boolean {
  const status = Number(err?.status);
  const message = String(err?.message || '');
  return (
    [500, 502, 503, 504, 529].includes(status) ||
    /\b(500|502|503|504)\b|UNAVAILABLE|overloaded|high demand|DEADLINE_EXCEEDED|try again later/i.test(message)
  );
}

function isQuotaError(err: any): boolean {
  return Number(err?.status) === 429 || /\b429\b|RESOURCE_EXHAUSTED|exceeded your current quota/i.test(String(err?.message || ''));
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Each request must finish before the hosting platform cuts it off (Vercel: maxDuration 300 s in
// vercel.json), so it gets this much time in total, leaving room to send the reply
const REQUEST_BUDGET_MS = Number(process.env.ANALYSIS_TIME_BUDGET_MS) || 270_000;
// A single Gemini call that has not answered after this long is treated as busy and retried/switched
const ATTEMPT_TIMEOUT_MS = 120_000;
// Don't start an attempt with less time than this left; it would only be cut off
const MIN_ATTEMPT_MS = 20_000;

class TimeoutError extends Error {
  status = 504;
  constructor() {
    super('DEADLINE_EXCEEDED: Gemini did not answer in time');
  }
}

// A model this key cannot use: a wrong or retired name, or one not open to this account
function isUnavailableModel(err: any): boolean {
  return Number(err?.status) === 404 || /NOT_FOUND|is not found|no longer available|not supported for/i.test(String(err?.message || ''));
}

// Pauses before going round the list again, when every model was busy
const ROUND_PAUSES_MS = [3000, 8000];

// Tries each model in order, moving to the next the moment one is busy, out of quota, too slow or
// unavailable; when all of them were busy, pauses and goes round again. Everything stays within
// `deadline` (a Date.now() timestamp), so the request ends with a clear message instead of a 504.
// Any other error, such as a rejected key or schema, stops at once: another model would not help.
async function withRetry<T>(run: (model: string, signal: AbortSignal) => Promise<T>, deadline: number): Promise<T> {
  let lastError: unknown = new TimeoutError();
  let usable = MODELS;
  for (let round = 0; round <= ROUND_PAUSES_MS.length && usable.length; round++) {
    if (round > 0) {
      const wait = ROUND_PAUSES_MS[round - 1] + Math.round(Math.random() * 500);
      if (deadline - Date.now() < wait + MIN_ATTEMPT_MS) break;
      console.warn(`Every Gemini model was busy; trying again in ${wait} ms`);
      await sleep(wait);
    }
    const stillUsable: string[] = [];
    for (const model of usable) {
      const remaining = deadline - Date.now();
      if (remaining < MIN_ATTEMPT_MS) throw lastError;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), Math.min(ATTEMPT_TIMEOUT_MS, remaining));
      try {
        return await run(model, controller.signal);
      } catch (err: any) {
        const error = controller.signal.aborted ? new TimeoutError() : err;
        if (isUnavailableModel(error)) {
          console.error(`Gemini model ${model} cannot be used with this key; skipping it:`, String(error?.message || error));
          // Its message is kept only if nothing better comes along
          if (lastError instanceof TimeoutError) lastError = error;
          continue;
        }
        if (!isTemporaryError(error) && !isQuotaError(error)) throw error;
        lastError = error;
        stillUsable.push(model);
        console.warn(`Gemini (${model}) is ${isQuotaError(error) ? 'out of quota' : 'busy'}; trying the next model`);
      } finally {
        clearTimeout(timer);
      }
    }
    usable = stillUsable;
  }
  throw lastError;
}

// Used only if Gemini turns the enforced schema down: the same shape, described in the prompt instead
const SCHEMA_AS_TEXT = `Return one JSON object with exactly this structure. It is given as a JSON Schema: the type of each field, its allowed values, and what it should contain.
${JSON.stringify(ANALYSIS_SCHEMA)}`;

// True when the request failed because of the schema itself rather than the key, quota or transcript
function isSchemaRejection(err: any): boolean {
  const message = String(err?.message || '');
  return /INVALID_ARGUMENT|response_?json_?schema|schema|too many states/i.test(message) && !/API key/i.test(message);
}

// AssemblyAI's errors, as one clear sentence
function describeTranscriptionError(err: any): string {
  const status = Number(err?.status);
  const message = String(err?.message || '');
  if (status === 401 || /invalid api key|unauthori|authentication/i.test(message)) {
    return 'The AssemblyAI API key was rejected. Check ASSEMBLYAI_API_KEY in .env.local.';
  }
  if (status === 402 || /insufficient|balance|credit|payment/i.test(message)) {
    return 'The AssemblyAI account is out of credit. Add credit or a payment method in the AssemblyAI dashboard.';
  }
  if (status === 429) return 'AssemblyAI is limiting requests right now. Please try again in a minute.';
  if (status >= 500) return 'AssemblyAI is having trouble right now. Please try again in a few minutes.';
  return message || 'The recording could not be transcribed.';
}

// Gemini reports problems as long JSON; turn them into one clear sentence
function describeGeminiError(err: any): string {
  const message = String(err?.message || '');
  if (/API key not valid|API_KEY_INVALID|PERMISSION_DENIED|UNAUTHENTICATED/i.test(message)) {
    return 'The Gemini API key was rejected. Check GEMINI_API_KEY in .env.local.';
  }
  if (isTemporaryError(err)) {
    return 'Gemini is very busy right now and did not respond after several tries. This usually clears within a few minutes; please try again shortly.';
  }
  if (isQuotaError(err)) {
    return 'The Gemini API key has run out of quota. Check your plan and billing with Google.';
  }
  if (/NOT_FOUND|is not found|not supported/i.test(message)) {
    return `The Gemini model is not available for this API key (${message.slice(0, 200)}). Check GEMINI_MODELS.`;
  }
  return message || 'The consultation could not be analyzed.';
}

// Client accepts audio files up to 45MB; base64 encoding inflates that by ~4/3
const MAX_AUDIO_BYTES = 45 * 1024 * 1024;
const MAX_BODY_BYTES = Math.ceil((MAX_AUDIO_BYTES * 4) / 3) + 1024 * 1024;
// A transcript longer than this is not a consultation (about ten hours of talk)
const MAX_TRANSCRIPT_CHARS = 600_000;

// Helper to parse JSON body with large payload support
function readJsonBody(req: IncomingMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalSize = 0;
    const MAX_SIZE = MAX_BODY_BYTES;

    req.on('data', (chunk) => {
      totalSize += chunk.length;
      if (totalSize > MAX_SIZE) {
        reject(new Error('Audio file exceeds the maximum supported size of 45MB.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        if (!raw) {
          resolve({});
          return;
        }
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(new Error('Invalid JSON payload in request body'));
      }
    });

    req.on('error', (err) => reject(err));
  });
}

function sendJson(res: ServerResponse, statusCode: number, data: any) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
  });
  res.end(JSON.stringify(data));
}

const SYSTEM_INSTRUCTION = `You are MeetMind AI, a multilingual assistant that analyzes recorded patient consultations for an eye clinic.
You are given the transcript of the recording, one line per turn: its time, its speaker, and what was said. Extract what the clinic needs to follow up with this patient.
Supported languages: English, Hindi, and Hinglish (conversations where speakers switch between Hindi and English within the same sentence).

CRITICAL RULES:
1. TRANSCRIPT:
- The transcript is machine-made. Read past small recognition mistakes, but never invent anything that was not said.
- speakerNames: one entry per speaker in the transcript. label is the speaker exactly as written in the transcript (e.g. "Speaker 1"); name is the person's name if it is said in the conversation (for example "Dr. Sharma", or the patient introducing themselves), otherwise the label unchanged.
- Whenever you refer to a moment (timestamp and seconds), use the time of the transcript line it comes from.

2. SUMMARY:
- Executive summary of the consultation in two or three sentences.
- Key discussion topics with one-sentence summaries and bullet points.
- Outcomes: what was concluded.
- Concise bullet-point overview for fast skimming: 3 to 6 points, each under about 15 words.
- Avoid unsupported conclusions.

3. TASKS & ACTION ITEMS:
- Extract ONLY tasks explicitly or strongly implied by the conversation.
- If no owner is mentioned, assign "Unassigned".
- If no deadline is stated, set dueDate to "Not specified" and set isExplicitDeadline to false.
- If a deadline WAS explicitly mentioned (e.g. "by Thursday", "October 24th"), set dueDate and set isExplicitDeadline to true.
- Whenever the deadline can be resolved to a calendar date, also set dueDateISO in YYYY-MM-DD format, counting relative dates ("tomorrow", "Thursday", "in 3 weeks") from today's date given in the prompt. Use null for recurring or open-ended deadlines.
- Assign justified priority ("High", "Medium", "Low") based on urgency discussed.
- Set status to "Pending" by default.
- Include sourceRef pointing to the speaker or timestamp where the task was discussed.

4. CONVERSION TIMELINE:
- Track how likely the patient is to go ahead as the conversation unfolds, on the same 0-100 scale as estimatedConversionChance.
- Give 4 to 12 points in time order: the first at the start of the conversation, then one at each moment the likelihood clearly rose or fell, and the last one equal to estimatedConversionChance.
- Each point needs the timestamp and seconds of the transcript line that caused the change, and a reason of at most 15 words grounded in what was said. Do not invent swings the conversation does not support.

5. CONSULTATION REVIEW:
- This is a clinical consultation at an eye clinic, led by a doctor and sometimes a patient counsellor. It is not a sales call. Review how the doctor or counsellor handled the conversation, as constructive coaching from a senior colleague.
- Judge it on what helps a patient decide well: listening to their complaint, explaining the condition and options clearly, answering fears and questions, being open about cost and insurance, and agreeing a clear next step.
- Sound clinical judgement is never a weakness. Advising against a procedure, recommending the cheaper option, or telling the patient to wait is not a missed opportunity when the reason is clinical.
- overallScore is 0-100. Rate rapport, needsDiscovery, objectionHandling, clarity and closing from 1 (poor) to 5 (excellent).
- summary: two sentences on how the consultation was handled, covering what carried it and what held it back.
- strengths: 2 to 4 specific things that were done well, each grounded in what was said.
- missedOpportunities: 1 to 5 moments where a different response would likely have left the patient better informed, more reassured, or readier to decide. For each give the timestamp and seconds of the transcript line, whatHappened (what was said or left unaddressed), and suggestion (the words the doctor or counsellor could have used instead, written as a direct quote in the language of the conversation and in the voice of whoever was speaking at that moment).
- Suggestions must be honest and patient-first: never propose pressure tactics, false urgency, or medical claims the conversation does not support.

6. LEAD SIGNALS:
- treatment: the one clinic service this conversation is mainly about, chosen from the allowed list. Use "Other" if none fits.
- leadSource: how the patient came to the clinic, only when someone says so (for example "my neighbour had her cataract done here", "I saw your advertisement", "Dr. Gupta referred me"). Otherwise null. Never guess.
- suggestedStage: where this lead stands at the END of the conversation. "Contacted" = an enquiry or call with no appointment yet. "Consultation Booked" = an appointment was fixed but the examination has not happened. "Consultation Completed" = the patient was examined and treatment was discussed, but they have not committed. "Converted" = the patient agreed and a treatment date was booked. null if unclear.
- lossReason: if this patient does not go ahead, the single most likely reason, judged from what they said. null if they showed no real hesitation.

7. PATIENT DETAILS:
- patientDetails is used to file the recording under the right patient record, so a wrong value is worse than none.
- name: the patient's own name only, as said (for example when they introduce themselves or the doctor addresses them). Never the doctor's, counsellor's or a relative's name. null if not said.
- phone: only if the patient's complete phone number is said clearly, as digits only (spoken Hindi or English numbers converted to digits). null if any part is missing or unclear.
- age and gender: only when said or unmistakable; otherwise null.

8. FOLLOW-UP MESSAGE:
- followUpMessage: a short WhatsApp message (under 60 words) from the clinic to the patient, written in the language the patient mostly spoke (Hindi in Devanagari, English, or Hinglish in Latin script).
- Greet them by name if it was said, address their main concern in one sentence, and propose the next step that was agreed (or a sensible one if none was).
- Warm and patient-first: no pressure, no discounts or promises, and no medical claims beyond what was said in the conversation. Sign off as the clinic, not as a person.

Output MUST be strictly valid JSON matching the requested schema. No markdown wrapping outside the JSON.`;

const LANGUAGE_NOTE: Record<string, string> = {
  hi: 'Language preference: Hindi.',
  en: 'Language preference: English.',
};

// The saved transcript, as Gemini reads it: one line per turn
function transcriptText(lines: unknown): string {
  if (!Array.isArray(lines)) return '';
  return lines
    .filter((l: any) => l && typeof l.text === 'string' && l.text.trim())
    .map((l: any) => `[${String(l.timestamp || '00:00')}] ${String(l.speaker || 'Speaker').trim()}: ${l.text.trim()}`)
    .join('\n');
}

export async function handleApiRequest(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const url = req.url?.split('?')[0] || '';

  // Health check
  if (url === '/api/health' && req.method === 'GET') {
    const hasAssemblyAIKey = assemblyAIKey().length > 5;
    const hasGeminiKey = geminiKey().length > 5;
    sendJson(res, 200, {
      status: 'ok',
      hasApiKey: hasAssemblyAIKey && hasGeminiKey,
      hasAssemblyAIKey,
      hasGeminiKey,
      model: MODEL,
      version: '2.0.0',
    });
    return true;
  }

  // Check that both keys work, without transcribing or analyzing anything
  if (url === '/api/test-key' && req.method === 'POST') {
    const problems: string[] = [];
    if (!assemblyAIKey()) problems.push(NO_ASSEMBLYAI_KEY);
    else await checkAssemblyAIKey(assemblyAIKey()).catch((err) => problems.push(describeTranscriptionError(err)));
    if (!geminiKey()) problems.push(NO_GEMINI_KEY);
    else await checkGeminiKey(geminiKey(), MODEL).catch((err) => problems.push(describeGeminiError(err)));
    sendJson(res, problems.length ? 400 : 200, problems.length ? { ok: false, error: problems.join(' ') } : { ok: true, source: 'server', model: MODEL });
    return true;
  }

  // Step 1: the recording becomes a transcript
  if (url === '/api/transcribe' && req.method === 'POST') {
    const deadline = Date.now() + REQUEST_BUDGET_MS;
    const key = assemblyAIKey();
    let transcriptId = '';
    try {
      const { audioBase64, mimeType, languagePreference } = await readJsonBody(req);
      if (!audioBase64 || !mimeType) {
        sendJson(res, 400, { error: 'Missing required audio data (audioBase64 and mimeType are required).' });
        return true;
      }
      if (!key) {
        sendJson(res, 400, { error: NO_ASSEMBLYAI_KEY });
        return true;
      }
      const audio = Buffer.from(audioBase64, 'base64');
      if (audio.length > MAX_AUDIO_BYTES) {
        sendJson(res, 413, { error: 'Audio file exceeds the maximum supported size of 45MB.' });
        return true;
      }

      const transcription = await transcribe(key, audio, String(languagePreference || 'auto'), deadline, (id) => {
        transcriptId = id;
      });
      if (!transcription.utterances.length) {
        sendJson(res, 422, { error: 'No speech was found in this recording. Check that it has the conversation in it.' });
        return true;
      }
      sendJson(res, 200, {
        success: true,
        data: {
          transcript: transcriptForApp(transcription.utterances),
          languageCode: transcription.languageCode || null,
          durationSeconds: transcription.durationSeconds || null,
        },
      });
      return true;
    } catch (err: any) {
      console.error('Error in /api/transcribe:', err);
      sendJson(res, err instanceof AssemblyAIError && err.status === 422 ? 422 : 500, { error: describeTranscriptionError(err) });
      return true;
    } finally {
      // The clinic keeps its own copy; nothing needs to stay with AssemblyAI
      if (transcriptId) void forget(key, transcriptId);
    }
  }

  // Step 2: Gemini analyses the transcript
  if (url === '/api/analyze' && req.method === 'POST') {
    const deadline = Date.now() + REQUEST_BUDGET_MS;
    const key = geminiKey();
    try {
      const { transcript, filename, languagePreference, languageCode } = await readJsonBody(req);
      const text = transcriptText(transcript);
      if (!text) {
        sendJson(res, 400, { error: 'There is no transcript to analyze.' });
        return true;
      }
      if (text.length > MAX_TRANSCRIPT_CHARS) {
        sendJson(res, 413, { error: 'This transcript is too long to analyze.' });
        return true;
      }
      if (!key) {
        sendJson(res, 400, { error: NO_GEMINI_KEY });
        return true;
      }

      const now = new Date();
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const prompt = `${LANGUAGE_NOTE[languagePreference] || 'Language preference: automatic (English, Hindi or Hinglish).'}
Today's date: ${today} (${now.toLocaleDateString('en-US', { weekday: 'long' })})
File name: "${String(filename || 'meeting-audio').slice(0, 200)}"
${typeof languageCode === 'string' && languageCode ? `Language detected by speech recognition: ${languageCode.slice(0, 10)}\n` : ''}
Transcript:
${text}

Analyze this consultation thoroughly and return the complete JSON object.`;

      const analyze = (enforceSchema: boolean) =>
        withRetry(
          (model, signal) =>
            generate(
              key,
              model,
              SYSTEM_INSTRUCTION,
              enforceSchema ? prompt : `${prompt}\n\n${SCHEMA_AS_TEXT}`,
              enforceSchema ? ANALYSIS_SCHEMA : null,
              signal
            ),
          deadline
        );

      let responseText: string;
      try {
        responseText = await analyze(true);
      } catch (err) {
        if (!isSchemaRejection(err)) throw err;
        console.warn('Gemini rejected the response schema; retrying with it described in the prompt:', err);
        responseText = await analyze(false);
      }

      let data: any;
      try {
        data = JSON.parse(responseText);
      } catch {
        // Fallback cleanup if the model wrapped the JSON in a code block
        data = JSON.parse(responseText.replace(/```json\n?|```/g, '').trim());
      }
      sendJson(res, 200, { success: true, data });
      return true;
    } catch (err: any) {
      console.error('Error in /api/analyze:', err);
      sendJson(res, err instanceof GeminiError && err.status === 400 ? 400 : 500, { error: describeGeminiError(err) });
      return true;
    }
  }

  // Google Drive import: the recordings waiting in the shared folder. Signed-in users only.
  if (url === '/api/drive/files' && req.method === 'GET') {
    if (!(await requestUser(req))) {
      sendJson(res, 401, { error: 'Sign in to see Drive recordings.' });
      return true;
    }
    const problem = driveSetupProblem();
    if (problem) {
      sendJson(res, 200, { success: true, data: { configured: false, problem, files: [] } });
      return true;
    }
    try {
      sendJson(res, 200, { success: true, data: { configured: true, files: await listRecordings() } });
    } catch (err: any) {
      console.error('Error in /api/drive/files:', err?.message || err);
      sendJson(res, 502, { error: err?.message || 'Google Drive could not be read.' });
    }
    return true;
  }

  // Google Drive import: copies one recording into the user's storage and transcribes it. The
  // analysis then runs through /api/analyze, like any other recording.
  if (url === '/api/drive/import' && req.method === 'POST') {
    const deadline = Date.now() + REQUEST_BUDGET_MS;
    const key = assemblyAIKey();
    let transcriptId = '';
    try {
      const user = await requestUser(req);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in to import recordings.' });
        return true;
      }
      const problem = driveSetupProblem();
      if (problem) {
        sendJson(res, 400, { error: `Google Drive import is not set up: ${problem}` });
        return true;
      }
      if (!key) {
        sendJson(res, 400, { error: NO_ASSEMBLYAI_KEY });
        return true;
      }
      const { fileId, recordingId, languagePreference } = await readJsonBody(req);
      if (typeof recordingId !== 'string' || !/^rec-[\w-]{1,80}$/.test(recordingId)) {
        sendJson(res, 400, { error: 'Missing or invalid recording id.' });
        return true;
      }
      const file = await getRecording(String(fileId || ''));
      if (file.size > MAX_AUDIO_BYTES) {
        sendJson(res, 413, { error: `"${file.name}" is larger than 45 MB, the most a recording can be.` });
        return true;
      }
      const audio = await downloadRecording(file.id);
      if (audio.length > MAX_AUDIO_BYTES) {
        sendJson(res, 413, { error: `"${file.name}" is larger than 45 MB, the most a recording can be.` });
        return true;
      }
      const audioPath = await saveAudioAs(user, recordingId, audio, file.mimeType);

      const transcription = await transcribe(key, audio, String(languagePreference || 'auto'), deadline, (id) => {
        transcriptId = id;
      });
      if (!transcription.utterances.length) {
        sendJson(res, 422, { error: `No speech was found in "${file.name}".`, audioPath });
        return true;
      }
      sendJson(res, 200, {
        success: true,
        data: {
          file,
          audioPath,
          transcript: transcriptForApp(transcription.utterances),
          languageCode: transcription.languageCode || null,
          durationSeconds: transcription.durationSeconds || null,
        },
      });
      return true;
    } catch (err: any) {
      console.error('Error in /api/drive/import:', err?.message || err);
      if (err instanceof DriveError) {
        sendJson(res, [400, 403, 404, 415].includes(err.status) ? err.status : 502, { error: err.message });
      } else if (err instanceof AssemblyAIError) {
        sendJson(res, err.status === 422 ? 422 : 500, { error: describeTranscriptionError(err) });
      } else {
        sendJson(res, 500, { error: err?.message || 'The recording could not be imported.' });
      }
      return true;
    } finally {
      if (transcriptId) void forget(key, transcriptId);
    }
  }

  if (url.startsWith('/api/')) {
    sendJson(res, 404, { error: `Unknown API route: ${req.method} ${url}` });
    return true;
  }

  return false;
}
