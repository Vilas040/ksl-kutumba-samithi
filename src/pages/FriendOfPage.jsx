import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronRight,
  Loader2,
  LogOut,
  MessageCircle,
  RefreshCw,
  Users,
} from 'lucide-react';
import Avatar from '../components/Avatar';
import BrandMark from '../components/BrandMark';
import ThemeToggleButton from '../components/ThemeToggleButton';
import { SheetModal } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { supabase } from '../lib/supabase';

const CONFETTI_PARTICLES = [
  { dx: '-58px', dy: '-46px', color: 'bg-[var(--primary)]', size: 'w-2 h-2 rounded-full', delay: '0ms' },
  { dx: '56px', dy: '-50px', color: 'bg-[var(--accent-green)]', size: 'w-2.5 h-1 rounded-sm rotate-45', delay: '40ms' },
  { dx: '-66px', dy: '-10px', color: 'bg-[#FAF3E8] dark:bg-[#FAF3E8] [data-theme=light]_&:bg-[#8C5D33]', size: 'w-1.5 h-3 rounded-sm -rotate-12', delay: '20ms' },
  { dx: '68px', dy: '-14px', color: 'bg-[var(--primary)]', size: 'w-2 h-2 rounded-full', delay: '60ms' },
  { dx: '-48px', dy: '42px', color: 'bg-[var(--accent-green)]', size: 'w-2 h-2 rounded-full', delay: '30ms' },
  { dx: '50px', dy: '40px', color: 'bg-[#FAF3E8] dark:bg-[#FAF3E8] [data-theme=light]_&:bg-[#8C5D33]', size: 'w-3 h-1.5 rounded-sm rotate-24', delay: '50ms' },
  { dx: '-20px', dy: '-64px', color: 'bg-[#FAF3E8] dark:bg-[#FAF3E8] [data-theme=light]_&:bg-[#8C5D33]', size: 'w-2 h-2 rounded-full', delay: '10ms' },
  { dx: '24px', dy: '-66px', color: 'bg-[var(--primary)]', size: 'w-1.5 h-3 rounded-sm rotate-12', delay: '70ms' },
  { dx: '-34px', dy: '-54px', color: 'bg-[var(--accent-green)]', size: 'w-2.5 h-1.5 rounded-sm -rotate-45', delay: '30ms' },
  { dx: '36px', dy: '-56px', color: 'bg-[#FAF3E8] dark:bg-[#FAF3E8] [data-theme=light]_&:bg-[#8C5D33]', size: 'w-2 h-2 rounded-full', delay: '50ms' },
  { dx: '-70px', dy: '16px', color: 'bg-[var(--primary)]', size: 'w-3 h-1 rounded-sm rotate-60', delay: '80ms' },
  { dx: '68px', dy: '14px', color: 'bg-[var(--accent-green)]', size: 'w-2 h-2 rounded-full', delay: '20ms' },
  { dx: '-24px', dy: '58px', color: 'bg-[#FAF3E8] dark:bg-[#FAF3E8] [data-theme=light]_&:bg-[#8C5D33]', size: 'w-2 h-2 rounded-full', delay: '40ms' },
  { dx: '26px', dy: '56px', color: 'bg-[var(--primary)]', size: 'w-2.5 h-1.5 rounded-sm -rotate-15', delay: '90ms' },
];

export default function FriendOfPage({
  initialJoinedCircle = null,
  initialOptions = null,
  initialLoading = undefined,
  initialError = '',
} = {}) {
  const navigate = useNavigate();
  const { user, profile, refreshCircles, signOut } = useAuth();

  const [options, setOptions] = useState(initialOptions || []);
  const [loading, setLoading] = useState(
    initialLoading !== undefined ? initialLoading : initialOptions ? false : true
  );
  const [loadError, setLoadError] = useState(initialError);

  const [selectedCircle, setSelectedCircle] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [joinedCircle, setJoinedCircle] = useState(initialJoinedCircle);
  const [signingOut, setSigningOut] = useState(false);

  const loadCircleOptions = useCallback(async () => {
    if (initialOptions || initialJoinedCircle) return;
    if (!supabase) {
      setLoading(false);
      setLoadError('App is not connected to Supabase right now.');
      return;
    }

    setLoading(true);
    setLoadError('');
    try {
      const { data, error } = await supabase.rpc('get_circle_options');
      if (error) {
        setLoadError('Could not load friend circles right now. Please try again.');
        return;
      }
      const rows = Array.isArray(data) ? data : [];
      if (rows.length === 0) {
        setLoadError('No friend circles are set up yet. Ask the admin to check.');
        return;
      }
      setOptions(rows);
    } catch {
      setLoadError('Could not load friend circles right now. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [initialOptions, initialJoinedCircle]);

  useEffect(() => {
    loadCircleOptions();
  }, [loadCircleOptions]);

  async function handleConfirmJoin() {
    if (!supabase || !selectedCircle || submitting) return;
    setSubmitting(true);
    setSubmitError('');

    try {
      const { data, error } = await supabase.rpc('choose_circle', {
        circle_id: selectedCircle.id,
      });

      if (error) {
        setSubmitError(
          error.message || 'Could not join that circle right now. Please try again.'
        );
        return;
      }

      const joined = Array.isArray(data) && data[0] ? data[0] : selectedCircle;
      setJoinedCircle({
        id: joined.chosen_circle_id || selectedCircle.id,
        label: joined.label || selectedCircle.label,
        name: joined.name || selectedCircle.name || `${selectedCircle.label}'s circle`,
      });
      setSelectedCircle(null);
    } catch {
      setSubmitError('Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEnterApp(destination = '/') {
    await refreshCircles();
    navigate(destination, { replace: true });
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  }

  const displayName = profile?.display_name?.trim() || user?.email || 'friend';

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)] relative flex flex-col justify-between overflow-x-hidden safe-top safe-bottom safe-x">
      {/* Ambient background decoration */}
      <div
        className="fixed inset-0 pointer-events-none -z-10 overflow-hidden"
        aria-hidden="true"
      >
        <div className="absolute -top-32 -right-32 w-96 h-96 rounded-full bg-[radial-gradient(circle,rgba(217,142,74,0.12)_0%,transparent_70%)] blur-2xl" />
        <div className="absolute -bottom-32 -left-32 w-96 h-96 rounded-full bg-[radial-gradient(circle,rgba(95,163,123,0.10)_0%,transparent_70%)] blur-2xl" />
        <div
          className="absolute inset-0 opacity-[0.05]"
          style={{
            backgroundImage: 'radial-gradient(var(--text) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        />
      </div>

      {/* Slim top bar pinned to top */}
      <header className="w-full max-w-[440px] mx-auto px-5 pt-3 sm:pt-4 flex items-center justify-between gap-3 min-h-[48px] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandMark sizeClass="w-9 h-9" />
          <div className="min-w-0">
            <p className="font-semibold text-sm sm:text-base text-[var(--text)] truncate leading-tight">
              KSL Kutumba Samithi
            </p>
            <p className="text-xs text-[var(--muted)] truncate leading-tight mt-0.5">
              {user?.email || displayName}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <ThemeToggleButton showLabel={false} />
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut || submitting}
            aria-label="Log out"
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] px-2.5 sm:px-3 rounded-full bg-[var(--surface)] hover:bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--text)] border border-[var(--border)] text-xs sm:text-sm font-medium transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden min-[360px]:inline">
              {signingOut ? 'Logging out...' : 'Log out'}
            </span>
          </button>
        </div>
      </header>

      {/* Middle content: vertically centered in remaining space */}
      <main className="w-full max-w-[440px] mx-auto px-5 py-2 sm:py-4 flex-1 flex flex-col items-center justify-center text-center">
        {joinedCircle ? (
          <div className="w-full flex flex-col items-center text-center space-y-3 sm:space-y-4 my-auto">
            {/* Hero Badge with Concentric Circles & Confetti */}
            <div className="relative w-[148px] h-[148px] flex items-center justify-center shrink-0 my-1">
              {/* Concentric circle rings */}
              <div
                className="absolute w-[110px] h-[110px] rounded-full border border-[var(--primary)]/30 pointer-events-none ksl-circle-ring-1"
                aria-hidden="true"
              />
              <div
                className="absolute w-[126px] h-[126px] rounded-full border border-[var(--primary)]/20 pointer-events-none ksl-circle-ring-2"
                aria-hidden="true"
              />
              <div
                className="absolute w-[142px] h-[142px] rounded-full border border-[var(--primary)]/10 pointer-events-none ksl-circle-ring-3"
                aria-hidden="true"
              />

              {/* Confetti particles */}
              {CONFETTI_PARTICLES.map((p, i) => (
                <span
                  key={i}
                  aria-hidden="true"
                  className={`absolute pointer-events-none ksl-confetti-particle ${p.size} ${p.color}`}
                  style={{
                    '--dx': p.dx,
                    '--dy': p.dy,
                    animationDelay: p.delay,
                  }}
                />
              ))}

              {/* Center 96px Badge */}
              <div className="w-24 h-24 rounded-[26px] bg-[var(--surface)] border border-[var(--border)] shadow-[0_0_36px_rgba(217,142,74,0.30)] flex items-center justify-center text-[var(--primary)] ksl-badge-pop relative z-10">
                <CheckCircle2 className="w-12 h-12 stroke-[2.2]" aria-hidden="true" />
              </div>
            </div>

            {/* Staggered text content */}
            <div className="space-y-2.5 max-w-[340px] mx-auto">
              <div className="ksl-friend-fade-1">
                <span className="inline-flex items-center text-[13px] font-semibold bg-[var(--primary)]/15 border border-[var(--primary)]/30 text-[var(--primary)] px-3.5 py-1 rounded-full">
                  You&apos;re in!
                </span>
              </div>

              <h1 className="text-[28px] min-[390px]:text-[34px] font-bold text-[var(--text)] leading-tight text-balance ksl-friend-fade-2">
                Welcome to{' '}
                <span className="text-[var(--primary)]">{joinedCircle.label}&apos;s circle</span>
              </h1>

              <p className="text-sm sm:text-base text-[var(--muted)] leading-relaxed max-w-[34ch] mx-auto ksl-friend-fade-3">
                You&apos;re all set, {displayName}. You&apos;ve joined{' '}
                <strong className="text-[var(--text)] font-semibold">{joinedCircle.name}</strong>{' '}
                and its group chat.
              </p>

              {/* Decorative group chat ready avatars */}
              <div className="pt-1.5 ksl-friend-fade-4" aria-hidden="true">
                <div className="inline-flex items-center gap-2 bg-[var(--surface)]/80 border border-[var(--border)] px-3 py-1.5 rounded-full shadow-sm">
                  <div className="flex -space-x-2 overflow-hidden">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full ring-2 ring-[var(--surface)] bg-[var(--surface-2)] text-[10px] font-bold text-[var(--muted)]">
                      K
                    </span>
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full ring-2 ring-[var(--surface)] bg-[var(--primary)]/20 text-[10px] font-bold text-[var(--primary)]">
                      S
                    </span>
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full ring-2 ring-[var(--surface)] bg-[var(--accent-green)]/20 text-[10px] font-bold text-[var(--accent-green-text)]">
                      L
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--muted)]">
                    <MessageCircle className="w-3.5 h-3.5 text-[var(--primary)]" />
                    Group chat ready
                  </span>
                </div>
              </div>
            </div>
          </div>
        ) : loading ? (
          <div
            className="w-full flex flex-col items-center justify-center gap-3.5 py-12 my-auto"
            role="status"
            aria-live="polite"
          >
            <div className="w-16 h-16 rounded-2xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center shadow-sm">
              <Loader2 className="w-8 h-8 animate-spin text-[var(--primary)]" aria-hidden="true" />
            </div>
            <p className="text-sm font-medium text-[var(--muted)]">Loading friend circles...</p>
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="w-full rounded-2xl bg-[var(--surface)] border border-[var(--accent-red)]/30 p-5 space-y-3.5 text-center my-auto shadow-sm"
          >
            <div className="w-12 h-12 rounded-2xl bg-[var(--accent-red)]/10 text-[var(--accent-red)] mx-auto flex items-center justify-center">
              <RefreshCw className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-sm sm:text-base text-[var(--text)]">Could not load circles</p>
              <p className="text-xs sm:text-sm text-[var(--muted)] break-words">{loadError}</p>
            </div>
            <button
              type="button"
              onClick={loadCircleOptions}
              className="inline-flex items-center justify-center gap-2 w-full min-h-[48px] px-4 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-2)]/80 text-[var(--text)] border border-[var(--border)] text-sm font-medium transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Try again</span>
            </button>
          </div>
        ) : (
          <div className="w-full flex flex-col space-y-5 my-auto text-left">
            <div className="space-y-2 text-center">
              <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold bg-[var(--primary)]/15 border border-[var(--primary)]/30 text-[var(--primary)] px-3 py-1 rounded-full">
                <Users className="w-3.5 h-3.5" aria-hidden="true" />
                Friend Circle
              </span>
              <h1 className="text-[28px] sm:text-[32px] font-bold text-[var(--text)] leading-tight text-balance">
                I&apos;m a friend of...
              </h1>
              <p className="text-sm sm:text-base text-[var(--muted)] leading-relaxed text-balance">
                Pick one. You&apos;ll join their circle and its group chat.
              </p>
            </div>

            <div className="flex flex-col gap-3 w-full">
              {options.map((circle) => {
                const avatarName = circle.owner_display_name?.trim() || circle.label;
                return (
                  <button
                    key={circle.id}
                    type="button"
                    onClick={() => {
                      setSubmitError('');
                      setSelectedCircle(circle);
                    }}
                    className="w-full min-h-[76px] px-4 py-3.5 rounded-2xl bg-[var(--surface)] hover:bg-[var(--surface-2)] border border-[var(--border)] hover:border-[var(--primary)]/50 flex items-center justify-between gap-3 text-left transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] group"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <Avatar
                        src={circle.owner_avatar_url}
                        name={avatarName}
                        sizeClass="w-12 h-12 text-lg shrink-0"
                      />
                      <div className="min-w-0">
                        <span className="block text-base sm:text-lg font-semibold text-[var(--text)] leading-tight truncate group-hover:text-[var(--primary)] transition-colors">
                          {circle.label}
                        </span>
                        <span className="block text-xs text-[var(--muted)] truncate mt-1">
                          {circle.name || `${circle.label}'s circle`}
                        </span>
                      </div>
                    </div>

                    <span className="w-9 h-9 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center shrink-0 text-[var(--primary)] group-hover:translate-x-0.5 transition-transform">
                      <ChevronRight className="w-5 h-5" aria-hidden="true" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* Pinned bottom action area */}
      <footer className="w-full max-w-[440px] mx-auto px-5 pt-2 pb-5 sm:pb-6 safe-bottom shrink-0">
        {joinedCircle ? (
          <div className="w-full space-y-2 ksl-friend-fade-5">
            <button
              type="button"
              onClick={() => handleEnterApp('/chat')}
              className="w-full min-h-[56px] h-14 rounded-2xl bg-[var(--primary)] hover:brightness-105 active:scale-[0.99] text-[var(--on-primary)] font-semibold text-base flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
            >
              <MessageCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Open group chats</span>
            </button>

            <button
              type="button"
              onClick={() => handleEnterApp('/')}
              className="w-full min-h-[44px] py-2.5 text-sm font-medium text-[var(--muted)] hover:text-[var(--text)] transition-colors flex items-center justify-center cursor-pointer"
            >
              <span>Go to home</span>
            </button>
          </div>
        ) : loadError ? (
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="w-full min-h-[44px] py-2.5 text-sm font-medium text-[var(--muted)] hover:text-[var(--text)] transition-colors flex items-center justify-center cursor-pointer"
          >
            <span>Log out</span>
          </button>
        ) : (
          <p className="text-xs text-[var(--muted)] text-center break-words py-2">
            This is a one-time pick. Only the admin can switch circles later.
          </p>
        )}
      </footer>

      {/* Confirm Circle Choice Sheet (bottom sheet on phones, modal on desktop) */}
      <SheetModal
        open={Boolean(selectedCircle)}
        titleId="confirm-circle-title"
        title={
          selectedCircle ? `Join ${selectedCircle.label}'s circle?` : 'Join circle?'
        }
        subtitle="Only the admin can change this later."
        onClose={() => {
          if (!submitting) {
            setSelectedCircle(null);
            setSubmitError('');
          }
        }}
        closeLabel="Cancel circle choice"
        closeDisabled={submitting}
        maxWidthClass="sm:max-w-sm"
      >
        <div className="space-y-4">
          {selectedCircle ? (
            <div className="rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] p-3.5 flex items-center gap-3 min-w-0">
              <Avatar
                src={selectedCircle.owner_avatar_url}
                name={selectedCircle.owner_display_name?.trim() || selectedCircle.label}
                sizeClass="w-11 h-11 text-base shrink-0"
              />
              <div className="min-w-0">
                <p className="font-semibold text-sm text-[var(--text)] truncate">
                  {selectedCircle.label}
                </p>
                <p className="text-xs text-[var(--muted)] truncate">
                  Joins &ldquo;{selectedCircle.name || `${selectedCircle.label}'s circle`}&rdquo; chat
                </p>
              </div>
            </div>
          ) : null}

          {submitError ? (
            <p
              role="alert"
              className="text-sm font-semibold text-[var(--accent-red)] bg-[var(--accent-red)]/10 border border-[var(--accent-red)]/20 rounded-xl px-3.5 py-2.5 break-words"
            >
              {submitError}
            </p>
          ) : null}

          <div className="flex flex-col-reverse sm:flex-row gap-3 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setSelectedCircle(null);
                setSubmitError('');
              }}
              className="w-full sm:flex-1 min-h-[48px] h-12 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-2)]/80 text-[var(--text)] border border-[var(--border)] text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={handleConfirmJoin}
              className="w-full sm:flex-1 min-h-[48px] h-12 rounded-xl bg-[var(--primary)] hover:brightness-105 active:scale-[0.99] text-[var(--on-primary)] text-sm font-semibold transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
                  <span>Joining...</span>
                </>
              ) : (
                <span>Confirm</span>
              )}
            </button>
          </div>
        </div>
      </SheetModal>
    </div>
  );
}
