import { useEffect, useSyncExternalStore } from 'react';

import { getTheme, setTheme, subscribe } from '../store';

/**
 * The current theme: the user's choice, or with none the device's setting,
 * which it follows as it changes. Keeps <html> in step with it.
 */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getTheme);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.style.colorScheme = theme;
  }, [theme]);

  return { theme, setTheme };
}
