import { Link } from 'react-router-dom';
import { ArrowLeft, Lock, User } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { formatRoleLabel } from '../lib/authHelpers';

export default function MembersOnlyPage({ requiredRole = 'member' }) {
  const { profile, role } = useAuth();
  const name = profile?.display_name || 'friend';
  const isAdminOnly = requiredRole === 'admin';

  return (
    <section className="max-w-xl mx-auto py-4 sm:py-8">
      <div className="rounded-3xl bg-white/95 border border-[#EADFD2] p-6 sm:p-8 shadow-xs text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-[#FFF2DF] text-[#B45309] flex items-center justify-center">
          <Lock className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="space-y-2 min-w-0">
          <span className="inline-block text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-[#FDE8DC] text-[#9A3E17]">
            Current role: {formatRoleLabel(role)}
          </span>
          <h1 className="text-[clamp(1.5rem,4vw,2rem)] font-extrabold text-[#231B15] break-words">
            {isAdminOnly ? 'Admin only' : 'Members only'}
          </h1>
          <p className="text-sm sm:text-base text-[#5C4B3E] leading-relaxed break-words">
            {isAdminOnly
              ? `Hi ${name}! This page is restricted to KSL Kutumba Samithi admins.`
              : `Hi ${name}! Members, Chat, and Expenses are private to approved KSL Kutumba Samithi members. Ask an admin to approve your account, then refresh the page.`}
          </p>
        </div>

        <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/"
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#E86A33] hover:bg-[#D55924] text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Back to Home</span>
          </Link>

          <Link
            to="/profile"
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FFF7EC] hover:bg-[#F7EAD9] border border-[#E2D2C0] text-[#4A3A2E] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
          >
            <User className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>View Profile</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
