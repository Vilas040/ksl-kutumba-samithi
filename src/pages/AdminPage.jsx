import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import ConfirmDialog from '../components/ConfirmDialog';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function formatLastSeen(profile) {
  if (!profile) return 'Never logged in';
  if (!profile.last_seen_at) return 'Logged in (no timestamp)';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(profile.last_seen_at));
  } catch {
    return profile.last_seen_at;
  }
}

export default function AdminPage() {
  const { user } = useAuth();
  const myEmail = (user?.email || '').trim().toLowerCase();

  const [entries, setEntries] = useState([]);
  const [profilesByEmail, setProfilesByEmail] = useState({});
  const [openVisitorLogin, setOpenVisitorLogin] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  // Add emails batch form
  const [emailsText, setEmailsText] = useState('');
  const [batchRole, setBatchRole] = useState('member');
  const [addingEmails, setAddingEmails] = useState(false);

  // Per-row busy & confirm dialog
  const [busyEmail, setBusyEmail] = useState('');
  const [togglingVisitor, setTogglingVisitor] = useState(false);
  const [confirmState, setConfirmState] = useState({
    open: false,
    type: null, // 'block' | 'remove'
    entry: null,
  });
  const [confirmBusy, setConfirmBusy] = useState(false);

  const fetchAdminData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setLoadError('');

    try {
      const [allowedRes, profilesRes, settingsRes] = await Promise.all([
        supabase
          .from('allowed_emails')
          .select('email, role, status, added_by, created_at')
          .order('created_at', { ascending: true }),
        supabase
          .from('profiles')
          .select('id, email, display_name, role, is_blocked, last_seen_at'),
        supabase
          .from('app_settings')
          .select('key, value')
          .eq('key', 'open_visitor_login')
          .maybeSingle(),
      ]);

      if (allowedRes.error) throw allowedRes.error;
      if (profilesRes.error) throw profilesRes.error;
      if (settingsRes.error) throw settingsRes.error;

      const map = {};
      for (const p of profilesRes.data || []) {
        const key = (p.email || '').trim().toLowerCase();
        if (key) map[key] = p;
      }

      setEntries(allowedRes.data || []);
      setProfilesByEmail(map);
      setOpenVisitorLogin(settingsRes.data?.value === true);
    } catch {
      setLoadError(
        'Could not load admin data. Make sure you ran 002_allowed_emails.sql in Supabase.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAdminData();
  }, [fetchAdminData]);

  const counts = useMemo(() => {
    let active = 0;
    let blocked = 0;
    for (const e of entries) {
      if (e.status === 'blocked') blocked++;
      else active++;
    }
    return { total: entries.length, active, blocked };
  }, [entries]);

  async function handleAddEmails(e) {
    e.preventDefault();
    setActionError('');
    setActionSuccess('');

    const rawTokens = emailsText
      .split(/[\s,;]+/)
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

    const uniqueEmails = [...new Set(rawTokens)];
    if (uniqueEmails.length === 0) {
      setActionError('Enter at least one email address.');
      return;
    }

    const invalid = uniqueEmails.filter((em) => !EMAIL_REGEX.test(em));
    if (invalid.length > 0) {
      setActionError(
        `Invalid email format: ${invalid.slice(0, 3).join(', ')}${
          invalid.length > 3 ? ` (+${invalid.length - 3} more)` : ''
        }`
      );
      return;
    }

    const existingSet = new Set(entries.map((item) => item.email));
    const toInsert = uniqueEmails.filter((em) => !existingSet.has(em));

    if (toInsert.length === 0) {
      setActionSuccess(
        'All of those emails are already on the allowed list.'
      );
      setEmailsText('');
      return;
    }

    setAddingEmails(true);
    try {
      const payload = toInsert.map((email) => ({
        email,
        role: batchRole,
        status: 'active',
        added_by: user?.id || null,
      }));

      const { error } = await supabase
        .from('allowed_emails')
        .upsert(payload, { onConflict: 'email', ignoreDuplicates: true });

      if (error) {
        setActionError('Could not add those emails. Please try again.');
        return;
      }

      setEmailsText('');
      setActionSuccess(
        `Added ${toInsert.length} email${toInsert.length === 1 ? '' : 's'} as ${batchRole}.`
      );
      await fetchAdminData();
    } finally {
      setAddingEmails(false);
    }
  }

  async function handleRoleChange(entry, newRole) {
    if (!entry || entry.role === newRole) return;
    if (entry.email === myEmail && newRole !== 'admin') {
      setActionError('You cannot demote your own admin account.');
      return;
    }

    setActionError('');
    setActionSuccess('');
    setBusyEmail(entry.email);
    try {
      const { error } = await supabase
        .from('allowed_emails')
        .update({ role: newRole })
        .eq('email', entry.email);

      if (error) {
        setActionError(error.message || 'Could not update role.');
        return;
      }

      setEntries((prev) =>
        prev.map((item) =>
          item.email === entry.email ? { ...item, role: newRole } : item
        )
      );
      setActionSuccess(`Updated ${entry.email} to ${newRole}.`);
    } finally {
      setBusyEmail('');
    }
  }

  async function handleUnblock(entry) {
    if (!entry) return;
    setActionError('');
    setActionSuccess('');
    setBusyEmail(entry.email);
    try {
      const { error } = await supabase
        .from('allowed_emails')
        .update({ status: 'active' })
        .eq('email', entry.email);

      if (error) {
        setActionError(error.message || 'Could not unblock user.');
        return;
      }

      setEntries((prev) =>
        prev.map((item) =>
          item.email === entry.email ? { ...item, status: 'active' } : item
        )
      );
      setActionSuccess(`Unblocked ${entry.email}.`);
    } finally {
      setBusyEmail('');
    }
  }

  function openBlockConfirm(entry) {
    if (entry.email === myEmail) {
      setActionError('You cannot block your own account.');
      return;
    }
    setActionError('');
    setActionSuccess('');
    setConfirmState({ open: true, type: 'block', entry });
  }

  function openRemoveConfirm(entry) {
    if (profilesByEmail[entry.email]) {
      setActionError(
        `${entry.email} has already logged in. Use Block instead of Remove.`
      );
      return;
    }
    setActionError('');
    setActionSuccess('');
    setConfirmState({ open: true, type: 'remove', entry });
  }

  async function handleConfirmAction() {
    const { type, entry } = confirmState;
    if (!entry || !type) return;

    setConfirmBusy(true);
    setActionError('');
    setActionSuccess('');
    try {
      if (type === 'block') {
        const { error } = await supabase
          .from('allowed_emails')
          .update({ status: 'blocked' })
          .eq('email', entry.email);

        if (error) {
          setActionError(error.message || 'Could not block user.');
          return;
        }

        setEntries((prev) =>
          prev.map((item) =>
            item.email === entry.email ? { ...item, status: 'blocked' } : item
          )
        );
        setActionSuccess(`Blocked ${entry.email}.`);
      } else if (type === 'remove') {
        const { error } = await supabase
          .from('allowed_emails')
          .delete()
          .eq('email', entry.email);

        if (error) {
          setActionError(
            error.message ||
              'Could not remove that email. If they have logged in, block them instead.'
          );
          return;
        }

        setEntries((prev) => prev.filter((item) => item.email !== entry.email));
        setActionSuccess(`Removed ${entry.email} from the allowed list.`);
      }
      setConfirmState({ open: false, type: null, entry: null });
    } finally {
      setConfirmBusy(false);
    }
  }

  async function handleToggleOpenVisitor() {
    if (togglingVisitor) return;
    const nextValue = !openVisitorLogin;
    setActionError('');
    setActionSuccess('');
    setTogglingVisitor(true);
    try {
      const { error } = await supabase
        .from('app_settings')
        .upsert(
          {
            key: 'open_visitor_login',
            value: nextValue,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'key' }
        );

      if (error) {
        setActionError('Could not update visitor login setting.');
        return;
      }

      setOpenVisitorLogin(nextValue);
      setActionSuccess(
        nextValue
          ? 'Open visitor login is now ON.'
          : 'Open visitor login is now OFF (invite-only).'
      );
    } finally {
      setTogglingVisitor(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 min-w-0">
        <div className="space-y-1 min-w-0">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#DCF2E6] text-[#2D6A4F] text-xs font-bold">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Admin Panel</span>
          </div>
          <h1 className="text-[clamp(1.5rem,4vw,2.1rem)] font-extrabold text-[#231B15] tracking-tight break-words">
            Allowed Emails &amp; Access
          </h1>
          <p className="text-sm text-[#5C4B3E] break-words">
            Control who can log in to KSL Kutumba Samithi, set roles, and block
            access anytime.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchAdminData}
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

      {/* Feedback alerts */}
      {loadError ? (
        <div
          role="alert"
          className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-4 text-sm font-medium text-[#DC2626] break-words"
        >
          {loadError}
        </div>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-4 text-sm font-medium text-[#DC2626] break-words"
        >
          {actionError}
        </div>
      ) : null}

      {actionSuccess ? (
        <div
          role="status"
          className="rounded-2xl bg-[#F1F8F4] border border-[#B7DEC7] p-4 text-sm font-medium text-[#2D6A4F] flex items-start gap-2.5 break-words"
        >
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <span className="min-w-0">{actionSuccess}</span>
        </div>
      ) : null}

      {/* Open Visitor Login Toggle */}
      <section className="rounded-3xl bg-white border border-[#EADFD2] p-5 sm:p-6 shadow-xs space-y-3">
        <div className="flex items-start justify-between gap-4 min-w-0">
          <div className="space-y-1 min-w-0">
            <h2 className="text-base sm:text-lg font-extrabold text-[#231B15] break-words">
              Let anyone log in as a visitor
            </h2>
            <p className="text-sm text-[#5C4B3E] break-words">
              Off by default (invite-only). Only people on the allowed list
              below can sign up when this switch is off.
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={openVisitorLogin}
            aria-label="Let anyone log in as a visitor"
            disabled={togglingVisitor || loading}
            onClick={handleToggleOpenVisitor}
            className={`min-w-[56px] min-h-[44px] px-1.5 rounded-full flex items-center shrink-0 transition-colors cursor-pointer disabled:opacity-60 ${
              openVisitorLogin ? 'bg-[#E86A33]' : 'bg-[#D8C7B6]'
            }`}
          >
            <span
              className={`w-7 h-7 rounded-full bg-white shadow-sm transform transition-transform ${
                openVisitorLogin ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div
          className={`rounded-2xl p-3.5 text-xs sm:text-sm flex items-start gap-2.5 border ${
            openVisitorLogin
              ? 'bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]'
              : 'bg-[#FFFBF5] border-[#EADFD2] text-[#6A5749]'
          }`}
        >
          <AlertTriangle
            className="w-4 h-4 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <p className="min-w-0 break-words">
            {openVisitorLogin
              ? 'Warning: Open visitor login is ON. Anyone with a valid email can log in as a Visitor (they can view Home and Photo Posts, not Chat or Expenses).'
              : 'Warning: If you turn this on, anyone with any email can log in as a Visitor without being on your list first.'}
          </p>
        </div>
      </section>

      {/* Add Emails Batch Form */}
      <section className="rounded-3xl bg-white border border-[#EADFD2] p-5 sm:p-6 shadow-xs space-y-4">
        <div className="space-y-1 min-w-0">
          <h2 className="text-base sm:text-lg font-extrabold text-[#231B15] flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-[#E86A33] shrink-0" aria-hidden="true" />
            <span>Add emails</span>
          </h2>
          <p className="text-sm text-[#5C4B3E] break-words">
            Paste one or more emails separated by commas, spaces, or new lines.
          </p>
        </div>

        <form onSubmit={handleAddEmails} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="batch-emails"
              className="block text-sm font-semibold text-[#231B15]"
            >
              Email addresses
            </label>
            <textarea
              id="batch-emails"
              rows={3}
              value={emailsText}
              onChange={(e) => setEmailsText(e.target.value)}
              placeholder={'friend1@gmail.com, friend2@gmail.com\nfriend3@outlook.com'}
              className="w-full min-h-[88px] p-3.5 rounded-xl bg-[#FFFBF5] border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-2 focus:outline-[#E86A33]/30 text-base text-[#231B15] placeholder:text-[#9C8673]"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="space-y-1.5 sm:w-48">
              <label
                htmlFor="batch-role"
                className="block text-sm font-semibold text-[#231B15]"
              >
                Role for this batch
              </label>
              <select
                id="batch-role"
                value={batchRole}
                onChange={(e) => setBatchRole(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FFFBF5] border border-[#D8C7B6] focus:border-[#E86A33] text-base text-[#231B15]"
              >
                <option value="member">Member</option>
                <option value="visitor">Visitor</option>
                <option value="admin">Admin</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={addingEmails || !emailsText.trim()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#E86A33] hover:bg-[#D55924] disabled:opacity-60 text-white font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{addingEmails ? 'Adding...' : 'Add emails'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Allowed Emails List */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
          <h2 className="text-base sm:text-lg font-extrabold text-[#231B15]">
            Allowed emails ({counts.total})
          </h2>
          <p className="text-xs sm:text-sm text-[#6A5749]">
            {counts.active} active &bull; {counts.blocked} blocked
          </p>
        </div>

        {loading ? (
          <div className="rounded-3xl bg-white border border-[#EADFD2] p-8 flex items-center justify-center gap-3 text-[#5C4B3E]">
            <Loader2 className="w-5 h-5 animate-spin text-[#E86A33]" aria-hidden="true" />
            <span className="text-sm font-medium">Loading allowed list...</span>
          </div>
        ) : entries.length === 0 ? (
          <div className="rounded-3xl bg-white border border-[#EADFD2] p-6 text-center text-sm text-[#5C4B3E]">
            No emails on the allowed list yet.
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards */}
            <div className="md:hidden space-y-3">
              {entries.map((entry) => {
                const matchedProfile = profilesByEmail[entry.email] || null;
                const isSelf = entry.email === myEmail;
                const hasLoggedIn = Boolean(matchedProfile);
                const isBusy = busyEmail === entry.email;
                const isBlocked = entry.status === 'blocked';

                return (
                  <article
                    key={entry.email}
                    className="rounded-2xl bg-white border border-[#EADFD2] p-4 shadow-xs space-y-3 min-w-0"
                  >
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-bold text-sm text-[#231B15] break-all">
                          {entry.email}
                        </p>
                        {matchedProfile?.display_name ? (
                          <p className="text-xs text-[#6A5749] break-words">
                            {matchedProfile.display_name}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {isSelf ? (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#E5ECFA] text-[#2B54A3]">
                            You
                          </span>
                        ) : null}
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                            isBlocked
                              ? 'bg-[#FEF2F2] text-[#DC2626]'
                              : 'bg-[#DCF2E6] text-[#2D6A4F]'
                          }`}
                        >
                          {isBlocked ? 'Blocked' : 'Active'}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-[#6A5749] break-words">
                      <span className="font-semibold text-[#4A3A2E]">
                        Last seen:{' '}
                      </span>
                      {formatLastSeen(matchedProfile)}
                    </p>

                    <div className="space-y-1.5">
                      <label
                        htmlFor={`mobile-role-${entry.email}`}
                        className="block text-xs font-semibold text-[#4A3A2E]"
                      >
                        Role
                      </label>
                      <select
                        id={`mobile-role-${entry.email}`}
                        value={entry.role}
                        disabled={isSelf || isBusy}
                        onChange={(e) => handleRoleChange(entry, e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FFFBF5] border border-[#D8C7B6] disabled:opacity-60 text-base text-[#231B15]"
                      >
                        <option value="member">Member</option>
                        <option value="visitor">Visitor</option>
                        <option value="admin">Admin</option>
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {isSelf ? (
                        <span className="text-xs text-[#7A5438]">
                          Your admin account cannot be blocked or demoted.
                        </span>
                      ) : (
                        <>
                          {isBlocked ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleUnblock(entry)}
                              className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#2D6A4F] hover:bg-[#24553F] disabled:opacity-60 text-white font-semibold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                              <span>Unblock</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => openBlockConfirm(entry)}
                              className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] disabled:opacity-60 text-[#DC2626] font-semibold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Ban className="w-4 h-4 shrink-0" aria-hidden="true" />
                              <span>Block</span>
                            </button>
                          )}

                          {hasLoggedIn ? (
                            <button
                              type="button"
                              onClick={() => openRemoveConfirm(entry)}
                              className="min-h-[44px] px-3 py-2 rounded-xl bg-[#F7EFE4] text-[#7A5438] font-medium text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                              <span>Block instead</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => openRemoveConfirm(entry)}
                              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-[#F7EFE4] border border-[#D8C7B6] disabled:opacity-60 text-[#4A3A2E] font-semibold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                              <span>Remove</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block rounded-3xl bg-white border border-[#EADFD2] shadow-xs overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EADFD2] bg-[#FFF7EC] text-xs font-bold uppercase tracking-wider text-[#6A5749]">
                    <th className="py-3.5 px-4">Email</th>
                    <th className="py-3.5 px-4">Role</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4">Last seen</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2E9DF] text-sm">
                  {entries.map((entry) => {
                    const matchedProfile = profilesByEmail[entry.email] || null;
                    const isSelf = entry.email === myEmail;
                    const hasLoggedIn = Boolean(matchedProfile);
                    const isBusy = busyEmail === entry.email;
                    const isBlocked = entry.status === 'blocked';

                    return (
                      <tr key={entry.email} className="hover:bg-[#FFFBF5]">
                        <td className="py-3.5 px-4 align-middle min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-[#231B15] break-all">
                              {entry.email}
                            </span>
                            {isSelf ? (
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#E5ECFA] text-[#2B54A3]">
                                You
                              </span>
                            ) : null}
                          </div>
                          {matchedProfile?.display_name ? (
                            <p className="text-xs text-[#6A5749]">
                              {matchedProfile.display_name}
                            </p>
                          ) : null}
                        </td>

                        <td className="py-3.5 px-4 align-middle">
                          <select
                            aria-label={`Role for ${entry.email}`}
                            value={entry.role}
                            disabled={isSelf || isBusy}
                            onChange={(e) =>
                              handleRoleChange(entry, e.target.value)
                            }
                            className="min-h-[44px] px-2.5 py-1.5 rounded-xl bg-[#FFFBF5] border border-[#D8C7B6] disabled:opacity-60 text-base text-[#231B15]"
                          >
                            <option value="member">Member</option>
                            <option value="visitor">Visitor</option>
                            <option value="admin">Admin</option>
                          </select>
                        </td>

                        <td className="py-3.5 px-4 align-middle">
                          <span
                            className={`inline-block text-xs font-bold px-2.5 py-1 rounded-full ${
                              isBlocked
                                ? 'bg-[#FEF2F2] text-[#DC2626]'
                                : 'bg-[#DCF2E6] text-[#2D6A4F]'
                            }`}
                          >
                            {isBlocked ? 'Blocked' : 'Active'}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 align-middle text-xs text-[#5C4B3E]">
                          {formatLastSeen(matchedProfile)}
                        </td>

                        <td className="py-3.5 px-4 align-middle">
                          <div className="flex items-center justify-end gap-2">
                            {isSelf ? (
                              <span className="text-xs text-[#7A5438]">
                                Protected (You)
                              </span>
                            ) : (
                              <>
                                {isBlocked ? (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleUnblock(entry)}
                                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#2D6A4F] hover:bg-[#24553F] disabled:opacity-60 text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                                    <span>Unblock</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => openBlockConfirm(entry)}
                                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] disabled:opacity-60 text-[#DC2626] font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Ban className="w-4 h-4 shrink-0" aria-hidden="true" />
                                    <span>Block</span>
                                  </button>
                                )}

                                {hasLoggedIn ? (
                                  <button
                                    type="button"
                                    onClick={() => openRemoveConfirm(entry)}
                                    title="Already logged in — block instead of removing"
                                    className="min-h-[44px] px-3 py-2 rounded-xl bg-[#F7EFE4] text-[#7A5438] font-medium text-xs inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                                    <span>Block instead</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => openRemoveConfirm(entry)}
                                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-[#F7EFE4] border border-[#D8C7B6] disabled:opacity-60 text-[#4A3A2E] font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                                    <span>Remove</span>
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <ConfirmDialog
        open={confirmState.open}
        title={
          confirmState.type === 'block'
            ? 'Block this email?'
            : 'Remove this email?'
        }
        message={
          confirmState.type === 'block'
            ? `Blocking ${confirmState.entry?.email} will immediately cut off their database access and sign them out on next check.`
            : `Remove ${confirmState.entry?.email} from the allowed list? They have never logged in and will no longer be able to request a login code.`
        }
        confirmLabel={
          confirmState.type === 'block' ? 'Yes, block' : 'Yes, remove'
        }
        destructive={confirmState.type === 'block'}
        busy={confirmBusy}
        onConfirm={handleConfirmAction}
        onCancel={() => {
          if (!confirmBusy) {
            setConfirmState({ open: false, type: null, entry: null });
          }
        }}
      />
    </div>
  );
}

