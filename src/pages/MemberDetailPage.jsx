import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Copy,
  Eye,
  Loader2,
  Lock,
  MessageCircle,
  Phone,
  Shield,
  Wallet,
} from 'lucide-react';
import Avatar from '../components/Avatar';
import { Badge, Card, CardListSkeleton, getButtonClasses } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { formatRoleLabel, hasRequiredRole } from '../lib/authHelpers';
import { buildWhatsAppUrl } from '../lib/contactHelpers';
import { supabase } from '../lib/supabase';

export default function MemberDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, role } = useAuth();
  const isMemberOrAdmin = hasRequiredRole(role, 'member');

  const [member, setMember] = useState(null);
  const [contact, setContact] = useState({ phone_e164: null, upi_id: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [startingChat, setStartingChat] = useState(false);

  const loadMemberDetail = useCallback(async () => {
    if (!supabase || !id) return;
    setLoading(true);
    setError('');

    try {
      const [profileRes, contactRes] = await Promise.all([
        supabase.rpc('get_member_profile', { target: id }),
        isMemberOrAdmin
          ? supabase.rpc('get_member_contact', { target: id })
          : Promise.resolve({ data: null, error: null }),
      ]);

      if (profileRes.error) {
        setError('Could not load this member profile.');
        return;
      }

      const memberRow = Array.isArray(profileRes.data)
        ? profileRes.data[0] || null
        : profileRes.data || null;

      if (!memberRow) {
        setMember(null);
        return;
      }

      setMember(memberRow);

      if (isMemberOrAdmin && !contactRes.error && contactRes.data) {
        const row = Array.isArray(contactRes.data)
          ? contactRes.data[0]
          : contactRes.data;
        setContact({
          phone_e164: row?.phone_e164 || null,
          upi_id: row?.upi_id || null,
        });
      } else {
        setContact({ phone_e164: null, upi_id: null });
      }
    } catch {
      setError('Could not load this member profile.');
    } finally {
      setLoading(false);
    }
  }, [id, isMemberOrAdmin]);

  useEffect(() => {
    loadMemberDetail();
  }, [loadMemberDetail]);

  async function handleCopyUpi() {
    if (!contact.upi_id) return;
    try {
      await navigator.clipboard.writeText(contact.upi_id);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // Clipboard fallback not critical
    }
  }

  async function handleStartDirectChat() {
    if (!supabase || !member?.id || startingChat) return;
    setStartingChat(true);
    try {
      const { data: convId, error: rpcErr } = await supabase.rpc(
        'get_or_create_direct',
        { p_other_user: member.id }
      );
      if (rpcErr || !convId) {
        setError('Could not start a 1:1 chat right now.');
        return;
      }
      navigate(`/chat/${convId}`);
    } catch {
      setError('Could not start a 1:1 chat right now.');
    } finally {
      setStartingChat(false);
    }
  }

  const whatsappUrl = buildWhatsAppUrl(contact.phone_e164);

  return (
    <section className="max-w-xl mx-auto space-y-5">
      <div>
        <Link to="/members" className={getButtonClasses({ variant: 'secondary', size: 'sm' })}>
          <ArrowLeft className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>Back to Members</span>
        </Link>
      </div>

      {!isMemberOrAdmin ? (
        <div
          role="note"
          className="rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] px-3.5 py-2.5 flex items-center gap-2 text-xs sm:text-sm font-medium text-[var(--ksl-text-secondary)]"
        >
          <Eye
            className="w-5 h-5 shrink-0 text-[var(--ksl-accent-text)]"
            aria-hidden="true"
          />
          <span className="break-words">You are viewing as a visitor.</span>
        </div>
      ) : null}

      {loading ? (
        <CardListSkeleton count={2} />
      ) : error ? (
        <div
          role="alert"
          className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-5 space-y-3 text-sm text-[var(--ksl-danger-text)]"
        >
          <p className="font-semibold break-words">{error}</p>
          <button
            type="button"
            onClick={loadMemberDetail}
            className={getButtonClasses({ variant: 'danger', size: 'sm' })}
          >
            Try again
          </button>
        </div>
      ) : !member ? (
        <Card padding="p-6" className="text-center space-y-3">
          <h1 className="text-xl font-semibold text-[var(--ksl-text-primary)]">
            Member not found
          </h1>
          <p className="text-sm text-[var(--ksl-text-secondary)]">
            This profile may not exist or is not an active member.
          </p>
        </Card>
      ) : (
        <Card variant="elevated" padding="p-5 sm:p-7" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
            <Avatar
              src={member.avatar_url}
              name={member.display_name || 'KSL Friend'}
              sizeClass="w-20 h-20 sm:w-24 sm:h-24 text-2xl"
            />

            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-[clamp(1.4rem,4vw,1.9rem)] font-semibold text-[var(--ksl-text-primary)] leading-tight break-words">
                  {member.display_name?.trim() || 'KSL Friend'}
                </h1>
                {member.id === user?.id ? <Badge variant="info">You</Badge> : null}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <Badge
                  variant={member.role === 'admin' ? 'teal' : 'saffron'}
                  icon={Shield}
                >
                  {formatRoleLabel(member.role)}
                </Badge>

                {isMemberOrAdmin && member.id !== user?.id ? (
                  <button
                    type="button"
                    disabled={startingChat}
                    onClick={handleStartDirectChat}
                    className={getButtonClasses({ variant: 'primary', size: 'sm' })}
                  >
                    {startingChat ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
                        <span>Opening chat...</span>
                      </>
                    ) : (
                      <>
                        <MessageCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
                        <span>Message</span>
                      </>
                    )}
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-[var(--ksl-bg)] border border-[var(--ksl-border)] p-4 space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--ksl-text-muted)]">
              Bio
            </p>
            <p className="text-sm sm:text-base text-[var(--ksl-text-primary)] leading-relaxed break-words">
              {member.bio?.trim() || 'No bio added yet.'}
            </p>
          </div>

          {/* Shared Contact Section (Members & Admin ONLY — hidden for Visitors) */}
          {isMemberOrAdmin ? (
          <div className="rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] p-4 sm:p-5 space-y-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--ksl-text-muted)]">
              Contact &amp; UPI
            </p>

            {!contact.phone_e164 && !contact.upi_id ? (
              <div className="flex items-start gap-3 text-sm text-[var(--ksl-text-secondary)]">
                <Lock className="w-5 h-5 shrink-0 mt-0.5 text-[var(--ksl-text-muted)]" aria-hidden="true" />
                <p className="break-words">
                  This member keeps their phone number and UPI ID private.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {contact.phone_e164 ? (
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 min-w-0">
                    <div className="flex items-center gap-3 min-w-0">
                      <Phone className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-xs text-[var(--ksl-text-secondary)]">Phone</p>
                        <p className="font-bold text-sm sm:text-base text-[var(--ksl-text-primary)] break-all ksl-num">
                          {contact.phone_e164}
                        </p>
                      </div>
                    </div>

                    {whatsappUrl ? (
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--ksl-whatsapp)] hover:bg-[var(--ksl-whatsapp-hover)] text-[var(--ksl-on-whatsapp)] font-semibold text-sm inline-flex items-center justify-center gap-2 shadow-ksl-sm shrink-0 transition-colors"
                      >
                        <Phone className="w-5 h-5 shrink-0" aria-hidden="true" />
                        <span>Call on WhatsApp</span>
                      </a>
                    ) : null}
                  </div>
                ) : null}

                {contact.upi_id ? (
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 min-w-0">
                    <div className="flex items-center gap-3 min-w-0">
                      <Wallet className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-xs text-[var(--ksl-text-secondary)]">UPI ID</p>
                        <p className="font-bold text-sm sm:text-base text-[var(--ksl-text-primary)] break-all">
                          {contact.upi_id}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleCopyUpi}
                      className={getButtonClasses({ variant: 'secondary', size: 'sm', className: 'shrink-0' })}
                    >
                      {copiedUpi ? (
                        <>
                          <Check className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
                          <span>Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-5 h-5 shrink-0" aria-hidden="true" />
                          <span>Copy UPI ID</span>
                        </>
                      )}
                    </button>
                  </div>
                ) : null}
              </div>
            )}
          </div>
          ) : null}
        </Card>
      )}
    </section>
  );
}
