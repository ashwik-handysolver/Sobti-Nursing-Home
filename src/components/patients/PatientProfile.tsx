import React, { useMemo } from 'react';
import { ArrowLeft, ArrowRight, AudioLines, CalendarCheck, Edit2, Mic, Trash2, UploadCloud } from 'lucide-react';
import { ClientLead, MeetingRecording } from '../../types/meeting';
import { suggestLostReason } from '../../utils/lostReasons';
import { describeDue } from '../../utils/tasks';
import { LeadLifecycle } from './LeadLifecycle';
import { LeadSuggestions } from './LeadSuggestions';
import {
  Avatar,
  Card,
  ConversionBadge,
  formatRecordingDate,
  IconButton,
  LeadFlagBadge,
  muted,
  NoRecordingBadge,
  SectionTitle,
  StageBadge,
  TaskRow,
} from '../ui';

interface PatientProfileProps {
  client: ClientLead;
  recordings: MeetingRecording[];
  onBack: () => void;
  backLabel?: string;
  onSelectRecording: (recordingId: string) => void;
  onToggleTaskStatus?: (taskId: string) => void;
  ownerName?: string; // the staff member handling this lead, shown in the admin's clinic view
  // Without these the profile is read-only (the admin's clinic view)
  onEdit?: () => void;
  onDelete?: () => void;
  onUpdate?: (client: ClientLead) => void;
  onUploadRecording?: (mode: 'upload' | 'record') => void;
}

const Detail: React.FC<{ label: string; className?: string; children: React.ReactNode }> = ({
  label,
  className = 'text-sm text-gray-900 dark:text-gray-100 mt-0.5',
  children,
}) => (
  <div className="min-w-0">
    <dt className={muted}>{label}</dt>
    <dd className={className}>{children}</dd>
  </div>
);

export const PatientProfile: React.FC<PatientProfileProps> = ({
  client,
  recordings,
  onBack,
  backLabel = 'Leads',
  onEdit,
  onDelete,
  onUpdate,
  onSelectRecording,
  onUploadRecording,
  onToggleTaskStatus,
  ownerName,
}) => {
  const readOnly = !onUpdate;
  const clientRecordings = useMemo(
    () => recordings.filter((r) => r.clientId === client.id || client.recordingIds.includes(r.id)),
    [client, recordings]
  );

  // All extracted tasks belonging to this patient's consultations
  const clientTasks = useMemo(
    () =>
      clientRecordings.flatMap((r) =>
        r.tasks.map((t) => ({ ...t, recordingId: r.id, recordingTitle: r.title, due: describeDue(t, r.uploadDate) }))
      ),
    [clientRecordings]
  );

  // Conversion estimates across this patient's recordings, oldest first
  const conversionTrend = useMemo(
    () =>
      clientRecordings
        .filter((r) => typeof r.estimatedConversionChance === 'number')
        .sort((a, b) => a.uploadDate.localeCompare(b.uploadDate))
        .map((r) => r.estimatedConversionChance!),
    [clientRecordings]
  );
  const firstChance = conversionTrend[0];
  const latestChance = conversionTrend[conversionTrend.length - 1];

  return (
    <div className="space-y-4">
      <button
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{backLabel}</span>
      </button>

      <Card className="p-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            <Avatar name={client.name} size="lg" />
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">{client.name}</h1>
                <StageBadge stage={client.stage} shape="tag" />
                <LeadFlagBadge flag={client.flag} />
                {clientRecordings.length === 0 && <NoRecordingBadge />}
              </div>
              <p className="text-sm text-gray-700 dark:text-gray-300 mt-1">{client.condition}</p>
              <p className={`${muted} mt-1`}>
                {[
                  client.age ? `${client.age} yrs` : null,
                  client.gender,
                  client.phone,
                  client.email,
                  client.leadSource ? `via ${client.leadSource}` : null,
                  ownerName ? `Handled by ${ownerName}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          </div>

          {!readOnly && (
          <div className="flex items-center gap-1.5 shrink-0">
            {onUploadRecording && (
            <>
            <button
              type="button"
              onClick={() => onUploadRecording('record')}
              title="Record consultation"
              aria-label="Record consultation"
              className="w-9 h-9 rounded-full flex items-center justify-center bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-600/30 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
            >
              <Mic className="w-[18px] h-[18px]" strokeWidth={2.5} />
            </button>
            <button
              type="button"
              onClick={() => onUploadRecording('upload')}
              title="Upload recording"
              aria-label="Upload recording"
              className="w-9 h-9 rounded-full flex items-center justify-center bg-blue-50 hover:bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:hover:bg-blue-500/25 dark:text-blue-300 ring-1 ring-blue-200 dark:ring-blue-500/30 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
            >
              <UploadCloud className="w-[18px] h-[18px]" strokeWidth={2.5} />
            </button>
            <span aria-hidden="true" className="w-px h-6 mx-1 bg-gray-200 dark:bg-gray-700" />
            </>
            )}
            {onEdit && (
              <IconButton onClick={onEdit} title="Edit patient" aria-label="Edit patient">
                <Edit2 className="w-4 h-4" />
              </IconButton>
            )}
            {onDelete && (
              <IconButton tone="danger" onClick={onDelete} title="Delete patient" aria-label="Delete patient">
                <Trash2 className="w-4 h-4" />
              </IconButton>
            )}
          </div>
          )}
        </div>

        <dl className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-5 pt-4 border-t border-gray-100 dark:border-gray-700/60">
          <Detail label="Procedure">{client.procedureName}</Detail>
          <Detail label="Value" className="text-sm text-gray-900 dark:text-gray-100 mt-0.5 tabular-nums">
            {client.procedureValue}
          </Detail>
          <Detail label="Doctor">{client.assignedDoctor.split('(')[0].trim()}</Detail>
          <Detail label="Conversion" className="mt-0.5 flex items-center gap-1.5">
            {conversionTrend.length >= 2 ? (
              <>
                <span className="text-sm text-gray-500 dark:text-gray-400 tabular-nums">{firstChance}%</span>
                <ArrowRight className="w-3.5 h-3.5 text-gray-400" />
                <ConversionBadge value={latestChance} />
                {latestChance !== firstChance && (
                  <span
                    className={`text-xs font-semibold tabular-nums ${
                      latestChance > firstChance
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                    title={`Across ${conversionTrend.length} recordings`}
                  >
                    {latestChance > firstChance ? '+' : ''}
                    {latestChance - firstChance}
                  </span>
                )}
              </>
            ) : (
              <ConversionBadge value={client.conversionChance} />
            )}
          </Detail>
        </dl>

        {(client.conversionIssues?.length > 0 || client.conversionNextStep || client.notes) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 pt-4 border-t border-gray-100 dark:border-gray-700/60">
            {client.conversionIssues?.length > 0 && (
              <div>
                <h3 className={`${muted} font-medium mb-1.5`}>Concerns</h3>
                <ul className="space-y-1.5 text-sm text-gray-800 dark:text-gray-200">
                  {client.conversionIssues.map((issue, idx) => (
                    <li key={idx} className="flex items-start gap-2 leading-snug">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0 mt-1.5" />
                      <span>{issue}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {client.conversionNextStep && (
              <div>
                <h3 className={`${muted} font-medium mb-1.5`}>Next step</h3>
                <p className="text-sm text-gray-800 dark:text-gray-200 leading-snug">{client.conversionNextStep}</p>
              </div>
            )}
            {client.notes && (
              <div className="md:col-span-2">
                <h3 className={`${muted} font-medium mb-1.5`}>Notes</h3>
                <p className="text-sm text-gray-800 dark:text-gray-200 leading-relaxed">{client.notes}</p>
              </div>
            )}
          </div>
        )}
      </Card>

      {onUpdate && <LeadSuggestions client={client} recordings={clientRecordings} onUpdate={onUpdate} />}

      <LeadLifecycle
        client={client}
        lostReasonSuggestion={suggestLostReason(client, clientRecordings)}
        onChange={onUpdate}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <Card as="section" className="p-5">
          <SectionTitle icon={AudioLines}>Recordings</SectionTitle>
          {clientRecordings.length === 0 ? (
            <div className="py-4">
              <p className={muted}>No consultation has been recorded for this patient yet.</p>
            </div>
          ) : (
            <div className="mt-1 divide-y divide-gray-100 dark:divide-gray-700/60">
              {clientRecordings.map((rec) => (
                <button
                  key={rec.id}
                  onClick={() => onSelectRecording(rec.id)}
                  className="w-full flex items-center justify-between gap-3 py-2.5 text-left cursor-pointer group"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                      {rec.title}
                    </div>
                    <div className={`${muted} mt-0.5`}>{formatRecordingDate(rec.uploadDate).date}</div>
                  </div>
                  <ConversionBadge value={rec.estimatedConversionChance} />
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card as="section" className="p-5">
          <SectionTitle icon={CalendarCheck}>Follow-ups</SectionTitle>
          {clientTasks.length === 0 ? (
            <p className={`${muted} py-4`}>No follow-ups.</p>
          ) : (
            <div className="mt-1 divide-y divide-gray-100 dark:divide-gray-700/60">
              {clientTasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  due={task.due}
                  onToggle={onToggleTaskStatus && (() => onToggleTaskStatus(task.id))}
                />
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
