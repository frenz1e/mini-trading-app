import { useEffect, useSyncExternalStore } from 'react';

type Theme = 'light' | 'dark';

// Keep the key, its values and what is set on <html> in step with the inline
// script in index.html, which applies the same theme before the first paint.
const storageKey = 'theme';
const darkQuery = '(prefers-color-scheme: dark)';

function readSavedTheme(): Theme | null {
  try {
    const value = localStorage.getItem(storageKey);
    // Any other value is ignored, as if nothing were saved.
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    // Storage can be blocked; the device's setting applies then.
    return null;
  }
}

// The user's choice in this page: the saved one, read once as the page
// loads, then whatever the toggle picks. A choice made in another tab applies
// here from the next load. Kept here as well as saved, the choice lasts until
// the page closes even when localStorage cannot be written.
let choice = readSavedTheme();
const choiceListeners = new Set<() => void>();

function getTheme(): Theme {
  return choice ?? (window.matchMedia(darkQuery).matches ? 'dark' : 'light');
}

function subscribe(onChange: () => void) {
  const deviceSetting = window.matchMedia(darkQuery);
  deviceSetting.addEventListener('change', onChange);
  choiceListeners.add(onChange);
  return () => {
    deviceSetting.removeEventListener('change', onChange);
    choiceListeners.delete(onChange);
  };
}

function setTheme(theme: Theme) {
  choice = theme;
  try {
    localStorage.setItem(storageKey, theme);
  } catch {
    // Not remembered after the page closes; `choice` keeps it until then.
  }
  for (const listener of choiceListeners) {
    listener();
  }
}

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
