import { useState } from 'react';
import { AlertTriangle, LogOut, RefreshCw } from 'lucide-react';
import BrandMark from '../components/BrandMark';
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
    <div className="min-h-dvh bg-[#FFFBF5] text-[#231B15] safe-top safe-bottom safe-x px-4 py-8 sm:py-14">
      <div className="w-full max-w-md mx-auto rounded-3xl bg-white border border-[#EADFD2] p-6 sm:p-8 shadow-sm text-center space-y-5">
        <div className="flex items-center justify-center gap-2.5">
          <BrandMark sizeClass="w-9 h-9" />
          <span className="font-extrabold text-sm text-[#5C4B3E]">
            KSL Kutumba Samithi
          </span>
        </div>

        <div className="mx-auto w-14 h-14 rounded-2xl bg-[#FEF3C7] text-[#B45309] flex items-center justify-center">
          <AlertTriangle className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="space-y-2 min-w-0">
          <h1 className="text-[clamp(1.35rem,4vw,1.8rem)] font-extrabold text-[#231B15] break-words">
            Couldn&apos;t load your account, try again
          </h1>
          <p className="text-sm sm:text-base text-[#5C4B3E] leading-relaxed break-words">
            We couldn&apos;t finish loading your account details right now. Check
            your internet connection and tap Retry, or log out and sign in again.
          </p>
          {profileError ? (
            <p className="text-xs text-[#8C7461] font-mono">
              Code: {profileError}
            </p>
          ) : null}
        </div>

        <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleRetry}
            disabled={retrying}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#E86A33] hover:bg-[#D55924] disabled:opacity-60 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <RefreshCw
              className={`w-4 h-4 shrink-0 ${retrying ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{retrying ? 'Retrying...' : 'Retry'}</span>
          </button>

          <button
            type="button"
            onClick={signOut}
            disabled={retrying}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FFF7EC] hover:bg-[#F7EAD9] border border-[#E2D2C0] text-[#4A3A2E] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Log out</span>
          </button>
        </div>
      </div>
    </div>
  );
}

