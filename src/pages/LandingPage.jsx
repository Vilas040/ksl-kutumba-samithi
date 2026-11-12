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
import { Badge, Card, getButtonClasses } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { formatRoleLabel } from '../lib/authHelpers';

const FEATURES = [
  {
    icon: Coffee,
    title: 'Hangouts & Adda',
    description:
      'From impromptu evening filter coffee at the corner Darshini to weekend road trips, keep every Kumaraswamy Layout plan in one place.',
    accentBg: 'bg-[var(--ksl-saffron-soft)]',
    accentText: 'text-[var(--ksl-saffron-text)]',
    tag: 'Plans',
  },
  {
    icon: IndianRupee,
    title: 'Splitting Expenses',
    description:
      'Log group snacks, dinners, and outings with ease. See who owes whom clearly and settle up smoothly via UPI.',
    accentBg: 'bg-[var(--ksl-teal-soft)]',
    accentText: 'text-[var(--ksl-teal-text)]',
    tag: 'Fair & easy',
  },
  {
    icon: Camera,
    title: 'Photo Posts',
    description:
      'Share candid snaps, birthday memories, and hangout galleries with the squad—without losing them in noisy chat threads.',
    accentBg: 'bg-[var(--ksl-warn-soft)]',
    accentText: 'text-[var(--ksl-warn-text)]',
    tag: 'Memories',
  },
  {
    icon: MessageCircle,
    title: 'Group & 1:1 Chat',
    description:
      'Catch up in our own private space with custom KSL sticker packs, shared pics, and one-tap WhatsApp call links.',
    accentBg: 'bg-[var(--ksl-info-soft)]',
    accentText: 'text-[var(--ksl-info-text)]',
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
      <Card as="section" variant="hero" padding="p-5 sm:p-8 lg:p-10" className="relative overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-6 lg:gap-8 items-center">
          <div className="min-w-0 space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--ksl-surface)]/90 border border-[var(--ksl-border)] text-xs sm:text-sm font-semibold text-[var(--ksl-saffron-text)] max-w-full shadow-ksl-sm">
              <MapPin
                className="w-4 h-4 shrink-0 text-[var(--ksl-saffron-text)]"
                aria-hidden="true"
              />
              <span className="truncate">Kumaraswamy Layout, Bengaluru</span>
            </div>

            <div className="space-y-2">
              <p
                lang="kn"
                className="text-sm sm:text-base font-bold text-[var(--ksl-teal-text)] break-words"
              >
                ನಮ್ಮ ಕುಮಾರಸ್ವಾಮಿ ಲೇಔಟ್ ಬಳಗ &bull; Namma KSL Crew
              </p>
              <h1 className="text-[clamp(1.85rem,5vw,2.95rem)] font-extrabold tracking-tight text-[var(--ksl-text)] leading-[1.12] break-words">
                KSL Kutumba Samithi
              </h1>
            </div>

            <p className="text-base sm:text-lg text-[var(--ksl-text-muted)] leading-relaxed max-w-2xl break-words">
              Our cozy corner on the internet for the Kumaraswamy Layout friend
              gang—made for hangout plans, splitting chai &amp; dinner bills,
              sharing photo memories, and everyday banter.
            </p>

            {session ? (
              <div className="pt-2 space-y-3">
                <div className="inline-flex flex-wrap items-center gap-2 px-3.5 py-2 rounded-2xl bg-[var(--ksl-surface)]/95 border border-[var(--ksl-border)] max-w-full shadow-ksl-sm">
                  <span className="text-sm sm:text-base font-extrabold text-[var(--ksl-text)] break-words">
                    Hi, {friendlyName}
                  </span>
                  <Badge variant="teal">{formatRoleLabel(role)}</Badge>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleSignOut}
                    disabled={signingOut}
                    className={getButtonClasses({ variant: 'secondary' })}
                  >
                    <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{signingOut ? 'Logging out...' : 'Log out'}</span>
                  </button>

                  <a
                    href="#what-we-do"
                    className={getButtonClasses({ variant: 'primary' })}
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
                  className={getButtonClasses({ variant: 'primary' })}
                >
                  <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Log in</span>
                </Link>

                <a
                  href="#what-we-do"
                  className={getButtonClasses({ variant: 'secondary' })}
                >
                  <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>See what we do</span>
                </a>
              </div>
            )}
          </div>

          {/* Warm Community Highlight Card */}
          <div className="min-w-0 rounded-2xl bg-[var(--ksl-surface)]/95 border border-[var(--ksl-border)] p-5 shadow-ksl-sm space-y-4">
            <div className="flex items-center justify-between gap-3 min-w-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 shrink-0 rounded-xl bg-[var(--ksl-teal)] text-white flex items-center justify-center shadow-ksl-sm">
                  <Users className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="font-extrabold text-[var(--ksl-text)] truncate">
                    Private Friends Circle
                  </p>
                  <p className="text-xs text-[var(--ksl-text-muted)] truncate">
                    ~10&ndash;20 folks &bull; Invite-only
                  </p>
                </div>
              </div>

              {/* Original decorative KSL filter-kaapi emblem */}
              <svg
                viewBox="0 0 48 48"
                className="w-10 h-10 shrink-0"
                aria-hidden="true"
              >
                <path
                  d="M17 11 C16 7 20 6 19 3 M24 11 C23 7 27 6 26 3 M31 11 C30 7 34 6 33 3"
                  fill="none"
                  stroke="var(--ksl-saffron-text)"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <path
                  d="M15 16 H33 L30 34 H18 Z"
                  fill="var(--ksl-saffron-soft)"
                  stroke="var(--ksl-saffron-text)"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <path
                  d="M11 34 H37 C36 40 31 42 24 42 C17 42 12 40 11 34 Z"
                  fill="var(--ksl-surface-subtle)"
                  stroke="var(--ksl-border-strong)"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-center">
              <div className="rounded-xl bg-[var(--ksl-saffron-soft)]/70 border border-[var(--ksl-border)] p-3 min-w-0">
                <p className="text-lg font-extrabold text-[var(--ksl-saffron-text)] ksl-num">
                  100%
                </p>
                <p className="text-xs text-[var(--ksl-text-muted)] break-words">
                  Ad-free &amp; private
                </p>
              </div>
              <div className="rounded-xl bg-[var(--ksl-teal-soft)]/70 border border-[var(--ksl-border)] p-3 min-w-0">
                <p className="text-lg font-extrabold text-[var(--ksl-teal-text)]">
                  UPI
                </p>
                <p className="text-xs text-[var(--ksl-text-muted)] break-words">
                  Easy bill splits
                </p>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-[var(--ksl-text-muted)] leading-relaxed break-words">
              Built just for our group—installable right onto your phone home
              screen with zero noise from random outsiders.
            </p>
          </div>
        </div>
      </Card>

      {/* What We Do Section */}
      <section id="what-we-do" className="space-y-4 sm:space-y-6 scroll-mt-20">
        <div className="space-y-1.5 min-w-0">
          <h2 className="text-[clamp(1.35rem,3.5vw,1.85rem)] font-extrabold text-[var(--ksl-text)] tracking-tight break-words">
            What we do here
          </h2>
          <p className="text-sm sm:text-base text-[var(--ksl-text-muted)] break-words">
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
      <footer className="rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-ksl-sm">
        <p className="text-xs sm:text-sm text-[var(--ksl-text-muted)] break-words">
          KSL Kutumba Samithi &bull; Made for our Kumaraswamy Layout crew.
        </p>
        <Link
          to="/health"
          className={getButtonClasses({
            variant: 'secondary',
            size: 'sm',
            className: 'self-start sm:self-auto shrink-0',
          })}
        >
          Check Supabase health &rarr;
        </Link>
      </footer>
    </div>
  );
}
