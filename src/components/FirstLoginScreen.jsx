import { useState } from 'react';
import { LogOut, Sparkles } from 'lucide-react';
import BrandMark from './BrandMark';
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
    <div className="min-h-dvh bg-[#FFFBF5] text-[#231B15] safe-top safe-bottom safe-x px-4 py-6 sm:py-12">
      <div className="w-full max-w-md mx-auto rounded-3xl bg-white border border-[#EADFD2] p-5 sm:p-8 shadow-sm space-y-5">
        <div className="flex items-center gap-3 min-w-0">
          <BrandMark sizeClass="w-10 h-10" />
          <div className="min-w-0">
            <p className="font-extrabold text-base text-[#231B15] truncate">
              KSL Kutumba Samithi
            </p>
            <p className="text-xs text-[#7A5438] truncate">
              {user?.email || 'Welcome!'}
            </p>
          </div>
        </div>

        <div className="space-y-1.5 min-w-0">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FFF2DF] text-[#9A5B13] text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>First-time setup</span>
          </div>
          <h1 className="text-[clamp(1.35rem,4vw,1.75rem)] font-extrabold text-[#231B15] leading-tight break-words">
            What should we call you?
          </h1>
          <p className="text-sm text-[#5C4B3E] leading-relaxed break-words">
            Pick the name or nickname your Kumaraswamy Layout friends know you
            by.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="display-name-input"
              className="block text-sm font-semibold text-[#231B15]"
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
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FFFBF5] border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-2 focus:outline-[#E86A33]/30 text-base text-[#231B15] placeholder:text-[#9C8673]"
            />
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
              disabled={saving || !name.trim()}
              className="flex-1 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#E86A33] hover:bg-[#D55924] disabled:opacity-60 text-white font-bold text-base transition-colors cursor-pointer"
            >
              {saving ? 'Saving...' : 'Continue'}
            </button>

            <button
              type="button"
              onClick={signOut}
              disabled={saving}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FFF7EC] hover:bg-[#F7EAD9] border border-[#E2D2C0] text-[#4A3A2E] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Log out</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

