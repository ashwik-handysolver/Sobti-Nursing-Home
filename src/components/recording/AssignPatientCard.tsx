import React, { useMemo, useState } from 'react';
import { UserSearch } from 'lucide-react';
import type { ClientLead, MeetingRecording } from '../../types/meeting';
import { likelyPatient } from '../../utils/matchPatient';
import { validateName, validatePhone } from '../../utils/validation';
import { Button, Card, Dropdown, Field, TextInput, muted } from '../ui';

export type PatientChoice = { clientId: string } | { name: string; phone: string };

interface AssignPatientCardProps {
  recording: MeetingRecording;
  clients: ClientLead[];
  onAssign: (choice: PatientChoice) => void;
}

// Shown on an imported recording when no phone number said which patient it belongs to
export const AssignPatientCard: React.FC<AssignPatientCardProps> = ({ recording, clients, onAssign }) => {
  const suggested = useMemo(() => likelyPatient(clients, recording), [clients, recording]);
  const [mode, setMode] = useState<'existing' | 'new'>(clients.length ? 'existing' : 'new');
  const [clientId, setClientId] = useState(suggested?.id || '');
  const [name, setName] = useState(recording.patientDetails?.name || '');
  const [phone, setPhone] = useState(recording.patientDetails?.phone || '');
  const [errors, setErrors] = useState<{ name?: string | null; phone?: string | null }>({});

  const options = useMemo(
    () => [
      { value: '', label: 'Choose a patient…' },
      ...[...clients]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((c) => ({ value: c.id, label: c.phone ? `${c.name} · ${c.phone}` : c.name })),
    ],
    [clients]
  );

  const create = () => {
    const next = { name: validateName(name), phone: validatePhone(phone) };
    setErrors(next);
    if (!next.name && !next.phone) onAssign({ name: name.trim(), phone: phone.trim() });
  };

  return (
    <Card className="p-4 space-y-3 border-amber-300 dark:border-amber-700">
      <div className="flex items-start gap-3">
        <UserSearch className="w-5 h-5 mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
        <div className="space-y-1">
          <p className="text-sm font-medium text-gray-900 dark:text-gray-100">Which patient is this?</p>
          <p className={muted}>
            This recording was imported from Google Drive, but no phone number was found in its file name or the
            conversation{recording.patientDetails?.name ? ` (the patient's name sounded like "${recording.patientDetails.name}")` : ''}.
            Choose the patient or add a new one.
          </p>
        </div>
      </div>

      <div className="flex gap-2">
        <Button size="sm" variant={mode === 'existing' ? 'primary' : 'outline'} onClick={() => setMode('existing')} disabled={!clients.length}>
          Existing patient
        </Button>
        <Button size="sm" variant={mode === 'new' ? 'primary' : 'outline'} onClick={() => setMode('new')}>
          New patient
        </Button>
      </div>

      {mode === 'existing' ? (
        <div className="flex flex-col sm:flex-row gap-2">
          <Dropdown size="sm" value={clientId} onChange={setClientId} options={options} className="flex-1" aria-label="Patient" />
          <Button size="sm" disabled={!clientId} onClick={() => onAssign({ clientId })}>
            File under this patient
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-start">
          <Field label="Name" error={errors.name}>
            <TextInput size="sm" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ramesh Chandra" />
          </Field>
          <Field label="Phone number" error={errors.phone}>
            <TextInput size="sm" type="tel" inputMode="tel" maxLength={16} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
          <Button size="sm" className="sm:mt-5" onClick={create}>
            Create patient
          </Button>
        </div>
      )}
    </Card>
  );
};
