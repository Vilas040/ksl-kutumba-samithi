import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  CheckCircle2,
  ChevronRight,
  Cake,
  History,
  Loader2,
  LogOut,
  Mail,
  Phone,
  Save,
  Shield,
  Trash2,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import Avatar from '../components/Avatar';
import {
  Badge,
  Card,
  CONTROL_INPUT_CLASSES,
  PageHeader,
  getButtonClasses,
} from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { formatRoleLabel, hasRequiredRole } from '../lib/authHelpers';
import { formatFriendOfLine } from '../lib/circleHelpers';
import {
  COUNTRY_CODES,
  buildE164Phone,
  parseE164Phone,
  validateUpiId,
} from '../lib/contactHelpers';
import { compressAvatarImage } from '../lib/imageCompression';
import { supabase } from '../lib/supabase';
import BirthdayPicker from '../components/BirthdayPicker';
import { formatBirthdayDisplay, validateBirthdayDate } from '../lib/homeHelpers';

export default function ProfilePage() {
  const { user, profile, role, circles, refreshProfile, signOut, birthday, setMyBirthday } = useAuth();
  const isMemberOrAdmin = hasRequiredRole(role, 'member');
  const friendOfLine = formatFriendOfLine(circles);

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

  // Member/admin birthday fields
  const [bDay, setBDay] = useState(birthday?.day || '');
  const [bMonth, setBMonth] = useState(birthday?.month || '');
  const [bYear, setBYear] = useState(birthday?.year || '');
  const [editingBirthday, setEditingBirthday] = useState(false);
  const [birthdaySaving, setBirthdaySaving] = useState(false);
  const [birthdayError, setBirthdayError] = useState('');
  const [birthdaySuccess, setBirthdaySuccess] = useState('');

  useEffect(() => {
    if (birthday) {
      setBDay(birthday.day || '');
      setBMonth(birthday.month || '');
      setBYear(birthday.year || '');
    }
  }, [birthday]);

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

  async function handleSaveBirthday(e) {
    if (e) e.preventDefault();
    setBirthdayError('');
    setBirthdaySuccess('');

    const validation = validateBirthdayDate(bDay, bMonth, bYear);
    if (!validation.valid) {
      setBirthdayError(validation.error);
      return;
    }

    setBirthdaySaving(true);
    try {
      const res = await setMyBirthday({
        day: Number(bDay),
        month: Number(bMonth),
        year: bYear ? Number(bYear) : null,
      });
      if (res?.error) {
        setBirthdayError(res.error);
      } else {
        setBirthdaySuccess('Birthday updated!');
        setEditingBirthday(false);
      }
    } finally {
      setBirthdaySaving(false);
    }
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
    <section className="ksl-stagger max-w-2xl mx-auto space-y-6">
      <PageHeader
        kicker="Account & Privacy"
        kickerIcon={User}
        kickerVariant="saffron"
        title="Your Profile"
        subtitle="Update how friends in Kumaraswamy Layout see you."
        actions={
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
          >
            <LogOut className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>{signingOut ? 'Logging out...' : 'Log out'}</span>
          </button>
        }
      />

      <Card as="form" onSubmit={handleSave} variant="elevated" padding="p-5 sm:p-7" className="space-y-6" noValidate>
        {/* Top Summary & Avatar Upload */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
          <Avatar
            src={displayedAvatarSrc}
            name={displayName || email}
            sizeClass="w-20 h-20 text-2xl"
          />

          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <Badge
                variant={
                  role === 'admin'
                    ? 'teal'
                    : role === 'member'
                      ? 'saffron'
                      : 'warn'
                }
                icon={Shield}
              >
                {roleLabel}
              </Badge>
              <span className="inline-flex items-center gap-1.5 text-xs text-[var(--ksl-text-secondary)] min-w-0 break-all">
                <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{email}</span>
              </span>
            </div>

            {isMemberOrAdmin && friendOfLine ? (
              <p className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[var(--ksl-accent-text)] break-words">
                <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{friendOfLine}</span>
              </p>
            ) : null}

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
                className={getButtonClasses({ variant: 'subtle', size: 'sm' })}
              >
                {compressing ? (
                  <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
                ) : (
                  <Camera className="w-5 h-5 shrink-0" aria-hidden="true" />
                )}
                <span>{compressing ? 'Compressing...' : 'Change photo'}</span>
              </label>

              {displayedAvatarSrc ? (
                <button
                  type="button"
                  onClick={handleClearPhoto}
                  className={getButtonClasses({ variant: 'dangerSoft', size: 'sm' })}
                >
                  <Trash2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>Remove</span>
                </button>
              ) : null}
            </div>

            {pendingAvatar ? (
              <p className="text-xs font-semibold text-[var(--ksl-accent-text)] ksl-num">
                Compressed to {Math.round(pendingAvatar.sizeBytes / 1024)} KB (
                {pendingAvatar.width}&times;{pendingAvatar.height}) &mdash; save to
                upload.
              </p>
            ) : (
              <p className="text-xs text-[var(--ksl-text-secondary)]">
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
              className="block text-sm font-semibold text-[var(--ksl-text-primary)]"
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
              className={CONTROL_INPUT_CLASSES}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="profile-bio"
                className="block text-sm font-semibold text-[var(--ksl-text-primary)]"
              >
                Short bio
              </label>
              <span className="text-xs text-[var(--ksl-text-secondary)] ksl-num">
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
              className={`${CONTROL_INPUT_CLASSES} min-h-[88px]`}
            />
          </div>
        </div>

        {/* Members & Admin Only Contact Settings */}
        {isMemberOrAdmin ? (
          <div className="rounded-2xl bg-[var(--ksl-surface-muted)]/70 border border-[var(--ksl-border)] p-4 sm:p-5 space-y-5">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[var(--ksl-text-primary)]">
                Member Contact &amp; UPI (Optional)
              </h2>
              <p className="text-xs sm:text-sm text-[var(--ksl-text-secondary)] break-words">
                Only approved members can see these, and only if you turn on the
                switches below. Visitors never see phone numbers or UPI IDs.
              </p>
            </div>

            {contactsLoading ? (
              <div className="flex items-center gap-2 text-sm text-[var(--ksl-text-secondary)]">
                <Loader2 className="w-5 h-5 animate-spin text-[var(--ksl-accent-text)]" aria-hidden="true" />
                <span>Loading your saved contact settings...</span>
              </div>
            ) : (
              <>
                {/* Phone */}
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="profile-phone"
                      className="text-sm font-semibold text-[var(--ksl-text-primary)] flex items-center gap-1.5"
                    >
                      <Phone className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
                      <span>WhatsApp / Phone number</span>
                    </label>
                    <div className="flex flex-col min-[420px]:flex-row gap-2">
                      <select
                        aria-label="Country code"
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        className={`${CONTROL_INPUT_CLASSES} min-[420px]:w-40 shrink-0 bg-[var(--ksl-surface)] cursor-pointer`}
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
                        className={`${CONTROL_INPUT_CLASSES} flex-1 min-w-0 bg-[var(--ksl-surface)] ksl-num`}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 min-w-0">
                    <span className="text-sm font-medium text-[var(--ksl-text-primary)] break-words">
                      Show my phone to members
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={showPhone}
                      aria-label="Show my phone to members"
                      onClick={() => setShowPhone((v) => !v)}
                      className={`min-w-[56px] min-h-[44px] px-1.5 rounded-full flex items-center shrink-0 transition-colors cursor-pointer ${
                        showPhone
                          ? 'bg-[var(--ksl-accent)]'
                          : 'bg-[var(--ksl-border-strong)]'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-full bg-[var(--ksl-surface)] shadow-sm transform transition-transform ${
                          showPhone ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <hr className="border-[var(--ksl-border)]" />

                {/* UPI ID */}
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="profile-upi"
                      className="text-sm font-semibold text-[var(--ksl-text-primary)] flex items-center gap-1.5"
                    >
                      <Wallet className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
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
                      className={`${CONTROL_INPUT_CLASSES} bg-[var(--ksl-surface)]`}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 min-w-0">
                    <span className="text-sm font-medium text-[var(--ksl-text-primary)] break-words">
                      Show my UPI ID to members
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={showUpi}
                      aria-label="Show my UPI ID to members"
                      onClick={() => setShowUpi((v) => !v)}
                      className={`min-w-[56px] min-h-[44px] px-1.5 rounded-full flex items-center shrink-0 transition-colors cursor-pointer ${
                        showUpi
                          ? 'bg-[var(--ksl-accent)]'
                          : 'bg-[var(--ksl-border-strong)]'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-full bg-[var(--ksl-surface)] shadow-sm transform transition-transform ${
                          showUpi ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <hr className="border-[var(--ksl-border)]" />

                {/* Birthday Row */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3 min-w-0">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-1.5 font-semibold text-sm text-[var(--ksl-text-primary)]">
                        <Cake className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
                        <span>Birthday</span>
                      </div>
                      <p className="text-xs text-[var(--ksl-text-secondary)]">
                        {birthday?.day && birthday?.month
                          ? formatBirthdayDisplay(birthday.day, birthday.month, birthday.year)
                          : 'Not set yet'}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingBirthday((v) => !v);
                        setBirthdayError('');
                        setBirthdaySuccess('');
                      }}
                      className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
                    >
                      {editingBirthday ? 'Cancel' : 'Change'}
                    </button>
                  </div>

                  <p className="text-xs text-[var(--muted)]">
                    Only your day and month are shown to other members. Your year stays private.
                  </p>

                  {editingBirthday ? (
                    <div className="p-4 rounded-2xl bg-[var(--surface-2)]/60 border border-[var(--border)] space-y-3">
                      <BirthdayPicker
                        day={bDay}
                        month={bMonth}
                        year={bYear}
                        onDayChange={setBDay}
                        onMonthChange={setBMonth}
                        onYearChange={setBYear}
                        disabled={birthdaySaving}
                      />

                      {birthdayError ? (
                        <p className="text-xs font-semibold text-[var(--ksl-danger-text)]">
                          {birthdayError}
                        </p>
                      ) : null}

                      <div className="flex justify-end pt-1">
                        <button
                          type="button"
                          disabled={birthdaySaving || !bDay || !bMonth}
                          onClick={handleSaveBirthday}
                          className={getButtonClasses({ variant: 'primary', size: 'sm' })}
                        >
                          {birthdaySaving ? 'Saving...' : 'Save birthday'}
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {birthdaySuccess ? (
                    <p className="text-xs font-semibold text-[var(--ksl-accent-text)] flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{birthdaySuccess}</span>
                    </p>
                  ) : null}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] p-4 text-xs sm:text-sm text-[var(--ksl-text-secondary)] break-words">
            You are currently a <strong className="text-[var(--ksl-text-primary)]">Visitor</strong>. Once an admin approves
            you as a Member, you can also share an optional phone number and UPI
            ID with the group.
          </div>
        )}

        {error ? (
          <p
            role="alert"
            className="text-sm font-semibold text-[var(--ksl-danger-text)] bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] rounded-xl px-4 py-3 break-words"
          >
            {error}
          </p>
        ) : null}

        {success ? (
          <p
            role="status"
            className="text-sm font-semibold text-[var(--ksl-accent-text)] bg-[var(--ksl-accent-soft)] border border-[var(--ksl-border)] rounded-xl px-4 py-3 flex items-center gap-2 break-words"
          >
            <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>{success}</span>
          </p>
        ) : null}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving || compressing}
            className={getButtonClasses({
              variant: 'primary',
              className: 'w-full sm:w-auto',
            })}
          >
            <Save className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>{saving ? 'Saving...' : 'Save profile'}</span>
          </button>
        </div>
      </Card>

      {isMemberOrAdmin ? (
        <Link
          to="/settle#history"
          className="ksl-pressable block rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] hover:border-[var(--ksl-accent)] p-4 sm:p-5 shadow-ksl-sm hover:shadow-ksl-md transition-colors"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-11 h-11 rounded-2xl bg-[var(--ksl-accent-soft)] text-[var(--ksl-accent-text)] flex items-center justify-center shrink-0">
                <History className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm sm:text-base font-semibold text-[var(--ksl-text-primary)] truncate">
                  Payment history (last 7 days)
                </p>
                <p className="text-xs text-[var(--ksl-text-secondary)] break-words">
                  View your daily batch payments and trip settlements in Settle up
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-[var(--ksl-text-muted)] shrink-0" aria-hidden="true" />
          </div>
        </Link>
      ) : null}
    </section>
  );
}
