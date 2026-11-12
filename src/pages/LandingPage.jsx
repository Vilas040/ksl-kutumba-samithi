import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  IndianRupee,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Users,
} from 'lucide-react';
import FeatureCard from '../components/FeatureCard';
import { Badge, Card, getButtonClasses } from '../components/ui';
import { LANDING_CONTENT } from '../content/landing';
import { useAuth } from '../hooks/useAuth';
import { formatRoleLabel } from '../lib/authHelpers';

const FEATURE_VISUALS = {
  posts: {
    icon: Camera,
    accentBg: 'bg-[var(--ksl-saffron-soft)]',
    accentText: 'text-[var(--ksl-saffron-text)]',
  },
  chat: {
    icon: MessageCircle,
    accentBg: 'bg-[var(--ksl-info-soft)]',
    accentText: 'text-[var(--ksl-info-text)]',
  },
  expenses: {
    icon: IndianRupee,
    accentBg: 'bg-[var(--ksl-teal-soft)]',
    accentText: 'text-[var(--ksl-teal-text)]',
  },
  profiles: {
    icon: Phone,
    accentBg: 'bg-[var(--ksl-warn-soft)]',
    accentText: 'text-[var(--ksl-warn-text)]',
  },
};

function TerraceKaapiIllustration() {
  return (
    <svg
      viewBox="0 0 120 96"
      className="w-24 h-20 shrink-0 mx-auto sm:mx-0"
      aria-hidden="true"
    >
      {/* Decorative warm Bengaluru kolam backdrop */}
      <circle
        cx="60"
        cy="48"
        r="40"
        fill="var(--ksl-saffron-soft)"
        stroke="var(--ksl-border)"
        strokeWidth="2"
      />
      <circle
        cx="60"
        cy="48"
        r="31"
        fill="none"
        stroke="var(--ksl-saffron-text)"
        strokeWidth="1.5"
        strokeDasharray="4 4"
        opacity="0.45"
      />
      {/* Filter kaapi steam */}
      <path
        d="M49 27 C47 22 52 20 51 15 M60 26 C58 21 63 19 62 14 M71 27 C69 22 74 20 73 15"
        fill="none"
        stroke="var(--ksl-saffron-text)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {/* Tumbler */}
      <path
        d="M44 33 H76 L72 60 H48 Z"
        fill="var(--ksl-surface)"
        stroke="var(--ksl-saffron-text)"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Davara saucer */}
      <path
        d="M36 60 H84 C82 69 73 73 60 73 C47 73 38 69 36 60 Z"
        fill="var(--ksl-teal-soft)"
        stroke="var(--ksl-teal-text)"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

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
    <div className="space-y-6 sm:space-y-10">
      {/* Hero & Header (tuned so Notice Box + Primary CTA stay visible without scrolling on 360x640) */}
      <Card
        as="section"
        variant="hero"
        padding="p-4 sm:p-7 lg:p-9"
        className="relative overflow-hidden"
      >
        {/* Subtle original geometric motif on wider screens */}
        <svg
          viewBox="0 0 180 180"
          className="pointer-events-none hidden sm:block absolute -right-8 -top-8 w-44 h-44 opacity-20"
          aria-hidden="true"
        >
          <circle
            cx="90"
            cy="90"
            r="72"
            fill="none"
            stroke="var(--ksl-saffron-text)"
            strokeWidth="2"
            strokeDasharray="6 6"
          />
          <circle
            cx="90"
            cy="90"
            r="52"
            fill="none"
            stroke="var(--ksl-teal-text)"
            strokeWidth="2"
          />
          <circle cx="90" cy="90" r="10" fill="var(--ksl-saffron-text)" />
        </svg>

        <div className="relative space-y-3.5 sm:space-y-5 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--ksl-surface)]/95 border border-[var(--ksl-border)] text-xs font-semibold text-[var(--ksl-saffron-text)] max-w-full shadow-ksl-sm">
              <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{LANDING_CONTENT.locationBadge}</span>
            </span>
            <span
              lang="kn"
              className="text-xs sm:text-sm font-bold text-[var(--ksl-teal-text)] break-words"
            >
              {LANDING_CONTENT.kannadaTagline}
            </span>
          </div>

          <h1 className="text-[clamp(1.42rem,5.4vw,2.65rem)] font-extrabold tracking-tight text-[var(--ksl-text)] leading-[1.12] break-words">
            {LANDING_CONTENT.fullName}
          </h1>

          {/* Clear Members-Only Notice Box — directly under header, visible above fold at 360x640 */}
          <div
            role="note"
            aria-label={LANDING_CONTENT.noticeBox.badge}
            className="rounded-2xl bg-[var(--ksl-surface)]/95 border-2 border-[var(--ksl-saffron)]/45 p-3 sm:p-4 shadow-ksl-sm flex items-start gap-3"
          >
            <span
              className="w-8 h-8 rounded-xl bg-[var(--ksl-warn-soft)] text-[var(--ksl-warn-text)] flex items-center justify-center shrink-0 mt-0.5"
              aria-hidden="true"
            >
              <Lock className="w-4 h-4" />
            </span>
            <div className="min-w-0 space-y-0.5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--ksl-warn-text)]">
                {LANDING_CONTENT.noticeBox.badge}
              </p>
              <p className="text-xs sm:text-sm font-semibold text-[var(--ksl-text)] leading-snug break-words">
                {LANDING_CONTENT.noticeBox.text}
              </p>
            </div>
          </div>

          {/* Primary Action */}
          {session ? (
            <div className="pt-1 space-y-3">
              <div className="inline-flex flex-wrap items-center gap-2 px-3.5 py-2 rounded-2xl bg-[var(--ksl-surface)]/95 border border-[var(--ksl-border)] max-w-full shadow-ksl-sm">
                <span className="text-sm sm:text-base font-extrabold text-[var(--ksl-text)] break-words">
                  {LANDING_CONTENT.cta.signedInPrefix} {friendlyName}
                </span>
                <Badge variant="teal">{formatRoleLabel(role)}</Badge>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  to="/posts"
                  className={getButtonClasses({ variant: 'primary', size: 'md' })}
                >
                  <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{LANDING_CONTENT.cta.browsePostsLabel}</span>
                </Link>

                <Link
                  to="/members"
                  className={getButtonClasses({ variant: 'secondary', size: 'md' })}
                >
                  <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{LANDING_CONTENT.cta.browseMembersLabel}</span>
                </Link>

                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={signingOut}
                  className={getButtonClasses({ variant: 'subtle', size: 'md' })}
                >
                  <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {signingOut
                      ? LANDING_CONTENT.cta.signingOutLabel
                      : LANDING_CONTENT.cta.signOutLabel}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="pt-1 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <Link
                  to="/login"
                  aria-disabled={loading ? 'true' : undefined}
                  className={getButtonClasses({
                    variant: 'primary',
                    size: 'lg',
                    className: 'w-full sm:w-auto sm:min-w-[200px]',
                  })}
                >
                  <LogIn className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>{LANDING_CONTENT.cta.primaryLabel}</span>
                </Link>
              </div>
              <p className="text-xs text-[var(--ksl-text-muted)] font-medium break-words">
                {LANDING_CONTENT.cta.otpNote}
              </p>
            </div>
          )}
        </div>
      </Card>

      {/* (a) Why this site exists */}
      <Card as="section" padding="p-5 sm:p-7">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
          <TerraceKaapiIllustration />
          <div className="min-w-0 space-y-2.5">
            <div className="space-y-1">
              <h2 className="text-[clamp(1.25rem,3.5vw,1.6rem)] font-extrabold text-[var(--ksl-text)] tracking-tight break-words">
                {LANDING_CONTENT.whyExists.heading}
              </h2>
              <p className="text-xs sm:text-sm font-semibold text-[var(--ksl-saffron-text)] break-words">
                {LANDING_CONTENT.whyExists.subtitle}
              </p>
            </div>
            <div className="space-y-2 text-sm sm:text-base text-[var(--ksl-text-muted)] leading-relaxed break-words">
              {LANDING_CONTENT.whyExists.body.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {/* (b) What you can do */}
      <section id="what-you-can-do" className="space-y-4">
        <div className="space-y-1 min-w-0">
          <h2 className="text-[clamp(1.25rem,3.5vw,1.6rem)] font-extrabold text-[var(--ksl-text)] tracking-tight break-words">
            {LANDING_CONTENT.whatYouCanDo.heading}
          </h2>
          <p className="text-sm text-[var(--ksl-text-muted)] break-words">
            {LANDING_CONTENT.whatYouCanDo.subtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
          {LANDING_CONTENT.whatYouCanDo.cards.map((card) => {
            const visuals = FEATURE_VISUALS[card.id] || FEATURE_VISUALS.posts;
            return (
              <FeatureCard
                key={card.id}
                icon={visuals.icon}
                title={card.title}
                description={card.description}
                tag={card.tag}
                accentBg={visuals.accentBg}
                accentText={visuals.accentText}
              />
            );
          })}
        </div>
      </section>

      {/* (c) Who can join + (d) CTA repeat on phones */}
      <Card
        as="section"
        variant="subtle"
        padding="p-5 sm:p-7"
        className="space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[var(--ksl-teal)] text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold text-[var(--ksl-text)] break-words">
              {LANDING_CONTENT.whoCanJoin.heading}
            </h2>
          </div>
          <Badge variant="teal">{LANDING_CONTENT.whoCanJoin.badge}</Badge>
        </div>

        <p className="text-sm sm:text-base text-[var(--ksl-text-muted)] leading-relaxed break-words">
          {LANDING_CONTENT.whoCanJoin.body}
        </p>

        {!session ? (
          <div className="pt-1 flex flex-col sm:flex-row sm:items-center gap-3">
            <Link
              to="/login"
              className={getButtonClasses({
                variant: 'primary',
                size: 'lg',
                className: 'w-full sm:w-auto',
              })}
            >
              <LogIn className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>{LANDING_CONTENT.cta.primaryLabel}</span>
            </Link>
            <p className="text-xs text-[var(--ksl-text-muted)] font-medium break-words">
              {LANDING_CONTENT.cta.otpNote}
            </p>
          </div>
        ) : null}
      </Card>

      {/* (e) Warm Footer */}
      <footer className="rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-ksl-sm">
        <div className="space-y-0.5 min-w-0">
          <p className="text-sm font-extrabold text-[var(--ksl-text)] break-words">
            {LANDING_CONTENT.footer.title}
          </p>
          <p className="text-xs text-[var(--ksl-text-muted)] break-words">
            {LANDING_CONTENT.footer.note}
          </p>
        </div>
        <Link
          to="/health"
          className={getButtonClasses({
            variant: 'secondary',
            size: 'sm',
            className: 'self-start sm:self-auto shrink-0',
          })}
        >
          {LANDING_CONTENT.footer.healthLabel} &rarr;
        </Link>
      </footer>
    </div>
  );
}
