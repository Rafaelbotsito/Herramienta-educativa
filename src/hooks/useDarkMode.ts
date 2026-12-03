import { useEffect, useState } from 'react';

const STORAGE_KEY = 'unidesk-dark-mode';

function readStoredDarkMode(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
  } catch {
    // Ignore storage errors
  }
  return false;
}

export function useDarkMode() {
  const [isDark, setIsDark] = useState<boolean>(readStoredDarkMode);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_KEY, String(isDark));
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  const toggleDark = () => setIsDark((prev) => !prev);

  return { isDark, setIsDark, toggleDark };
}
