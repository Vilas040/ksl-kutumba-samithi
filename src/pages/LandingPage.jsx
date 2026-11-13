import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Eye,
  KeyRound,
  Lock,
  LogOut,
} from 'lucide-react';
import { Badge, getButtonClasses } from '../components/ui';
import BrandMark from '../components/BrandMark';
import ShortcutTiles from '../components/ShortcutTiles';
import NotificationCarousel from '../components/NotificationCarousel';
import HomeBalanceCard from '../components/HomeBalanceCard';
import OnThisDayCard from '../components/OnThisDayCard';
import NextBirthdayCard from '../components/NextBirthdayCard';
import { LANDING_CONTENT } from '../content/landing';
import { useAuth } from '../hooks/useAuth';
import { formatRoleLabel, hasRequiredRole } from '../lib/authHelpers';

const COLOR_CLASSES = [
  'text-[var(--text)]',
  'text-[var(--primary)]',
  'text-[var(--text)]',
  'text-[var(--muted)]',
];

class PauseableTimer {
  constructor(callback, delay, isInitiallyPaused = false) {
    this.callback = callback;
    this.remaining = Math.max(0, delay);
    this.timerId = null;
    this.startTime = null;
    this.isPaused = isInitiallyPaused;
    if (!isInitiallyPaused) {
      this.resume();
    }
  }

  pause() {
    if (this.isPaused || this.timerId === null) return;
    this.isPaused = true;
    window.clearTimeout(this.timerId);
    this.timerId = null;
    if (this.startTime !== null) {
      this.remaining -= (Date.now() - this.startTime);
      if (this.remaining < 0) this.remaining = 0;
    }
  }

  resume() {
    if (!this.isPaused && this.timerId !== null) return;
    this.isPaused = false;
    this.startTime = Date.now();
    this.timerId = window.setTimeout(() => {
      this.timerId = null;
      this.callback();
    }, Math.max(0, this.remaining));
  }

  clear() {
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
    this.isPaused = true;
  }
}

function HeroBrandCard() {
  const { centerPill } = LANDING_CONTENT;

  return (
    <section
      aria-label="KSL Kutumba Samithi"
      className="w-full max-w-[340px] min-[390px]:max-w-sm md:max-w-[370px] lg:max-w-md mx-auto pt-1 sm:pt-2"
    >
      <div
        data-blur-plate="hero-brand"
        className="rounded-2xl bg-[var(--surface)]/85 border border-[var(--border)] shadow-ksl-sm px-4 py-2.5 sm:px-5 sm:py-3 flex items-center justify-center gap-3 text-center"
      >
        <BrandMark sizeClass="w-8 h-8 sm:w-9 sm:h-9 shrink-0" />
        <div className="min-w-0 text-left">
          <h1
            lang="kn"
            className="font-kannada text-xs min-[360px]:text-sm sm:text-base font-semibold leading-tight text-[var(--text)] tracking-normal truncate"
          >
            {centerPill.kannadaTitle}
          </h1>
          <p className="text-[11px] sm:text-xs text-[var(--muted)] leading-tight tracking-wide font-medium">
            Kumaraswamy Layout &middot; Bengaluru
          </p>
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
      className="group relative inline-flex w-full max-w-[260px] rounded-full p-[1.5px] bg-gradient-to-r from-[var(--primary)] via-[#E5A367] to-[var(--primary)] shadow-[0_8px_20px_-6px_rgba(217,142,74,0.45)] hover:shadow-[0_12px_26px_-6px_rgba(217,142,74,0.6)] transition-all duration-200 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
    >
      <span className="relative overflow-hidden w-full min-h-[44px] sm:min-h-[48px] px-5 py-2.5 rounded-full bg-[var(--primary)] group-hover:opacity-95 text-[var(--on-primary)] inline-flex items-center justify-center gap-3 font-display font-bold text-sm sm:text-base transition-opacity">
        <span
          aria-hidden="true"
          className="ksl-cta-gleam pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent"
        />
        <span className="w-7 h-7 rounded-full bg-black/15 inline-flex items-center justify-center shrink-0">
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

function MemberLavaWall({ names = LANDING_CONTENT.amongMembers?.names || [] }) {
  const pool = names;
  const containerRef = useRef(null);
  const cardRef = useRef(null);
  const runnerElsRef = useRef([]);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== 'undefined' && window.matchMedia?.('(min-width: 640px)').matches
  );

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq?.matches) setReducedMotion(true);
    const handler = (e) => setReducedMotion(e.matches);
    mq?.addEventListener?.('change', handler);
    return () => mq?.removeEventListener?.('change', handler);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia?.('(min-width: 640px)');
    const handler = (e) => setIsDesktop(e.matches);
    mq?.addEventListener?.('change', handler);
    return () => mq?.removeEventListener?.('change', handler);
  }, []);

  const maxActive = isDesktop ? Math.min(5, pool.length) : Math.min(3, pool.length);

  useEffect(() => {
    if (reducedMotion || pool.length <= 1) return;

    const cols = isDesktop ? 3 : 2;
    const rows = 4;
    const totalSlots = cols * rows; // 12 on desktop, 8 on phone
    const allSlotIndices = Array.from({ length: totalSlots }, (_, i) => i);
    const CYCLE_DURATION = 2200; // Slower, calm, continuous pace (enlarge + shrink)
    const staggerInterval = Math.round(CYCLE_DURATION / Math.max(1, maxActive));

    let isTabVisible = typeof document !== 'undefined' ? !document.hidden : true;
    let isIntersecting = true;
    let isGloballyPaused = !isTabVisible || !isIntersecting;
    let lastPoppedSlot = -1;
    const recentNames = [];

    const runners = Array.from({ length: maxActive }, (_, i) => ({
      id: i,
      el: runnerElsRef.current[i],
      currentSlot: -1,
      lastSlot: -1,
      currentName: null,
      lastName: null,
      colorIndex: i,
      activeAnim: null,
      activeTimer: null,
      phase: 'idle',
    }));

    function pickContrastingSlot(availableSlots, refSlot) {
      if (availableSlots.length <= 1 || refSlot < 0) {
        return availableSlots[Math.floor(Math.random() * availableSlots.length)];
      }

      const lastR = Math.floor(refSlot / cols);
      const lastC = refSlot % cols;

      const scored = availableSlots.map((s) => {
        const r = Math.floor(s / cols);
        const c = s % cols;
        const dy = (r - lastR) / rows;
        const dx = (c - lastC) / cols;
        const dist = Math.sqrt(dx * dx + dy * dy);
        return { slot: s, dist };
      });

      // Sort descending by distance from the reference slot
      scored.sort((a, b) => b.dist - a.dist);

      // Prefer slots with high spatial contrast (e.g. opposite corners/quadrants)
      const cutoff = Math.max(1, Math.min(scored.length, Math.ceil(scored.length * 0.55)));
      const topCandidates = scored.slice(0, cutoff);
      const chosen = topCandidates[Math.floor(Math.random() * topCandidates.length)];
      return chosen.slot;
    }

    function pauseAll() {
      isGloballyPaused = true;
      for (const r of runners) {
        if (r.activeAnim && typeof r.activeAnim.pause === 'function') {
          try {
            r.activeAnim.pause();
          } catch {}
        }
        if (r.activeTimer) {
          r.activeTimer.pause();
        }
      }
    }

    function resumeAll() {
      isGloballyPaused = false;
      for (const r of runners) {
        if (r.activeAnim && typeof r.activeAnim.play === 'function') {
          try {
            r.activeAnim.play();
          } catch {}
        }
        if (r.activeTimer) {
          r.activeTimer.resume();
        }
      }
    }

    function clearAll() {
      for (const r of runners) {
        if (r.activeAnim) {
          try {
            r.activeAnim.cancel();
          } catch {}
          r.activeAnim = null;
        }
        if (r.activeTimer) {
          r.activeTimer.clear();
          r.activeTimer = null;
        }
        if (r.el) {
          r.el.style.opacity = '0';
        }
      }
    }

    function runCycle(runner) {
      const el = runner.el;
      if (!el) return;

      if (runner.activeAnim) {
        try {
          runner.activeAnim.cancel();
        } catch {}
        runner.activeAnim = null;
      }

      // 1. Pick name: not currently active on other runners, and avoid recent repetition
      const otherActiveNames = new Set(
        runners.filter((r) => r !== runner && r.currentName).map((r) => r.currentName)
      );
      let nameCandidates = pool.filter((n) => !otherActiveNames.has(n) && n !== runner.lastName);
      if (nameCandidates.length > 2) {
        const fresh = nameCandidates.filter((n) => !recentNames.includes(n));
        if (fresh.length > 0) {
          nameCandidates = fresh;
        }
      }
      if (nameCandidates.length === 0) {
        nameCandidates = pool.filter((n) => !otherActiveNames.has(n));
      }
      if (nameCandidates.length === 0) {
        nameCandidates = pool;
      }
      const nextName = nameCandidates[Math.floor(Math.random() * nameCandidates.length)];

      recentNames.push(nextName);
      if (recentNames.length > 4) {
        recentNames.shift();
      }

      // 2. Pick slot: contrasting from the last popped slot across opposite quadrants
      const otherOccupiedSlots = new Set(
        runners.filter((r) => r !== runner && r.currentSlot >= 0).map((r) => r.currentSlot)
      );
      let slotCandidates = allSlotIndices.filter(
        (s) => !otherOccupiedSlots.has(s) && s !== runner.lastSlot
      );
      if (slotCandidates.length === 0) {
        slotCandidates = allSlotIndices.filter((s) => !otherOccupiedSlots.has(s));
      }
      if (slotCandidates.length === 0) {
        slotCandidates = allSlotIndices;
      }

      const refSlot = lastPoppedSlot >= 0 ? lastPoppedSlot : runner.lastSlot;
      const nextSlot = pickContrastingSlot(slotCandidates, refSlot);
      lastPoppedSlot = nextSlot;

      // 3. Compute slot coordinates with subtle random offset
      const c = nextSlot % cols;
      const r = Math.floor(nextSlot / cols);
      const mx = 6;
      const my = 6;
      const u = (c + 0.5) / cols;
      const v = (r + 0.5) / rows;
      const baseX = mx + u * (100 - 2 * mx);
      const baseY = my + v * (100 - 2 * my);

      const dx = (Math.random() - 0.5) * 6; // +/- 3%
      const dy = (Math.random() - 0.5) * 5; // +/- 2.5%
      const posX = (baseX + dx).toFixed(2);
      const posY = (baseY + dy).toFixed(2);

      // 4. Color from theme tokens
      const colorClass = COLOR_CLASSES[runner.colorIndex % COLOR_CLASSES.length];
      runner.colorIndex++;

      // 5. Update DOM element
      runner.currentName = nextName;
      runner.currentSlot = nextSlot;
      el.textContent = nextName;
      el.title = nextName;
      el.style.left = `${posX}%`;
      el.style.top = `${posY}%`;
      el.className = `ksl-circle-name font-sans font-semibold text-[clamp(1rem,2.5vw,1.5rem)] max-w-[130px] sm:max-w-[160px] truncate block text-center ${colorClass}`;

      // 6. Smooth continuous enlarge and shrink motion at a fixed pace
      // Starts shrinking immediately upon reaching set size (offset 0.5)
      runner.phase = 'running';
      if (typeof el.animate === 'function') {
        const anim = el.animate(
          [
            {
              opacity: 0,
              transform: 'translate3d(-50%, -50%, 0) scale(0.68)',
            },
            {
              opacity: 1,
              transform: 'translate3d(-50%, -50%, 0) scale(1.04)',
              offset: 0.5,
            },
            {
              opacity: 0,
              transform: 'translate3d(-50%, -50%, 0) scale(0.68)',
              offset: 1.0,
            },
          ],
          {
            duration: CYCLE_DURATION,
            easing: 'ease-in-out',
          }
        );
        runner.activeAnim = anim;
        if (isGloballyPaused) {
          try {
            anim.pause();
          } catch {}
        }
        anim.onfinish = () => {
          runner.activeAnim = null;
          el.style.opacity = '0';
          el.style.transform = 'translate3d(-50%, -50%, 0) scale(0.68)';
          try {
            anim.cancel();
          } catch {}

          runner.lastSlot = runner.currentSlot;
          runner.lastName = runner.currentName;
          runner.currentSlot = -1;
          runner.currentName = null;

          // Continuous movement: immediately start next enlarge/shrink cycle
          runCycle(runner);
        };
      } else {
        el.style.opacity = '1';
        el.style.transform = 'translate3d(-50%, -50%, 0) scale(1)';
        runner.activeTimer = new PauseableTimer(
          () => {
            runner.lastSlot = runner.currentSlot;
            runner.lastName = runner.currentName;
            runner.currentSlot = -1;
            runner.currentName = null;
            runCycle(runner);
          },
          CYCLE_DURATION,
          isGloballyPaused
        );
      }
    }

    // Continuous stagger across the full cycle duration for uninterrupted rhythm
    for (const runner of runners) {
      const staggerDelay = runner.id * staggerInterval;
      if (staggerDelay === 0) {
        runCycle(runner);
      } else {
        runner.phase = 'stagger';
        runner.activeTimer = new PauseableTimer(
          () => {
            runCycle(runner);
          },
          staggerDelay,
          isGloballyPaused
        );
      }
    }

    const handleVisibilityChange = () => {
      isTabVisible = !document.hidden;
      const shouldPause = !isTabVisible || !isIntersecting;
      if (shouldPause !== isGloballyPaused) {
        if (shouldPause) {
          pauseAll();
        } else {
          resumeAll();
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    let observer = null;
    if (typeof IntersectionObserver !== 'undefined' && cardRef.current) {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          isIntersecting = entry ? entry.isIntersecting : true;
          const shouldPause = !isTabVisible || !isIntersecting;
          if (shouldPause !== isGloballyPaused) {
            if (shouldPause) {
              pauseAll();
            } else {
              resumeAll();
            }
          }
        },
        { threshold: 0.05 }
      );
      observer.observe(cardRef.current);
    }

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      observer?.disconnect();
      clearAll();
    };
  }, [isDesktop, pool, maxActive, reducedMotion]);

  if (pool.length === 0) return null;

  if (pool.length === 1) {
    return (
      <section
        ref={cardRef}
        aria-label="Among our members"
        data-blur-plate="lava-wall"
        className="w-full max-w-[340px] min-[390px]:max-w-sm md:max-w-[370px] lg:max-w-md mx-auto rounded-3xl bg-[var(--surface)]/90 border border-[var(--border)] shadow-ksl-sm px-4 py-5 sm:px-6 text-center space-y-3"
      >
        <div className="space-y-1">
          <p className="ksl-eyebrow">{LANDING_CONTENT.amongMembers.eyebrow}</p>
          <h2 className="font-display text-base sm:text-xl font-bold uppercase tracking-tight text-[var(--text)]">
            {LANDING_CONTENT.amongMembers.heading}
          </h2>
        </div>
        <div className="relative w-full h-[120px] sm:h-[130px] flex items-center justify-center p-4">
          <span className="font-sans font-semibold text-[clamp(1rem,2.5vw,1.5rem)] text-[var(--text)] truncate max-w-[220px]">
            {pool[0]}
          </span>
        </div>
      </section>
    );
  }

  if (reducedMotion) {
    return (
      <section
        ref={cardRef}
        aria-label="Among our members"
        data-blur-plate="lava-wall"
        className="w-full max-w-[340px] min-[390px]:max-w-sm md:max-w-[370px] lg:max-w-md mx-auto rounded-3xl bg-[var(--surface)]/90 border border-[var(--border)] shadow-ksl-sm px-4 py-5 sm:px-6 text-center space-y-3"
      >
        <div className="space-y-1">
          <p className="ksl-eyebrow">{LANDING_CONTENT.amongMembers.eyebrow}</p>
          <h2 className="font-display text-base sm:text-xl font-bold uppercase tracking-tight text-[var(--text)]">
            {LANDING_CONTENT.amongMembers.heading}
          </h2>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5 py-4 px-2 min-h-[160px]">
          {pool.map((name, i) => (
            <span
              key={name}
              className={`px-3 py-1 rounded-full bg-[var(--surface-2)]/60 border border-[var(--border)] text-sm sm:text-base font-semibold ${
                COLOR_CLASSES[i % COLOR_CLASSES.length]
              }`}
            >
              {name}
            </span>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section
      ref={cardRef}
      aria-label="Among our members"
      data-blur-plate="lava-wall"
      className="w-full max-w-[340px] min-[390px]:max-w-sm md:max-w-[370px] lg:max-w-md mx-auto rounded-3xl bg-[var(--surface)]/90 border border-[var(--border)] shadow-ksl-sm px-4 py-5 sm:px-6 text-center space-y-3"
    >
      <div className="space-y-1">
        <p className="ksl-eyebrow">{LANDING_CONTENT.amongMembers.eyebrow}</p>
        <h2 className="font-display text-base sm:text-xl font-bold uppercase tracking-tight text-[var(--text)]">
          {LANDING_CONTENT.amongMembers.heading}
        </h2>
      </div>

      {/* Screen reader accessible list */}
      <ul className="sr-only">
        {pool.map((name) => (
          <li key={name}>{name}</li>
        ))}
      </ul>

      {/* Fixed-height animated stage with at least 16px padding from edges */}
      <div
        ref={containerRef}
        aria-hidden="true"
        className="relative w-full h-[250px] sm:h-[195px] overflow-hidden select-none p-4"
      >
        {Array.from({ length: maxActive }, (_, i) => (
          <span
            key={i}
            ref={(el) => {
              runnerElsRef.current[i] = el;
            }}
            className="ksl-circle-name font-sans font-semibold text-[clamp(1rem,2.5vw,1.5rem)] max-w-[130px] sm:max-w-[160px] truncate block text-center"
          />
        ))}
      </div>
    </section>
  );
}

export default function LandingPage() {
  const { session, profile, role, loading, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const isMemberOrAdmin = hasRequiredRole(role, 'member');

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
    <div className="ksl-stagger flex flex-col items-center gap-4 pb-6 w-full">
      {session ? (
        <>
          {/* ---------- Logged-in Slim Greeting Row Directly Under Header ---------- */}
          <div className="w-full max-w-[340px] min-[390px]:max-w-sm md:max-w-[720px] mx-auto px-4 sm:px-0">
            <div className="flex items-center justify-between gap-2 min-w-0 py-0.5 sm:py-1">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <p className="text-sm text-[var(--text-secondary)] truncate">
                  {LANDING_CONTENT.cta.signedInPrefix}{' '}
                  <span className="font-semibold text-[var(--text)]">
                    {friendlyName}
                  </span>
                </p>
                <Badge variant="teal">{formatRoleLabel(role)}</Badge>
              </div>

              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="min-h-[44px] px-3 rounded-full inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer shrink-0 disabled:opacity-50"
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

          {/* ---------- Shortcut Tiles (below greeting, above Among our members) ---------- */}
          <ShortcutTiles role={role} />

          {/* ---------- 1. Notification Carousel (members and admins only) ---------- */}
          {isMemberOrAdmin ? <NotificationCarousel /> : null}

          {/* ---------- 2. Balance Card (members and admins only) ---------- */}
          {isMemberOrAdmin ? <HomeBalanceCard /> : null}

          {/* ---------- 3. On This Day (all logged-in roles: visitor, member, admin) ---------- */}
          <OnThisDayCard />

          {/* ---------- 4. Next Birthday (members and admins only) ---------- */}
          {isMemberOrAdmin ? <NextBirthdayCard /> : null}
        </>
      ) : (
        <>
          {/* ---------- KSL Brand Mark + Kannada Tagline Card (logged out only) ---------- */}
          <HeroBrandCard />

          {/* ---------- Exclusivity Statement & Login Actions (logged out only) ---------- */}
          <section
            data-blur-plate="hero-cta"
            className="w-full max-w-[340px] min-[390px]:max-w-sm md:max-w-[370px] lg:max-w-md mx-auto rounded-3xl bg-[var(--surface)]/90 border border-[var(--border)] shadow-ksl-sm px-5 py-5 sm:px-6 sm:py-6 text-center space-y-4"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[var(--ksl-accent-soft)] text-[var(--link)] text-xs font-semibold">
                <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{LANDING_CONTENT.exclusivity.badge}</span>
              </div>

              <h2 className="font-display text-base sm:text-xl font-bold text-[var(--text)] leading-snug px-1">
                {LANDING_CONTENT.exclusivity.headline}
              </h2>

              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed px-1">
                {LANDING_CONTENT.exclusivity.detail}
              </p>
            </div>

            <div className="flex flex-col items-center gap-2.5 pt-0.5">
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

              <p className="text-xs text-[var(--muted)] pt-0.5">
                {LANDING_CONTENT.cta.otpNote}
              </p>
            </div>
          </section>

          {/* ---------- Among Our Members Smooth Random Scatter Wall (logged-out only) ---------- */}
          <MemberLavaWall />
        </>
      )}

      {/* ---------- Minimal Footer ---------- */}
      <footer className="pt-1 pb-2 text-center">
        <p
          data-blur-plate="footer"
          className="inline-block rounded-full bg-[var(--surface)]/80 border border-[var(--border)] px-4 py-1.5 text-xs text-[var(--muted)]"
        >
          {LANDING_CONTENT.footer.title} &middot; {LANDING_CONTENT.footer.note}
        </p>
      </footer>
    </div>
  );
}
