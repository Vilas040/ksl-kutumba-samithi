import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { resolveBackNavigation } from '../../lib/navigationHelpers';

/**
 * SubPageHeader - Shared sticky header for secondary in-app pages.
 * Features a 44px back button that uses in-app history when available,
 * falling back to the parent page when opened directly or reloaded.
 *
 * @param {Object} props
 * @param {string|React.ReactNode} props.title - Title displayed next to back button
 * @param {string} [props.fallbackPath='/'] - Fallback route if no prior in-app history exists
 * @param {React.ReactNode} [props.rightSlot=null] - Optional action controls on the right
 * @param {Function} [props.onBack=null] - Optional custom back handler
 * @param {string} [props.className=''] - Extra classes
 */
export default function SubPageHeader({
  title,
  fallbackPath = '/',
  rightSlot = null,
  onBack = null,
  className = '',
}) {
  const navigate = useNavigate();

  const handleBack = () => {
    if (typeof onBack === 'function') {
      onBack();
      return;
    }

    const state = typeof window !== 'undefined' ? window.history?.state : null;
    const action = resolveBackNavigation(state, fallbackPath);

    if (action.type === 'back') {
      navigate(-1);
    } else {
      navigate(action.path, { replace: action.replace });
    }
  };

  return (
    <div
      className={`sticky top-[calc(3.5rem+env(safe-area-inset-top,0px))] md:top-[52px] z-20 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-2 bg-[var(--bg)]/95 backdrop-blur-md border-b border-[var(--border)] mb-4 transition-colors ${className}`}
    >
      <div className="w-full max-w-5xl mx-auto flex items-center justify-between gap-3 min-h-[44px]">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Back"
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[var(--text)] hover:bg-[var(--surface-2)] active:scale-95 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] shrink-0 -ml-1.5"
          >
            <ArrowLeft className="w-5 h-5 shrink-0" aria-hidden="true" />
          </button>

          <h1 className="font-display font-bold text-base sm:text-lg text-[var(--text)] truncate">
            {title}
          </h1>
        </div>

        {rightSlot ? (
          <div className="flex items-center gap-2 shrink-0">{rightSlot}</div>
        ) : null}
      </div>
    </div>
  );
}
