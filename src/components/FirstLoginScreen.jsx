import { useState } from 'react';
import { LogOut, Sparkles } from 'lucide-react';
import BrandMark from './BrandMark';
import AuthLayout from '../layouts/AuthLayout';
import { useAuth } from '../hooks/useAuth';

export default function FirstLoginScreen() {
  const { user, updateDisplayName, signOut } = useAuth();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const result = await updateDisplayName(name);
      if (result.error) {
        setError(result.error);
      }
    } finally {
      setSaving(false);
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

      {/* Main card */}
      <div className="ksl-auth-fade-up-2 rounded-[24px] bg-[var(--surface)]/85 border border-[var(--border)] shadow-[0_16px_40px_-12px_rgba(27,20,16,0.25)] backdrop-blur-[8px] p-6 sm:p-7 space-y-5">
        <div className="space-y-1.5 min-w-0">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--primary)]/12 border border-[var(--primary)]/25 text-[var(--primary)] text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>First-time setup</span>
          </div>
          <h1 className="text-2xl min-[360px]:text-[28px] font-bold text-[var(--text)] leading-tight tracking-tight break-words">
            What should we call you?
          </h1>
          <p className="text-xs sm:text-sm text-[var(--muted)] leading-relaxed break-words">
            Pick the name or nickname your Kumaraswamy Layout friends know you
            by.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label
              htmlFor="display-name-input"
              className="block text-sm font-semibold text-[var(--text)]"
            >
              Your name
            </label>
            <input
              id="display-name-input"
              type="text"
              autoComplete="name"
              autoFocus
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onFocus={(e) =>
                e.currentTarget.scrollIntoView({ block: 'nearest' })
              }
              placeholder="e.g. Karthik, Ananya, Macha..."
              className="w-full h-14 px-4 rounded-[14px] bg-[var(--surface-2)]/60 border border-[var(--border)] text-base text-[var(--text)] placeholder:text-[var(--muted)]/50 focus:outline-none focus:ring-2 focus:ring-[var(--primary)] focus:border-transparent focus:shadow-[0_0_0_3px_rgba(217,142,74,0.18)] transition-all duration-150"
            />
          </div>

          {error ? (
            <div
              role="alert"
              className="ksl-shake flex items-start gap-2.5 px-4 py-3 rounded-xl bg-[var(--accent-red)]/10 border border-[var(--accent-red)]/25 text-[var(--accent-red-text)] text-sm font-medium leading-snug break-words"
            >
              <span className="flex-1">{error}</span>
            </div>
          ) : null}

          <div className="flex flex-col gap-2.5 pt-1">
            <button
              type="submit"
              disabled={saving || !name.trim()}
              className="w-full h-14 rounded-[14px] bg-[var(--primary)] hover:opacity-95 text-[var(--on-primary)] font-semibold text-base shadow-[0_8px_20px_-4px_rgba(217,142,74,0.4)] active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center min-h-[48px]"
            >
              {saving ? 'Saving...' : 'Continue'}
            </button>

            <button
              type="button"
              onClick={signOut}
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 text-xs text-[var(--muted)] hover:text-[var(--text)] transition-colors py-2 min-h-[44px]"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Log out</span>
            </button>
          </div>
        </form>
      </div>
    </AuthLayout>
  );
}
