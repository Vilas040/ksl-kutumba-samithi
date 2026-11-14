import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Edit2,
  ExternalLink,
  Loader2,
  MessageCircle,
  Phone,
  Shield,
  Smile,
  Tag,
  Trash2,
  User,
  Wallet,
  X,
} from 'lucide-react';
import Avatar from './Avatar';
import ConfirmDialog from './ConfirmDialog';
import { Badge, SheetModal, getButtonClasses } from './ui';
import { useAuth } from '../hooks/useAuth';
import { formatRoleLabel, hasRequiredRole } from '../lib/authHelpers';
import { buildWhatsAppUrl } from '../lib/contactHelpers';
import { resolveDisplayName, saveLocalNickname, syncNicknameWithRemote } from '../lib/nicknameHelpers';
import { supabase } from '../lib/supabase';

export default function ContactInfoSheet({
  open,
  userId,
  conversationId,
  fallbackName = 'KSL Member',
  fallbackAvatarUrl = null,
  nicknames = {},
  onClose,
  onOpenDirectChat,
  onViewImage,
  onClearChat,
}) {
  const { user: currentUser, role: myRole } = useAuth();
  const isMemberOrAdmin = hasRequiredRole(myRole, 'member');
  const cleanUserId = typeof userId === 'string' ? userId : (userId?.id || null);

  const [profile, setProfile] = useState(null);
  const [contact, setContact] = useState({ phone_e164: null, upi_id: null });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [copiedUpi, setCopiedUpi] = useState(false);
  const [editingNickname, setEditingNickname] = useState(false);
  const [nicknameInput, setNicknameInput] = useState('');
  const [savingNickname, setSavingNickname] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  // Resolved display name from nickname system
  const nameInfo = resolveDisplayName(
    cleanUserId,
    profile?.display_name || fallbackName,
    nicknames
  );

  useEffect(() => {
    if (!open || !cleanUserId || !supabase) return;
    let active = true;

    async function loadData() {
      setLoading(true);
      setError(null);
      setEditingNickname(false);
      try {
        const [profRes, contactRes] = await Promise.all([
          supabase.rpc('get_member_profile', { target: cleanUserId }),
          isMemberOrAdmin
            ? supabase.rpc('get_member_contact', { target: cleanUserId })
            : Promise.resolve({ data: null, error: null }),
        ]);

        if (!active) return;

        if (profRes.error) {
          setError('Could not load profile details.');
        } else {
          const row = Array.isArray(profRes.data) ? profRes.data[0] : profRes.data;
          setProfile(row || null);
        }

        if (contactRes.data) {
          const cRow = Array.isArray(contactRes.data) ? contactRes.data[0] : contactRes.data;
          setContact({
            phone_e164: cRow?.phone_e164 || null,
            upi_id: cRow?.upi_id || null,
          });
        }
      } catch {
        if (active) setError('Could not load member details.');
      } finally {
        if (active) setLoading(false);
      }
    }

    loadData();
    return () => {
      active = false;
    };
  }, [open, cleanUserId, isMemberOrAdmin]);

  if (!open) return null;

  const currentNickname = cleanUserId ? nicknames?.[cleanUserId] || '' : '';
  const avatarUrl = profile?.avatar_url || fallbackAvatarUrl;
  const whatsappUrl = contact.phone_e164
    ? buildWhatsAppUrl(contact.phone_e164, 'Hey from KSL!')
    : null;

  async function handleSaveNickname(e) {
    e.preventDefault();
    if (!cleanUserId) return;
    setSavingNickname(true);
    try {
      const clean = nicknameInput.trim().slice(0, 40);
      await syncNicknameWithRemote(supabase, cleanUserId, clean);
      setEditingNickname(false);
    } finally {
      setSavingNickname(false);
    }
  }

  function handleStartEditNickname() {
    setNicknameInput(currentNickname || '');
    setEditingNickname(true);
  }

  async function handleRemoveNickname() {
    if (!cleanUserId) return;
    setSavingNickname(true);
    try {
      await syncNicknameWithRemote(supabase, cleanUserId, '');
      setEditingNickname(false);
    } finally {
      setSavingNickname(false);
    }
  }

  async function handleCopyUpi() {
    if (!contact.upi_id) return;
    try {
      await navigator.clipboard.writeText(contact.upi_id);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // Non-fatal
    }
  }

  return (
    <>
      <SheetModal
      open={open}
      maxWidthClass="sm:max-w-md"
      titleId="contact-info-title"
      title="Contact Info"
      subtitle={nameInfo.displayName}
      onClose={onClose}
    >
      <div className="space-y-5 text-center sm:text-left">
        {/* Large Profile Photo & Header */}
        <div className="flex flex-col items-center gap-3 pt-1 pb-3 border-b border-[var(--ksl-border)]">
          <div className="relative group">
            <button
              type="button"
              onClick={() => avatarUrl && onViewImage?.(avatarUrl)}
              aria-label="View photo in big"
              className={`rounded-full p-1 bg-gradient-to-tr from-[var(--ksl-accent)] to-[var(--ksl-border-strong)] shadow-lg ${
                avatarUrl ? 'cursor-pointer hover:scale-105 transition-transform' : 'cursor-default'
              }`}
            >
              <Avatar
                src={avatarUrl}
                name={nameInfo.displayName}
                sizeClass="w-24 h-24 sm:w-28 sm:h-28 text-2xl"
              />
            </button>
          </div>

          <div className="text-center space-y-1 min-w-0 max-w-full px-2">
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <h3 className="text-xl font-bold text-[var(--ksl-text-primary)] break-words">
                {nameInfo.displayName}
              </h3>
              <Badge variant="teal">
                {formatRoleLabel(profile?.role || 'member')}
              </Badge>
            </div>

            {nameInfo.isCustom ? (
              <p className="text-xs text-[var(--ksl-text-secondary)]">
                Real name: <span className="font-semibold">{nameInfo.realName}</span>
              </p>
            ) : null}
          </div>

          {/* Quick Nickname Pill / Edit Action */}
          {!editingNickname ? (
            <button
              type="button"
              onClick={handleStartEditNickname}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[var(--ksl-border-strong)] bg-[var(--ksl-surface-muted)] text-xs font-semibold text-[var(--ksl-text-secondary)] hover:text-[var(--ksl-text-primary)] hover:border-[var(--ksl-accent)] transition-colors cursor-pointer"
            >
              <Tag className="w-3.5 h-3.5 text-[var(--ksl-accent-text)]" aria-hidden="true" />
              <span>{nameInfo.isCustom ? 'Change nickname' : 'Add nickname'}</span>
            </button>
          ) : (
            <form onSubmit={handleSaveNickname} className="w-full max-w-xs space-y-2 pt-1">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={40}
                  value={nicknameInput}
                  onChange={(e) => setNicknameInput(e.target.value)}
                  placeholder="e.g., Chinnu or Captain"
                  autoFocus
                  className="flex-1 px-3 py-1.5 rounded-xl border border-[var(--ksl-accent)] bg-[var(--ksl-surface)] text-base sm:text-sm font-semibold text-[var(--ksl-text-primary)] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={savingNickname}
                  className={getButtonClasses({ variant: 'primary', size: 'sm' })}
                >
                  Save
                </button>
                {currentNickname ? (
                  <button
                    type="button"
                    onClick={handleRemoveNickname}
                    disabled={savingNickname}
                    className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
                    title="Remove nickname"
                  >
                    Clear
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setEditingNickname(false)}
                  disabled={savingNickname}
                  className="p-1.5 rounded-lg text-[var(--ksl-text-muted)] hover:text-[var(--ksl-text-primary)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[10px] text-[var(--ksl-text-muted)]">
                Nicknames are private and visible only to you.
              </p>
            </form>
          )}
        </div>

        {/* Bio / About Section */}
        <div className="space-y-1.5">
          <p className="text-xs font-bold text-[var(--ksl-text-muted)] uppercase tracking-wider">
            About
          </p>
          <div className="p-3.5 rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] text-sm text-[var(--ksl-text-primary)] leading-relaxed">
            {profile?.bio ? (
              <p className="break-words">{profile.bio}</p>
            ) : (
              <p className="text-xs text-[var(--ksl-text-muted)] italic">
                No bio written yet &bull; Kumaraswamy Layout friend
              </p>
            )}
          </div>
        </div>

        {/* Contact Actions (WhatsApp & UPI) */}
        <div className="space-y-2.5">
          <p className="text-xs font-bold text-[var(--ksl-text-muted)] uppercase tracking-wider">
            Actions &amp; Details
          </p>

          <div className="space-y-2">
            {/* WhatsApp Call Link */}
            {whatsappUrl ? (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#25D366]/10 border border-[#25D366]/30 hover:bg-[#25D366]/20 transition-colors flex items-center justify-between gap-3 text-sm font-semibold text-[#128C7E] dark:text-[#25D366]"
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <Phone className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span className="truncate">Call on WhatsApp</span>
                </span>
                <ExternalLink className="w-4 h-4 shrink-0 opacity-70" aria-hidden="true" />
              </a>
            ) : (
              <div className="px-4 py-2.5 rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] flex items-center gap-2.5 text-xs text-[var(--ksl-text-muted)]">
                <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Phone number is hidden by this member</span>
              </div>
            )}

            {/* UPI ID */}
            {contact.upi_id ? (
              <div className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0 flex items-center gap-2.5">
                  <Wallet className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase font-bold text-[var(--ksl-text-muted)]">
                      UPI ID
                    </p>
                    <p className="font-semibold text-[var(--ksl-text-primary)] truncate ksl-num">
                      {contact.upi_id}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyUpi}
                  className="min-h-[36px] px-2.5 py-1 rounded-xl text-xs font-bold border border-[var(--ksl-border-strong)] bg-[var(--ksl-surface)] hover:bg-[var(--ksl-surface-hover)] transition-colors inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  {copiedUpi ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-green-600" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            ) : null}

            {/* Clear chat for my account in 1:1 chat */}
            {conversationId && onClearChat && (
              <div className="pt-2 border-t border-[var(--ksl-border)]">
                <button
                  type="button"
                  onClick={() => setConfirmClearOpen(true)}
                  className="w-full flex items-center justify-center gap-2 p-3 rounded-xl border border-[var(--ksl-danger-border)] text-xs font-semibold text-[var(--ksl-danger-text)] hover:bg-[var(--ksl-danger-soft)] transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Clear chat for my account</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      </SheetModal>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear chat for your account?"
        message="This will clear all messages in this conversation from your device and account view. The other member will still see their messages."
        confirmLabel="Clear chat"
        cancelLabel="Cancel"
        destructive
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={() => {
          setConfirmClearOpen(false);
          onClearChat?.(conversationId);
          onClose?.();
        }}
      />
    </>
  );
}

