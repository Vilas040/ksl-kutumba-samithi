import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Loader2,
  LogOut,
  Mail,
  Phone,
  Save,
  Shield,
  Trash2,
  Wallet,
} from 'lucide-react';
import Avatar from '../components/Avatar';
import { useAuth } from '../hooks/useAuth';
import { formatRoleLabel, hasRequiredRole } from '../lib/authHelpers';
import {
  COUNTRY_CODES,
  buildE164Phone,
  parseE164Phone,
  validateUpiId,
} from '../lib/contactHelpers';
import { compressAvatarImage } from '../lib/imageCompression';
import { supabase } from '../lib/supabase';

export default function ProfilePage() {
  const { user, profile, role, refreshProfile, signOut } = useAuth();
  const isMemberOrAdmin = hasRequiredRole(role, 'member');

  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url || '');
  const [pendingAvatar, setPendingAvatar] = useState(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);

  // Member/admin-only contact fields
  const [countryCode, setCountryCode] = useState('+91');
  const [phoneLocal, setPhoneLocal] = useState('');
  const [upiId, setUpiId] = useState('');
  const [showPhone, setShowPhone] = useState(false);
  const [showUpi, setShowUpi] = useState(false);
  const [contactsLoading, setContactsLoading] = useState(false);

  const [compressing, setCompressing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const fileInputRef = useRef(null);
  const previewUrlRef = useRef(null);

  useEffect(() => {
    setDisplayName(profile?.display_name || '');
    setBio(profile?.bio || '');
    setAvatarUrl(profile?.avatar_url || '');
  }, [profile]);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!supabase || !user?.id || !isMemberOrAdmin) return;
    let active = true;

    async function loadContacts() {
      setContactsLoading(true);
      try {
        const { data, error: fetchErr } = await supabase
          .from('profile_contacts')
          .select('phone_e164, upi_id, show_phone, show_upi')
          .eq('user_id', user.id)
          .maybeSingle();

        if (!active || fetchErr) return;

        if (data) {
          const parsed = parseE164Phone(data.phone_e164);
          setCountryCode(parsed.countryCode);
          setPhoneLocal(parsed.localNumber);
          setUpiId(data.upi_id || '');
          setShowPhone(Boolean(data.show_phone));
          setShowUpi(Boolean(data.show_upi));
        }
      } finally {
        if (active) setContactsLoading(false);
      }
    }

    loadContacts();
    return () => {
      active = false;
    };
  }, [user?.id, isMemberOrAdmin]);

  async function handleFileSelect(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError('');
    setSuccess('');
    setCompressing(true);

    try {
      const compressed = await compressAvatarImage(file);
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
      previewUrlRef.current = compressed.previewUrl;
      setPendingAvatar(compressed);
      setRemoveAvatar(false);
    } catch (err) {
      setError(err?.message || 'Could not process that image.');
    } finally {
      setCompressing(false);
    }
  }

  function handleClearPhoto() {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPendingAvatar(null);
    setRemoveAvatar(true);
    setSuccess('');
    setError('');
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!supabase || !user?.id) return;

    setError('');
    setSuccess('');

    const cleanName = displayName.trim();
    if (cleanName.length < 2 || cleanName.length > 40) {
      setError('Display name must be between 2 and 40 characters.');
      return;
    }

    const cleanBio = bio.trim();
    if (cleanBio.length > 300) {
      setError('Bio must be 300 characters or fewer.');
      return;
    }

    let phoneResult = { value: null, error: null };
    let upiResult = { value: null, error: null };

    if (isMemberOrAdmin) {
      phoneResult = buildE164Phone(countryCode, phoneLocal);
      if (phoneResult.error) {
        setError(phoneResult.error);
        return;
      }

      upiResult = validateUpiId(upiId);
      if (upiResult.error) {
        setError(upiResult.error);
        return;
      }
    }

    setSaving(true);
    try {
      let finalAvatarUrl = avatarUrl || null;

      if (pendingAvatar) {
        const objectPath = `${user.id}/avatar.${pendingAvatar.extension}`;
        const { error: uploadErr } = await supabase.storage
          .from('avatars')
          .upload(objectPath, pendingAvatar.blob, {
            upsert: true,
            contentType: pendingAvatar.mimeType,
            cacheControl: '3600',
          });

        if (uploadErr) {
          setError(
            'Could not upload your photo. Check that the avatars storage bucket exists.'
          );
          return;
        }

        const { data: pub } = supabase.storage
          .from('avatars')
          .getPublicUrl(objectPath);
        finalAvatarUrl = `${pub.publicUrl}?t=${Date.now()}`;
      } else if (removeAvatar) {
        finalAvatarUrl = null;
        await supabase.storage
          .from('avatars')
          .remove([
            `${user.id}/avatar.webp`,
            `${user.id}/avatar.jpg`,
            `${user.id}/avatar.png`,
          ]);
      }

      const { error: profileErr } = await supabase
        .from('profiles')
        .update({
          display_name: cleanName,
          bio: cleanBio || null,
          avatar_url: finalAvatarUrl,
        })
        .eq('id', user.id);

      if (profileErr) {
        setError('Could not save your profile details. Please try again.');
        return;
      }

      if (isMemberOrAdmin) {
        const { error: contactErr } = await supabase
          .from('profile_contacts')
          .upsert(
            {
              user_id: user.id,
              phone_e164: phoneResult.value,
              upi_id: upiResult.value,
              show_phone: showPhone,
              show_upi: showUpi,
            },
            { onConflict: 'user_id' }
          );

        if (contactErr) {
          setError(
            'Saved your name and bio, but could not save phone/UPI settings.'
          );
          return;
        }
      }

      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
      setPendingAvatar(null);
      setRemoveAvatar(false);
      await refreshProfile();
      setSuccess('Profile saved!');
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  }

  const displayedAvatarSrc = removeAvatar
    ? null
    : pendingAvatar?.previewUrl || avatarUrl || null;
  const email = profile?.email || user?.email || '—';
  const roleLabel = formatRoleLabel(role);

  return (
    <section className="max-w-2xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 min-w-0">
        <div className="space-y-1 min-w-0">
          <h1 className="text-[clamp(1.5rem,4vw,2.1rem)] font-extrabold text-[#231B15] tracking-tight break-words">
            Your Profile
          </h1>
          <p className="text-sm sm:text-base text-[#5C4B3E] break-words">
            Update how friends in Kumaraswamy Layout see you.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#231B15] hover:bg-[#3A2E25] disabled:opacity-60 text-white font-bold text-sm inline-flex items-center justify-center gap-2 self-start sm:self-auto shrink-0 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{signingOut ? 'Logging out...' : 'Log out'}</span>
        </button>
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-3xl bg-white/95 border border-[#EADFD2] p-5 sm:p-7 shadow-xs space-y-6"
        noValidate
      >
        {/* Top Summary & Avatar Upload */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
          <Avatar
            src={displayedAvatarSrc}
            name={displayName || email}
            sizeClass="w-20 h-20 text-2xl"
          />

          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full ${
                  role === 'admin'
                    ? 'bg-[#DCF2E6] text-[#2D6A4F]'
                    : role === 'member'
                      ? 'bg-[#FDE8DC] text-[#C94F1D]'
                      : 'bg-[#FEF3C7] text-[#B45309]'
                }`}
              >
                <Shield className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{roleLabel}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs text-[#6A5749] min-w-0 break-all">
                <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{email}</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                id="avatar-file-input"
                type="file"
                accept="image/*"
                onChange={handleFileSelect}
                className="sr-only"
              />
              <label
                htmlFor="avatar-file-input"
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FFF7EC] hover:bg-[#F7EAD9] border border-[#D8C7B6] text-[#231B15] font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                {compressing ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                ) : (
                  <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>{compressing ? 'Compressing...' : 'Change photo'}</span>
              </label>

              {displayedAvatarSrc ? (
                <button
                  type="button"
                  onClick={handleClearPhoto}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-[#FEF2F2] border border-[#E2D2C0] text-[#DC2626] font-semibold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Remove</span>
                </button>
              ) : null}
            </div>

            {pendingAvatar ? (
              <p className="text-xs font-medium text-[#2D6A4F]">
                Compressed to {Math.round(pendingAvatar.sizeBytes / 1024)} KB (
                {pendingAvatar.width}&times;{pendingAvatar.height}) — save to
                upload.
              </p>
            ) : (
              <p className="text-xs text-[#7A5438]">
                Auto-compressed in your browser (max 256&times;256, under 100 KB).
              </p>
            )}
          </div>
        </div>

        {/* Display Name & Bio */}
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="profile-display-name"
              className="block text-sm font-semibold text-[#231B15]"
            >
              Display name
            </label>
            <input
              id="profile-display-name"
              type="text"
              maxLength={40}
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              onFocus={(e) =>
                e.currentTarget.scrollIntoView({ block: 'nearest' })
              }
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FFFBF5] border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-2 focus:outline-[#E86A33]/30 text-base text-[#231B15]"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="profile-bio"
                className="block text-sm font-semibold text-[#231B15]"
              >
                Short bio
              </label>
              <span className="text-xs text-[#7A5438]">
                {bio.length} / 300
              </span>
            </div>
            <textarea
              id="profile-bio"
              rows={3}
              maxLength={300}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              onFocus={(e) =>
                e.currentTarget.scrollIntoView({ block: 'nearest' })
              }
              placeholder="Filter coffee enthusiast, cricket on Sundays..."
              className="w-full min-h-[88px] p-3.5 rounded-xl bg-[#FFFBF5] border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-2 focus:outline-[#E86A33]/30 text-base text-[#231B15] placeholder:text-[#9C8673]"
            />
          </div>
        </div>

        {/* Members & Admin Only Contact Settings */}
        {isMemberOrAdmin ? (
          <div className="rounded-2xl bg-[#FFFBF5] border border-[#EADFD2] p-4 sm:p-5 space-y-5">
            <div className="space-y-1">
              <h2 className="text-base font-extrabold text-[#231B15]">
                Member Contact &amp; UPI (Optional)
              </h2>
              <p className="text-xs sm:text-sm text-[#5C4B3E] break-words">
                Only approved members can see these, and only if you turn on the
                switches below. Visitors never see phone numbers or UPI IDs.
              </p>
            </div>

            {contactsLoading ? (
              <div className="flex items-center gap-2 text-sm text-[#5C4B3E]">
                <Loader2 className="w-4 h-4 animate-spin text-[#E86A33]" aria-hidden="true" />
                <span>Loading your saved contact settings...</span>
              </div>
            ) : (
              <>
                {/* Phone */}
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="profile-phone"
                      className="text-sm font-semibold text-[#231B15] flex items-center gap-1.5"
                    >
                      <Phone className="w-4 h-4 text-[#E86A33] shrink-0" aria-hidden="true" />
                      <span>WhatsApp / Phone number</span>
                    </label>
                    <div className="flex flex-col min-[420px]:flex-row gap-2">
                      <select
                        aria-label="Country code"
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        className="min-h-[44px] px-3 py-2 rounded-xl bg-white border border-[#D8C7B6] text-base text-[#231B15] min-[420px]:w-40 shrink-0"
                      >
                        {COUNTRY_CODES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.label}
                          </option>
                        ))}
                      </select>

                      <input
                        id="profile-phone"
                        type="tel"
                        inputMode="numeric"
                        value={phoneLocal}
                        onChange={(e) =>
                          setPhoneLocal(e.target.value.replace(/\D/g, ''))
                        }
                        onFocus={(e) =>
                          e.currentTarget.scrollIntoView({ block: 'nearest' })
                        }
                        placeholder="9876543210"
                        className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white border border-[#D8C7B6] focus:border-[#E86A33] text-base text-[#231B15] placeholder:text-[#9C8673]"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 min-w-0">
                    <span className="text-sm font-medium text-[#4A3A2E] break-words">
                      Show my phone to members
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={showPhone}
                      aria-label="Show my phone to members"
                      onClick={() => setShowPhone((v) => !v)}
                      className={`min-w-[56px] min-h-[44px] px-1.5 rounded-full flex items-center shrink-0 transition-colors cursor-pointer ${
                        showPhone ? 'bg-[#2D6A4F]' : 'bg-[#D8C7B6]'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-full bg-white shadow-sm transform transition-transform ${
                          showPhone ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <hr className="border-[#EADFD2]" />

                {/* UPI ID */}
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="profile-upi"
                      className="text-sm font-semibold text-[#231B15] flex items-center gap-1.5"
                    >
                      <Wallet className="w-4 h-4 text-[#2D6A4F] shrink-0" aria-hidden="true" />
                      <span>UPI ID</span>
                    </label>
                    <input
                      id="profile-upi"
                      type="text"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      onFocus={(e) =>
                        e.currentTarget.scrollIntoView({ block: 'nearest' })
                      }
                      placeholder="name@okaxis"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white border border-[#D8C7B6] focus:border-[#E86A33] text-base text-[#231B15] placeholder:text-[#9C8673]"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 min-w-0">
                    <span className="text-sm font-medium text-[#4A3A2E] break-words">
                      Show my UPI ID to members
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={showUpi}
                      aria-label="Show my UPI ID to members"
                      onClick={() => setShowUpi((v) => !v)}
                      className={`min-w-[56px] min-h-[44px] px-1.5 rounded-full flex items-center shrink-0 transition-colors cursor-pointer ${
                        showUpi ? 'bg-[#2D6A4F]' : 'bg-[#D8C7B6]'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-full bg-white shadow-sm transform transition-transform ${
                          showUpi ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="rounded-2xl bg-[#FFF7EC] border border-[#EADFD2] p-4 text-xs sm:text-sm text-[#6A5749] break-words">
            You are currently a <strong>Visitor</strong>. Once an admin approves
            you as a Member, you can also share an optional phone number and UPI
            ID with the group.
          </div>
        )}

        {error ? (
          <p
            role="alert"
            className="text-sm font-medium text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-4 py-3 break-words"
          >
            {error}
          </p>
        ) : null}

        {success ? (
          <p
            role="status"
            className="text-sm font-medium text-[#2D6A4F] bg-[#F1F8F4] border border-[#B7DEC7] rounded-xl px-4 py-3 flex items-center gap-2 break-words"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{success}</span>
          </p>
        ) : null}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving || compressing}
            className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl bg-[#E86A33] hover:bg-[#D55924] disabled:opacity-60 text-white font-bold text-base inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{saving ? 'Saving...' : 'Save profile'}</span>
          </button>
        </div>
      </form>
    </section>
  );
}
