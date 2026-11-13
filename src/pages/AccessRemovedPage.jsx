import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldOff } from 'lucide-react';
import BrandMark from '../components/BrandMark';
import AuthLayout from '../layouts/AuthLayout';
import { useAuth } from '../hooks/useAuth';

export default function AccessRemovedPage() {
  const { clearBlockedState } = useAuth();
  const navigate = useNavigate();

  function handleBackHome() {
    clearBlockedState();
    navigate('/', { replace: true });
  }

  return (
    <AuthLayout showHome={false}>
      {/* Brand block */}
      <div className="ksl-auth-fade-up-1 flex flex-col items-center text-center mb-5 sm:mb-6">
        <div className="w-14 h-14 rounded-2xl bg-[var(--surface-2)]/90 border border-[var(--border)] shadow-[0_0_24px_rgba(217,142,74,0.22)] flex items-center justify-center p-2.5 mb-2.5">
          <BrandMark sizeClass="w-full h-full" />
        </div>
        <h2 className="text-base sm:text-lg font-bold text-[var(--text)] tracking-tight">
          KSL Kutumba Samithi
        </h2>
        <p className="text-xs text-[var(--muted)] tracking-wide">
          Kumaraswamy Layout &middot; Bengaluru
        </p>
      </div>

      {/* Main card */}
      <div className="ksl-auth-fade-up-2 rounded-[24px] bg-[var(--surface)]/85 border border-[var(--accent-red)]/35 shadow-[0_16px_40px_-12px_rgba(27,20,16,0.25)] backdrop-blur-[8px] p-6 sm:p-8 text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-[var(--accent-red)]/12 text-[var(--accent-red-text)] border border-[var(--accent-red)]/25 flex items-center justify-center">
          <ShieldOff className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="space-y-2 min-w-0">
          <h1 className="text-2xl min-[360px]:text-[28px] font-bold text-[var(--text)] break-words">
            Access removed
          </h1>
          <p className="text-xs sm:text-sm text-[var(--muted)] leading-relaxed break-words">
            Your account is currently blocked from KSL Kutumba Samithi, and you
            have been signed out. Please contact an admin if you think this is
            a mistake.
          </p>
        </div>

        <div className="pt-2 flex justify-center">
          <button
            type="button"
            onClick={handleBackHome}
            className="w-full h-14 rounded-[14px] bg-[var(--surface-2)] border border-[var(--border)] hover:bg-[var(--surface)] text-[var(--text)] font-semibold text-base flex items-center justify-center gap-2 active:scale-[0.98] transition-all min-h-[48px]"
          >
            <ArrowLeft className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Back to Home</span>
          </button>
        </div>
      </div>
    </AuthLayout>
  );
}
