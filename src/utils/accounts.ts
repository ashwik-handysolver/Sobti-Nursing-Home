import type { Account, AdminData, OwnedLead, OwnedRecording } from '../types/admin';
import { buildConversionOverview, ConversionOverview, inPeriod, leadsInPeriod, PeriodId } from './conversion';
import { PITCH_SKILLS } from './pitch';
import { staleLeads } from './priority';
import { flattenTasks, PatientTask } from './tasks';

// What each account holds and how it is doing, for the admin console

export interface SkillAverage {
  label: string;
  value: number; // average rating, 1-5, one decimal
  count: number; // consultations rated
}

export interface AccountStats {
  account: Account;
  // In the chosen period
  periodLeads: OwnedLead[];
  periodRecordings: OwnedRecording[];
  overview: ConversionOverview;
  avgScore: number | null; // average consultation review score, 0-100
  skills: SkillAverage[];
  weakestSkill: SkillAverage | null;
  // Everything the account holds, whatever the period
  allLeads: OwnedLead[];
  allRecordings: OwnedRecording[];
  allTasks: PatientTask[];
  overdue: number;
  goingCold: number;
  lastActive?: string; // YYYY-MM-DD of their latest lead or recording
}

const average = (values: number[]) =>
  values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null;

export function averageScore(recordings: OwnedRecording[]): number | null {
  const scores = recordings.map((r) => r.pitchAnalysis?.overallScore).filter((s): s is number => typeof s === 'number');
  const avg = average(scores);
  return avg === null ? null : Math.round(avg);
}

export function skillAverages(recordings: OwnedRecording[]): SkillAverage[] {
  const rated = recordings.filter((r) => r.pitchAnalysis?.ratings);
  return PITCH_SKILLS.map(({ key, label }) => {
    const values = rated.map((r) => r.pitchAnalysis!.ratings[key]).filter((v) => typeof v === 'number' && v > 0);
    return { label, value: average(values) ?? 0, count: values.length };
  }).filter((s) => s.count > 0);
}

// The lowest-rated skill, when it clearly trails the strongest one
const weakestOf = (skills: SkillAverage[]) => {
  if (skills.length < 2) return null;
  const sorted = [...skills].sort((a, b) => a.value - b.value);
  return sorted[sorted.length - 1].value - sorted[0].value >= 0.5 ? sorted[0] : null;
};

// Follow-ups across every account, each with the account it belongs to
export type OwnedTask = PatientTask & { ownerId: string };

export function allTasks(data: AdminData): OwnedTask[] {
  const ownerOf = new Map(data.recordings.map((r) => [r.id, r.ownerId]));
  return flattenTasks(data.recordings, data.leads).map((t) => ({ ...t, ownerId: ownerOf.get(t.recordingId) || '' }));
}

export function accountStats(data: AdminData, account: Account, period: PeriodId = 'all'): AccountStats {
  const allLeads = data.leads.filter((l) => l.ownerId === account.id);
  const allRecordings = data.recordings.filter((r) => r.ownerId === account.id);
  const periodLeads = leadsInPeriod(allLeads, period) as OwnedLead[];
  const periodRecordings = allRecordings.filter((r) => inPeriod(r.uploadDate, period));
  const skills = skillAverages(periodRecordings);
  const tasks = flattenTasks(allRecordings, allLeads);
  const lastActive = [
    ...allLeads.flatMap((l) => [l.createdDate, l.lastVisitDate]),
    ...allRecordings.map((r) => r.uploadDate?.slice(0, 10)),
  ]
    .filter(Boolean)
    .sort()
    .pop();

  return {
    account,
    periodLeads,
    periodRecordings,
    overview: buildConversionOverview(periodLeads),
    avgScore: averageScore(periodRecordings),
    skills,
    weakestSkill: weakestOf(skills),
    allLeads,
    allRecordings,
    allTasks: tasks,
    overdue: tasks.filter((t) => t.status !== 'Completed' && t.urgency === 'overdue').length,
    goingCold: staleLeads(allLeads, allRecordings).length,
    lastActive,
  };
}

// Every user account (not the admin's own): most recently active first, then accounts never used, newest first
export function userAccounts(data: AdminData, period: PeriodId = 'all'): AccountStats[] {
  return data.accounts
    .filter((a) => a.role !== 'admin')
    .map((a) => accountStats(data, a, period))
    .sort(
      (a, b) =>
        Number(!a.lastActive) - Number(!b.lastActive) ||
        (b.lastActive || '').localeCompare(a.lastActive || '') ||
        b.account.joined.localeCompare(a.account.joined) ||
        a.account.name.localeCompare(b.account.name)
    );
}

// Accounts with activity in the last week
export const isActiveRecently = (stats: AccountStats, days = 7) => {
  if (!stats.lastActive) return false;
  const since = new Date();
  since.setDate(since.getDate() - days);
  return stats.lastActive >= since.toISOString().slice(0, 10);
};
