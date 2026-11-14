import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Eye,
  KeyRound,
  Lock,
} from 'lucide-react';
import { Badge, SheetModal, getButtonClasses } from '../components/ui';
import BrandMark from '../components/BrandMark';
import ShortcutTiles from '../components/ShortcutTiles';
import NotificationCarousel from '../components/NotificationCarousel';
import HomeBalanceCard from '../components/HomeBalanceCard';
import DailySpendLeaderboardCard from '../components/DailySpendLeaderboardCard';
import NextBirthdayCard from '../components/NextBirthdayCard';
import { LANDING_CONTENT } from '../content/landing';
import { useAuth } from '../hooks/useAuth';
import { formatRoleLabel, hasRequiredRole } from '../lib/authHelpers';
import { extractMemberNamesFromSite } from '../lib/memberHelpers';
import { APP_VERSION, PUSH_DATE_TIME } from '../lib/appVersion';
import { supabase } from '../lib/supabase';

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
    if (reducedMotion || pool.length === 0) return;

    const cols = isDesktop ? 3 : 2;
    const rows = 4;
    const totalSlots = cols * rows; // 12 on desktop, 8 on phone
    const allSlotIndices = Array.from({ length: totalSlots }, (_, i) => i);
    const CYCLE_DURATION = 2400; // Calm, continuous pace: slow gentle enlarge (~1630ms), faster shrink (~770ms)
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

      // 6. Smooth enlarge and shrink motion:
      // Enlarge takes more time (68% of the cycle, slow & smooth)
      // Shrink takes less time (32% of the cycle, snappier & faster)
      runner.phase = 'running';
      if (typeof el.animate === 'function') {
        const anim = el.animate(
          [
            {
              opacity: 0,
              transform: 'translate3d(-50%, -50%, 0) scale(0.65)',
              easing: 'cubic-bezier(0.2, 0.8, 0.4, 1)', // slow, gentle, smooth enlargement
            },
            {
              opacity: 1,
              transform: 'translate3d(-50%, -50%, 0) scale(1.06)',
              offset: 0.68, // 68% of time spent gently enlarging (~1630ms)
              easing: 'cubic-bezier(0.4, 0, 0.8, 0.6)', // faster shrink speed (~770ms)
            },
            {
              opacity: 0,
              transform: 'translate3d(-50%, -50%, 0) scale(0.65)',
              offset: 1.0,
            },
          ],
          {
            duration: CYCLE_DURATION,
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
          el.style.transform = 'translate3d(-50%, -50%, 0) scale(0.65)';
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
  const { session, profile, role, loading } = useAuth();
  const isMemberOrAdmin = hasRequiredRole(role, 'member');

  const friendlyName =
    profile?.display_name?.trim() || session?.user?.email || 'friend';

  const [memberNames, setMemberNames] = useState(() => {
    const initial = LANDING_CONTENT.amongMembers?.names || ['Vilas'];
    return Array.isArray(initial) && initial.length > 0 ? initial : ['Vilas'];
  });

  const [versionModalOpen, setVersionModalOpen] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadMembersFromSite() {
      if (!supabase) return;
      try {
        // 1. Try public RPC (works for both visitors and logged-in members)
        const { data: publicData, error: publicErr } = await supabase.rpc(
          'get_landing_member_names'
        );
        if (!publicErr && Array.isArray(publicData) && publicData.length > 0) {
          const names = extractMemberNamesFromSite({ landingRpcData: publicData });
          if (active && names.length > 0) {
            setMemberNames(names);
            return;
          }
        }

        // 2. If authenticated, try members directory RPC
        const { data: dirData, error: dirErr } = await supabase.rpc(
          'get_members_directory'
        );
        if (!dirErr && Array.isArray(dirData) && dirData.length > 0) {
          const names = extractMemberNamesFromSite({ directoryRpcData: dirData });
          if (active && names.length > 0) {
            setMemberNames(names);
            return;
          }
        }

        // 3. Fallback: query active profiles if permitted
        const { data: profData, error: profErr } = await supabase
          .from('profiles')
          .select('display_name, email')
          .eq('is_blocked', false)
          .in('role', ['member', 'admin']);
        if (!profErr && Array.isArray(profData) && profData.length > 0) {
          const names = extractMemberNamesFromSite({ profilesData: profData });
          if (active && names.length > 0) {
            setMemberNames(names);
            return;
          }
        }

        // 4. Current profile fallback
        if (profile?.display_name?.trim()) {
          const names = extractMemberNamesFromSite({ currentProfile: profile });
          if (active && names.length > 0) {
            setMemberNames(names);
          }
        }
      } catch {
        // Non-fatal
      }
    }

    loadMembersFromSite();
    return () => {
      active = false;
    };
  }, [profile?.display_name]);

  return (
    <div
      aria-label="KSL Kutumba Samithi"
      className="ksl-stagger flex flex-col items-center gap-4 pb-6 w-full"
    >
      {session ? (
        <>
          {/* ---------- Logged-in Slim Greeting Row Directly Under Header ---------- */}
          <div className="w-full max-w-[340px] min-[390px]:max-w-sm md:max-w-[720px] mx-auto px-4 sm:px-0">
            <div className="flex items-center gap-2.5 min-w-0 py-1 sm:py-1.5">
              <p className="text-sm sm:text-base text-[var(--text-secondary)] truncate">
                {LANDING_CONTENT.cta.signedInPrefix}{' '}
                <span className="font-semibold text-[var(--text)]">
                  {friendlyName}
                </span>
              </p>
              <Badge variant="teal">{formatRoleLabel(role)}</Badge>
            </div>
          </div>

          {/* ---------- Shortcut Tiles (below greeting, above Among our members) ---------- */}
          <ShortcutTiles role={role} />

          {/* ---------- 1. Notification Carousel (members and admins only) ---------- */}
          {isMemberOrAdmin ? <NotificationCarousel /> : null}

          {/* ---------- 2. Balance Card (members and admins only) ---------- */}
          {isMemberOrAdmin ? <HomeBalanceCard /> : null}

          {/* ---------- 3. Monthly Daily Spenders Carousel ---------- */}
          <DailySpendLeaderboardCard />

          {/* ---------- 4. Next Birthday (members and admins only) ---------- */}
          {isMemberOrAdmin ? <NextBirthdayCard /> : null}

          {/* ---------- Among Our Members Smooth Random Scatter Wall ---------- */}
          <MemberLavaWall names={memberNames} />
        </>
      ) : (
        <>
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

          {/* ---------- Among Our Members Smooth Random Scatter Wall ---------- */}
          <MemberLavaWall names={memberNames} />
        </>
      )}

      {/* ---------- Minimal Footer & App Version ---------- */}
      <footer className="pt-2 pb-6 text-center space-y-2.5">
        <p
          data-blur-plate="footer"
          className="inline-block rounded-full bg-[var(--surface)]/80 border border-[var(--border)] px-4 py-1.5 text-xs text-[var(--muted)]"
        >
          {LANDING_CONTENT.footer.title} &middot; {LANDING_CONTENT.footer.note}
        </p>

        {/* App Version Option & Creator Credit */}
        <div className="flex flex-col items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={() => setVersionModalOpen(true)}
            className="group inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--surface)]/80 hover:bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer select-none shadow-ksl-sm"
            aria-label="App version information"
          >
            <span className="font-medium text-[var(--muted)] group-hover:text-[var(--text)] transition-colors">
              App version
            </span>
            <span className="font-semibold text-[var(--text)] ksl-num">
              v{APP_VERSION}
            </span>
            <span className="opacity-40">&bull;</span>
            <span className="opacity-80 ksl-num">{PUSH_DATE_TIME}</span>
          </button>
          <p className="text-[11px] font-semibold text-[var(--muted)] tracking-wide">
            Built by Vilas GV
          </p>
        </div>
      </footer>

      {/* App Version Modal */}
      <SheetModal
        open={versionModalOpen}
        onClose={() => setVersionModalOpen(false)}
        title="App version"
        maxWidthClass="sm:max-w-xs"
      >
        <div className="space-y-4 py-3 text-center select-none">
          <div>
            <p className="text-[11px] font-semibold text-[var(--muted)] uppercase tracking-wider">
              App version
            </p>
            <p className="text-2xl font-bold text-[var(--text)] ksl-num mt-1">
              v{APP_VERSION}
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-[var(--surface-muted)] border border-[var(--border)]">
            <p className="text-[11px] font-medium text-[var(--muted)]">
              Latest push
            </p>
            <p className="text-sm font-semibold text-[var(--text)] ksl-num mt-1">
              {PUSH_DATE_TIME}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-[var(--surface-muted)] border border-[var(--border)]">
            <p className="text-xs font-semibold text-[var(--primary)]">
              Built by Vilas GV
            </p>
          </div>
        </div>
      </SheetModal>
    </div>
  );
}
