import { LanguageMode, MeetingRecording, PatientDetails, TranscriptSegment } from '../types/meeting';
import { CLINIC_PROCEDURES, LEAD_SOURCES } from '../data/clinic';
import { LEAD_STAGES } from './leads';
import { LOST_REASONS } from './lostReasons';

// Keeps a value only if it is one of the allowed options
const pick = <T extends string>(value: unknown, options: readonly T[]): T | undefined =>
  options.includes(value as T) ? (value as T) : undefined;

// The parts of a recording that come from the AI analysis
export type AnalysisFields = Pick<
  MeetingRecording,
  'detectedLanguage' | 'summary' | 'tasks' | 'plan' | 'decisions'
> &
  Partial<MeetingRecording>;

const blobToBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(blob);
  });

async function post(path: string, body: unknown, signal: AbortSignal | undefined, failure: string) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) {
    const errJson = await response.json().catch(() => ({}));
    throw new Error(errJson.error || `Server error (${response.status}): ${response.statusText}`);
  }
  const resData = await response.json();
  if (!resData.success || !resData.data) throw new Error(resData.error || failure);
  return resData.data;
}

export interface TranscriptionResult {
  transcript: TranscriptSegment[];
  languageCode?: string | null;
  durationSeconds?: number | null;
}

// Step 1: the server has AssemblyAI turn the recording into a transcript
export async function requestTranscript(
  audio: Blob,
  options: { mimeType?: string; languageMode: LanguageMode; signal?: AbortSignal }
): Promise<TranscriptionResult> {
  const data = await post(
    '/api/transcribe',
    {
      audioBase64: await blobToBase64(audio),
      mimeType: options.mimeType || audio.type || 'audio/mp3',
      languagePreference: options.languageMode,
    },
    options.signal,
    'The recording could not be transcribed.'
  );
  return { ...data, transcript: Array.isArray(data.transcript) ? data.transcript : [] };
}

// Step 2: the server has Gemini analyse the transcript, and returns the raw result
export function requestAnalysis(
  transcript: TranscriptSegment[],
  options: { filename: string; languageMode: LanguageMode; languageCode?: string | null; signal?: AbortSignal }
): Promise<any> {
  return post(
    '/api/analyze',
    {
      transcript: transcript.map(({ speaker, timestamp, text }) => ({ speaker, timestamp, text })),
      filename: options.filename,
      languagePreference: options.languageMode,
      languageCode: options.languageCode || undefined,
    },
    options.signal,
    'The consultation could not be analyzed.'
  );
}

// Puts the names Gemini heard ("Dr. Sharma") in place of "Speaker 1"; a speaker without one keeps theirs
export function applySpeakerNames(transcript: TranscriptSegment[], speakerNames: unknown): TranscriptSegment[] {
  if (!Array.isArray(speakerNames)) return transcript;
  const names = new Map<string, string>();
  for (const entry of speakerNames) {
    const label = typeof entry?.label === 'string' ? entry.label.trim() : '';
    const name = typeof entry?.name === 'string' ? entry.name.trim().slice(0, 60) : '';
    if (label && name) names.set(label, name);
  }
  return transcript.map((seg) => (names.has(seg.speaker) ? { ...seg, speaker: names.get(seg.speaker)! } : seg));
}

// The patient's details as the analysis heard them; empty values are left out
function patientDetailsFrom(raw: any): PatientDetails | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 80) : '';
  const phone = typeof raw.phone === 'string' ? raw.phone.replace(/\D/g, '').slice(-12) : '';
  const age = Number.isInteger(raw.age) && raw.age > 0 && raw.age <= 120 ? raw.age : undefined;
  const gender = pick(raw.gender, ['Male', 'Female', 'Other'] as const);
  const details: PatientDetails = {
    ...(name ? { name } : {}),
    ...(phone.length >= 10 ? { phone } : {}),
    ...(age ? { age } : {}),
    ...(gender ? { gender } : {}),
  };
  return Object.keys(details).length ? details : undefined;
}

// Turns the raw result into clean recording fields, dropping anything malformed
export function buildAnalysisFields(
  extracted: any,
  context: { recordingId: string; languageMode: LanguageMode; clientId?: string; filename?: string }
): AnalysisFields {
  const { recordingId, languageMode, clientId } = context;
  const pitch = extracted.pitchAnalysis;

  return {
    detectedLanguage:
      extracted.detectedLanguage ||
      (languageMode === 'hi' ? 'Hindi' : languageMode === 'en' ? 'English' : 'Hinglish / Bilingual'),
    salespersonName: extracted.salespersonName || undefined,
    consultationType: extracted.consultationType || undefined,
    estimatedConversionChance:
      typeof extracted.estimatedConversionChance === 'number' ? extracted.estimatedConversionChance : undefined,
    conversionFactors: extracted.conversionFactors || undefined,
    pitchAnalysis:
      pitch && typeof pitch.overallScore === 'number'
        ? {
            overallScore: Math.max(0, Math.min(100, Math.round(pitch.overallScore))),
            summary: String(pitch.summary || ''),
            ratings: {
              rapport: Number(pitch.ratings?.rapport) || 0,
              needsDiscovery: Number(pitch.ratings?.needsDiscovery) || 0,
              objectionHandling: Number(pitch.ratings?.objectionHandling) || 0,
              clarity: Number(pitch.ratings?.clarity) || 0,
              closing: Number(pitch.ratings?.closing) || 0,
            },
            strengths: Array.isArray(pitch.strengths) ? pitch.strengths.map(String) : [],
            missedOpportunities: Array.isArray(pitch.missedOpportunities)
              ? pitch.missedOpportunities
                  .filter((m: any) => m && m.suggestion)
                  .map((m: any) => ({
                    seconds: Math.max(0, Number(m.seconds) || 0),
                    timestamp: String(m.timestamp || ''),
                    whatHappened: String(m.whatHappened || ''),
                    suggestion: String(m.suggestion),
                  }))
              : [],
          }
        : undefined,
    conversionTimeline: Array.isArray(extracted.conversionTimeline)
      ? extracted.conversionTimeline
          .filter((p: any) => p && typeof p.seconds === 'number' && typeof p.score === 'number')
          .map((p: any) => ({
            seconds: Math.max(0, p.seconds),
            timestamp: String(p.timestamp || ''),
            score: Math.max(0, Math.min(100, Math.round(p.score))),
            reason: String(p.reason || ''),
          }))
          .sort((a: any, b: any) => a.seconds - b.seconds)
      : undefined,
    conversionBarriers: extracted.conversionBarriers || undefined,
    followUpMessage:
      typeof extracted.followUpMessage === 'string' && extracted.followUpMessage.trim()
        ? extracted.followUpMessage.trim()
        : undefined,
    leadSignals: extracted.leadSignals
      ? {
          treatment: pick(extracted.leadSignals.treatment, CLINIC_PROCEDURES),
          leadSource: pick(extracted.leadSignals.leadSource, LEAD_SOURCES),
          suggestedStage: pick(extracted.leadSignals.suggestedStage, LEAD_STAGES),
          lossReason: pick(extracted.leadSignals.lossReason, LOST_REASONS),
        }
      : undefined,
    patientDetails: patientDetailsFrom(extracted.patientDetails),
    patientGoal: extracted.patientGoal || undefined,
    procedureDiscussed: extracted.procedureDiscussed || undefined,
    patientHesitation: extracted.patientHesitation || undefined,
    agreedNextSteps: extracted.agreedNextSteps || undefined,
    summary: extracted.summary || {
      executiveSummary: '',
      keyTopics: [],
      highlights: [],
      challenges: [],
      outcomes: [],
      quickBulletOverview: [],
    },
    tasks: (extracted.tasks || []).map((t: any, idx: number) => ({
      ...t,
      // Model-supplied ids ("task-1") repeat across recordings, so always namespace them
      id: `${recordingId}-task-${idx + 1}`,
      status: t.status || 'Pending',
      dueDateISO: /^\d{4}-\d{2}-\d{2}$/.test(t.dueDateISO || '') ? t.dueDateISO : undefined,
      isExplicitDeadline: Boolean(t.isExplicitDeadline),
      recordingId,
      recordingTitle: context.filename,
      clientId,
    })),
    plan: extracted.plan || {
      objective: '',
      phases: [],
      recommendedNextSteps: [],
      dependenciesAndBlockers: [],
      timelineDetails: [],
      risksAndQuestions: [],
    },
    decisions: (extracted.decisions || []).map((d: any, idx: number) => ({
      ...d,
      id: `${recordingId}-dec-${idx + 1}`,
      status: d.status || 'confirmed',
    })),
  };
}
