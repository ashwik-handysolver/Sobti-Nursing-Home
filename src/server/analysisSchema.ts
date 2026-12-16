// The exact shape Gemini's analysis must come back in, as a JSON Schema. Passing it to the model means a
// reply can't come back half-formed; the descriptions double as instructions for each field.
// The transcript is not part of it: that comes from AssemblyAI's speech-to-text.
//
// Server files are also compiled as a Vercel function, so their local imports need the ".js" extension.
import { CLINIC_PROCEDURES, LEAD_SOURCES } from '../data/clinic.js';
import { LOST_REASONS } from '../utils/lostReasons.js';

type Schema = Record<string, unknown>;

const str = (description: string): Schema => ({ type: 'string', description });
const optionalStr = (description: string): Schema => ({ type: ['string', 'null'], description });
const int = (description: string): Schema => ({ type: 'integer', description });
const bool = (description: string): Schema => ({ type: 'boolean', description });
const list = (items: Schema, description?: string): Schema => ({ type: 'array', items, ...(description ? { description } : {}) });
const strings = (description: string): Schema => list({ type: 'string' }, description);
const choice = (options: readonly string[], description: string, nullable = false): Schema =>
  nullable
    ? { type: ['string', 'null'], enum: [...options, null], description }
    : { type: 'string', enum: [...options], description };
// Every property is listed as required, as strict structured output asks; optional ones can be null
const obj = (properties: Record<string, Schema>, description?: string): Schema => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
  ...(description ? { description } : {}),
});

const moment = {
  timestamp: str('Timestamp of the transcript line, e.g. "01:16"'),
  seconds: int('The same moment in seconds from the start'),
};

export const ANALYSIS_SCHEMA: Schema = obj({
  detectedLanguage: str('e.g. English, Hindi, or Hinglish - Hindi & English bilingual'),
  speakerNames: list(
    obj({
      label: str('The speaker exactly as written in the transcript, e.g. "Speaker 1"'),
      name: str('Their name if it is said in the conversation, otherwise the label unchanged'),
    }),
    'One entry for each speaker in the transcript'
  ),
  summary: obj({
    executiveSummary: str('Two or three sentences on what the consultation covered and how it ended'),
    keyTopics: list(
      obj({
        title: str('Topic title'),
        summary: str('One-sentence explanation'),
        bullets: strings('Supporting points'),
      })
    ),
    outcomes: strings('What was concluded'),
    quickBulletOverview: strings('3 to 6 short points for fast skimming'),
  }),
  tasks: list(
    obj({
      id: str('"task-1", "task-2", …'),
      description: str('The action to take'),
      owner: str('Person responsible, or "Unassigned"'),
      priority: choice(['High', 'Medium', 'Low'], 'Based on the urgency discussed'),
      dueDate: str('The deadline as stated, or "Not specified"'),
      dueDateISO: optionalStr('YYYY-MM-DD when the deadline resolves to a calendar date, otherwise null'),
      isExplicitDeadline: bool('true only if a deadline was actually stated'),
      status: choice(['Pending'], 'Always "Pending"'),
      sourceRef: str('Who raised it and when, e.g. "Speaker 1 at 00:15"'),
    })
  ),
  consultationType: str('e.g. Cataract Evaluation, LASIK Refractive Consult, Glaucoma Review, Retina Check'),
  salespersonName: str('Name of the doctor or patient counsellor who led the conversation, or empty string'),
  estimatedConversionChance: int('0-100: how likely the patient is to go ahead with treatment at this clinic'),
  pitchAnalysis: obj({
    overallScore: int('0-100'),
    summary: str('Two sentences on how the consultation was handled'),
    ratings: obj({
      rapport: int('1-5'),
      needsDiscovery: int('1-5'),
      objectionHandling: int('1-5'),
      clarity: int('1-5'),
      closing: int('1-5'),
    }),
    strengths: strings('2 to 4 specific things done well'),
    missedOpportunities: list(
      obj({
        ...moment,
        whatHappened: str('What was said or left unaddressed'),
        suggestion: str('What the doctor or counsellor could have said instead, as a direct quote'),
      })
    ),
  }),
  conversionTimeline: list(
    obj({
      ...moment,
      score: int('0-100 likelihood of going ahead at this moment'),
      reason: str('At most 15 words on what was said that set or moved the likelihood'),
    })
  ),
  conversionFactors: obj({
    positive: strings('What counts in favour, e.g. "Strong motivation to stop wearing glasses"'),
    negative: strings('What counts against, e.g. "Waiting for insurance pre-authorization"'),
  }),
  conversionBarriers: list(
    obj({
      id: str('"b-1", "b-2", …'),
      category: choice(
        [
          'Price / Affordability',
          'Procedure Hesitation',
          'Information Request',
          'Unanswered Questions',
          'Timing / Availability',
          'Unclear Next Step',
          'Other',
        ],
        'The kind of concern'
      ),
      description: str('The specific concern, explained clearly'),
      supportingExcerpt: optionalStr('Exact or near-exact quote from the conversation showing it, or null'),
      isExplicit: bool('true if the patient said it outright, false if inferred'),
    })
  ),
  patientGoal: str('Why the patient contacted or visited the clinic'),
  procedureDiscussed: str('Name and details of the procedure or service discussed'),
  patientHesitation: str('Key hesitation, fear or unanswered question the patient expressed, or empty string'),
  agreedNextSteps: strings('Clear next steps agreed during the conversation, most important first'),
  followUpMessage: str('Short WhatsApp message to the patient in their language, addressing their main concern and the next step'),
  patientDetails: obj(
    {
      name: optionalStr("The patient's full name as said in the conversation, or null. Never the doctor's or counsellor's name"),
      phone: optionalStr("The patient's phone number, digits only, only if all of it is said clearly; otherwise null"),
      age: { type: ['integer', 'null'], description: "The patient's age if said, otherwise null" },
      gender: choice(['Male', 'Female', 'Other'], "The patient's gender if clear from the conversation, otherwise null", true),
    },
    'Who the patient is, from what was said. Used to file the recording under the right patient, so never guess'
  ),
  leadSignals: obj({
    treatment: choice([...CLINIC_PROCEDURES, 'Other'], 'The clinic service this conversation is mainly about'),
    leadSource: choice(LEAD_SOURCES, 'How the patient came to the clinic; null unless someone says so', true),
    suggestedStage: choice(
      ['Contacted', 'Consultation Booked', 'Consultation Completed', 'Converted'],
      'Where this lead stands at the end of the conversation; null if unclear',
      true
    ),
    lossReason: choice(
      LOST_REASONS.filter((reason) => reason !== 'Unknown'),
      'If this patient does not go ahead, the most likely reason; null if they showed no real hesitation',
      true
    ),
  }),
});
