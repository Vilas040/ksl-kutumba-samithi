import { useState } from 'react';
import { Cake, Loader2, LogOut } from 'lucide-react';
import BrandMark from './BrandMark';
import BirthdayPicker from './BirthdayPicker';
import AuthLayout from '../layouts/AuthLayout';
import { useAuth } from '../hooks/useAuth';
import { validateBirthdayDate } from '../lib/homeHelpers';

export default function BirthdayRequiredScreen() {
  const { user, setMyBirthday, signOut } = useAuth();
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    const validation = validateBirthdayDate(day, month, year);
    if (!validation.valid) {
      setError(validation.error);
      return;
    }

    setSaving(true);
    try {
      const res = await setMyBirthday({
        day: Number(day),
        month: Number(month),
        year: year ? Number(year) : null,
      });

      if (res?.error) {
        setError(res.error);
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <AuthLayout showHome={false}>
      {/* Brand header */}
      <div className="ksl-auth-fade-up-1 flex flex-col items-center text-center mb-5 sm:mb-6">
        <div className="w-14 h-14 rounded-2xl bg-[var(--surface-2)]/90 border border-[var(--border)] shadow-[0_0_24px_rgba(217,142,74,0.22)] flex items-center justify-center p-2.5 mb-2.5">
          <BrandMark sizeClass="w-full h-full" />
        </div>
        <h2 className="text-base sm:text-lg font-bold text-[var(--text)] tracking-tight">
          KSL Kutumba Samithi
        </h2>
        <p className="text-xs text-[var(--muted)] tracking-wide truncate max-w-[280px]">
          {user?.email || 'Kumaraswamy Layout · Bengaluru'}
        </p>
      </div>

      {/* Main Card */}
      <div className="ksl-auth-fade-up-2 rounded-[24px] bg-[var(--surface)]/85 border border-[var(--border)] shadow-[0_16px_40px_-12px_rgba(27,20,16,0.25)] backdrop-blur-[8px] p-6 sm:p-7 space-y-5">
        <div className="space-y-1.5 min-w-0">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--primary)]/12 border border-[var(--primary)]/25 text-[var(--primary)] text-xs font-semibold">
            <Cake className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Birthday setup</span>
          </div>
          <h1 className="text-2xl min-[360px]:text-[28px] font-bold text-[var(--text)] leading-tight tracking-tight break-words">
            When's your birthday?
          </h1>
          <p className="text-xs sm:text-sm text-[var(--muted)] leading-relaxed break-words">
            Only your day and month are shown to other members. Your year stays private.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <BirthdayPicker
            day={day}
            month={month}
            year={year}
            onDayChange={setDay}
            onMonthChange={setMonth}
            onYearChange={setYear}
            disabled={saving}
          />

          {error ? (
            <div
              role="alert"
              className="ksl-shake flex items-start gap-2.5 px-4 py-3 rounded-xl bg-[var(--accent-red)]/10 border border-[var(--accent-red)]/25 text-[var(--accent-red-text)] text-sm font-medium leading-snug break-words"
            >
              <span className="flex-1">{error}</span>
            </div>
          ) : null}

          <div className="flex flex-col gap-2.5 pt-2">
            <button
              type="submit"
              disabled={saving || !day || !month}
              className="w-full h-12 min-h-[48px] rounded-[14px] bg-[var(--primary)] hover:opacity-95 text-[var(--on-primary)] font-semibold text-base shadow-[0_8px_20px_-4px_rgba(217,142,74,0.4)] active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0 mr-2" aria-hidden="true" />
                  <span>Saving...</span>
                </>
              ) : (
                'Continue'
              )}
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut || saving}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)]/60 transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{signingOut ? 'Signing out...' : 'Log out'}</span>
            </button>
          </div>
        </form>
      </div>
    </AuthLayout>
  );
}

