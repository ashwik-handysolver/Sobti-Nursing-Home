import { useEffect, useState } from 'react';

// v2: earlier versions saved the theme on every visit, so v1 does not tell us what anyone chose
const STORAGE_KEY_THEME = 'meetmind_theme_v2';
const STORAGE_KEY_SIDEBAR = 'meetmind_sidebar_collapsed_v1';

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {}
};

// Day/dark mode and the collapsed sidebar, remembered in this browser; shared by the staff app
// and the admin console
export function useShellPreferences() {
  // Day mode unless dark mode was switched on here
  const [isDarkMode, setIsDarkMode] = useState(() => read(STORAGE_KEY_THEME) === 'dark');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => read(STORAGE_KEY_SIDEBAR) === '1');

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDarkMode);
    root.setAttribute('data-theme', isDarkMode ? 'dark' : 'light');
    document.body.classList.toggle('dark', isDarkMode);
  }, [isDarkMode]);

  // Only an explicit switch is remembered
  const toggleDarkMode = () =>
    setIsDarkMode((prev) => {
      write(STORAGE_KEY_THEME, prev ? 'light' : 'dark');
      return !prev;
    });

  const toggleSidebar = () =>
    setIsSidebarCollapsed((prev) => {
      write(STORAGE_KEY_SIDEBAR, prev ? '0' : '1');
      return !prev;
    });

  return { isDarkMode, toggleDarkMode, isSidebarCollapsed, toggleSidebar };
}
