import { useState } from 'react';
import { AudioLines, CalendarClock, LayoutGrid, UserRound, Users } from 'lucide-react';
import type { AppUser } from './AuthGate';
import { Sidebar, NavItem } from './components/Sidebar';
import { TopNavbar } from './components/TopNavbar';
import { AdminConsole } from './components/admin/AdminConsole';
import type { AdminFocus, AdminPage } from './components/admin/adminNav';
import { useAdminData } from './lib/useAdminData';
import { useShellPreferences } from './lib/useShellPreferences';

const NAV: NavItem<AdminPage>[] = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'accounts', label: 'Accounts', icon: UserRound },
  { id: 'leads', label: 'All leads', icon: Users },
  { id: 'recordings', label: 'All recordings', icon: AudioLines },
  { id: 'follow-ups', label: 'All follow-ups', icon: CalendarClock },
];

// The management console for the admin account: every account's profile, leads, recordings and
// follow-ups, read-only. The admin has no leads or recordings of their own, so the staff
// screens are not part of it.
export default function AdminApp({ user, onSignOut }: { user: AppUser; onSignOut: () => void }) {
  const { isDarkMode, toggleDarkMode, isSidebarCollapsed, toggleSidebar } = useShellPreferences();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const admin = useAdminData();

  const [page, setPage] = useState<AdminPage>('overview');
  const [stack, setStack] = useState<AdminFocus[]>([]);

  const goTo = (next: AdminPage) => {
    setStack([]);
    setPage(next);
  };
  const open = (focus: AdminFocus) =>
    setStack((prev) => {
      // Opening something already open goes back to it instead of stacking a copy
      const at = prev.findIndex((f) => f.kind === focus.kind && f.id === focus.id);
      return at >= 0 ? [...prev.slice(0, at), { ...prev[at], ...focus }] : [...prev, focus];
    });
  const back = () => setStack((prev) => prev.slice(0, -1));
  const updateTop = (patch: Partial<AdminFocus>) =>
    setStack((prev) => (prev.length ? [...prev.slice(0, -1), { ...prev[prev.length - 1], ...patch }] : prev));

  // An opened account belongs to Accounts in the sidebar; anything else to the page it was opened from
  const activeId = stack[0]?.kind === 'account' ? 'accounts' : page;

  return (
    <div
      className={`${isDarkMode ? 'dark' : ''} min-h-screen bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100 flex transition-colors`}
      data-theme={isDarkMode ? 'dark' : 'light'}
    >
      <Sidebar
        items={NAV}
        activeId={activeId}
        onNavigate={(id) => goTo(id as AdminPage)}
        placeLabel="Admin console"
        showReferral={false}
        isDarkMode={isDarkMode}
        onToggleDarkMode={toggleDarkMode}
        isOpenMobile={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapsed={toggleSidebar}
        user={user}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopNavbar
          recordings={admin.data?.recordings || []}
          clients={admin.data?.leads || []}
          searchPlaceholder="Search every account's patients and recordings"
          showNotifications={false}
          onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
          onOpenRecording={(id, transcriptQuery) => open({ kind: 'recording', id, transcriptQuery })}
          onOpenPatient={(id) => open({ kind: 'lead', id })}
          user={user}
          onSignOut={onSignOut}
        />

        <main className="relative flex-1 px-3 pt-4 pb-4 sm:px-4 sm:pb-6 lg:pb-8 max-w-[1440px] w-full mx-auto">
          <AdminConsole
            data={admin.data}
            loading={admin.loading}
            error={admin.error}
            onRefresh={admin.refresh}
            page={page}
            stack={stack}
            onOpen={open}
            onBack={back}
            onGoTo={goTo}
            onUpdateTop={updateTop}
          />
        </main>
      </div>
    </div>
  );
}
