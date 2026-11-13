import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  EXPECTED_OTP_LENGTH,
  MAX_OTP_LENGTH,
  MIN_OTP_LENGTH,
  RESEND_COOLDOWN_SECONDS,
  getFriendlyAuthError,
} from '../lib/authHelpers';
import BrandMark from './BrandMark';

const OTP_SEND_DENIED_MESSAGE =
  "We couldn't send a code to that email. Only people on our list can log in. Ask the admin to add you.";

export default function VisitorOtpLoginForm({
  onSuccess,
  title = 'A friend shared a photo with you',
  subtitle = 'Log in as a visitor to see it',
}) {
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
    if (cooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    if (step === 'otp') {
      setTimeout(() => otpInputRef.current?.focus(), 150);
    }
  }, [step]);

  async function handleEmailSubmit(e) {
    e.preventDefault();
    setError('');
    setInfo('');

    const cleanEmail = emailInput.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      setError('App is not connected right now. Please try again.');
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
        setError(`Please enter the ${EXPECTED_OTP_LENGTH}-digit code from your email.`);
        return;
      }

      if (!isSupabaseConfigured || !supabase) {
        setError('App is not connected right now.');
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

        setIsSuccess(true);

        try {
          await supabase.rpc('log_my_login', {
            ua: navigator.userAgent || null,
          });
        } catch {
          // Non-critical
        }

        onSuccess?.();
      } catch (err) {
        setError(getFriendlyAuthError(err));
      } finally {
        setSubmitting(false);
      }
    },
    [submittedEmail, onSuccess]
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

    setResending(true);
    try {
      const { error: resendError } = await supabase.auth.signInWithOtp({
        email: submittedEmail,
        options: { shouldCreateUser: true },
      });

      if (resendError) {
        setError(OTP_SEND_DENIED_MESSAGE);
        return;
      }

      setCooldown(RESEND_COOLDOWN_SECONDS);
      setInfo('A new login code was sent to your email.');
    } catch {
      setError(OTP_SEND_DENIED_MESSAGE);
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="w-full max-w-[380px] mx-auto space-y-6">
      {/* Brand & Greeting Header */}
      <div className="flex flex-col items-center text-center space-y-3">
        <BrandMark sizeClass="w-12 h-12" />
        <div className="space-y-1">
          <h1 className="font-display font-bold text-xl sm:text-2xl text-[var(--text)] tracking-tight">
            {title}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--muted)]">{subtitle}</p>
        </div>
      </div>

      {/* Auth Card */}
      <div className="p-6 rounded-3xl bg-[var(--surface)] border border-[var(--border)] shadow-ksl-sm space-y-5">
        {error ? (
          <div
            role="alert"
            className="p-3.5 rounded-2xl bg-[var(--accent-red)]/10 border border-[var(--accent-red)]/20 text-xs font-semibold text-[var(--accent-red)] flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <p className="leading-relaxed">{error}</p>
          </div>
        ) : null}

        {info && !error ? (
          <div
            role="status"
            className="p-3 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] text-xs text-[var(--text)] text-center font-medium"
          >
            {info}
          </div>
        ) : null}

        {step === 'email' ? (
          <form onSubmit={handleEmailSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="visitor-email"
                className="block text-xs font-semibold text-[var(--muted)]"
              >
                Your Email Address
              </label>
              <div className="relative flex items-center">
                <Mail className="w-4 h-4 text-[var(--muted)] absolute left-3.5 pointer-events-none" />
                <input
                  id="visitor-email"
                  type="email"
                  required
                  autoFocus
                  autoComplete="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-base text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[var(--primary)] transition-colors"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !emailInput.trim()}
              className="w-full min-h-[48px] px-4 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50 transition-opacity cursor-pointer shadow-ksl-sm"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Sending code...</span>
                </>
              ) : (
                <span>Continue with Email</span>
              )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleOtpSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="visitor-otp"
                  className="font-semibold text-[var(--muted)]"
                >
                  6-Digit Login Code
                </label>
                <button
                  type="button"
                  onClick={() => setStep('email')}
                  className="text-[var(--primary)] hover:underline font-medium cursor-pointer"
                >
                  Change email
                </button>
              </div>

              <div className="relative flex items-center">
                <KeyRound className="w-4 h-4 text-[var(--muted)] absolute left-3.5 pointer-events-none" />
                <input
                  ref={otpInputRef}
                  id="visitor-otp"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={MAX_OTP_LENGTH}
                  autoComplete="one-time-code"
                  value={otpInput}
                  onChange={handleOtpChange}
                  placeholder="123456"
                  className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-base tracking-widest text-[var(--text)] placeholder-[var(--muted)] font-mono focus:outline-none focus:border-[var(--primary)] transition-colors text-center"
                />
              </div>
              <p className="text-[11px] text-[var(--muted)] text-center">
                Sent to <span className="font-semibold text-[var(--text)]">{submittedEmail}</span>
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting || isSuccess || otpInput.length < MIN_OTP_LENGTH}
              className="w-full min-h-[48px] px-4 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50 transition-opacity cursor-pointer shadow-ksl-sm"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : isSuccess ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Verified!</span>
                </>
              ) : (
                <span>Verify &amp; View Photo</span>
              )}
            </button>

            <div className="text-center pt-1">
              <button
                type="button"
                disabled={cooldown > 0 || resending || submitting}
                onClick={handleResendCode}
                className="text-xs font-semibold text-[var(--primary)] hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer inline-flex items-center gap-1.5"
              >
                {resending ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Resending...</span>
                  </>
                ) : cooldown > 0 ? (
                  <span>Resend code in {cooldown}s</span>
                ) : (
                  <span>Resend code</span>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

