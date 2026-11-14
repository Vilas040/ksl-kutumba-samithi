import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Cake,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  History,
  Loader2,
  LogOut,
  Mail,
  Minus,
  Pencil,
  Phone,
  Save,
  Shield,
  Trash2,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import Avatar from '../components/Avatar';
import PhotoCropModal from '../components/PhotoCropModal';
import { Badge, getButtonClasses } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { formatRoleLabel, hasRequiredRole } from '../lib/authHelpers';
import { formatFriendOfLine } from '../lib/circleHelpers';
import {
  COUNTRY_CODES,
  buildE164Phone,
  parseE164Phone,
  validateUpiId,
} from '../lib/contactHelpers';
import { normalizeUpiId } from '../lib/upiId';
import { compressAvatarImage } from '../lib/imageCompression';
import { supabase } from '../lib/supabase';
import BirthdayPicker from '../components/BirthdayPicker';
import { formatBirthdayDisplay, validateBirthdayDate } from '../lib/homeHelpers';

function SwitchRow({ checked, onChange, label, description }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onChange}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          onChange();
        }
      }}
      className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[var(--surface-2)]/60 hover:bg-[var(--surface-2)] border border-[var(--border)] transition-colors cursor-pointer select-none"
    >
      <div className="space-y-0.5 min-w-0 flex-1">
        <p className="text-sm font-semibold text-[var(--text)] break-words">{label}</p>
        {description ? (
          <p className="text-xs text-[var(--muted)] leading-relaxed break-words">
            {description}
          </p>
        ) : null}
      </div>

      <div
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className={`w-[52px] h-[32px] rounded-full p-1 transition-colors shrink-0 flex items-center ${
          checked
            ? 'bg-[var(--primary)] justify-end'
            : 'bg-[var(--muted)]/25 border border-[var(--border)] justify-start'
        }`}
      >
        <span className="w-6 h-6 rounded-full bg-[var(--surface)] shadow-ksl-sm flex items-center justify-center transition-transform">
          {checked ? (
            <Check className="w-3.5 h-3.5 text-[var(--primary)] stroke-[3]" aria-hidden="true" />
          ) : (
            <Minus className="w-3.5 h-3.5 text-[var(--muted)] stroke-[3]" aria-hidden="true" />
          )}
        </span>
      </div>
    </div>
  );
}

function splitDisplayName(full) {
  if (!full || typeof full !== 'string') return { first: '', last: '' };
  const parts = full.trim().split(/\s+/);
  const first = parts[0] || '';
  const last = parts.slice(1).join(' ') || '';
  return { first, last };
}

export default function ProfilePage() {
  const { user, profile, role, circles, refreshProfile, signOut, birthday, setMyBirthday } = useAuth();
  const isMemberOrAdmin = hasRequiredRole(role, 'member');
  const friendOfLine = formatFriendOfLine(circles);

  const [isEditing, setIsEditing] = useState(false);
  const [firstName, setFirstName] = useState(() => splitDisplayName(profile?.display_name).first);
  const [lastName, setLastName] = useState(() => splitDisplayName(profile?.display_name).last);
  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url || '');
  const [pendingAvatar, setPendingAvatar] = useState(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [cropFile, setCropFile] = useState(null);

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
    const { first, last } = splitDisplayName(profile?.display_name);
    setFirstName(first);
    setLastName(last);
    setDisplayName(profile?.display_name || '');
    setBio(profile?.bio || '');
    setAvatarUrl(profile?.avatar_url || '');
  }, [profile]);

  function handleCancelEdit() {
    const { first, last } = splitDisplayName(profile?.display_name);
    setFirstName(first);
    setLastName(last);
    setDisplayName(profile?.display_name || '');
    setBio(profile?.bio || '');
    setAvatarUrl(profile?.avatar_url || '');
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPendingAvatar(null);
    setRemoveAvatar(false);
    setError('');
    setIsEditing(false);
  }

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

  function handleFileSelect(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError('');
    setSuccess('');
    setIsEditing(true);
    setCropFile(file);
  }

  async function handleApplyCroppedAvatar(croppedFile) {
    if (!croppedFile) return;

    setError('');
    setSuccess('');
    setCompressing(true);

    try {
      const compressed = await compressAvatarImage(croppedFile);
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

  useEffect(() => {
    const handleRefresh = () => refreshProfile();
    window.addEventListener('ksl:refresh', handleRefresh);
    return () => window.removeEventListener('ksl:refresh', handleRefresh);
  }, [refreshProfile]);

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

    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();
    if (cleanFirst.length < 2) {
      setError('First name must be at least 2 characters.');
      return;
    }
    const cleanName = cleanLast ? `${cleanFirst} ${cleanLast}` : cleanFirst;
    if (cleanName.length > 40) {
      setError('Full name must be 40 characters or fewer.');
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

      // Atomic profile and contact save via SECURITY DEFINER RPC
      const { data: savedData, error: saveErr } = await supabase.rpc(
        'save_my_profile',
        {
          p_display_name: cleanName,
          p_bio: cleanBio || null,
          p_phone_e164: isMemberOrAdmin ? phoneResult.value : null,
          p_show_phone: isMemberOrAdmin ? showPhone : false,
          p_upi_id: isMemberOrAdmin ? upiResult.value : null,
          p_show_upi: isMemberOrAdmin ? showUpi : false,
          p_avatar_url: finalAvatarUrl,
        }
      );

      if (saveErr) {
        setError(
          saveErr.message ||
            'Could not save your profile details. Please try again.'
        );
        return;
      }

      // Update local state directly with authoritative returned values
      if (savedData) {
        if (savedData.display_name !== undefined) {
          setDisplayName(savedData.display_name);
        }
        if (savedData.bio !== undefined) {
          setBio(savedData.bio || '');
        }
        if (savedData.avatar_url !== undefined) {
          setAvatarUrl(savedData.avatar_url || '');
        }
        if (isMemberOrAdmin) {
          if (savedData.phone_e164 !== undefined) {
            const parsed = parseE164Phone(savedData.phone_e164);
            setCountryCode(parsed.countryCode);
            setPhoneLocal(parsed.localNumber);
          }
          if (savedData.show_phone !== undefined) {
            setShowPhone(Boolean(savedData.show_phone));
          }
          if (savedData.upi_id !== undefined) {
            setUpiId(savedData.upi_id || '');
          }
          if (savedData.show_upi !== undefined) {
            setShowUpi(Boolean(savedData.show_upi));
          }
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
      setIsEditing(false);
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
  const savedDisplayName = profile?.display_name?.trim() || '';

  return (
    <section className="max-w-2xl mx-auto space-y-4 pb-[calc(140px+env(safe-area-inset-bottom,0px))] md:pb-12">
      {/* 1. Header: Title & Saved Name Greeting */}
      <div className="space-y-1 px-1">
        <h1 className="font-display font-bold text-2xl sm:text-3xl text-[var(--text)] tracking-tight">
          Your Profile
        </h1>
        <p className="text-lg sm:text-xl font-semibold [text-wrap:balance] truncate">
          <span className="text-[var(--muted)]">Hello! </span>
          {savedDisplayName ? (
            <span className="text-[var(--text)]">{savedDisplayName}</span>
          ) : null}
        </p>
      </div>

      {/* 2. Hero Card: Centered 96px Avatar with caramel ring & glow */}
      <div
        className="ksl-profile-card rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-5 text-center flex flex-col items-center gap-3.5 relative"
        style={{ animationDelay: '0ms' }}
      >
        {/* Universal Pen top-right */}
        <div className="w-full flex items-center justify-end">
          <button
            type="button"
            onClick={() => {
              if (isEditing) {
                handleCancelEdit();
              } else {
                setIsEditing(true);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-[var(--text)] border border-[var(--border)] transition-colors cursor-pointer"
            aria-label={isEditing ? 'Cancel editing' : 'Edit profile'}
          >
            <Pencil className="w-3.5 h-3.5 text-[var(--primary)]" aria-hidden="true" />
            <span>{isEditing ? 'Cancel' : 'Edit profile'}</span>
          </button>
        </div>

        <div className="relative inline-block my-1">
          <div className="relative rounded-full ring-4 ring-[var(--primary)]/40 shadow-[0_0_28px_rgba(217,142,74,0.30)] inline-flex">
            <Avatar
              src={displayedAvatarSrc}
              name={displayName || email}
              sizeClass="w-24 h-24 text-3xl"
              roundedClass="rounded-full"
            />
          </div>

          <input
            ref={fileInputRef}
            id="avatar-file-input"
            type="file"
            accept="image/*"
            onChange={handleFileSelect}
            className="sr-only"
          />

          {/* 44px round camera badge on corner */}
          <label
            htmlFor="avatar-file-input"
            aria-label="Change photo"
            className="absolute -bottom-1 -right-1 min-w-[44px] min-h-[44px] w-11 h-11 rounded-full bg-[var(--primary)] text-[var(--on-primary)] shadow-ksl-sm flex items-center justify-center cursor-pointer hover:opacity-95 active:scale-95 transition-all focus-within:ring-2 focus-within:ring-[var(--primary)]"
          >
            {compressing ? (
              <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
            ) : (
              <Camera className="w-5 h-5" aria-hidden="true" />
            )}
          </label>
        </div>

        {/* Change photo text link & remove */}
        {isEditing && (
          <div className="flex items-center justify-center gap-3">
            <label
              htmlFor="avatar-file-input"
              className="text-xs font-semibold text-[var(--primary)] hover:underline cursor-pointer"
            >
              Change photo
            </label>
            {displayedAvatarSrc ? (
              <button
                type="button"
                onClick={handleClearPhoto}
                className="text-xs text-[var(--accent-red)] hover:underline cursor-pointer"
              >
                Remove photo
              </button>
            ) : null}
          </div>
        )}

        {/* Display name, Contact & Quiet Chips */}
        <div className="space-y-2.5 w-full max-w-md flex flex-col items-center">
          <div className="space-y-0.5 text-center">
            <h2 className="font-display font-bold text-xl sm:text-2xl text-[var(--text)] tracking-tight truncate">
              {displayName || email}
            </h2>
            <p className="text-xs text-[var(--muted)] flex items-center justify-center gap-1.5 truncate">
              <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{email}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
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

            {isMemberOrAdmin && friendOfLine ? (
              <span className="text-xs font-semibold text-[var(--primary)] bg-[var(--primary)]/10 px-3 py-1 rounded-full border border-[var(--primary)]/25 inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{friendOfLine}</span>
              </span>
            ) : null}
          </div>

          {!isEditing && bio ? (
            <div className="w-full max-w-md px-4 py-3 rounded-2xl bg-[var(--surface-2)]/60 border border-[var(--border)] text-center mt-1">
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] italic leading-relaxed break-words">
                &ldquo;{bio}&rdquo;
              </p>
            </div>
          ) : null}
        </div>

        {/* Browser compression caption when pending only */}
        {pendingAvatar ? (
          <p className="text-xs font-semibold text-[var(--primary)] ksl-num">
            Compressed to {Math.round(pendingAvatar.sizeBytes / 1024)} KB &mdash; save to upload.
          </p>
        ) : null}
      </div>

      {/* Read-only Contact & UPI Summary (Member/Admin only) */}
      {!isEditing && isMemberOrAdmin && (
        <div
          className="ksl-profile-card rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-5 space-y-3"
          style={{ animationDelay: '80ms' }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-base font-semibold text-[var(--text)]">
              <Phone className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
              <span>Contact and UPI</span>
            </div>
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="text-xs font-semibold text-[var(--primary)] hover:underline"
            >
              Edit
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-sm">
            <div className="p-3 rounded-xl bg-[var(--surface-2)]/60 border border-[var(--border)] space-y-1">
              <span className="text-xs text-[var(--muted)]">WhatsApp / Phone</span>
              <p className="font-semibold text-[var(--text)]">
                {phoneLocal ? `${countryCode} ${phoneLocal}` : 'Not set'}
              </p>
              <span className="text-[11px] text-[var(--muted)] block">
                {showPhone ? 'Visible to members' : 'Hidden from members'}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[var(--surface-2)]/60 border border-[var(--border)] space-y-1">
              <span className="text-xs text-[var(--muted)]">UPI ID</span>
              <p className="font-semibold text-[var(--text)] truncate">
                {upiId || 'Not set'}
              </p>
              <span className="text-[11px] text-[var(--muted)] block">
                {showUpi ? 'Visible to members' : 'Hidden from members'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Main Profile Form (shown when isEditing) */}
      {isEditing && (
        <form onSubmit={handleSave} noValidate className="space-y-4">
          {/* Card 1: About you */}
          <div
            className="ksl-profile-card rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-5 space-y-4"
            style={{ animationDelay: '40ms' }}
          >
            <div className="flex items-center gap-2 text-base font-semibold text-[var(--text)]">
              <User className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
              <span>About you</span>
            </div>

            {/* First Name and Last Name Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="profile-first-name"
                  className="block text-sm font-semibold text-[var(--text)]"
                >
                  First name
                </label>
                <div className="relative flex items-center">
                  <User
                    className="w-5 h-5 text-[var(--muted)] absolute left-4 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="profile-first-name"
                    type="text"
                    maxLength={20}
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="First name"
                    className="w-full h-14 min-h-[56px] pl-12 pr-4 rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)] text-base text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20 transition-all"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="profile-last-name"
                  className="block text-sm font-semibold text-[var(--text)]"
                >
                  Last name
                </label>
                <input
                  id="profile-last-name"
                  type="text"
                  maxLength={20}
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Last name (optional)"
                  className="w-full h-14 min-h-[56px] px-4 rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)] text-base text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20 transition-all"
                />
              </div>
            </div>

            {/* Bio Input */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="profile-bio"
                  className="block text-sm font-semibold text-[var(--text)]"
                >
                  Short bio
                </label>
                <span className="text-xs text-[var(--muted)] font-mono">
                  {bio.length} / 300
                </span>
              </div>
              <textarea
                id="profile-bio"
                rows={3}
                maxLength={300}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Filter coffee enthusiast, cricket on Sundays..."
                className="w-full p-4 rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)] text-base text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20 transition-all resize-none min-h-[96px]"
              />
            </div>
          </div>

          {/* Card 2: Contact and UPI (Member and Admin only) */}
          {isMemberOrAdmin ? (
            <div
              className="ksl-profile-card rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-5 space-y-4"
              style={{ animationDelay: '80ms' }}
            >
              <div className="flex items-center gap-2 text-base font-semibold text-[var(--text)]">
                <Phone className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
                <span>Contact and UPI</span>
              </div>

              {contactsLoading ? (
                <div className="flex items-center gap-2 py-4 text-sm text-[var(--muted)]">
                  <Loader2 className="w-5 h-5 animate-spin text-[var(--primary)]" aria-hidden="true" />
                  <span>Loading contacts...</span>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Phone number joined row */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="profile-phone"
                      className="block text-sm font-semibold text-[var(--text)]"
                    >
                      WhatsApp / Phone number
                    </label>
                    <div className="flex items-center h-14 min-h-[56px] rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)] focus-within:border-[var(--primary)] focus-within:ring-2 focus-within:ring-[var(--primary)]/20 transition-all overflow-hidden">
                      <select
                        aria-label="Country code"
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        className="h-full px-3 bg-transparent text-base font-medium text-[var(--text)] border-r border-[var(--border)] cursor-pointer focus:outline-none shrink-0"
                      >
                        {COUNTRY_CODES.map((c) => (
                          <option
                            key={c.code}
                            value={c.code}
                            className="bg-[var(--surface)] text-[var(--text)]"
                          >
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
                        placeholder="9876543210"
                        className="h-full flex-1 min-w-0 px-3.5 bg-transparent border-none text-base text-[var(--text)] placeholder-[var(--muted)] focus:outline-none ksl-num"
                      />
                    </div>
                  </div>

                  {/* Switch: Show phone */}
                  <SwitchRow
                    checked={showPhone}
                    onChange={() => setShowPhone((v) => !v)}
                    label="Show phone to members"
                  />

                  <hr className="border-[var(--border)]" />

                  {/* UPI ID input */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="profile-upi"
                      className="block text-sm font-semibold text-[var(--text)]"
                    >
                      UPI ID
                    </label>
                    <div className="relative flex items-center">
                      <Wallet
                        className="w-5 h-5 text-[var(--muted)] absolute left-4 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="profile-upi"
                        type="text"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        value={upiId}
                        onChange={(e) => setUpiId(e.target.value)}
                        onBlur={() => {
                          const cleaned = normalizeUpiId(upiId);
                          if (cleaned !== null) setUpiId(cleaned);
                        }}
                        onPaste={(e) => {
                          const pasted = e.clipboardData?.getData('text');
                          if (pasted) {
                            e.preventDefault();
                            const cleaned = normalizeUpiId(pasted);
                            setUpiId(cleaned || '');
                          }
                        }}
                        placeholder="name@okaxis"
                        className="w-full h-14 min-h-[56px] pl-12 pr-4 rounded-[14px] border border-[var(--border)] bg-[var(--surface-2)] text-base text-[var(--text)] placeholder-[var(--muted)] focus:outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20 transition-all"
                      />
                    </div>
                  </div>

                  {/* Switch: Show UPI */}
                  <SwitchRow
                    checked={showUpi}
                    onChange={() => setShowUpi((v) => !v)}
                    label="Show UPI ID to members"
                  />
                </div>
              )}
            </div>
          ) : null}

          {/* Error / Success Feedback */}
          {error ? (
            <p
              role="alert"
              className="text-sm font-semibold text-[var(--accent-red)] bg-[var(--accent-red)]/10 border border-[var(--accent-red)]/20 rounded-2xl p-4 break-words"
            >
              {error}
            </p>
          ) : null}

          {/* Sticky / Fixed Action Bar for editing mode */}
          <div className="fixed bottom-[calc(60px+env(safe-area-inset-bottom,0px)+0.75rem)] inset-x-4 max-w-2xl mx-auto z-30 md:static md:w-full md:mx-0 md:pt-2 flex items-center gap-3">
            <button
              type="button"
              onClick={handleCancelEdit}
              disabled={saving}
              className="flex-1 h-14 min-h-[56px] rounded-full bg-[var(--surface)] text-[var(--text)] border border-[var(--border)] font-display font-semibold text-base hover:bg-[var(--surface-2)] transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || compressing}
              className="flex-[2] h-14 min-h-[56px] rounded-full bg-[var(--primary)] text-[var(--on-primary)] font-display font-bold text-base shadow-[0_8px_20px_-4px_rgba(217,142,74,0.5)] hover:shadow-[0_12px_28px_-4px_rgba(217,142,74,0.65)] active:scale-[0.99] transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {saving ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save className="w-5 h-5" aria-hidden="true" />
                  <span>Save profile</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Success banner when in read-only mode */}
      {!isEditing && success ? (
        <p
          role="status"
          className="text-sm font-semibold text-[var(--text)] bg-[var(--primary)]/15 border border-[var(--primary)]/30 rounded-2xl p-4 flex items-center gap-2 break-words"
        >
          <CheckCircle2 className="w-5 h-5 text-[var(--primary)] shrink-0" aria-hidden="true" />
          <span>{success}</span>
        </p>
      ) : null}

        {/* Card 3: Birthday (Member and Admin only) */}
        {isMemberOrAdmin ? (
          <div
            className="ksl-profile-card rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-5 space-y-4"
            style={{ animationDelay: '120ms' }}
          >
            <div className="flex items-center gap-2 text-base font-semibold text-[var(--text)]">
              <Cake className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
              <span>Birthday</span>
            </div>

            <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[var(--surface-2)]/60 border border-[var(--border)]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center shrink-0">
                  <Cake className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-[var(--text)] truncate">
                    {birthday?.day && birthday?.month
                      ? formatBirthdayDisplay(birthday.day, birthday.month, birthday.year)
                      : 'Not set yet'}
                  </p>
                  <p className="text-xs text-[var(--muted)]">
                    Day &amp; month for birthday wishes
                  </p>
                </div>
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

            <p className="text-xs text-[var(--muted)] leading-relaxed">
              Only your day and month are shown to other members. Your year stays private.
            </p>

            {editingBirthday ? (
              <div className="p-4 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] space-y-3">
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
                  <p className="text-xs font-semibold text-[var(--accent-red)]">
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
              <p className="text-xs font-semibold text-[var(--primary)] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{birthdaySuccess}</span>
              </p>
            ) : null}
          </div>
        ) : null}



      {/* 5. Payment History Link (Members and Admin only) */}
      {isMemberOrAdmin ? (
        <div
          className="ksl-profile-card"
          style={{ animationDelay: '160ms' }}
        >
          <Link
            to="/settle#history"
            className="block rounded-[20px] bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] p-5 transition-colors shadow-ksl-sm hover:shadow-ksl-md"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-11 h-11 rounded-xl bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center shrink-0">
                  <History className="w-5 h-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm sm:text-base font-semibold text-[var(--text)] truncate">
                    Payment history (last 7 days)
                  </p>
                  <p className="text-xs text-[var(--muted)] break-words">
                    View your daily batch payments and trip settlements in Settle up
                  </p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-[var(--muted)] shrink-0" aria-hidden="true" />
            </div>
          </Link>
        </div>
      ) : null}

      {/* 6. Account & Log Out Section at the BOTTOM */}
      <div
        className="ksl-profile-card rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-5 space-y-3.5"
        style={{ animationDelay: '200ms' }}
      >
        <div className="flex items-center gap-2 text-base font-semibold text-[var(--text)]">
          <Shield className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
          <span>Account</span>
        </div>

        <p className="text-xs text-[var(--muted)]">
          Signed in as <span className="font-semibold text-[var(--text)]">{email}</span>
        </p>

        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          className="w-full min-h-[48px] px-4 rounded-2xl border border-[var(--accent-red)] text-[var(--accent-red)] hover:bg-[var(--accent-red)]/10 active:scale-[0.98] transition-all flex items-center justify-center gap-2 font-semibold text-sm cursor-pointer disabled:opacity-50"
        >
          {signingOut ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <LogOut className="w-4 h-4" aria-hidden="true" />
          )}
          <span>{signingOut ? 'Logging out...' : 'Log out'}</span>
        </button>
      </div>

      {/* WhatsApp-style Circular Crop & Resize Modal */}
      <PhotoCropModal
        open={Boolean(cropFile)}
        file={cropFile}
        title="Adjust profile photo"
        onClose={() => setCropFile(null)}
        onConfirm={handleApplyCroppedAvatar}
      />
    </section>
  );
}
