import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, KeyRound, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  EXPECTED_OTP_LENGTH,
  MAX_OTP_LENGTH,
  MIN_OTP_LENGTH,
  RESEND_COOLDOWN_SECONDS,
  getFriendlyAuthError,
} from '../lib/authHelpers';
import { useAuth } from '../hooks/useAuth';
import { Badge, Card, CONTROL_INPUT_CLASSES, getButtonClasses } from '../components/ui';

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

        // Log visitor login for the admin visitor log
        // (the RPC is a no-op for non-visitors)
        try {
          await supabase.rpc('log_my_login', {
            ua: navigator.userAgent || null,
          });
        } catch {
          // Non-critical: don't block login if logging fails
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
    <section className="max-w-md mx-auto py-0 sm:py-6">
      <Card variant="elevated" padding="p-5 sm:p-7" className="space-y-5">
        <div className="space-y-2 min-w-0">
          <Badge variant="saffron" icon={ShieldCheck}>
            {loginMode === 'visitor' ? 'Visitor OTP Login' : 'Member OTP Login'}
          </Badge>
          <h1 className="text-[clamp(1.4rem,4vw,1.9rem)] font-semibold text-[var(--ksl-text-primary)] leading-tight break-words">
            {step === 'email'
              ? loginMode === 'visitor'
                ? 'Sign in as visitor'
                : 'Sign in to KSL Kutumba'
              : 'Enter your code'}
          </h1>
          <p className="text-sm text-[var(--ksl-text-secondary)] leading-relaxed break-words">
            {step === 'email'
              ? loginMode === 'visitor'
                ? 'Visitors can browse photo posts with a one-time email code.'
                : 'No passwords needed. We will email you a one-time code.'
              : 'Type the numeric code we emailed to:'}
          </p>
          {step === 'otp' ? (
            <p className="text-sm font-bold text-[var(--ksl-text-primary)] break-all">
              {submittedEmail}
            </p>
          ) : null}
        </div>

        {step === 'email' ? (
          <form onSubmit={handleSendCode} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label
                htmlFor="login-email"
                className="block text-sm font-semibold text-[var(--ksl-text-primary)]"
              >
                Email address
              </label>
              <div className="relative">
                <Mail
                  className="w-4 h-4 text-[var(--ksl-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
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
                  className={`${CONTROL_INPUT_CLASSES} pl-10`}
                />
              </div>
            </div>

            {error ? (
              <p
                role="alert"
                className="text-sm font-semibold text-[var(--ksl-danger-text)] bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] rounded-xl px-3.5 py-2.5 break-words"
              >
                {error}
              </p>
            ) : null}

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="submit"
                disabled={submitting}
                className={getButtonClasses({ variant: 'primary', className: 'flex-1' })}
              >
                {submitting ? 'Sending code...' : 'Send code'}
              </button>

              <Link
                to="/"
                className={getButtonClasses({ variant: 'secondary' })}
              >
                <ArrowLeft className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>Home</span>
              </Link>
            </div>
          </form>
        ) : (
          <form onSubmit={handleOtpSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label
                htmlFor="login-otp"
                className="block text-sm font-semibold text-[var(--ksl-text-primary)]"
              >
                One-time code ({EXPECTED_OTP_LENGTH} digits)
              </label>
              <div className="relative">
                <KeyRound
                  className="w-4 h-4 text-[var(--ksl-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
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
                  placeholder="123456"
                  className={`${CONTROL_INPUT_CLASSES} min-h-[48px] pl-10 text-lg font-semibold tracking-[0.28em] text-center ksl-num placeholder:tracking-[0.28em]`}
                />
              </div>
              <p className="text-xs text-[var(--ksl-text-secondary)]">
                Submits automatically when {EXPECTED_OTP_LENGTH} digits are
                entered.
              </p>
            </div>

            {info ? (
              <p
                role="status"
                className="text-sm font-semibold text-[var(--ksl-accent-text)] bg-[var(--ksl-accent-soft)] border border-[var(--ksl-border)] rounded-xl px-3.5 py-2.5 break-words"
              >
                {info}
              </p>
            ) : null}

            {error ? (
              <p
                role="alert"
                className="text-sm font-semibold text-[var(--ksl-danger-text)] bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] rounded-xl px-3.5 py-2.5 break-words"
              >
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={submitting || otpInput.length < MIN_OTP_LENGTH}
              className={getButtonClasses({ variant: 'primary', fullWidth: true })}
            >
              {submitting ? 'Verifying...' : 'Verify code'}
            </button>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={handleResendCode}
                disabled={cooldown > 0 || resending || submitting}
                className={getButtonClasses({ variant: 'subtle', size: 'sm', className: 'flex-1' })}
              >
                <RefreshCw
                  className={`w-5 h-5 shrink-0 ${resending ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span className="ksl-num">
                  {cooldown > 0
                    ? `Resend code (${cooldown}s)`
                    : resending
                      ? 'Sending...'
                      : 'Resend code'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleUseDifferentEmail}
                disabled={submitting}
                className={getButtonClasses({ variant: 'secondary', size: 'sm', className: 'flex-1' })}
              >
                Use a different email
              </button>
            </div>
          </form>
        )}
      </Card>
    </section>
  );
}
