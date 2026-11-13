import { useState } from 'react';
import { LogOut, Sparkles } from 'lucide-react';
import BrandMark from './BrandMark';
import ThemeToggleButton from './ThemeToggleButton';
import { Badge, Card, CONTROL_INPUT_CLASSES, getButtonClasses } from './ui';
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
    <div className="min-h-dvh bg-[var(--ksl-bg)] text-[var(--ksl-text-primary)] safe-top safe-bottom safe-x px-4 py-6 sm:py-12">
      <div className="flex justify-end max-w-md mx-auto mb-3">
        <ThemeToggleButton showLabel />
      </div>
      <Card variant="elevated" padding="p-5 sm:p-8" className="w-full max-w-md mx-auto space-y-5">
        <div className="flex items-center gap-3 min-w-0">
          <BrandMark sizeClass="w-10 h-10" />
          <div className="min-w-0">
            <p className="font-semibold text-base text-[var(--ksl-text-primary)] truncate">
              KSL Kutumba Samithi
            </p>
            <p className="text-xs text-[var(--ksl-text-secondary)] truncate">
              {user?.email || 'Welcome!'}
            </p>
          </div>
        </div>

        <div className="space-y-2 min-w-0">
          <Badge variant="warn" icon={Sparkles}>
            First-time setup
          </Badge>
          <h1 className="text-[clamp(1.35rem,4vw,1.75rem)] font-semibold text-[var(--ksl-text-primary)] leading-tight break-words">
            What should we call you?
          </h1>
          <p className="text-sm text-[var(--ksl-text-secondary)] leading-relaxed break-words">
            Pick the name or nickname your Kumaraswamy Layout friends know you
            by.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="display-name-input"
              className="block text-sm font-semibold text-[var(--ksl-text-primary)]"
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
              className={CONTROL_INPUT_CLASSES}
            />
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
              disabled={saving || !name.trim()}
              className={getButtonClasses({ variant: 'primary', className: 'flex-1' })}
            >
              {saving ? 'Saving...' : 'Continue'}
            </button>

            <button
              type="button"
              onClick={signOut}
              disabled={saving}
              className={getButtonClasses({ variant: 'secondary' })}
            >
              <LogOut className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Log out</span>
            </button>
          </div>
        </form>
      </Card>
    </div>
  );
}
