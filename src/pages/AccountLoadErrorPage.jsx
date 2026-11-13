import { useState } from 'react';
import { AlertTriangle, LogOut, RefreshCw } from 'lucide-react';
import BrandMark from '../components/BrandMark';
import ThemeToggleButton from '../components/ThemeToggleButton';
import { Card, getButtonClasses } from '../components/ui';
import { useAuth } from '../hooks/useAuth';

export default function AccountLoadErrorPage() {
  const { profileError, retryProfile, signOut } = useAuth();
  const [retrying, setRetrying] = useState(false);

  async function handleRetry() {
    if (retrying) return;
    setRetrying(true);
    try {
      await retryProfile();
    } finally {
      setRetrying(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[var(--ksl-bg)] text-[var(--ksl-text-primary)] safe-top safe-bottom safe-x px-4 py-8 sm:py-14">
      <div className="flex justify-end max-w-md mx-auto mb-3">
        <ThemeToggleButton showLabel />
      </div>
      <Card variant="elevated" padding="p-6 sm:p-8" className="w-full max-w-md mx-auto text-center space-y-5">
        <div className="flex items-center justify-center gap-3">
          <BrandMark sizeClass="w-9 h-9" />
          <span className="font-semibold text-sm text-[var(--ksl-text-secondary)]">
            KSL Kutumba Samithi
          </span>
        </div>

        <div className="mx-auto w-14 h-14 rounded-2xl bg-[var(--ksl-warn-soft)] text-[var(--ksl-warn-text)] flex items-center justify-center">
          <AlertTriangle className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="space-y-2 min-w-0">
          <h1 className="text-[clamp(1.35rem,4vw,1.8rem)] font-semibold text-[var(--ksl-text-primary)] break-words">
            Couldn&apos;t load your account, try again
          </h1>
          <p className="text-sm sm:text-base text-[var(--ksl-text-secondary)] leading-relaxed break-words">
            We couldn&apos;t finish loading your account details right now. Check
            your internet connection and tap Retry, or log out and sign in again.
          </p>
          {profileError ? (
            <p className="text-xs text-[var(--ksl-text-muted)] font-mono">
              Code: {profileError}
            </p>
          ) : null}
        </div>

        <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleRetry}
            disabled={retrying}
            className={getButtonClasses({ variant: 'primary' })}
          >
            <RefreshCw
              className={`w-5 h-5 shrink-0 ${retrying ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{retrying ? 'Retrying...' : 'Retry'}</span>
          </button>

          <button
            type="button"
            onClick={signOut}
            disabled={retrying}
            className={getButtonClasses({ variant: 'secondary' })}
          >
            <LogOut className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Log out</span>
          </button>
        </div>
      </Card>
    </div>
  );
}
