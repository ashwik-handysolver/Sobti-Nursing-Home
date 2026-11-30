import React, { useRef } from 'react';
import { PartyPopper, X } from 'lucide-react';
import { Button, Dropdown, IconButton, SwitchTrack } from '../ui';
import { useFestiveTheme } from './FestiveAtmosphere';
import { FestivalKind, FESTIVALS } from './festivals';

const FLAG = 'linear-gradient(#f97316 33%, #ffffff 33% 67%, #16a34a 67%)';

// The greeting in the top bar. "Celebrate" is a party popper: it fires from where it was pressed.
export const FestiveHeaderBadge: React.FC = () => {
  const { activeFestival, triggerBurst, dismiss } = useFestiveTheme();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const celebrateRef = useRef<HTMLSpanElement>(null);
  if (!activeFestival) return null;
  const { kind, accent, motif, badge, pill } = activeFestival;

  const celebrate = () => {
    // The word "Celebrate" is left out on smaller screens; the whole button stands in for it
    let box = celebrateRef.current?.getBoundingClientRect();
    if (!box?.width) box = buttonRef.current?.getBoundingClientRect();
    if (box) triggerBurst({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
  };

  return (
    <div
      data-festival={kind}
      className={`festive-badge relative flex items-center gap-1 shrink-0 pl-2.5 pr-1.5 lg:pl-4 py-1 rounded-full border-2 shadow-xl backdrop-blur-xl bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-slate-100 text-sm font-semibold whitespace-nowrap ${pill}`}
      style={{ '--festive-accent': accent } as React.CSSProperties}
    >
      <span aria-hidden="true" className="festive-shimmer" />
      <button
        ref={buttonRef}
        type="button"
        onClick={celebrate}
        aria-label={`${badge}. Celebrate`}
        title="Celebrate"
        className="group relative flex items-center gap-2.5 py-0.5 cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-current active:scale-[0.97] transition-transform"
      >
        {motif ? (
          <span aria-hidden="true" className="festive-motif text-base leading-none">
            {motif}
          </span>
        ) : (
          <span aria-hidden="true" className="w-5 h-3.5 rounded-[3px] ring-1 ring-black/20" style={{ background: FLAG }} />
        )}
        <span className="hidden lg:inline">{badge}</span>
        <span
          ref={celebrateRef}
          aria-hidden="true"
          className="hidden xl:inline px-2 py-0.5 rounded-full text-xs bg-slate-900/5 dark:bg-white/10 group-hover:bg-slate-900/10 dark:group-hover:bg-white/20 transition-colors"
        >
          🎉 Celebrate
        </span>
      </button>
      <IconButton
        onClick={dismiss}
        aria-label={`Dismiss ${badge}`}
        className="relative rounded-full! text-current! opacity-60 hover:opacity-100 hover:bg-black/10! dark:hover:bg-white/15!"
      >
        <X className="w-3.5 h-3.5" />
      </IconButton>
    </div>
  );
};

// A Button with the festival's moving border sheen and hover aura; for a page's main call to action
export const FestiveButton: React.FC<React.ComponentProps<typeof Button>> = ({ className = '', ...props }) => {
  const { activeFestival, buttonGlow } = useFestiveTheme();
  return <Button {...props} className={`${activeFestival ? 'festive-cta' : ''} ${buttonGlow} ${className}`} />;
};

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
  const { effectsOn, toggleEffects, previewKind, setPreviewKind } = useFestiveTheme();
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
