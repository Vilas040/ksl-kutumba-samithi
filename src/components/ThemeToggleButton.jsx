import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../hooks/useTheme';

export default function ThemeToggleButton({ showLabel = false, className = '' }) {
  const { resolvedTheme, toggleTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`group min-w-[44px] min-h-[44px] inline-flex items-center justify-center shrink-0 rounded-control cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ksl-accent)] ${className}`}
    >
      <span className="h-9 min-w-[36px] px-2 rounded-control border border-[var(--ksl-border)] bg-transparent text-[var(--ksl-text-secondary)] group-active:bg-[var(--ksl-surface-muted)] inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors duration-150">
        {isDark ? (
          <Sun className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
        ) : (
          <Moon className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
        )}
        {showLabel ? (
          <span className="hidden sm:inline">{isDark ? 'Light' : 'Dark'}</span>
        ) : null}
      </span>
    </button>
  );
}
