import React from 'react';
import { PartyPopper } from 'lucide-react';
import { FESTIVALS, useFestive, type FestivalKind } from '@handysolver/festive';
import { Dropdown, SwitchTrack } from './ui';

const PREVIEW_OPTIONS = [
  { value: '', label: 'Preview: off' },
  ...(Object.keys(FESTIVALS) as FestivalKind[]).map((kind) => ({
    value: kind,
    label: kind.replace(/(^|-)(\w)/g, (_, dash, letter) => (dash ? ' ' : '') + letter.toUpperCase()),
  })),
];

// The sidebar's "Festive effects" switch, with a festival picker while developing
export const FestiveSettings: React.FC<{ rowClass: string; labelClass: string; isCollapsed: boolean }> = ({
  rowClass,
  labelClass,
  isCollapsed,
}) => {
  const { effectsOn, toggleEffects, previewKind, setPreviewKind } = useFestive();
  return (
    <>
      <button
        onClick={toggleEffects}
        role="switch"
        aria-checked={effectsOn}
        aria-label="Festive effects"
        title={isCollapsed ? 'Festive effects' : undefined}
        className={`${rowClass} justify-between hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors cursor-pointer`}
      >
        <span className="flex items-center gap-3.5">
          <PartyPopper className={`w-5 h-5 shrink-0 ${isCollapsed && effectsOn ? 'md:text-blue-500' : ''}`} />
          <span className={labelClass}>Festive effects</span>
        </span>
        <SwitchTrack checked={effectsOn} className={labelClass} />
      </button>
      {import.meta.env.DEV && (
        <Dropdown
          size="sm"
          aria-label="Preview a festival (development only)"
          value={previewKind}
          onChange={(kind) => setPreviewKind(kind as FestivalKind | '')}
          options={PREVIEW_OPTIONS}
          className={labelClass}
        />
      )}
    </>
  );
};
