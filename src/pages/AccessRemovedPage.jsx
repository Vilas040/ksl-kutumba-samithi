import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldOff } from 'lucide-react';
import BrandMark from '../components/BrandMark';
import ThemeToggleButton from '../components/ThemeToggleButton';
import { Card, getButtonClasses } from '../components/ui';
import { useAuth } from '../hooks/useAuth';

export default function AccessRemovedPage() {
  const { clearBlockedState } = useAuth();
  const navigate = useNavigate();

  function handleBackHome() {
    clearBlockedState();
    navigate('/', { replace: true });
  }

  return (
    <div className="min-h-dvh bg-[var(--ksl-bg)] text-[var(--ksl-text-primary)] safe-top safe-bottom safe-x px-4 py-8 sm:py-14">
      <div className="flex justify-end max-w-md mx-auto mb-3">
        <ThemeToggleButton showLabel />
      </div>
      <Card
        variant="elevated"
        padding="p-6 sm:p-8"
        className="w-full max-w-md mx-auto border-[var(--ksl-danger-border)] text-center space-y-5"
      >
        <div className="flex items-center justify-center gap-3">
          <BrandMark sizeClass="w-9 h-9" />
          <span className="font-semibold text-sm text-[var(--ksl-text-secondary)]">
            KSL Kutumba Samithi
          </span>
        </div>

        <div className="mx-auto w-14 h-14 rounded-2xl bg-[var(--ksl-danger-soft)] text-[var(--ksl-danger-text)] flex items-center justify-center">
          <ShieldOff className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="space-y-2 min-w-0">
          <h1 className="text-[clamp(1.45rem,4vw,1.9rem)] font-semibold text-[var(--ksl-text-primary)] break-words">
            Access removed
          </h1>
          <p className="text-sm sm:text-base text-[var(--ksl-text-secondary)] leading-relaxed break-words">
            Your account is currently blocked from KSL Kutumba Samithi, and you
            have been signed out. Please contact an admin if you think this is
            a mistake.
          </p>
        </div>

        <div className="pt-1 flex justify-center">
          <button
            type="button"
            onClick={handleBackHome}
            className={getButtonClasses({ variant: 'secondary' })}
          >
            <ArrowLeft className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Back to Home</span>
          </button>
        </div>
      </Card>
    </div>
  );
}
