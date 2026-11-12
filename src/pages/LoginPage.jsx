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
  const queryReturnTo = searchParams.get('returnTo');
  const fromLoc = location.state?.from;
  const stateFromPath = fromLoc
    ? `${fromLoc.pathname || '/'}${fromLoc.search || ''}${fromLoc.hash || ''}`
    : '';
  const redirectTarget = sanitizeReturnTo(queryReturnTo || stateFromPath || '/');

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

        // AuthProvider's onAuthStateChange updates session & profile,
        // and the redirect/first-login check handles navigation.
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
      <div className="rounded-3xl bg-white/95 border border-[#EADFD2] p-4 sm:p-7 shadow-xs space-y-4">
        <div className="space-y-1.5 min-w-0">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FDE8DC] text-[#C94F1D] text-xs font-bold">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Email OTP Login</span>
          </div>
          <h1 className="text-[clamp(1.4rem,4vw,1.9rem)] font-extrabold text-[#231B15] leading-tight break-words">
            {step === 'email' ? 'Sign in to KSL Kutumba' : 'Enter your code'}
          </h1>
          <p className="text-sm text-[#5C4B3E] leading-relaxed break-words">
            {step === 'email'
              ? 'No passwords needed. We will email you a one-time code.'
              : 'Type the numeric code we emailed to:'}
          </p>
          {step === 'otp' ? (
            <p className="text-sm font-bold text-[#231B15] break-all">
              {submittedEmail}
            </p>
          ) : null}
        </div>

        {step === 'email' ? (
          <form onSubmit={handleSendCode} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label
                htmlFor="login-email"
                className="block text-sm font-semibold text-[#231B15]"
              >
                Email address
              </label>
              <div className="relative">
                <Mail
                  className="w-4 h-4 text-[#8C7461] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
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
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 rounded-xl bg-[#FFFBF5] border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-2 focus:outline-[#E86A33]/30 text-base text-[#231B15] placeholder:text-[#9C8673]"
                />
              </div>
            </div>

            {error ? (
              <p
                role="alert"
                className="text-sm font-medium text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3.5 py-2.5 break-words"
              >
                {error}
              </p>
            ) : null}

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#E86A33] hover:bg-[#D55924] disabled:opacity-60 text-white font-bold text-base transition-colors cursor-pointer"
              >
                {submitting ? 'Sending code...' : 'Send code'}
              </button>

              <Link
                to="/"
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FFF7EC] hover:bg-[#F7EAD9] border border-[#E2D2C0] text-[#4A3A2E] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Home</span>
              </Link>
            </div>
          </form>
        ) : (
          <form onSubmit={handleOtpSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label
                htmlFor="login-otp"
                className="block text-sm font-semibold text-[#231B15]"
              >
                One-time code ({EXPECTED_OTP_LENGTH} digits)
              </label>
              <div className="relative">
                <KeyRound
                  className="w-4 h-4 text-[#8C7461] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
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
                  className="w-full min-h-[48px] pl-10 pr-3.5 py-2.5 rounded-xl bg-[#FFFBF5] border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-2 focus:outline-[#E86A33]/30 text-lg font-bold tracking-[0.25em] text-center text-[#231B15] placeholder:text-[#B9A594] placeholder:tracking-[0.25em]"
                />
              </div>
              <p className="text-xs text-[#6A5749]">
                Submits automatically when {EXPECTED_OTP_LENGTH} digits are
                entered.
              </p>
            </div>

            {info ? (
              <p
                role="status"
                className="text-sm font-medium text-[#2D6A4F] bg-[#F1F8F4] border border-[#B7DEC7] rounded-xl px-3.5 py-2.5 break-words"
              >
                {info}
              </p>
            ) : null}

            {error ? (
              <p
                role="alert"
                className="text-sm font-medium text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3.5 py-2.5 break-words"
              >
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={submitting || otpInput.length < MIN_OTP_LENGTH}
              className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-[#E86A33] hover:bg-[#D55924] disabled:opacity-60 text-white font-bold text-base transition-colors cursor-pointer"
            >
              {submitting ? 'Verifying...' : 'Verify code'}
            </button>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={handleResendCode}
                disabled={cooldown > 0 || resending || submitting}
                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FFF7EC] hover:bg-[#F7EAD9] disabled:opacity-60 border border-[#E2D2C0] text-[#4A3A2E] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <RefreshCw
                  className={`w-4 h-4 shrink-0 ${resending ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>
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
                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-white hover:bg-[#F7EFE4] border border-[#E2D2C0] text-[#4A3A2E] font-semibold text-sm inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                Use a different email
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}

