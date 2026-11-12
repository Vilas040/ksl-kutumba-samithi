import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Copy,
  Loader2,
  Lock,
  MessageCircle,
  Phone,
  Shield,
  Wallet,
} from 'lucide-react';
import Avatar from '../components/Avatar';
import { useAuth } from '../hooks/useAuth';
import { formatRoleLabel } from '../lib/authHelpers';
import { buildWhatsAppUrl } from '../lib/contactHelpers';
import { supabase } from '../lib/supabase';

export default function MemberDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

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
        supabase
          .from('profiles')
          .select('id, display_name, avatar_url, bio, role')
          .eq('id', id)
          .in('role', ['member', 'admin'])
          .eq('is_blocked', false)
          .maybeSingle(),
        supabase.rpc('get_member_contact', { target: id }),
      ]);

      if (profileRes.error) {
        setError('Could not load this member profile.');
        return;
      }

      if (!profileRes.data) {
        setMember(null);
        return;
      }

      setMember(profileRes.data);

      if (!contactRes.error && contactRes.data) {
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
  }, [id]);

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
        <Link
          to="/members"
          className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#D8C7B6] hover:bg-[#F7EFE4] text-sm font-semibold text-[#231B15] inline-flex items-center gap-2 transition-colors"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Back to Members</span>
        </Link>
      </div>

      {loading ? (
        <div className="rounded-3xl bg-white border border-[#EADFD2] p-8 flex items-center justify-center gap-3 text-[#5C4B3E]">
          <Loader2 className="w-5 h-5 animate-spin text-[#E86A33]" aria-hidden="true" />
          <span className="text-sm font-medium">Loading member...</span>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-3xl bg-[#FEF2F2] border border-[#FECACA] p-5 space-y-3 text-sm text-[#DC2626]"
        >
          <p className="font-medium break-words">{error}</p>
          <button
            type="button"
            onClick={loadMemberDetail}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#231B15] text-white font-semibold text-sm cursor-pointer"
          >
            Try again
          </button>
        </div>
      ) : !member ? (
        <div className="rounded-3xl bg-white border border-[#EADFD2] p-6 text-center space-y-3">
          <h1 className="text-xl font-extrabold text-[#231B15]">
            Member not found
          </h1>
          <p className="text-sm text-[#5C4B3E]">
            This profile may not exist or is not an active member.
          </p>
        </div>
      ) : (
        <div className="rounded-3xl bg-white/95 border border-[#EADFD2] p-5 sm:p-7 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
            <Avatar
              src={member.avatar_url}
              name={member.display_name || 'KSL Friend'}
              sizeClass="w-20 h-20 sm:w-24 sm:h-24 text-2xl"
            />

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-[clamp(1.4rem,4vw,1.9rem)] font-extrabold text-[#231B15] leading-tight break-words">
                  {member.display_name?.trim() || 'KSL Friend'}
                </h1>
                {member.id === user?.id ? (
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#E5ECFA] text-[#2B54A3]">
                    You
                  </span>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full ${
                    member.role === 'admin'
                      ? 'bg-[#DCF2E6] text-[#2D6A4F]'
                      : 'bg-[#FDE8DC] text-[#C94F1D]'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{formatRoleLabel(member.role)}</span>
                </span>

                {member.id !== user?.id ? (
                  <button
                    type="button"
                    disabled={startingChat}
                    onClick={handleStartDirectChat}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#E86A33] hover:bg-[#D55924] disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                  >
                    {startingChat ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                        <span>Opening chat...</span>
                      </>
                    ) : (
                      <>
                        <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Message</span>
                      </>
                    )}
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-[#FFFBF5] border border-[#EADFD2] p-4 space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-[#7A5438]">
              Bio
            </p>
            <p className="text-sm sm:text-base text-[#231B15] leading-relaxed break-words">
              {member.bio?.trim() || 'No bio added yet.'}
            </p>
          </div>

          {/* Shared Contact Section */}
          <div className="rounded-2xl bg-[#FFF7EC] border border-[#EADFD2] p-4 sm:p-5 space-y-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[#7A5438]">
              Contact &amp; UPI
            </p>

            {!contact.phone_e164 && !contact.upi_id ? (
              <div className="flex items-start gap-2.5 text-sm text-[#5C4B3E]">
                <Lock className="w-4 h-4 shrink-0 mt-0.5 text-[#8C7461]" aria-hidden="true" />
                <p className="break-words">
                  This member keeps their phone number and UPI ID private.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {contact.phone_e164 ? (
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 min-w-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Phone className="w-4 h-4 text-[#2D6A4F] shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-xs text-[#7A5438]">Phone</p>
                        <p className="font-bold text-sm sm:text-base text-[#231B15] break-all">
                          {contact.phone_e164}
                        </p>
                      </div>
                    </div>

                    {whatsappUrl ? (
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1EB956] text-[#0B2E19] font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-xs shrink-0 transition-colors"
                      >
                        <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Call on WhatsApp</span>
                      </a>
                    ) : null}
                  </div>
                ) : null}

                {contact.upi_id ? (
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 min-w-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Wallet className="w-4 h-4 text-[#E86A33] shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-xs text-[#7A5438]">UPI ID</p>
                        <p className="font-bold text-sm sm:text-base text-[#231B15] break-all">
                          {contact.upi_id}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleCopyUpi}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-[#F7EFE4] border border-[#D8C7B6] text-[#231B15] font-semibold text-sm inline-flex items-center justify-center gap-2 shrink-0 transition-colors cursor-pointer"
                    >
                      {copiedUpi ? (
                        <>
                          <Check className="w-4 h-4 text-[#2D6A4F] shrink-0" aria-hidden="true" />
                          <span>Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>Copy UPI ID</span>
                        </>
                      )}
                    </button>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

