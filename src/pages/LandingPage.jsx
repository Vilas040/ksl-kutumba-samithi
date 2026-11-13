import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  CalendarPlus,
  Camera,
  Eye,
  IndianRupee,
  KeyRound,
  Lock,
  LogOut,
  MessageCircle,
  Users,
} from 'lucide-react';
import { Badge, getButtonClasses } from '../components/ui';
import { LANDING_CONTENT } from '../content/landing';
import { useAuth } from '../hooks/useAuth';
import { useRestrictedNotice } from '../hooks/useRestrictedNotice';
import { formatRoleLabel, hasRequiredRole } from '../lib/authHelpers';

const SCATTER_POCKETS = [
  { x: 22, y: 22 },
  { x: 52, y: 18 },
  { x: 80, y: 24 },
  { x: 19, y: 52 },
  { x: 50, y: 49 },
  { x: 81, y: 54 },
  { x: 24, y: 80 },
  { x: 53, y: 82 },
  { x: 79, y: 78 },
];

const LAVA_WORDMARK_STYLES = [
  'font-display text-lg sm:text-2xl font-extrabold tracking-tight text-[var(--ksl-text-primary)]',
  'font-sans text-base sm:text-xl font-semibold tracking-tight text-[var(--ksl-text-secondary)]',
  'font-display text-sm sm:text-lg font-bold uppercase tracking-[0.16em] text-[var(--ksl-accent-text)]',
  'font-display text-lg sm:text-2xl italic font-bold text-[var(--ksl-text-primary)]',
  'font-sans text-base sm:text-xl font-extrabold tracking-tight text-[var(--ksl-text-primary)]',
  'font-display text-base sm:text-xl font-semibold tracking-wide text-[var(--ksl-text-secondary)]',
];

function PhotoSphereHero() {
  const tiles = LANDING_CONTENT.samplePhotos || [];
  const { centerPill } = LANDING_CONTENT;

  return (
    <section
      aria-label="KSL Kutumba Samithi photo collage sphere"
      className="relative w-full max-w-[440px] sm:max-w-[500px] mx-auto h-[304px] min-[390px]:h-[328px] sm:h-[388px] flex items-center justify-center"
    >
      {/* Translucent blur square behind the ball covering the orb's full size */}
      <div
        aria-hidden="true"
        data-blur-plate="orb-square"
        className="pointer-events-none absolute w-[288px] min-[390px]:w-[312px] sm:w-[372px] aspect-square rounded-[28px] sm:rounded-[36px] ksl-blur-plate border border-[var(--ksl-border-strong)]/70 shadow-[0_18px_46px_-18px_rgba(15,23,42,0.38)]"
      />

      {/* Subtle single radial backdrop glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-[276px] min-[390px]:w-[300px] sm:w-[356px] aspect-square rounded-full opacity-70"
        style={{
          background:
            'radial-gradient(circle, var(--ksl-accent-soft) 0%, transparent 72%)',
        }}
      />

      {/* Symmetrical 14-tile 3D Geodesic Sphere (single GPU composite animation) */}
      <div
        className="ksl-orb-stage absolute inset-0 flex items-center justify-center pointer-events-none"
        aria-hidden="true"
      >
        <div className="ksl-orb-ring relative w-0 h-0">
          {tiles.map((tile) => (
            <div
              key={tile.id}
              className="ksl-orb-tile absolute left-0 top-0 w-[52px] h-[52px] min-[390px]:w-[58px] min-[390px]:h-[58px] sm:w-[70px] sm:h-[70px] aspect-square rounded-2xl overflow-hidden border border-white/25 shadow-ksl-sm"
              style={{
                transform: `translate3d(-50%, -50%, 0) rotateY(${tile.theta}deg) rotateX(${tile.phi}deg) translateZ(var(--ksl-orb-r))`,
              }}
            >
              <img
                src={tile.src}
                alt={tile.alt}
                loading="eager"
                decoding="async"
                className="w-full h-full object-cover block select-none"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Slim single-line Kannada Pill across equator so the ball stays open */}
      <div className="relative z-20 flex items-center justify-center px-2 w-full">
        <div className="max-w-full rounded-full bg-[var(--ksl-surface)]/95 border border-[var(--ksl-border-strong)] shadow-[0_10px_24px_-8px_rgba(15,23,42,0.34)] px-3.5 py-1.5 sm:px-5 sm:py-2 text-center">
          <h1
            lang="kn"
            className="font-display text-[11.5px] min-[360px]:text-[12.5px] min-[390px]:text-[13.5px] sm:text-base font-semibold leading-tight tracking-normal text-[var(--ksl-text-primary)] whitespace-nowrap"
          >
            {centerPill.kannadaTitle}
          </h1>
        </div>
      </div>
    </section>
  );
}

function MemberAccessButton({ label, disabled }) {
  return (
    <Link
      to="/login?mode=member"
      aria-disabled={disabled ? 'true' : undefined}
      className="group relative inline-flex w-full max-w-[260px] rounded-full p-[1.5px] bg-gradient-to-r from-[#3b82f6] via-[#06b6d4] to-[#10b981] shadow-[0_12px_30px_-8px_rgba(37,99,235,0.52)] hover:shadow-[0_16px_38px_-6px_rgba(37,99,235,0.7)] transition-all duration-200 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ksl-accent)]"
    >
      <span className="relative overflow-hidden w-full min-h-[48px] px-5 py-2.5 rounded-full bg-[var(--ksl-accent)] group-hover:bg-[var(--ksl-accent-hover)] text-[var(--ksl-on-accent)] inline-flex items-center justify-center gap-3 font-display font-bold text-sm sm:text-base transition-colors">
        <span
          aria-hidden="true"
          className="ksl-cta-gleam pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/30 to-transparent"
        />
        <span className="w-7 h-7 rounded-full bg-white/15 inline-flex items-center justify-center shrink-0">
          <KeyRound className="w-4 h-4" aria-hidden="true" />
        </span>
        <span className="whitespace-nowrap">{label}</span>
        <ArrowUpRight
          className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
          aria-hidden="true"
        />
      </span>
    </Link>
  );
}

function createInitialBubbles(pool) {
  const count = Math.min(4, pool.length, SCATTER_POCKETS.length);
  const initialPockets = [0, 5, 3, 8];
  return Array.from({ length: count }, (_, idx) => {
    const pocketIdx = initialPockets[idx % initialPockets.length];
    const pocket = SCATTER_POCKETS[pocketIdx];
    return {
      slot: idx,
      name: pool[idx],
      pocketIdx,
      x: pocket.x,
      y: pocket.y,
      styleIdx: idx,
      durationMs: 4200 + idx * 450,
      delayMs: idx * 650,
      cycle: 0,
    };
  });
}

function MemberLavaWall() {
  const pool = LANDING_CONTENT.amongMembers?.names || [];
  const [bubbles, setBubbles] = useState(() => createInitialBubbles(pool));
  const [reducedMotion, setReducedMotion] = useState(false);
  const respawningTimersRef = useRef(new Set());

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq?.matches) setReducedMotion(true);
    const timers = respawningTimersRef.current;
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
    };
  }, []);

  function handleBubbleEnd(slotIdx) {
    if (reducedMotion || pool.length === 0) return;

    const pauseTimer = window.setTimeout(() => {
      respawningTimersRef.current.delete(pauseTimer);
      setBubbles((prev) => {
        const usedNames = new Set(prev.filter((b) => b.slot !== slotIdx).map((b) => b.name));
        const usedPockets = new Set(
          prev.filter((b) => b.slot !== slotIdx).map((b) => b.pocketIdx)
        );

        const nameCandidates = pool.filter((n) => !usedNames.has(n));
        const nextName =
          nameCandidates.length > 0
            ? nameCandidates[Math.floor(Math.random() * nameCandidates.length)]
            : pool[Math.floor(Math.random() * pool.length)];

        const pocketCandidates = SCATTER_POCKETS.map((_, i) => i).filter(
          (i) => !usedPockets.has(i)
        );
        const nextPocketIdx =
          pocketCandidates.length > 0
            ? pocketCandidates[Math.floor(Math.random() * pocketCandidates.length)]
            : Math.floor(Math.random() * SCATTER_POCKETS.length);

        const base = SCATTER_POCKETS[nextPocketIdx];
        const jitterX = Math.round((Math.random() - 0.5) * 8);
        const jitterY = Math.round((Math.random() - 0.5) * 8);

        return prev.map((b) =>
          b.slot === slotIdx
            ? {
                slot: slotIdx,
                name: nextName,
                pocketIdx: nextPocketIdx,
                x: Math.max(15, Math.min(85, base.x + jitterX)),
                y: Math.max(18, Math.min(84, base.y + jitterY)),
                styleIdx: Math.floor(Math.random() * LAVA_WORDMARK_STYLES.length),
                durationMs: 3800 + Math.floor(Math.random() * 1400),
                delayMs: 0,
                cycle: b.cycle + 1,
              }
            : b
        );
      });
    }, 120 + Math.floor(Math.random() * 320));

    respawningTimersRef.current.add(pauseTimer);
  }

  if (bubbles.length === 0) return null;

  return (
    <section
      aria-label="Among our members"
      data-blur-plate="lava-wall"
      className="w-full max-w-xl mx-auto rounded-3xl ksl-blur-plate border border-[var(--ksl-border-strong)]/70 shadow-ksl-sm px-4 py-6 sm:px-6 text-center space-y-3"
    >
      <div className="space-y-1">
        <p className="ksl-eyebrow">{LANDING_CONTENT.amongMembers.eyebrow}</p>
        <h2 className="font-display text-lg sm:text-2xl font-bold uppercase tracking-tight text-[var(--ksl-text-primary)]">
          {LANDING_CONTENT.amongMembers.heading}
        </h2>
      </div>

      {/* Fixed-height 2D scatter zone: random coordinates + smooth fade & enlarge/shrink */}
      <div className="relative w-full h-[176px] sm:h-[204px] overflow-hidden">
        {bubbles.map((b) => (
          <span
            key={`${b.slot}-${b.cycle}`}
            onAnimationEnd={() => handleBubbleEnd(b.slot)}
            style={{
              left: `${b.x}%`,
              top: `${b.y}%`,
              animationDuration: `${b.durationMs}ms`,
              animationDelay: `${b.delayMs}ms`,
            }}
            className={`ksl-lava-bubble absolute whitespace-nowrap select-none pointer-events-none ${
              LAVA_WORDMARK_STYLES[b.styleIdx % LAVA_WORDMARK_STYLES.length]
            }`}
          >
            {b.name}
          </span>
        ))}
      </div>
    </section>
  );
}

const VISITOR_LOCKED_TILES = [
  { key: 'home-chat', label: 'Chat', icon: MessageCircle },
  { key: 'home-expenses', label: 'Expenses', icon: IndianRupee },
  { key: 'home-members', label: 'Members', icon: Users },
  { key: 'home-organise', label: 'Organise', icon: CalendarPlus },
];

export default function LandingPage() {
  const { session, profile, role, loading, signOut } = useAuth();
  const { lastBurstId, vibratedTargetKey, triggerRestricted } = useRestrictedNotice();
  const [signingOut, setSigningOut] = useState(false);

  const isMemberOrAdmin = hasRequiredRole(role, 'member');
  const isVisitor = Boolean(session) && !isMemberOrAdmin;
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
    <div className="ksl-stagger flex flex-col items-center gap-6 sm:gap-8 pb-4">
      {/* ---------- Symmetric 3D Photo Ball + Pure Kannada Box ---------- */}
      <PhotoSphereHero />

      {/* ---------- Exclusivity Statement & Login Actions ---------- */}
      <section
        data-blur-plate="hero-cta"
        className="w-full max-w-md mx-auto rounded-3xl ksl-blur-plate border border-[var(--ksl-border-strong)]/70 shadow-ksl-sm px-5 py-6 sm:px-7 sm:py-7 text-center space-y-5"
      >
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--ksl-accent-soft)] text-[var(--ksl-accent-text)] text-xs font-semibold">
            <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{LANDING_CONTENT.exclusivity.badge}</span>
          </div>

          <h2 className="font-display text-lg sm:text-2xl font-bold text-[var(--ksl-text-primary)] leading-snug px-1">
            {LANDING_CONTENT.exclusivity.headline}
          </h2>

          <p className="text-xs sm:text-sm text-[var(--ksl-text-secondary)] leading-relaxed px-1">
            {LANDING_CONTENT.exclusivity.detail}
          </p>
        </div>

        {session ? (
          <div className="space-y-3 pt-1 max-w-sm mx-auto">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <p className="text-sm text-[var(--ksl-text-secondary)] truncate">
                  {LANDING_CONTENT.cta.signedInPrefix}{' '}
                  <span className="font-semibold text-[var(--ksl-text-primary)]">
                    {friendlyName}
                  </span>
                </p>
                <Badge variant="teal">{formatRoleLabel(role)}</Badge>
              </div>

              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="min-h-[44px] px-3 rounded-full inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ksl-text-secondary)] hover:text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)] transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {signingOut
                    ? LANDING_CONTENT.cta.signingOutLabel
                    : LANDING_CONTENT.cta.signOutLabel}
                </span>
              </button>
            </div>

            {isVisitor ? (
              <div className="space-y-3">
                <Link
                  to="/posts"
                  className={getButtonClasses({
                    variant: 'primary',
                    size: 'md',
                    fullWidth: true,
                  })}
                >
                  <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{LANDING_CONTENT.cta.browsePostsLabel}</span>
                </Link>

                {/* Blurred & locked members-only shortcuts shown ONLY to visitors */}
                <div className="grid grid-cols-2 gap-2.5">
                  {VISITOR_LOCKED_TILES.map(({ key, label, icon: Icon }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => triggerRestricted(label, key)}
                      aria-label={`${label} (restricted to members only)`}
                      className="relative min-h-[48px] px-3.5 py-2.5 rounded-2xl border border-[var(--ksl-border)] bg-[var(--ksl-surface)] flex items-center justify-center overflow-hidden cursor-pointer hover:border-[var(--ksl-border-strong)] transition-colors"
                    >
                      <span
                        aria-hidden="true"
                        className="flex items-center gap-2 blur-[2.5px] opacity-55 select-none text-xs font-semibold text-[var(--ksl-text-secondary)]"
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{label}</span>
                      </span>
                      <span
                        key={vibratedTargetKey === key ? lastBurstId : 0}
                        className={`absolute inset-0 flex items-center justify-center ${
                          vibratedTargetKey === key ? 'ksl-lock-vibrate' : ''
                        }`}
                      >
                        <span className="w-7 h-7 rounded-full bg-[var(--ksl-surface)]/95 border border-[var(--ksl-border-strong)] text-[var(--ksl-warn-text)] shadow-ksl-sm inline-flex items-center justify-center">
                          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <Link
                  to="/posts"
                  className={getButtonClasses({
                    variant: 'primary',
                    size: 'md',
                    fullWidth: true,
                  })}
                >
                  <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{LANDING_CONTENT.cta.browsePostsLabel}</span>
                </Link>

                <Link
                  to="/members"
                  className={getButtonClasses({
                    variant: 'secondary',
                    size: 'md',
                    fullWidth: true,
                  })}
                >
                  <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{LANDING_CONTENT.cta.browseMembersLabel}</span>
                </Link>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 pt-1">
            <MemberAccessButton
              label={LANDING_CONTENT.cta.primaryLabel}
              disabled={loading}
            />

            <Link
              to="/login?mode=visitor"
              aria-disabled={loading ? 'true' : undefined}
              className={getButtonClasses({
                variant: 'secondary',
                size: 'md',
                className: 'w-full max-w-[260px]',
              })}
            >
              <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{LANDING_CONTENT.cta.visitorLabel}</span>
            </Link>

            <p className="text-xs text-[var(--ksl-text-muted)] pt-0.5">
              {LANDING_CONTENT.cta.otpNote}
            </p>
          </div>
        )}
      </section>

      {/* ---------- Among Our Members Smooth Random Scatter Wall ---------- */}
      <MemberLavaWall />

      {/* ---------- Minimal Footer ---------- */}
      <footer className="pt-1 pb-2 text-center">
        <p
          data-blur-plate="footer"
          className="inline-block rounded-full ksl-blur-plate border border-[var(--ksl-border)]/75 px-4 py-1.5 text-xs text-[var(--ksl-text-muted)]"
        >
          {LANDING_CONTENT.footer.title} &middot; {LANDING_CONTENT.footer.note}
        </p>
      </footer>
    </div>
  );
}
