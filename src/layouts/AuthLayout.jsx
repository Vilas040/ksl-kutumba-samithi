import { Link, Outlet } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import ThemeToggleButton from '../components/ThemeToggleButton';

export default function AuthLayout({ children, showHome = true }) {
  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)] relative flex flex-col justify-between overflow-x-hidden safe-top safe-bottom safe-x">
      {/* Decorative Filter Coffee ambient background (aria-hidden, pointer-events: none) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      >
        {/* Soft caramel radial glow top-right */}
        <div
          className="ksl-auth-drift absolute -top-24 -right-16 sm:-right-8 w-[420px] sm:w-[520px] h-[420px] sm:h-[520px] rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(217, 142, 74, 0.10) 0%, transparent 68%)',
          }}
        />

        {/* Soft cardamom green radial glow bottom-left */}
        <div
          className="ksl-auth-drift absolute -bottom-28 -left-20 sm:-left-10 w-[420px] sm:w-[500px] h-[420px] sm:h-[500px] rounded-full"
          style={{
            background:
              'radial-gradient(circle, var(--accent-green-glow, rgba(95, 163, 123, 0.08)) 0%, transparent 68%)',
            animationDelay: '-6s',
          }}
        />

        {/* Faint 24px repeating dot pattern (4-5% opacity) */}
        <div
          className="absolute inset-0 opacity-[0.045]"
          style={{
            backgroundImage:
              'radial-gradient(var(--text) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        />
      </div>

      {/* Top minimal header bar: Back Home button & Light/Dark toggle in corners */}
      <header className="relative z-10 w-full max-w-[420px] mx-auto px-5 pt-3 sm:pt-4 flex items-center justify-between min-h-[48px] auth-short-header">
        {showHome ? (
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)]/60 transition-colors duration-150 min-h-[48px] -ml-2"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Home</span>
          </Link>
        ) : (
          <div className="min-w-[48px] min-h-[48px]" />
        )}

        <div className="min-h-[48px] flex items-center">
          <ThemeToggleButton showLabel={false} />
        </div>
      </header>

      {/* Main card stage: anchored in upper-middle (12-16vh from top on phones), centred on desktop */}
      <main className="relative z-10 w-full max-w-[420px] mx-auto px-5 pt-2 sm:pt-0 pb-6 flex-1 flex flex-col justify-start min-[390px]:pt-[2vh] sm:justify-center auth-short-main">
        {children || <Outlet />}
      </main>

      {/* Bottom spacer balancing safe area insets */}
      <div className="relative z-10 h-2 safe-bottom" aria-hidden="true" />
    </div>
  );
}
