import { useState } from 'react';
import { applyTheme, getStoredTheme, type Theme } from '../utils/theme';

/** Current theme and a toggle that saves the choice. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(getStoredTheme);
  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    setTheme(next);
  };
  return { theme, toggleTheme };
}
