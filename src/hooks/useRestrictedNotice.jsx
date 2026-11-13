import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Camera, Lock, X } from 'lucide-react';
import { getButtonClasses } from '../components/ui';
import { useScrollLock } from './useScrollLock';

const RestrictedNoticeContext = createContext(null);

export function RestrictedNoticeProvider({ children }) {
  const [notice, setNotice] = useState(null); // { featureName: string, burst: number }
  const [lastBurstId, setLastBurstId] = useState(0);
  const [vibratedTargetKey, setVibratedTargetKey] = useState('');

  const triggerRestricted = useCallback((featureName = 'This feature', targetKey = '') => {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([45, 30, 45]);
      }
    } catch {
      // Ignore unsupported environments
    }

    setLastBurstId((prev) => prev + 1);
    setVibratedTargetKey(targetKey);
    setNotice({ featureName, burst: Date.now() });
  }, []);

  const dismissRestricted = useCallback(() => {
    setNotice(null);
  }, []);

  useEffect(() => {
    if (!notice) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') dismissRestricted();
    };
    window.addEventListener('keydown', onKey);
    useScrollLock(Boolean(notice));

  return () => window.removeEventListener('keydown', onKey);
  }, [notice, dismissRestricted]);

  useScrollLock(Boolean(notice));

  return (
    <RestrictedNoticeContext.Provider
      value={{
        notice,
        lastBurstId,
        vibratedTargetKey,
        triggerRestricted,
        dismissRestricted,
      }}
    >
      {children}

      {notice && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-[var(--ksl-overlay)] backdrop-blur-xs touch-none"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="ksl-restricted-title"
              aria-describedby="ksl-restricted-desc"
              onClick={(e) => {
                if (e.target === e.currentTarget) dismissRestricted();
              }}
              onTouchMove={(e) => {
                if (e.target === e.currentTarget) e.preventDefault();
              }}
            >
              <div className="ksl-pop-in relative w-full max-w-sm rounded-3xl bg-[var(--ksl-surface)] border border-[var(--ksl-border-strong)] shadow-ksl-md p-6 text-center space-y-4 touch-auto overscroll-contain">
                <button
                  type="button"
                  onClick={dismissRestricted}
                  aria-label="Close alert"
                  className="absolute top-3 right-3 min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center text-[var(--ksl-text-muted)] hover:bg-[var(--ksl-surface-muted)] hover:text-[var(--ksl-text-primary)] cursor-pointer"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>

                <div
                  key={notice.burst}
                  className="ksl-lock-vibrate mx-auto w-14 h-14 rounded-2xl bg-[var(--ksl-warn-soft)] text-[var(--ksl-warn-text)] border border-amber-500/30 flex items-center justify-center"
                >
                  <Lock className="w-7 h-7" aria-hidden="true" />
                </div>

                <div className="space-y-2 pt-1">
                  <h2
                    id="ksl-restricted-title"
                    className="font-display text-lg sm:text-xl font-bold text-[var(--ksl-text-primary)]"
                  >
                    Restricted to members only
                  </h2>
                  <p
                    id="ksl-restricted-desc"
                    className="text-sm text-[var(--ksl-text-secondary)] leading-relaxed break-words"
                  >
                    <span className="font-semibold text-[var(--ksl-text-primary)]">
                      {notice.featureName}
                    </span>{' '}
                    is private to approved KSL Kutumba Samithi members. As a visitor,
                    you can view photo posts.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                  <Link
                    to="/posts"
                    onClick={dismissRestricted}
                    className={getButtonClasses({
                      variant: 'primary',
                      size: 'md',
                      fullWidth: true,
                    })}
                  >
                    <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>View posts</span>
                  </Link>
                  <button
                    type="button"
                    onClick={dismissRestricted}
                    className={getButtonClasses({
                      variant: 'secondary',
                      size: 'md',
                      fullWidth: true,
                    })}
                  >
                    OK
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </RestrictedNoticeContext.Provider>
  );
}

export function useRestrictedNotice() {
  const ctx = useContext(RestrictedNoticeContext);
  if (!ctx) {
    return {
      notice: null,
      lastBurstId: 0,
      vibratedTargetKey: '',
      triggerRestricted: () => {},
      dismissRestricted: () => {},
    };
  }
  return ctx;
}

