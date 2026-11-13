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
import { Badge, Card, SheetModal, getButtonClasses } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { supabase } from '../lib/supabase';

export default function FriendOfPage() {
  const navigate = useNavigate();
  const { user, profile, refreshCircles, signOut } = useAuth();

  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [selectedCircle, setSelectedCircle] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [joinedCircle, setJoinedCircle] = useState(null);
  const [signingOut, setSigningOut] = useState(false);

  const loadCircleOptions = useCallback(async () => {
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
  }, []);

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
    <div className="min-h-dvh bg-[var(--ksl-bg)] text-[var(--ksl-text-primary)] safe-top safe-bottom safe-x px-4 py-5 sm:py-10 flex flex-col justify-center">
      <div className="w-full max-w-md mx-auto space-y-4">
        {/* Top bar with Brand & Log out */}
        <div className="flex items-center justify-between gap-3 min-w-0">
          <div className="flex items-center gap-3 min-w-0">
            <BrandMark sizeClass="w-10 h-10" />
            <div className="min-w-0">
              <p className="font-semibold text-sm sm:text-base text-[var(--ksl-text-primary)] truncate">
                KSL Kutumba Samithi
              </p>
              <p className="text-xs text-[var(--ksl-text-secondary)] truncate">
                {user?.email || displayName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggleButton />
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut || submitting}
              className={getButtonClasses({
                variant: 'secondary',
                size: 'sm',
                className: 'shrink-0',
              })}
            >
              <LogOut className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>{signingOut ? 'Logging out...' : 'Log out'}</span>
            </button>
          </div>
        </div>

        {joinedCircle ? (
          <Card variant="elevated" padding="p-6 sm:p-8" className="space-y-5 text-center">
            <div className="w-16 h-16 rounded-2xl bg-[var(--ksl-accent-soft)] text-[var(--ksl-accent-text)] mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" aria-hidden="true" />
            </div>

            <div className="space-y-2 min-w-0">
              <Badge variant="teal">You&apos;re in!</Badge>
              <h1 className="text-[clamp(1.4rem,4.5vw,1.9rem)] font-semibold text-[var(--ksl-text-primary)] leading-tight break-words">
                Welcome to {joinedCircle.label}&apos;s circle
              </h1>
              <p className="text-sm text-[var(--ksl-text-secondary)] leading-relaxed break-words">
                You&apos;re all set, {displayName}. You&apos;ve joined{' '}
                <strong className="text-[var(--ksl-text-primary)]">{joinedCircle.name}</strong>{' '}
                and its group chat.
              </p>
            </div>

            <div className="flex flex-col gap-3 pt-1">
              <button
                type="button"
                onClick={() => handleEnterApp('/chat')}
                className={getButtonClasses({ variant: 'primary', fullWidth: true })}
              >
                <MessageCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>Open group chats</span>
              </button>

              <button
                type="button"
                onClick={() => handleEnterApp('/')}
                className={getButtonClasses({ variant: 'secondary', fullWidth: true })}
              >
                <span>Go to home</span>
              </button>
            </div>
          </Card>
        ) : (
          <Card variant="elevated" padding="p-5 sm:p-7" className="space-y-5">
            <div className="space-y-2 min-w-0">
              <Badge variant="saffron" icon={Users}>
                Friend Circle
              </Badge>
              <h1 className="text-[clamp(1.5rem,5vw,2rem)] font-semibold text-[var(--ksl-text-primary)] leading-tight break-words">
                I&apos;m a friend of...
              </h1>
              <p className="text-sm sm:text-base text-[var(--ksl-text-secondary)] leading-relaxed break-words">
                Pick one. You&apos;ll join their circle and its group chat.
              </p>
            </div>

            {loading ? (
              <div
                className="py-10 flex flex-col items-center justify-center gap-3 text-[var(--ksl-text-secondary)]"
                role="status"
                aria-live="polite"
              >
                <Loader2
                  className="w-7 h-7 animate-spin text-[var(--ksl-accent-text)]"
                  aria-hidden="true"
                />
                <p className="text-sm font-medium">Loading friend circles...</p>
              </div>
            ) : loadError ? (
              <div
                role="alert"
                className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-4 space-y-3 text-sm text-[var(--ksl-danger-text)]"
              >
                <p className="font-semibold break-words">{loadError}</p>
                <button
                  type="button"
                  onClick={loadCircleOptions}
                  className={getButtonClasses({ variant: 'danger', size: 'sm' })}
                >
                  <RefreshCw className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>Try again</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-3.5">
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
                      className="w-full min-h-[78px] px-4 py-3.5 rounded-2xl bg-[var(--ksl-bg)] hover:bg-[var(--ksl-accent-soft)] border-2 border-[var(--ksl-border-strong)] hover:border-[var(--ksl-accent)] flex items-center justify-between gap-3.5 text-left shadow-ksl-sm transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ksl-accent)]"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <Avatar
                          src={circle.owner_avatar_url}
                          name={avatarName}
                          sizeClass="w-12 h-12 text-lg"
                        />
                        <div className="min-w-0">
                          <span className="block text-lg sm:text-xl font-semibold text-[var(--ksl-text-primary)] leading-tight break-words">
                            {circle.label}
                          </span>
                          <span className="block text-xs text-[var(--ksl-text-secondary)] truncate mt-0.5">
                            {circle.name || `${circle.label}'s circle`}
                          </span>
                        </div>
                      </div>

                      <span className="w-10 h-10 rounded-xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] flex items-center justify-center shrink-0 text-[var(--ksl-accent-text)]">
                        <ChevronRight className="w-5 h-5" aria-hidden="true" />
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <p className="text-xs text-[var(--ksl-text-muted)] text-center break-words">
              This is a one-time pick. Only the admin can switch circles later.
            </p>
          </Card>
        )}
      </div>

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
            <div className="rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] p-3.5 flex items-center gap-3 min-w-0">
              <Avatar
                src={selectedCircle.owner_avatar_url}
                name={selectedCircle.owner_display_name?.trim() || selectedCircle.label}
                sizeClass="w-11 h-11 text-base"
              />
              <div className="min-w-0">
                <p className="font-semibold text-sm text-[var(--ksl-text-primary)] truncate">
                  {selectedCircle.label}
                </p>
                <p className="text-xs text-[var(--ksl-text-secondary)] truncate">
                  Joins &ldquo;{selectedCircle.name || `${selectedCircle.label}'s circle`}&rdquo; chat
                </p>
              </div>
            </div>
          ) : null}

          {submitError ? (
            <p
              role="alert"
              className="text-sm font-semibold text-[var(--ksl-danger-text)] bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] rounded-xl px-3.5 py-2.5 break-words"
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
              className={getButtonClasses({ variant: 'secondary', className: 'flex-1' })}
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={handleConfirmJoin}
              className={getButtonClasses({ variant: 'primary', className: 'flex-1' })}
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

