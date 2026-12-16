import type { ClientLead, LeadStage, MeetingRecording } from '../types/meeting';
import { CLINIC_PROCEDURES, DEFAULT_DOCTOR, DEFAULT_PROCEDURE } from '../data/clinic';
import { withAnalysis } from './leads';
import { formatPhone, phoneKey, validatePhone } from './validation';

// Files an imported recording under the right patient, by phone number. The number in the file name
// (call-recorder apps put the caller's number there) is exact, so it wins; a number the analysis heard
// is used only when it is a complete, valid mobile number. Without either, nobody is guessed at:
// the recording waits for someone to choose the patient.

// An Indian mobile number in a file name such as "Call_+91 98765 43210_20261216.m4a" or
// "Abhishek(00918285731272)_20261215172618.mp3", as 10 digits. The surrounding digit checks keep
// dates and times ("20261216101530") from being read as one.
const PHONE_IN_NAME = /(?<!\d)(?:(?:\+|00)?91[\s-]?|0)?([6-9]\d{4})[\s-]?(\d{5})(?!\d)/;

// The contact name a call recorder puts before the number: "Ashish Ranjan(7469830008)_2026….mp3".
// Not when the "name" is only the number again, as for callers who aren't saved as contacts.
export function nameFromFileName(fileName: string): string | null {
  const match = fileName.match(/^\s*([^()_\d][^()_]*?)\s*\(\s*[+\d][\d\s+-]*\)/);
  const name = match?.[1].replace(/\s+/g, ' ').trim() || '';
  return name.length >= 2 && /\p{L}/u.test(name) ? name.slice(0, 80) : null;
}

export function phoneFromFileName(fileName: string): string | null {
  const base = fileName.replace(/\.[a-z0-9]{2,5}$/i, '');
  const match = base.match(PHONE_IN_NAME);
  return match ? `${match[1]}${match[2]}` : null;
}

// The 10-digit number to file this recording under, or null
export function recordingPhone(recording: Pick<MeetingRecording, 'importedFrom' | 'filename' | 'patientDetails'>): string | null {
  const fromName = phoneFromFileName(recording.importedFrom?.fileName || recording.filename || '');
  if (fromName) return fromName;
  const heard = recording.patientDetails?.phone || '';
  return heard && !validatePhone(heard) ? phoneKey(heard) : null;
}

export const findByPhone = (clients: ClientLead[], phone: string) =>
  clients.find((c) => c.phone && phoneKey(c.phone) === phoneKey(phone));

export type PatientMatch =
  | { kind: 'existing'; client: ClientLead }
  | { kind: 'new'; phone: string }
  | { kind: 'unknown' };

export function matchPatient(clients: ClientLead[], recording: MeetingRecording): PatientMatch {
  const phone = recordingPhone(recording);
  if (!phone) return { kind: 'unknown' };
  const client = findByPhone(clients, phone);
  return client ? { kind: 'existing', client } : { kind: 'new', phone };
}

// A patient whose name matches what the analysis heard, to suggest when there was no number
export function likelyPatient(clients: ClientLead[], recording: MeetingRecording): ClientLead | undefined {
  const heard = recording.patientDetails?.name?.trim().toLowerCase();
  if (!heard) return undefined;
  const matches = clients.filter((c) => c.name.trim().toLowerCase() === heard);
  return matches.length === 1 ? matches[0] : undefined;
}

const PIPELINE_START: LeadStage = 'Contacted';

// A new patient record built from an analysed recording
export function newPatientFromRecording(
  recording: MeetingRecording,
  details: { name?: string; phone: string }
): ClientLead {
  const today = new Date().toISOString().slice(0, 10);
  const treatment = recording.leadSignals?.treatment;
  const heard = recording.patientDetails;
  const fromFile = recording.importedFrom ? nameFromFileName(recording.importedFrom.fileName) : null;
  const name = details.name?.trim() || fromFile || heard?.name || `Patient ${formatPhone(details.phone)}`;
  const lead: ClientLead = {
    id: `client-${Date.now()}`,
    name,
    phone: details.phone ? formatPhone(details.phone) : '',
    email: '',
    age: heard?.age,
    gender: heard?.gender,
    condition: recording.consultationType || 'General Eye Examination',
    procedureName: treatment && (CLINIC_PROCEDURES as readonly string[]).includes(treatment) ? treatment : DEFAULT_PROCEDURE,
    procedureValue: '',
    numericValue: 0,
    stage: recording.leadSignals?.suggestedStage || PIPELINE_START,
    leadSource: recording.leadSignals?.leadSource,
    assignedDoctor: DEFAULT_DOCTOR,
    createdDate: today,
    lastVisitDate: recording.uploadDate.slice(0, 10) || today,
    notes: recording.importedFrom ? `Created from the Google Drive recording "${recording.importedFrom.fileName}".` : '',
    recordingIds: [recording.id],
    conversionChance: NaN,
    conversionIssues: [],
    conversionNextStep: '',
    urgencyLevel: 'Medium',
  };
  return withAnalysis(lead, recording);
}

// The recording, filed under a patient
export function recordingForPatient(recording: MeetingRecording, client: ClientLead): MeetingRecording {
  const untitled = !recording.clientName && (recording.title === recording.filename || recording.title.startsWith('Imported:'));
  return {
    ...recording,
    clientId: client.id,
    clientName: client.name,
    needsPatient: undefined,
    title: untitled ? `${client.name} – ${recording.consultationType || 'Consultation'}` : recording.title,
    tasks: recording.tasks.map((t) => ({ ...t, clientId: client.id })),
  };
}

// The patient, with the recording added to it
export function patientWithRecording(client: ClientLead, recording: MeetingRecording): ClientLead {
  const withRecording = {
    ...client,
    recordingIds: client.recordingIds.includes(recording.id) ? client.recordingIds : [recording.id, ...client.recordingIds],
    lastVisitDate: recording.uploadDate.slice(0, 10) > (client.lastVisitDate || '') ? recording.uploadDate.slice(0, 10) : client.lastVisitDate,
  };
  return recording.status === 'completed' ? withAnalysis(withRecording, recording) : withRecording;
}
