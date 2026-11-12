import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  Coffee,
  IndianRupee,
  LogIn,
  LogOut,
  MapPin,
  MessageCircle,
  Sparkles,
  Users,
} from 'lucide-react';
import FeatureCard from '../components/FeatureCard';
import { useAuth } from '../hooks/useAuth';
import { formatRoleLabel } from '../lib/authHelpers';

const FEATURES = [
  {
    icon: Coffee,
    title: 'Hangouts & Adda',
    description:
      'From impromptu evening filter coffee at the corner Darshini to weekend road trips, keep every Kumaraswamy Layout plan in one place.',
    accentBg: 'bg-[#FDE8DC]',
    accentText: 'text-[#C94F1D]',
    tag: 'Plans',
  },
  {
    icon: IndianRupee,
    title: 'Splitting Expenses',
    description:
      'Log group snacks, dinners, and outings with ease. See who owes whom clearly and settle up smoothly via UPI.',
    accentBg: 'bg-[#DCF2E6]',
    accentText: 'text-[#2D6A4F]',
    tag: 'Fair & easy',
  },
  {
    icon: Camera,
    title: 'Photo Posts',
    description:
      'Share candid snaps, birthday memories, and hangout galleries with the squad—without losing them in noisy chat threads.',
    accentBg: 'bg-[#FEF3C7]',
    accentText: 'text-[#B45309]',
    tag: 'Memories',
  },
  {
    icon: MessageCircle,
    title: 'Group & 1:1 Chat',
    description:
      'Catch up in our own private space with custom KSL sticker packs, shared pics, and one-tap WhatsApp call links.',
    accentBg: 'bg-[#E5ECFA]',
    accentText: 'text-[#2B54A3]',
    tag: 'Inside jokes',
  },
];

export default function LandingPage() {
  const { session, profile, role, loading, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  const friendlyName =
    profile?.display_name?.trim() || session?.user?.email || 'friend';

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="space-y-8 sm:space-y-12">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#FFF1DF] via-[#FFF7EB] to-[#FCE5CE] border border-[#EAD5BC] p-5 sm:p-8 lg:p-10 shadow-xs">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-6 lg:gap-8 items-center">
          <div className="min-w-0 space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/85 border border-[#EAD5BC] text-xs sm:text-sm font-semibold text-[#9A3E17] max-w-full">
              <MapPin
                className="w-4 h-4 shrink-0 text-[#E86A33]"
                aria-hidden="true"
              />
              <span className="truncate">Kumaraswamy Layout, Bengaluru</span>
            </div>

            <div className="space-y-2">
              <p
                lang="kn"
                className="text-sm sm:text-base font-semibold text-[#2D6A4F] break-words"
              >
                ನಮ್ಮ ಕುಮಾರಸ್ವಾಮಿ ಲೇಔಟ್ ಬಳಗ &bull; Namma KSL Crew
              </p>
              <h1 className="text-[clamp(1.85rem,5vw,3rem)] font-extrabold tracking-tight text-[#231B15] leading-[1.12] break-words">
                KSL Kutumba Samithi
              </h1>
            </div>

            <p className="text-base sm:text-lg text-[#4A3A2E] leading-relaxed max-w-2xl break-words">
              Our cozy corner on the internet for the Kumaraswamy Layout friend
              gang—made for hangout plans, splitting chai &amp; dinner bills,
              sharing photo memories, and everyday banter.
            </p>

            {session ? (
              <div className="pt-2 space-y-3">
                <div className="inline-flex flex-wrap items-center gap-2 px-3.5 py-2 rounded-2xl bg-white/90 border border-[#EAD5BC] max-w-full">
                  <span className="text-sm sm:text-base font-extrabold text-[#231B15] break-words">
                    Hi, {friendlyName}
                  </span>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#DCF2E6] text-[#2D6A4F]">
                    {formatRoleLabel(role)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleSignOut}
                    disabled={signingOut}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#231B15] hover:bg-[#3A2E25] disabled:opacity-60 text-white font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{signingOut ? 'Logging out...' : 'Log out'}</span>
                  </button>

                  <a
                    href="#what-we-do"
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#E86A33] hover:bg-[#D55924] text-white font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2 shadow-xs transition-colors"
                  >
                    <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>See what we do</span>
                  </a>
                </div>
              </div>
            ) : (
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <Link
                  to="/login"
                  aria-disabled={loading ? 'true' : undefined}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#231B15] hover:bg-[#3A2E25] text-white font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2 shadow-xs transition-colors"
                >
                  <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Log in</span>
                </Link>

                <a
                  href="#what-we-do"
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#E86A33] hover:bg-[#D55924] text-white font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2 shadow-xs transition-colors"
                >
                  <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>See what we do</span>
                </a>
              </div>
            )}
          </div>

          {/* Warm Community Highlight Card */}
          <div className="min-w-0 rounded-2xl bg-white/85 border border-[#EAD5BC] p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 shrink-0 rounded-xl bg-[#2D6A4F] text-white flex items-center justify-center">
                <Users className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="font-bold text-[#231B15] truncate">
                  Private Friends Circle
                </p>
                <p className="text-xs text-[#6A5749] truncate">
                  ~10&ndash;20 folks &bull; Invite-only
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-center">
              <div className="rounded-xl bg-[#FFF7EC] border border-[#F0E1CE] p-3 min-w-0">
                <p className="text-lg font-extrabold text-[#C94F1D]">100%</p>
                <p className="text-xs text-[#6A5749] break-words">
                  Ad-free &amp; private
                </p>
              </div>
              <div className="rounded-xl bg-[#F1F8F4] border border-[#D4E8DC] p-3 min-w-0">
                <p className="text-lg font-extrabold text-[#2D6A4F]">UPI</p>
                <p className="text-xs text-[#6A5749] break-words">
                  Easy bill splits
                </p>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-[#5C4B3E] leading-relaxed break-words">
              Built just for our group—installable right onto your phone home
              screen with zero noise from random outsiders.
            </p>
          </div>
        </div>
      </section>

      {/* What We Do Section */}
      <section id="what-we-do" className="space-y-4 sm:space-y-6 scroll-mt-20">
        <div className="space-y-1.5 min-w-0">
          <h2 className="text-[clamp(1.35rem,3.5vw,1.85rem)] font-extrabold text-[#231B15] tracking-tight break-words">
            What we do here
          </h2>
          <p className="text-sm sm:text-base text-[#5C4B3E] break-words">
            Everything our Kumaraswamy Layout crew needs in one friendly app.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {FEATURES.map((feature) => (
            <FeatureCard key={feature.title} {...feature} />
          ))}
        </div>
      </section>

      {/* Footer Note */}
      <footer className="rounded-2xl bg-[#FFF7EC] border border-[#EADFD2] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-xs sm:text-sm text-[#6A5749] break-words">
          KSL Kutumba Samithi &bull; Made for our Kumaraswamy Layout crew.
        </p>
        <Link
          to="/health"
          className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#E2D2C0] hover:bg-[#F7EFE4] text-xs sm:text-sm font-semibold text-[#4A3A2E] inline-flex items-center justify-center self-start sm:self-auto shrink-0 transition-colors"
        >
          Check Supabase health &rarr;
        </Link>
      </footer>
    </div>
  );
}
