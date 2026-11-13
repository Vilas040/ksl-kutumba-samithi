import { Loader2 } from 'lucide-react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { hasRequiredRole } from '../lib/authHelpers';
import MembersOnlyPage from '../pages/MembersOnlyPage';

function GuardLoading() {
  return (
    <div
      className="min-h-[40dvh] flex flex-col items-center justify-center gap-3 text-[var(--ksl-text-secondary)]"
      role="status"
      aria-live="polite"
    >
      <Loader2 className="w-7 h-7 animate-spin text-[var(--ksl-accent-text)]" aria-hidden="true" />
      <p className="text-sm font-medium">Checking your session...</p>
    </div>
  );
}

export function RequireAuth() {
  const { session, loading } = useAuth();
  const location = useLocation();

  if (loading) return <GuardLoading />;
  if (!session) {
    const fullPath = `${location.pathname}${location.search || ''}${location.hash || ''}`;
    const loginUrl =
      fullPath && fullPath !== '/'
        ? `/login?returnTo=${encodeURIComponent(fullPath)}`
        : '/login';
    return <Navigate to={loginUrl} state={{ from: location }} replace />;
  }

  return <Outlet />;
}

export function RequireRole({ role: requiredRole = 'member' }) {
  const { session, role, loading } = useAuth();
  const location = useLocation();

  if (loading) return <GuardLoading />;
  if (!session) {
    const fullPath = `${location.pathname}${location.search || ''}${location.hash || ''}`;
    const loginUrl =
      fullPath && fullPath !== '/'
        ? `/login?returnTo=${encodeURIComponent(fullPath)}`
        : '/login';
    return <Navigate to={loginUrl} state={{ from: location }} replace />;
  }

  if (!hasRequiredRole(role, requiredRole)) {
    return <MembersOnlyPage requiredRole={requiredRole} />;
  }

  return <Outlet />;
}

