import { useTheme } from '../../hooks/useTheme';
import { MoonIcon, SunIcon } from '../ui/icons';

interface ThemeToggleProps {
  className?: string;
}

/** Header button that switches between the dark (default) and light theme. NFR-03 */
export function ThemeToggle({ className = '' }: Readonly<ThemeToggleProps>) {
  const { theme, toggleTheme } = useTheme();
  const toLight = theme === 'dark';
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={toLight ? 'Switch to light theme' : 'Switch to dark theme'}
      title={toLight ? 'Light theme' : 'Dark theme'}
      className={`flex h-header w-12 items-center justify-center text-fg hover:bg-layer-hover ${className}`}
    >
      {toLight ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}
