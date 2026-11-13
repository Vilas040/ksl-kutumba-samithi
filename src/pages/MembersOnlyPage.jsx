import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Camera, Lock } from 'lucide-react';
import { Badge, Card, getButtonClasses } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { useRestrictedNotice } from '../hooks/useRestrictedNotice';
import { formatRoleLabel } from '../lib/authHelpers';

export default function MembersOnlyPage({ requiredRole = 'member' }) {
  const { profile, role } = useAuth();
  const { triggerRestricted } = useRestrictedNotice();
  const [shakeCount, setShakeCount] = useState(0);
  const name = profile?.display_name || 'friend';
  const isAdminOnly = requiredRole === 'admin';
  const titleLabel = isAdminOnly ? 'Admin panel' : 'This feature';

  function handleLockTap() {
    setShakeCount((c) => c + 1);
    triggerRestricted(titleLabel, 'members-only-page');
  }

  return (
    <section className="max-w-xl mx-auto py-4 sm:py-8">
      <div className="relative overflow-hidden rounded-3xl">
        {/* Blurred decorative content layer (only shown on restricted screen) */}
        <Card
          variant="elevated"
          padding="p-6 sm:p-8"
          className="text-center space-y-5 blur-[3px] opacity-55 select-none pointer-events-none"
          aria-hidden="true"
        >
          <div className="h-10 w-36 mx-auto rounded-full bg-[var(--ksl-surface-muted)]" />
          <div className="h-7 w-56 mx-auto rounded-xl bg-[var(--ksl-surface-muted)]" />
          <div className="space-y-2 max-w-md mx-auto">
            <div className="h-4 w-full rounded bg-[var(--ksl-surface-muted)]" />
            <div className="h-4 w-4/5 mx-auto rounded bg-[var(--ksl-surface-muted)]" />
          </div>
          <div className="h-12 w-48 mx-auto rounded-full bg-[var(--ksl-surface-muted)]" />
        </Card>

        {/* Crisp clickable lock overlay */}
        <div className="relative sm:absolute sm:inset-0 -mt-[190px] sm:mt-0 z-10 flex flex-col items-center justify-center p-5 sm:p-7 text-center space-y-4">
          <button
            type="button"
            onClick={handleLockTap}
            aria-label="Locked feature — restricted to members only"
            className="min-w-[64px] min-h-[64px] w-16 h-16 rounded-2xl bg-[var(--ksl-surface)]/95 border border-[var(--ksl-border-strong)] shadow-ksl-md text-[var(--ksl-warn-text)] flex items-center justify-center cursor-pointer active:scale-95 transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ksl-accent)]"
          >
            <Lock
              key={shakeCount}
              className={`w-7 h-7 ${shakeCount > 0 ? 'ksl-lock-vibrate' : ''}`}
              aria-hidden="true"
            />
          </button>

          <div className="space-y-2 max-w-md rounded-2xl bg-[var(--ksl-surface)]/90 border border-[var(--ksl-border)] px-4 py-3.5 shadow-ksl-sm">
            <Badge variant="saffron">
              Current role: {formatRoleLabel(role)}
            </Badge>
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--ksl-text-primary)] break-words">
              {isAdminOnly ? 'Restricted to admins only' : 'Restricted to members only'}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--ksl-text-secondary)] leading-relaxed break-words">
              Hi {name}! Visitors can view photo posts only. Ask an admin to
              approve your account to unlock member features.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <Link to="/posts" className={getButtonClasses({ variant: 'primary' })}>
              <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>View posts</span>
            </Link>

            <Link to="/" className={getButtonClasses({ variant: 'secondary' })}>
              <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Home</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
