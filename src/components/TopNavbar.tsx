import React from 'react';
import { Menu } from 'lucide-react';
import { ClientLead, MeetingRecording } from '../types/meeting';
import { GlobalSearch } from './GlobalSearch';
import { NotificationsMenu } from './NotificationsMenu';
import { UserMenu } from './UserMenu';
import { IconButton } from './ui';
import { FestiveHeaderBloom, FestiveSurface, useFestiveTheme } from './festive/FestiveAtmosphere';
import { FestiveHeaderBadge } from './festive/FestiveControls';
import { FestiveGarland } from './festive/FestiveGarland';
import type { AppUser } from '../AuthGate';

interface TopNavbarProps {
  recordings: MeetingRecording[];
  clients: ClientLead[];
  onOpenMobileMenu: () => void;
  onOpenRecording: (recordingId: string, transcriptQuery?: string) => void;
  onOpenPatient: (patientId: string) => void;
  onToggleTaskStatus?: (taskId: string) => void;
  onOpenFollowUps?: () => void;
  onOpenSettings?: () => void;
  user: AppUser;
  onSignOut: () => void;
  searchPlaceholder?: string;
  showNotifications?: boolean; // the bell lists the user's own follow-ups, so the clinic view leaves it out
}

export const TopNavbar: React.FC<TopNavbarProps> = ({
  recordings,
  clients,
  onOpenMobileMenu,
  onOpenRecording,
  onOpenPatient,
  onToggleTaskStatus,
  onOpenFollowUps,
  onOpenSettings,
  user,
  onSignOut,
  searchPlaceholder,
  showNotifications = true,
}) => {
  const { activeFestival } = useFestiveTheme();

  return (
  // The page-coloured strip keeps scrolling content from showing above the floating bar
  <div className="sticky top-0 z-30 px-3 sm:px-4 pt-3 bg-gray-50 dark:bg-gray-900">
    <FestiveHeaderBloom />
    <header
      className={`relative isolate flex items-center gap-2 sm:gap-3 pl-2 pr-3 sm:px-4 py-2 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-lg shadow-gray-900/5 dark:shadow-black/30 ${
        activeFestival ? '[&_input:focus]:border-[var(--festive-accent)]' : ''
      }`}
      style={activeFestival ? ({ '--festive-accent': activeFestival.accent } as React.CSSProperties) : undefined}
    >
      <FestiveSurface />
      <IconButton onClick={onOpenMobileMenu} aria-label="Open menu" className="md:hidden p-2">
        <Menu className="w-5 h-5" />
      </IconButton>

      <GlobalSearch
        recordings={recordings}
        clients={clients}
        onOpenRecording={onOpenRecording}
        onOpenPatient={onOpenPatient}
        placeholder={searchPlaceholder}
      />

      <FestiveHeaderBadge />

      <div className="ml-auto flex items-center gap-1.5 sm:gap-3 shrink-0">
        {showNotifications && onToggleTaskStatus && onOpenFollowUps && (
          <NotificationsMenu
            recordings={recordings}
            clients={clients}
            onToggleTaskStatus={onToggleTaskStatus}
            onOpenRecording={onOpenRecording}
            onViewAll={onOpenFollowUps}
          />
        )}
        <UserMenu user={user} onOpenSettings={onOpenSettings} onSignOut={onSignOut} />
      </div>
      <FestiveGarland />
    </header>
  </div>
  );
};
