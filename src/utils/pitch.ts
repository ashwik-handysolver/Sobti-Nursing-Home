import type { PitchAnalysis } from '../types/meeting';

// The five consultation skills the analysis rates, in the order they are shown
export const PITCH_SKILLS: { key: keyof PitchAnalysis['ratings']; label: string }[] = [
  { key: 'rapport', label: 'Building rapport' },
  { key: 'needsDiscovery', label: 'Understanding needs' },
  { key: 'objectionHandling', label: 'Handling concerns' },
  { key: 'clarity', label: 'Explaining clearly' },
  { key: 'closing', label: 'Agreeing a next step' },
];

export const scoreVerdict = (score: number) =>
  score >= 80 ? 'Strong' : score >= 65 ? 'Solid' : score >= 50 ? 'Mixed' : 'Needs work';

// Below this a consultation is worth the admin listening to
export const LOW_SCORE = 50;
