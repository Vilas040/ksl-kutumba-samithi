import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  EXPECTED_OTP_LENGTH,
  MAX_OTP_LENGTH,
  MIN_OTP_LENGTH,
  RESEND_COOLDOWN_SECONDS,
  getFriendlyAuthError,
} from '../lib/authHelpers';
import { useAuth } from '../hooks/useAuth';
import BrandMark from '../components/BrandMark';

const OTP_SEND_DENIED_MESSAGE =
  "We couldn't send a code to that email. Only people on our list can log in. Ask the admin to add you.";

function sanitizeReturnTo(raw) {
  if (typeof raw !== 'string') return '/';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/';
  return trimmed;
}

export default function LoginPage() {
  const { session, profile, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const loginMode = searchParams.get('mode') === 'visitor' ? 'visitor' : 'member';
  const queryReturnTo = searchParams.get('returnTo');
  const fromLoc = location.state?.from;
  const stateFromPath = fromLoc
    ? `${fromLoc.pathname || '/'}${fromLoc.search || ''}${fromLoc.hash || ''}`
    : '';
  const defaultTarget = loginMode === 'visitor' ? '/posts' : '/';
  const redirectTarget = sanitizeReturnTo(queryReturnTo || stateFromPath || defaultTarget);

  const [step, setStep] = useState('email'); // 'email' | 'otp'
  const [emailInput, setEmailInput] = useState('');
  const [submittedEmail, setSubmittedEmail] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);

  const lastAutoSubmittedCodeRef = useRef('');
  const otpInputRef = useRef(null);

  useEffect(() => {
    if (!authLoading && session && profile) {
      navigate(redirectTarget, { replace: true });
    }
  }, [authLoading, session, profile, navigate, redirectTarget]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    if (step === 'otp') {
      otpInputRef.current?.focus();
    }
  }, [step]);

  async function handleSendCode(e) {
    e.preventDefault();
    setError('');
    setInfo('');

    const cleanEmail = emailInput.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      setError(
        'App is not connected to Supabase yet. Check /health or your .env file.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: {
          shouldCreateUser: true,
        },
      });

      if (otpError) {
        setError(OTP_SEND_DENIED_MESSAGE);
        return;
      }

      setSubmittedEmail(cleanEmail);
      setOtpInput('');
      lastAutoSubmittedCodeRef.current = '';
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setStep('otp');
      setInfo('We sent a login code to your email.');
    } catch {
      setError(OTP_SEND_DENIED_MESSAGE);
    } finally {
      setSubmitting(false);
    }
  }

  const verifyOtpCode = useCallback(
    async (rawToken) => {
      const token = rawToken.replace(/\D/g, '');
      if (token.length < MIN_OTP_LENGTH || token.length > MAX_OTP_LENGTH) {
        setError(
          `Please enter the ${EXPECTED_OTP_LENGTH}-digit code from your email.`
        );
        return;
      }

      if (!isSupabaseConfigured || !supabase) {
        setError(
          'App is not connected to Supabase yet. Check /health or your .env file.'
        );
        return;
      }

      setError('');
      setInfo('');
      setSubmitting(true);
      try {
        const { error: verifyError } = await supabase.auth.verifyOtp({
          email: submittedEmail,
          token,
          type: 'email',
        });

        if (verifyError) {
          setError(getFriendlyAuthError(verifyError));
          return;
        }

        // Visual success moment while redirect completes concurrently
        setIsSuccess(true);

        // Log visitor login for the admin visitor log (no-op for non-visitors)
        try {
          await supabase.rpc('log_my_login', {
            ua: navigator.userAgent || null,
          });
        } catch {
          // Non-critical
        }
      } catch (err) {
        setError(getFriendlyAuthError(err));
      } finally {
        setSubmitting(false);
      }
    },
    [submittedEmail]
  );

  function handleOtpChange(e) {
    const digits = e.target.value.replace(/\D/g, '').slice(0, MAX_OTP_LENGTH);
    setOtpInput(digits);
    if (error) setError('');

    if (
      digits.length === EXPECTED_OTP_LENGTH &&
      !submitting &&
      lastAutoSubmittedCodeRef.current !== digits
    ) {
      lastAutoSubmittedCodeRef.current = digits;
      verifyOtpCode(digits);
    }
  }

  function handleOtpSubmit(e) {
    e.preventDefault();
    if (submitting) return;
    verifyOtpCode(otpInput);
  }

  async function handleResendCode() {
    if (cooldown > 0 || resending || submitting || !submittedEmail) return;
    setError('');
    setInfo('');

    if (!isSupabaseConfigured || !supabase) {
      setError(
        'App is not connected to Supabase yet. Check /health or your .env file.'
      );
      return;
    }

    setResending(true);
    try {
      const { error: resendError } = await supabase.auth.signInWithOtp({
        email: submittedEmail,
        options: {
          shouldCreateUser: true,
        },
      });

      if (resendError) {
        setError(OTP_SEND_DENIED_MESSAGE);
        return;
      }

      lastAutoSubmittedCodeRef.current = '';
      setOtpInput('');
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setInfo('A fresh code has been sent to your email.');
      otpInputRef.current?.focus();
    } catch {
      setError(OTP_SEND_DENIED_MESSAGE);
    } finally {
      setResending(false);
    }
  }

  function handleUseDifferentEmail() {
    setStep('email');
    setOtpInput('');
    setError('');
    setInfo('');
    lastAutoSubmittedCodeRef.current = '';
  }

  return (
    <div className="w-full">
      {/* Brand block above card */}
      <div className="ksl-auth-fade-up-1 flex flex-col items-center text-center mb-4 sm:mb-5 auth-short-hide">
        <div className="relative mb-2.5">
          {/* Coffee steam curl line motif in single stroke style */}
          <svg
            viewBox="0 0 24 14"
            className="w-5 h-3 text-[var(--primary)] opacity-70 mx-auto mb-1 pointer-events-none select-none"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M7 11C6.2 8.5 9.5 6.5 8 2.5 M15 11C14.2 8.5 17.5 6.5 16 2.5" />
          </svg>

          {/* Rounded tile with KSL mark and soft caramel glow ring */}
          <div className="w-14 h-14 rounded-2xl bg-[var(--surface-2)]/90 border border-[var(--border)] shadow-[0_0_24px_rgba(217,142,74,0.22)] flex items-center justify-center p-2.5 mx-auto">
            <BrandMark sizeClass="w-full h-full" />
          </div>
        </div>

        <h2 className="text-base sm:text-lg font-bold text-[var(--text)] tracking-tight">
          KSL Kutumba Samithi
        </h2>
        <p className="text-xs text-[var(--muted)] tracking-wide">
          Kumaraswamy Layout &middot; Bengaluru
        </p>
      </div>

      {/* Main Auth Card */}
      <div className="ksl-auth-fade-up-2 relative rounded-[24px] bg-[var(--surface)]/85 border border-[var(--border)] shadow-[0_16px_40px_-12px_rgba(27,20,16,0.25)] backdrop-blur-[8px] p-6 sm:p-7 space-y-5 overflow-hidden auth-short-card">
        {/* Visual success moment after code accepted */}
        {isSuccess ? (
          <div
            aria-live="polite"
            className="absolute inset-0 rounded-[24px] bg-[var(--surface)]/95 backdrop-blur-sm flex flex-col items-center justify-center gap-3 z-30 transition-all duration-300"
          >
            <div className="w-14 h-14 rounded-full bg-[var(--accent-green)]/15 border border-[var(--accent-green)]/35 text-[var(--accent-green)] flex items-center justify-center">
              <Check className="w-7 h-7 stroke-[2.5]" aria-hidden="true" />
            </div>
            <p className="font-semibold text-base text-[var(--text)]">Verified!</p>
          </div>
        ) : null}

        {/* Card Header & Badge */}
        <div className="space-y-1.5 min-w-0">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--primary)]/12 border border-[var(--primary)]/25 text-[var(--primary)] text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {loginMode === 'visitor' ? 'Visitor OTP Login' : 'Member OTP Login'}
            </span>
          </div>

          <h1 className="text-2xl min-[360px]:text-[28px] sm:text-[30px] font-bold text-[var(--text)] leading-tight tracking-tight break-words auth-short-title">
            {step === 'email'
              ? loginMode === 'visitor'
                ? 'Sign in as visitor'
                : 'Sign in to KSL Kutumba'
              : 'Enter your code'}
          </h1>

          <p className="text-xs min-[360px]:text-sm text-[var(--muted)] leading-relaxed break-words auth-short-hide">
            {step === 'email'
              ? loginMode === 'visitor'
                ? 'Visitors can browse photo posts with a one-time email code.'
                : 'No passwords needed. We will email you a one-time code.'
              : 'Type the numeric code we emailed to:'}
          </p>

          {step === 'otp' ? (
            <p className="text-sm font-bold text-[var(--text)] break-all pt-0.5">
              {submittedEmail}
            </p>
          ) : null}
        </div>

        {/* Step 1: Email Form */}
        {step === 'email' ? (
          <form onSubmit={handleSendCode} className="space-y-4 auth-short-form" noValidate>
            <div className="space-y-1.5">
              <label
                htmlFor="login-email"
                className="block text-sm font-semibold text-[var(--text)] auth-short-hide"
              >
                Email address
              </label>

              <div className="relative">
                <Mail
                  className="w-5 h-5 text-[var(--muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="login-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                  value={emailInput}
                  onChange={(e) => {
                    setEmailInput(e.target.value);
                    if (error) setError('');
                  }}
                  onFocus={(e) =>
                    e.currentTarget.scrollIntoView({ block: 'nearest' })
                  }
                  placeholder="you@example.com"
                  className="w-full h-14 pl-12 pr-4 rounded-[14px] bg-[var(--surface-2)]/60 border border-[var(--border)] text-base text-[var(--text)] placeholder:text-[var(--muted)]/50 focus:outline-none focus:ring-2 focus:ring-[var(--primary)] focus:border-transparent focus:shadow-[0_0_0_3px_rgba(217,142,74,0.18)] transition-all duration-150"
                />
              </div>
            </div>

            {error ? (
              <div
                role="alert"
                className="ksl-shake flex items-start gap-2.5 px-4 py-3 rounded-xl bg-[var(--accent-red)]/10 border border-[var(--accent-red)]/25 text-[var(--accent-red-text)] text-sm font-medium leading-snug break-words"
              >
                <AlertCircle
                  className="w-4 h-4 shrink-0 mt-0.5 text-[var(--accent-red)]"
                  aria-hidden="true"
                />
                <span className="flex-1">{error}</span>
              </div>
            ) : null}

            <div className="space-y-2 pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="relative w-full h-14 rounded-[14px] bg-[var(--primary)] hover:opacity-95 text-[var(--on-primary)] font-semibold text-base shadow-[0_8px_20px_-4px_rgba(217,142,74,0.4)] active:scale-[0.98] transition-all duration-150 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <>
                    <RefreshCw className="w-5 h-5 animate-spin" aria-hidden="true" />
                    <span>Sending code...</span>
                  </>
                ) : (
                  <span>Send code</span>
                )}
              </button>

              <Link
                to="/"
                className="block text-center text-xs text-[var(--muted)] hover:text-[var(--text)] transition-colors py-1.5"
              >
                &larr; Back to Home
              </Link>
            </div>
          </form>
        ) : (
          /* Step 2: One-time Code Form */
          <form onSubmit={handleOtpSubmit} className="space-y-4" noValidate>
            <div className="space-y-2">
              <label
                htmlFor="login-otp"
                className="block text-sm font-semibold text-[var(--text)]"
              >
                One-time code ({EXPECTED_OTP_LENGTH} digits)
              </label>

              <div className="relative">
                {/* Visual segmented boxes row underneath */}
                <div
                  aria-hidden="true"
                  className="grid gap-2 sm:gap-2.5 w-full pointer-events-none select-none"
                  style={{
                    gridTemplateColumns: `repeat(${EXPECTED_OTP_LENGTH}, minmax(0, 1fr))`,
                  }}
                >
                  {Array.from({ length: EXPECTED_OTP_LENGTH }, (_, i) => {
                    const char = otpInput[i] || '';
                    const isCurrent = otpInput.length === i;
                    return (
                      <div
                        key={i}
                        className={`h-14 rounded-[14px] border flex items-center justify-center font-mono text-2xl font-bold transition-all duration-150 ${
                          char
                            ? 'border-[var(--primary)] bg-[var(--surface-2)]/90 text-[var(--text)] shadow-sm'
                            : isCurrent
                            ? 'border-[var(--primary)] ring-2 ring-[var(--primary)]/25 bg-[var(--surface-2)]/50 text-transparent'
                            : 'border-[var(--border)] bg-[var(--surface-2)]/40 text-[var(--muted)]/30'
                        }`}
                      >
                        {char ||
                          (isCurrent ? (
                            <span className="w-0.5 h-6 bg-[var(--primary)] animate-pulse" />
                          ) : (
                            ''
                          ))}
                      </div>
                    );
                  })}
                </div>

                {/* Accessible native input overlay covering the segments */}
                <input
                  ref={otpInputRef}
                  id="login-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]*"
                  maxLength={MAX_OTP_LENGTH}
                  value={otpInput}
                  onChange={handleOtpChange}
                  onFocus={(e) =>
                    e.currentTarget.scrollIntoView({ block: 'nearest' })
                  }
                  className="absolute inset-0 w-full h-full opacity-0 cursor-text select-all"
                  aria-label={`Enter ${EXPECTED_OTP_LENGTH}-digit login code`}
                />
              </div>

              <p className="text-xs text-[var(--muted)]">
                Submits automatically when {EXPECTED_OTP_LENGTH} digits are
                entered.
              </p>
            </div>

            {info ? (
              <p
                role="status"
                className="text-xs sm:text-sm font-semibold text-[var(--link)] bg-[var(--primary)]/10 border border-[var(--primary)]/20 rounded-xl px-3.5 py-2.5 break-words"
              >
                {info}
              </p>
            ) : null}

            {error ? (
              <div
                role="alert"
                className="ksl-shake flex items-start gap-2.5 px-4 py-3 rounded-xl bg-[var(--accent-red)]/10 border border-[var(--accent-red)]/25 text-[var(--accent-red-text)] text-sm font-medium leading-snug break-words"
              >
                <AlertCircle
                  className="w-4 h-4 shrink-0 mt-0.5 text-[var(--accent-red)]"
                  aria-hidden="true"
                />
                <span className="flex-1">{error}</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting || otpInput.length < MIN_OTP_LENGTH}
              className="w-full h-14 rounded-[14px] bg-[var(--primary)] hover:opacity-95 text-[var(--on-primary)] font-semibold text-base shadow-[0_8px_20px_-4px_rgba(217,142,74,0.4)] active:scale-[0.98] transition-all duration-150 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {submitting ? (
                <>
                  <RefreshCw className="w-5 h-5 animate-spin" aria-hidden="true" />
                  <span>Verifying...</span>
                </>
              ) : (
                <span>Verify code</span>
              )}
            </button>

            {/* Resend code & Use different email actions */}
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={handleResendCode}
                disabled={cooldown > 0 || resending || submitting}
                className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[var(--primary)] hover:underline disabled:opacity-50 disabled:no-underline min-h-[44px]"
              >
                {cooldown > 0 ? (
                  <>
                    {/* Small circular SVG countdown */}
                    <svg className="w-4 h-4 -rotate-90 shrink-0" viewBox="0 0 24 24">
                      <circle
                        cx="12"
                        cy="12"
                        r="9"
                        className="stroke-[var(--border)]"
                        strokeWidth="2.5"
                        fill="none"
                      />
                      <circle
                        cx="12"
                        cy="12"
                        r="9"
                        className="stroke-[var(--primary)] transition-all duration-1000 ease-linear"
                        strokeWidth="2.5"
                        strokeDasharray={56.54}
                        strokeDashoffset={
                          56.54 * (1 - cooldown / RESEND_COOLDOWN_SECONDS)
                        }
                        strokeLinecap="round"
                        fill="none"
                      />
                    </svg>
                    <span>Resend code ({cooldown}s)</span>
                  </>
                ) : (
                  <>
                    <RefreshCw
                      className={`w-3.5 h-3.5 shrink-0 ${
                        resending ? 'animate-spin' : ''
                      }`}
                      aria-hidden="true"
                    />
                    <span>{resending ? 'Sending...' : 'Resend code'}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleUseDifferentEmail}
                disabled={submitting}
                className="text-xs sm:text-sm font-medium text-[var(--muted)] hover:text-[var(--text)] transition-colors min-h-[44px] flex items-center"
              >
                Use a different email
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Trust line under the card */}
      <div className="ksl-auth-fade-up-3 flex items-center justify-center gap-1.5 text-xs text-[var(--muted)] text-center pt-3 auth-short-hide">
        <Lock className="w-3.5 h-3.5 shrink-0 opacity-70" aria-hidden="true" />
        <span>Invite-only. Only approved emails get a code.</span>
      </div>
    </div>
  );
}
