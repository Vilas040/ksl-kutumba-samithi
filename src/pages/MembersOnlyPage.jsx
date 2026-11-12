import { Link } from 'react-router-dom';
import { ArrowLeft, Lock, User } from 'lucide-react';
import { Badge, Card, getButtonClasses } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { formatRoleLabel } from '../lib/authHelpers';

export default function MembersOnlyPage({ requiredRole = 'member' }) {
  const { profile, role } = useAuth();
  const name = profile?.display_name || 'friend';
  const isAdminOnly = requiredRole === 'admin';

  return (
    <section className="max-w-xl mx-auto py-4 sm:py-8">
      <Card variant="elevated" padding="p-6 sm:p-8" className="text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-[var(--ksl-warn-soft)] text-[var(--ksl-warn-text)] flex items-center justify-center">
          <Lock className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="space-y-2.5 min-w-0">
          <Badge variant="saffron">
            Current role: {formatRoleLabel(role)}
          </Badge>
          <h1 className="text-[clamp(1.5rem,4vw,2rem)] font-extrabold text-[var(--ksl-text)] break-words">
            {isAdminOnly ? 'Admin only' : 'Members only'}
          </h1>
          <p className="text-sm sm:text-base text-[var(--ksl-text-muted)] leading-relaxed break-words">
            {isAdminOnly
              ? `Hi ${name}! This page is restricted to KSL Kutumba Samithi admins.`
              : `Hi ${name}! This section is private to approved KSL Kutumba Samithi members. As a visitor you can browse Photo Posts and Member profiles (name, photo & bio). Ask an admin to approve your account for full access.`}
          </p>
        </div>

        <div className="pt-1 flex flex-wrap items-center justify-center gap-2.5">
          <Link to="/" className={getButtonClasses({ variant: 'primary' })}>
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Back to Home</span>
          </Link>

          <Link to="/profile" className={getButtonClasses({ variant: 'secondary' })}>
            <User className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>View Profile</span>
          </Link>
        </div>
      </Card>
    </section>
  );
}
