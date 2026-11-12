import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Loader2, RefreshCw, Shield, Users } from 'lucide-react';
import Avatar from '../components/Avatar';
import { useAuth } from '../hooks/useAuth';
import { formatRoleLabel } from '../lib/authHelpers';
import { supabase } from '../lib/supabase';

export default function MembersPage() {
  const { user } = useAuth();
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadMembers = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError('');
    try {
      const { data, error: fetchErr } = await supabase
        .from('profiles')
        .select('id, display_name, avatar_url, bio, role')
        .in('role', ['member', 'admin'])
        .eq('is_blocked', false)
        .order('display_name', { ascending: true });

      if (fetchErr) {
        setError('Could not load the members directory right now.');
        return;
      }

      setMembers(data || []);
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
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 min-w-0">
        <div className="space-y-1 min-w-0">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FDE8DC] text-[#C94F1D] text-xs font-bold">
            <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>KSL Members Directory</span>
          </div>
          <h1 className="text-[clamp(1.5rem,4vw,2.1rem)] font-extrabold text-[#231B15] tracking-tight break-words">
            Members ({members.length})
          </h1>
          <p className="text-sm text-[#5C4B3E] break-words">
            Tap any friend to see their bio and shared WhatsApp or UPI details.
          </p>
        </div>

        <button
          type="button"
          onClick={loadMembers}
          disabled={loading}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#D8C7B6] hover:bg-[#F7EFE4] text-sm font-semibold text-[#231B15] inline-flex items-center justify-center gap-2 self-start sm:self-auto shrink-0 transition-colors cursor-pointer"
        >
          <RefreshCw
            className={`w-4 h-4 shrink-0 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>Refresh</span>
        </button>
      </div>

      {loading ? (
        <div className="rounded-3xl bg-white border border-[#EADFD2] p-8 flex items-center justify-center gap-3 text-[#5C4B3E]">
          <Loader2 className="w-5 h-5 animate-spin text-[#E86A33]" aria-hidden="true" />
          <span className="text-sm font-medium">Loading members...</span>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-3xl bg-[#FEF2F2] border border-[#FECACA] p-5 space-y-3 text-sm text-[#DC2626]"
        >
          <p className="font-medium break-words">{error}</p>
          <button
            type="button"
            onClick={loadMembers}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#231B15] text-white font-semibold text-sm cursor-pointer"
          >
            Try again
          </button>
        </div>
      ) : members.length === 0 ? (
        <div className="rounded-3xl bg-white border border-[#EADFD2] p-8 text-center text-sm text-[#5C4B3E]">
          No approved members found yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {members.map((member) => {
            const name = member.display_name?.trim() || 'KSL Friend';
            const isMe = member.id === user?.id;

            return (
              <Link
                key={member.id}
                to={`/members/${member.id}`}
                className="group min-w-0 min-h-[88px] rounded-2xl bg-white/95 border border-[#EADFD2] hover:border-[#E86A33] p-4 shadow-xs hover:shadow-md transition-all flex items-start gap-3.5"
              >
                <Avatar src={member.avatar_url} name={name} sizeClass="w-14 h-14 text-lg" />

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <p className="font-extrabold text-base text-[#231B15] leading-snug break-words group-hover:text-[#C94F1D] transition-colors">
                        {name}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                            member.role === 'admin'
                              ? 'bg-[#DCF2E6] text-[#2D6A4F]'
                              : 'bg-[#FDE8DC] text-[#C94F1D]'
                          }`}
                        >
                          <Shield className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>{formatRoleLabel(member.role)}</span>
                        </span>
                        {isMe ? (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#E5ECFA] text-[#2B54A3]">
                            You
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <ChevronRight
                      className="w-5 h-5 text-[#9C8673] group-hover:text-[#E86A33] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  </div>

                  <p className="text-xs sm:text-sm text-[#5C4B3E] line-clamp-2 break-words">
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

