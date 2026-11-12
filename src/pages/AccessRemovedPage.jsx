import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldOff } from 'lucide-react';
import BrandMark from '../components/BrandMark';
import { useAuth } from '../hooks/useAuth';

export default function AccessRemovedPage() {
  const { clearBlockedState } = useAuth();
  const navigate = useNavigate();

  function handleBackHome() {
    clearBlockedState();
    navigate('/', { replace: true });
  }

  return (
    <div className="min-h-dvh bg-[#FFFBF5] text-[#231B15] safe-top safe-bottom safe-x px-4 py-8 sm:py-14">
      <div className="w-full max-w-md mx-auto rounded-3xl bg-white border border-[#FECACA] p-6 sm:p-8 shadow-sm text-center space-y-5">
        <div className="flex items-center justify-center gap-2.5">
          <BrandMark sizeClass="w-9 h-9" />
          <span className="font-extrabold text-sm text-[#5C4B3E]">
            KSL Kutumba Samithi
          </span>
        </div>

        <div className="mx-auto w-14 h-14 rounded-2xl bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center">
          <ShieldOff className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="space-y-2 min-w-0">
          <h1 className="text-[clamp(1.45rem,4vw,1.9rem)] font-extrabold text-[#231B15] break-words">
            Access removed
          </h1>
          <p className="text-sm sm:text-base text-[#5C4B3E] leading-relaxed break-words">
            Your account is currently blocked from KSL Kutumba Samithi, and you
            have been signed out. Please contact an admin if you think this is
            a mistake.
          </p>
        </div>

        <div className="pt-1 flex justify-center">
          <button
            type="button"
            onClick={handleBackHome}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#231B15] hover:bg-[#3A2E25] text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Back to Home</span>
          </button>
        </div>
      </div>
    </div>
  );
}

