import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Eye, RefreshCw, Shield, Users } from 'lucide-react';
import Avatar from '../components/Avatar';
import {
  Badge,
  EmptyState,
  MemberGridSkeleton,
  PageHeader,
  SubPageHeader,
  getButtonClasses,
} from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { formatRoleLabel, hasRequiredRole } from '../lib/authHelpers';
import { supabase } from '../lib/supabase';

export default function MembersPage() {
  const { user, role } = useAuth();
  const isMemberOrAdmin = hasRequiredRole(role, 'member');
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadMembers = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError('');
    try {
      const { data, error: fetchErr } = await supabase.rpc('get_members_directory');

      if (fetchErr) {
        setError('Could not load the members directory right now.');
        return;
      }

      setMembers(Array.isArray(data) ? data : []);
    } catch {
      setError('Could not load the members directory right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  return (
    <section className="ksl-stagger space-y-5 sm:space-y-6">
      <SubPageHeader
        title={
          <span>
            Members <span className="ksl-num">({members.length})</span>
          </span>
        }
        fallbackPath="/"
        rightSlot={
          <button
            type="button"
            onClick={loadMembers}
            disabled={loading}
            className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
          >
            <RefreshCw
              className={`w-4 h-4 shrink-0 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        }
      />

      <PageHeader
        kicker="KSL Members Directory"
        kickerIcon={Users}
        kickerVariant="saffron"
        title={
          <span>
            Members <span className="ksl-num">({members.length})</span>
          </span>
        }
        subtitle={
          isMemberOrAdmin
            ? 'Tap any friend to see their bio and shared WhatsApp or UPI details.'
            : 'Tap any member to read their display name and bio.'
        }
      />

      {!isMemberOrAdmin ? (
        <div
          role="note"
          className="rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] px-3.5 py-2.5 flex items-center gap-2 text-xs sm:text-sm font-medium text-[var(--ksl-text-secondary)]"
        >
          <Eye
            className="w-5 h-5 shrink-0 text-[var(--ksl-accent-text)]"
            aria-hidden="true"
          />
          <span className="break-words">
            You are viewing as a visitor &mdash; only names, photos, and bios are shown.
          </span>
        </div>
      ) : null}

      {loading ? (
        <MemberGridSkeleton count={6} />
      ) : error ? (
        <div
          role="alert"
          className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-5 space-y-3 text-sm text-[var(--ksl-danger-text)]"
        >
          <p className="font-semibold break-words">{error}</p>
          <button
            type="button"
            onClick={loadMembers}
            className={getButtonClasses({ variant: 'danger', size: 'sm' })}
          >
            Try again
          </button>
        </div>
      ) : members.length === 0 ? (
        <EmptyState
          illustration="members"
          title="No approved members yet"
          description="Once an admin approves friends into KSL Kutumba Samithi, their profiles will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {members.map((member) => {
            const name = member.display_name?.trim() || 'KSL Friend';
            const isMe = member.id === user?.id;

            return (
              <Link
                key={member.id}
                to={`/members/${member.id}`}
                className="group min-w-0 min-h-[88px] rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] hover:border-[var(--ksl-accent)] p-4 shadow-ksl-sm hover:shadow-ksl-md transition-colors flex items-start gap-3.5"
              >
                <Avatar src={member.avatar_url} name={name} sizeClass="w-14 h-14 text-lg" />

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <p className="font-semibold text-base text-[var(--ksl-text-primary)] leading-snug break-words group-hover:text-[var(--ksl-accent-text)] transition-colors">
                        {name}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <Badge
                          variant={member.role === 'admin' ? 'teal' : 'saffron'}
                          icon={Shield}
                        >
                          {formatRoleLabel(member.role)}
                        </Badge>
                        {isMe ? <Badge variant="info">You</Badge> : null}
                      </div>
                    </div>

                    <ChevronRight
                      className="w-5 h-5 text-[var(--ksl-text-muted)] group-hover:text-[var(--ksl-accent-text)] shrink-0 mt-0.5 transition-colors"
                      aria-hidden="true"
                    />
                  </div>

                  <p className="text-xs sm:text-sm text-[var(--ksl-text-secondary)] line-clamp-2 break-words">
                    {member.bio?.trim() || 'No bio added yet.'}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
