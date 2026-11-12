import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { useSupabaseHealth } from '../hooks/useSupabaseHealth';
import { supabaseConfigStatus } from '../lib/supabase';

export default function HealthPage() {
  const { status, message, details, checkedAt, recheck } = useSupabaseHealth();

  const isOk = status === 'ok';
  const isChecking = status === 'checking';

  return (
    <section className="max-w-2xl mx-auto space-y-6">
      <div className="space-y-1.5 min-w-0">
        <h1 className="text-[clamp(1.5rem,4vw,2.1rem)] font-extrabold text-[#231B15] tracking-tight break-words">
          System Health
        </h1>
        <p className="text-sm sm:text-base text-[#5C4B3E] break-words">
          Checks whether the app can reach your Supabase project using the
          configured environment variables.
        </p>
      </div>

      {/* Main Status Card */}
      <div
        className={`rounded-3xl border p-5 sm:p-7 space-y-4 shadow-xs ${
          isOk
            ? 'bg-[#F1F8F4] border-[#B7DEC7]'
            : isChecking
              ? 'bg-[#FFF7EC] border-[#EAD5BC]'
              : 'bg-[#FEF2F2] border-[#FECACA]'
        }`}
        role="status"
        aria-live="polite"
      >
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="shrink-0 pt-0.5">
            {isChecking ? (
              <Loader2
                className="w-7 h-7 text-[#D97706] animate-spin"
                aria-hidden="true"
              />
            ) : isOk ? (
              <CheckCircle2
                className="w-7 h-7 text-[#2D6A4F]"
                aria-hidden="true"
              />
            ) : (
              <AlertTriangle
                className="w-7 h-7 text-[#DC2626]"
                aria-hidden="true"
              />
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`text-xs font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                  isOk
                    ? 'bg-[#2D6A4F] text-white'
                    : isChecking
                      ? 'bg-[#D97706] text-white'
                      : 'bg-[#DC2626] text-white'
                }`}
              >
                {isChecking ? 'CHECKING' : isOk ? 'OK' : 'ERROR'}
              </span>
              {checkedAt ? (
                <span className="text-xs text-[#6A5749]">
                  Last checked: {checkedAt}
                </span>
              ) : null}
            </div>

            <p className="text-base sm:text-lg font-bold text-[#231B15] break-words">
              {message}
            </p>
            {details ? (
              <p className="text-sm text-[#4A3A2E] break-words">{details}</p>
            ) : null}
          </div>
        </div>

        {/* Config Checklist (never prints the key itself) */}
        <div className="rounded-2xl bg-white/85 border border-black/5 p-4 space-y-3 text-sm">
          <p className="font-bold text-[#231B15]">Environment Check</p>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 min-w-0">
            <span className="text-[#5C4B3E] font-mono text-xs sm:text-sm truncate">
              VITE_SUPABASE_URL
            </span>
            <span
              className={`text-xs font-semibold break-all ${
                supabaseConfigStatus.urlLooksValid
                  ? 'text-[#2D6A4F]'
                  : supabaseConfigStatus.urlValid
                    ? 'text-[#B45309]'
                    : 'text-[#DC2626]'
              }`}
            >
              {supabaseConfigStatus.hasUrl
                ? `${supabaseConfigStatus.urlHost || 'Invalid'} (${supabaseConfigStatus.urlReason})`
                : 'Not set'}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 min-w-0">
            <span className="text-[#5C4B3E] font-mono text-xs sm:text-sm truncate">
              VITE_SUPABASE_ANON_KEY
            </span>
            <span
              className={`text-xs font-semibold break-words ${
                supabaseConfigStatus.keyKind === 'publishable' ||
                supabaseConfigStatus.keyKind === 'legacy_anon'
                  ? 'text-[#2D6A4F]'
                  : 'text-[#DC2626]'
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
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#231B15] hover:bg-[#3A2E25] disabled:opacity-60 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <RefreshCw
              className={`w-4 h-4 shrink-0 ${isChecking ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Re-check connection</span>
          </button>

          <Link
            to="/"
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white border border-[#D8C7B6] hover:bg-[#F7EFE4] text-[#231B15] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Back to Home</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
