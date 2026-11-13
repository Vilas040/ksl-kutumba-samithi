import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { Badge, PageHeader, getButtonClasses } from '../components/ui';
import { useSupabaseHealth } from '../hooks/useSupabaseHealth';
import { supabaseConfigStatus } from '../lib/supabase';

export default function HealthPage() {
  const { status, message, details, checkedAt, recheck } = useSupabaseHealth();

  const isOk = status === 'ok';
  const isChecking = status === 'checking';

  return (
    <section className="max-w-2xl mx-auto space-y-6">
      <PageHeader
        kicker="Diagnostics"
        kickerIcon={Activity}
        kickerVariant="teal"
        title="System Health"
        subtitle="Checks whether the app can reach your Supabase project using the configured environment variables."
      />

      {/* Main Status Card */}
      <div
        className={`rounded-2xl border p-5 sm:p-7 space-y-4 shadow-ksl-sm ${
          isOk
            ? 'bg-[var(--ksl-accent-soft)] border-[var(--ksl-border)]'
            : isChecking
              ? 'bg-[var(--ksl-warn-soft)] border-[var(--ksl-border)]'
              : 'bg-[var(--ksl-danger-soft)] border-[var(--ksl-danger-border)]'
        }`}
        role="status"
        aria-live="polite"
      >
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="shrink-0 pt-0.5">
            {isChecking ? (
              <Loader2
                className="w-7 h-7 text-[var(--ksl-warn-text)] animate-spin"
                aria-hidden="true"
              />
            ) : isOk ? (
              <CheckCircle2
                className="w-7 h-7 text-[var(--ksl-accent-text)]"
                aria-hidden="true"
              />
            ) : (
              <AlertTriangle
                className="w-7 h-7 text-[var(--ksl-danger-text)]"
                aria-hidden="true"
              />
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant={
                  isOk ? 'tealSolid' : isChecking ? 'warn' : 'danger'
                }
              >
                {isChecking ? 'CHECKING' : isOk ? 'OK' : 'ERROR'}
              </Badge>
              {checkedAt ? (
                <span className="text-xs text-[var(--ksl-text-secondary)] ksl-num">
                  Last checked: {checkedAt}
                </span>
              ) : null}
            </div>

            <p className="text-base sm:text-lg font-semibold text-[var(--ksl-text-primary)] break-words">
              {message}
            </p>
            {details ? (
              <p className="text-sm text-[var(--ksl-text-secondary)] break-words">
                {details}
              </p>
            ) : null}
          </div>
        </div>

        {/* Config Checklist (never prints the key itself) */}
        <div className="rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] p-4 space-y-3 text-sm shadow-ksl-sm">
          <p className="font-semibold text-[var(--ksl-text-primary)]">
            Environment Check
          </p>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 min-w-0">
            <span className="text-[var(--ksl-text-secondary)] font-mono text-xs sm:text-sm truncate">
              VITE_SUPABASE_URL
            </span>
            <span
              className={`text-xs font-bold break-all ${
                supabaseConfigStatus.urlLooksValid
                  ? 'text-[var(--ksl-accent-text)]'
                  : supabaseConfigStatus.urlValid
                    ? 'text-[var(--ksl-warn-text)]'
                    : 'text-[var(--ksl-danger-text)]'
              }`}
            >
              {supabaseConfigStatus.hasUrl
                ? `${supabaseConfigStatus.urlHost || 'Invalid'} (${supabaseConfigStatus.urlReason})`
                : 'Not set'}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 min-w-0">
            <span className="text-[var(--ksl-text-secondary)] font-mono text-xs sm:text-sm truncate">
              VITE_SUPABASE_ANON_KEY
            </span>
            <span
              className={`text-xs font-bold break-words ${
                supabaseConfigStatus.keyKind === 'publishable' ||
                supabaseConfigStatus.keyKind === 'legacy_anon'
                  ? 'text-[var(--ksl-accent-text)]'
                  : 'text-[var(--ksl-danger-text)]'
              }`}
            >
              {supabaseConfigStatus.hasAnonKey
                ? `${supabaseConfigStatus.keyTypeLabel} • ${supabaseConfigStatus.keyLength} chars`
                : 'Not set'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={recheck}
            disabled={isChecking}
            className={getButtonClasses({ variant: 'primary' })}
          >
            <RefreshCw
              className={`w-5 h-5 shrink-0 ${isChecking ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Re-check connection</span>
          </button>

          <Link to="/" className={getButtonClasses({ variant: 'secondary' })}>
            <ArrowLeft className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Back to Home</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
