import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Key,
  Loader2,
  Lock,
  LogOut,
  MoreHorizontal,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import ConfirmDialog from '../components/ConfirmDialog';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VISITORS_PER_PAGE = 25;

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

function formatDateIST(isoStr) {
  if (!isoStr) return '—';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Kolkata',
    }).format(new Date(isoStr));
  } catch {
    return isoStr;
  }
}

function isMissingMigrationError(err) {
  const code = String(err?.code || '');
  const msg = String(err?.message || '').toLowerCase();
  return (
    code === '42883' ||
    code === 'PGRST202' ||
    msg.includes('could not find the function') ||
    msg.includes('does not exist')
  );
}

// ============================================================================
// ADMIN CODE UNLOCK GATE
// ============================================================================
function AdminCodeGate({ children }) {
  const [checking, setChecking] = useState(true);
  const [unlocked, setUnlocked] = useState(false);
  const [codeSet, setCodeSet] = useState(false);
  const [migrationMissing, setMigrationMissing] = useState(false);

  const checkUnlockStatus = useCallback(async () => {
    if (!supabase) {
      setChecking(false);
      return;
    }
    setChecking(true);
    setMigrationMissing(false);
    try {
      const [unlockRes, codeSetRes] = await Promise.all([
        supabase.rpc('is_admin_unlocked'),
        supabase.rpc('is_admin_code_set'),
      ]);

      if (
        isMissingMigrationError(unlockRes.error) ||
        isMissingMigrationError(codeSetRes.error)
      ) {
        setMigrationMissing(true);
        setUnlocked(false);
        setCodeSet(false);
        return;
      }

      setUnlocked(unlockRes.data === true);
      setCodeSet(codeSetRes.data === true);
    } catch {
      setUnlocked(false);
      setCodeSet(false);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    checkUnlockStatus();
  }, [checkUnlockStatus]);

  if (checking) {
    return (
      <div className="min-h-[40dvh] flex flex-col items-center justify-center gap-3 text-[#5C4B3E]">
        <Loader2 className="w-7 h-7 animate-spin text-[#E86A33]" aria-hidden="true" />
        <p className="text-sm font-medium">Checking admin access...</p>
      </div>
    );
  }

  if (migrationMissing) {
    return (
      <section className="max-w-md mx-auto py-4 sm:py-8">
        <div className="rounded-3xl bg-white/95 border border-[#EADFD2] p-5 sm:p-7 shadow-xs space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[#FEF3C7] flex items-center justify-center">
            <AlertTriangle className="w-7 h-7 text-[#B45309]" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 min-w-0">
            <h1 className="text-xl font-extrabold text-[#231B15] break-words">
              Run database update first
            </h1>
            <p className="text-sm text-[#5C4B3E] leading-relaxed break-words">
              Paste and run <code>supabase/migrations/004_admin_extras.sql</code>{' '}
              in your Supabase SQL Editor, then tap Retry.
            </p>
          </div>
          <button
            type="button"
            onClick={checkUnlockStatus}
            className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-[#E86A33] hover:bg-[#D55924] text-white font-bold text-base inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      </section>
    );
  }

  if (!codeSet) {
    return <SetAdminCodeScreen onDone={checkUnlockStatus} />;
  }

  if (!unlocked) {
    return <EnterAdminCodeScreen onUnlocked={checkUnlockStatus} />;
  }

  return children({ lockSession: checkUnlockStatus });
}

// ============================================================================
// SET ADMIN CODE (first time)
// ============================================================================
function SetAdminCodeScreen({ onDone }) {
  const [code, setCode] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (code.length < 8 || code.trim().length < 8) {
      setError('Code must be at least 8 characters.');
      return;
    }
    if (code !== confirm) {
      setError('Codes do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const { error: rpcErr } = await supabase.rpc('set_admin_code', {
        new_code: code,
        old_code: null,
      });
      if (rpcErr) {
        setError(rpcErr.message || 'Could not set admin code.');
        return;
      }
      setCode('');
      setConfirm('');
      onDone();
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="max-w-md mx-auto py-4 sm:py-8">
      <div className="rounded-3xl bg-white/95 border border-[#EADFD2] p-5 sm:p-7 shadow-xs space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-[#FDE8DC] flex items-center justify-center">
          <Key className="w-7 h-7 text-[#E86A33]" aria-hidden="true" />
        </div>
        <div className="space-y-1.5 min-w-0">
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#231B15] break-words">
            Set your admin code
          </h1>
          <p className="text-sm text-[#5C4B3E] break-words leading-relaxed">
            This adds a second layer of protection beyond your email OTP. You
            will need to enter this code to unlock the admin panel.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="new-admin-code" className="block text-sm font-semibold text-[#231B15]">
              Admin code (at least 8 characters)
            </label>
            <div className="relative">
              <input
                id="new-admin-code"
                type={showCode ? 'text' : 'password'}
                autoComplete="new-password"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (error) setError('');
                }}
                onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'nearest' })}
                placeholder="Enter a strong code"
                className="w-full min-h-[44px] pl-3.5 pr-12 py-2.5 rounded-xl bg-[#FFFBF5] border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-2 focus:outline-[#E86A33]/30 text-base text-[#231B15] placeholder:text-[#9C8673]"
              />
              <button
                type="button"
                onClick={() => setShowCode((v) => !v)}
                aria-label={showCode ? 'Hide code' : 'Show code'}
                className="absolute right-0.5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#7A5438] hover:bg-[#F7EFE4] cursor-pointer"
              >
                {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="confirm-admin-code" className="block text-sm font-semibold text-[#231B15]">
              Confirm code
            </label>
            <input
              id="confirm-admin-code"
              type={showCode ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => {
                setConfirm(e.target.value);
                if (error) setError('');
              }}
              onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'nearest' })}
              placeholder="Re-enter the code"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FFFBF5] border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-2 focus:outline-[#E86A33]/30 text-base text-[#231B15] placeholder:text-[#9C8673]"
            />
          </div>

          {error ? (
            <p
              role="alert"
              className="text-sm font-medium text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3.5 py-2.5 break-words"
            >
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={submitting || code.trim().length < 8}
            className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-[#E86A33] hover:bg-[#D55924] disabled:opacity-60 text-white font-bold text-base transition-colors cursor-pointer"
          >
            {submitting ? 'Setting code...' : 'Set admin code'}
          </button>
        </form>
      </div>
    </section>
  );
}

// ============================================================================
// ENTER ADMIN CODE (unlock session)
// ============================================================================
function EnterAdminCodeScreen({ onUnlocked }) {
  const [code, setCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!code) {
      setError('Please enter your admin code.');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error: rpcErr } = await supabase.rpc('verify_admin_code', {
        code,
      });

      if (rpcErr) {
        const msg = String(rpcErr.message || '');
        if (msg.toLowerCase().includes('too many wrong attempts')) {
          setError(
            `${msg} Admin unlock is paused for 15 minutes after 5 wrong tries.`
          );
        } else if (msg.toLowerCase().includes('no admin code has been set')) {
          setError('No admin code found. Please refresh the page.');
        } else {
          setError('Could not verify the code. Please try again.');
        }
        return;
      }

      if (data === true) {
        setCode('');
        onUnlocked();
      } else {
        setError(
          'Wrong admin code. Please try again. (5 wrong tries locks unlock for 15 minutes.)'
        );
      }
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="max-w-md mx-auto py-4 sm:py-8">
      <div className="rounded-3xl bg-white/95 border border-[#EADFD2] p-5 sm:p-7 shadow-xs space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-[#FDE8DC] flex items-center justify-center">
          <Lock className="w-7 h-7 text-[#E86A33]" aria-hidden="true" />
        </div>
        <div className="space-y-1.5 min-w-0">
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#231B15] break-words">
            Enter admin code
          </h1>
          <p className="text-sm text-[#5C4B3E] break-words leading-relaxed">
            You are logged in as an admin. Enter your admin code to unlock the
            admin panel for this session (8 hours).
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="unlock-admin-code" className="block text-sm font-semibold text-[#231B15]">
              Admin code
            </label>
            <div className="relative">
              <input
                id="unlock-admin-code"
                type={showCode ? 'text' : 'password'}
                autoComplete="current-password"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (error) setError('');
                }}
                onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'nearest' })}
                placeholder="Enter your admin code"
                className="w-full min-h-[44px] pl-3.5 pr-12 py-2.5 rounded-xl bg-[#FFFBF5] border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-2 focus:outline-[#E86A33]/30 text-base text-[#231B15] placeholder:text-[#9C8673]"
              />
              <button
                type="button"
                onClick={() => setShowCode((v) => !v)}
                aria-label={showCode ? 'Hide code' : 'Show code'}
                className="absolute right-0.5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#7A5438] hover:bg-[#F7EFE4] cursor-pointer"
              >
                {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error ? (
            <p
              role="alert"
              className="text-sm font-medium text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3.5 py-2.5 break-words"
            >
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={submitting || !code}
            className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-[#E86A33] hover:bg-[#D55924] disabled:opacity-60 text-white font-bold text-base transition-colors cursor-pointer"
          >
            {submitting ? 'Verifying...' : 'Unlock admin panel'}
          </button>
        </form>
      </div>
    </section>
  );
}

// ============================================================================
// MAIN ADMIN PAGE (with responsive tabs & More menu on narrow phones)
// ============================================================================
export default function AdminPage() {
  return (
    <AdminCodeGate>
      {({ lockSession }) => <AdminPanelInner lockSession={lockSession} />}
    </AdminCodeGate>
  );
}

const ADMIN_TABS = [
  { key: 'emails', label: 'Emails', icon: Users },
  { key: 'visitors', label: 'Visitors', icon: Eye },
  { key: 'settings', label: 'Settings', icon: Settings },
];

function AdminPanelInner({ lockSession }) {
  const { user } = useAuth();
  const myEmail = (user?.email || '').trim().toLowerCase();

  const [activeTab, setActiveTab] = useState('emails');
  const [moreOpen, setMoreOpen] = useState(false);
  const [locking, setLocking] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const moreRef = useRef(null);

  useEffect(() => {
    if (!moreOpen) return undefined;
    function handleOutside(e) {
      if (moreRef.current && !moreRef.current.contains(e.target)) {
        setMoreOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [moreOpen]);

  function selectTab(key) {
    setActiveTab(key);
    setMoreOpen(false);
    setActionError('');
    setActionSuccess('');
  }

  async function handleLockAdmin() {
    if (!supabase || locking) return;
    setLocking(true);
    try {
      await supabase.rpc('lock_admin_session');
    } finally {
      setLocking(false);
      setMoreOpen(false);
      lockSession();
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 min-w-0">
        <div className="space-y-1 min-w-0">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#DCF2E6] text-[#2D6A4F] text-xs font-bold">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Admin Panel</span>
          </div>
          <h1 className="text-[clamp(1.5rem,4vw,2.1rem)] font-extrabold text-[#231B15] tracking-tight break-words">
            Manage KSL Kutumba
          </h1>
        </div>

        <button
          type="button"
          onClick={handleLockAdmin}
          disabled={locking}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#D8C7B6] hover:bg-[#F7EFE4] disabled:opacity-60 text-sm font-semibold text-[#231B15] inline-flex items-center justify-center gap-2 self-start sm:self-auto shrink-0 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{locking ? 'Locking...' : 'Lock admin'}</span>
        </button>
      </div>

      {/* Desktop / >= 420px Tab Bar */}
      <div className="hidden min-[420px]:flex items-center gap-2 flex-wrap">
        {ADMIN_TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => selectTab(key)}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 shrink-0 transition-colors cursor-pointer ${
              activeTab === key
                ? 'bg-[#E86A33] text-white shadow-xs'
                : 'bg-white border border-[#D8C7B6] text-[#4A3A2E] hover:bg-[#F7EFE4]'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Narrow Phone (< 420px) Tab Bar with "More" Menu so 320px stays uncrowded */}
      <div className="min-[420px]:hidden relative" ref={moreRef}>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => selectTab('emails')}
            className={`flex-1 min-h-[44px] px-2.5 py-2 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'emails'
                ? 'bg-[#E86A33] text-white shadow-xs'
                : 'bg-white border border-[#D8C7B6] text-[#4A3A2E] hover:bg-[#F7EFE4]'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Emails</span>
          </button>

          <button
            type="button"
            onClick={() => selectTab('visitors')}
            className={`flex-1 min-h-[44px] px-2.5 py-2 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'visitors'
                ? 'bg-[#E86A33] text-white shadow-xs'
                : 'bg-white border border-[#D8C7B6] text-[#4A3A2E] hover:bg-[#F7EFE4]'
            }`}
          >
            <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Visitors</span>
          </button>

          <button
            type="button"
            aria-expanded={moreOpen}
            aria-haspopup="menu"
            onClick={() => setMoreOpen((v) => !v)}
            className={`min-h-[44px] min-w-[44px] px-3 py-2 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
              activeTab === 'settings' || moreOpen
                ? 'bg-[#E86A33] text-white shadow-xs'
                : 'bg-white border border-[#D8C7B6] text-[#4A3A2E] hover:bg-[#F7EFE4]'
            }`}
          >
            <MoreHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>More</span>
          </button>
        </div>

        {moreOpen ? (
          <div
            role="menu"
            className="mt-2 rounded-2xl bg-white border border-[#EADFD2] shadow-md p-2 space-y-1.5"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => selectTab('settings')}
              className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl text-sm font-semibold flex items-center gap-2.5 cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-[#FDE8DC] text-[#C94F1D]'
                  : 'text-[#231B15] hover:bg-[#FFF7EC]'
              }`}
            >
              <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Settings (Admin code)</span>
            </button>
          </div>
        ) : null}
      </div>

      {/* Feedback alerts */}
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

      {/* Tab content */}
      {activeTab === 'emails' && (
        <EmailsTab
          myEmail={myEmail}
          onError={setActionError}
          onSuccess={setActionSuccess}
        />
      )}
      {activeTab === 'visitors' && (
        <VisitorsTab onError={setActionError} onSuccess={setActionSuccess} />
      )}
      {activeTab === 'settings' && (
        <SettingsTab onError={setActionError} onSuccess={setActionSuccess} />
      )}
    </div>
  );
}

// ============================================================================
// EMAILS TAB
// ============================================================================
function EmailsTab({ myEmail, onError, onSuccess }) {
  const { user } = useAuth();

  const [entries, setEntries] = useState([]);
  const [profilesByEmail, setProfilesByEmail] = useState({});
  const [openVisitorLogin, setOpenVisitorLogin] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [emailsText, setEmailsText] = useState('');
  const [batchRole, setBatchRole] = useState('member');
  const [addingEmails, setAddingEmails] = useState(false);

  const [busyEmail, setBusyEmail] = useState('');
  const [togglingVisitor, setTogglingVisitor] = useState(false);
  const [confirmState, setConfirmState] = useState({ open: false, type: null, entry: null });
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
        'Could not load admin data. Make sure your admin session is unlocked and migrations 002 and 004 are applied.'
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
    onError('');
    onSuccess('');

    const rawTokens = emailsText
      .split(/[\s,;]+/)
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    const uniqueEmails = [...new Set(rawTokens)];
    if (uniqueEmails.length === 0) {
      onError('Enter at least one email address.');
      return;
    }

    const invalid = uniqueEmails.filter((em) => !EMAIL_REGEX.test(em));
    if (invalid.length > 0) {
      onError(
        `Invalid email format: ${invalid.slice(0, 3).join(', ')}${
          invalid.length > 3 ? ` (+${invalid.length - 3} more)` : ''
        }`
      );
      return;
    }

    const existingSet = new Set(entries.map((item) => item.email));
    const toInsert = uniqueEmails.filter((em) => !existingSet.has(em));
    if (toInsert.length === 0) {
      onSuccess('All of those emails are already on the allowed list.');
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
        onError('Could not add those emails. Please try again.');
        return;
      }
      setEmailsText('');
      onSuccess(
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
      onError('You cannot demote your own admin account.');
      return;
    }
    onError('');
    onSuccess('');
    setBusyEmail(entry.email);
    try {
      const { error } = await supabase
        .from('allowed_emails')
        .update({ role: newRole })
        .eq('email', entry.email);
      if (error) {
        onError(error.message || 'Could not update role.');
        return;
      }
      setEntries((prev) =>
        prev.map((item) =>
          item.email === entry.email ? { ...item, role: newRole } : item
        )
      );
      onSuccess(`Updated ${entry.email} to ${newRole}.`);
    } finally {
      setBusyEmail('');
    }
  }

  async function handleUnblock(entry) {
    if (!entry) return;
    onError('');
    onSuccess('');
    setBusyEmail(entry.email);
    try {
      const { error } = await supabase
        .from('allowed_emails')
        .update({ status: 'active' })
        .eq('email', entry.email);
      if (error) {
        onError(error.message || 'Could not unblock user.');
        return;
      }
      setEntries((prev) =>
        prev.map((item) =>
          item.email === entry.email ? { ...item, status: 'active' } : item
        )
      );
      onSuccess(`Unblocked ${entry.email}.`);
    } finally {
      setBusyEmail('');
    }
  }

  function openBlockConfirm(entry) {
    if (entry.email === myEmail) {
      onError('You cannot block your own account.');
      return;
    }
    onError('');
    onSuccess('');
    setConfirmState({ open: true, type: 'block', entry });
  }

  function openRemoveConfirm(entry) {
    if (profilesByEmail[entry.email]) {
      onError(`${entry.email} has already logged in. Use Block instead of Remove.`);
      return;
    }
    onError('');
    onSuccess('');
    setConfirmState({ open: true, type: 'remove', entry });
  }

  async function handleConfirmAction() {
    const { type, entry } = confirmState;
    if (!entry || !type) return;
    setConfirmBusy(true);
    onError('');
    onSuccess('');
    try {
      if (type === 'block') {
        const { error } = await supabase
          .from('allowed_emails')
          .update({ status: 'blocked' })
          .eq('email', entry.email);
        if (error) {
          onError(error.message || 'Could not block user.');
          return;
        }
        setEntries((prev) =>
          prev.map((item) =>
            item.email === entry.email ? { ...item, status: 'blocked' } : item
          )
        );
        onSuccess(`Blocked ${entry.email}.`);
      } else if (type === 'remove') {
        const { error } = await supabase
          .from('allowed_emails')
          .delete()
          .eq('email', entry.email);
        if (error) {
          onError(
            error.message ||
              'Could not remove that email. If they have logged in, block them instead.'
          );
          return;
        }
        setEntries((prev) => prev.filter((item) => item.email !== entry.email));
        onSuccess(`Removed ${entry.email} from the allowed list.`);
      }
      setConfirmState({ open: false, type: null, entry: null });
    } finally {
      setConfirmBusy(false);
    }
  }

  async function handleToggleOpenVisitor() {
    if (togglingVisitor) return;
    const nextValue = !openVisitorLogin;
    onError('');
    onSuccess('');
    setTogglingVisitor(true);
    try {
      const { error } = await supabase.from('app_settings').upsert(
        {
          key: 'open_visitor_login',
          value: nextValue,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'key' }
      );
      if (error) {
        onError('Could not update visitor login setting.');
        return;
      }
      setOpenVisitorLogin(nextValue);
      onSuccess(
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
      {/* Open Visitor Login Toggle */}
      <section className="rounded-3xl bg-white border border-[#EADFD2] p-5 sm:p-6 shadow-xs space-y-3">
        <div className="flex items-start justify-between gap-4 min-w-0">
          <div className="space-y-1 min-w-0">
            <h2 className="text-base sm:text-lg font-extrabold text-[#231B15] break-words">
              Let anyone log in as a visitor
            </h2>
            <p className="text-sm text-[#5C4B3E] break-words">
              Off by default (invite-only). Only people on the allowed list below
              can sign up when this switch is off.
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
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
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
            <label htmlFor="batch-emails" className="block text-sm font-semibold text-[#231B15]">
              Email addresses
            </label>
            <textarea
              id="batch-emails"
              rows={3}
              value={emailsText}
              onChange={(e) => setEmailsText(e.target.value)}
              onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'nearest' })}
              placeholder={'friend1@gmail.com, friend2@gmail.com\nfriend3@outlook.com'}
              className="w-full min-h-[88px] p-3.5 rounded-xl bg-[#FFFBF5] border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-2 focus:outline-[#E86A33]/30 text-base text-[#231B15] placeholder:text-[#9C8673]"
            />
          </div>
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="space-y-1.5 sm:w-48">
              <label htmlFor="batch-role" className="block text-sm font-semibold text-[#231B15]">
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
          <div className="flex items-center gap-3">
            <p className="text-xs sm:text-sm text-[#6A5749]">
              {counts.active} active &bull; {counts.blocked} blocked
            </p>
            <button
              type="button"
              onClick={fetchAdminData}
              disabled={loading}
              aria-label="Refresh allowed emails"
              className="min-h-[44px] min-w-[44px] px-2.5 py-2 rounded-xl bg-white border border-[#D8C7B6] hover:bg-[#F7EFE4] text-sm font-semibold text-[#231B15] inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 shrink-0 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>

        {loadError ? (
          <div
            role="alert"
            className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-4 text-sm font-medium text-[#DC2626] break-words"
          >
            {loadError}
          </div>
        ) : loading ? (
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
            {/* Mobile & Tablet Cards (< 1024px so sidebar + table never clip at 768px) */}
            <div className="lg:hidden space-y-3">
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
                        <p className="font-bold text-sm text-[#231B15] break-all">{entry.email}</p>
                        {matchedProfile?.display_name ? (
                          <p className="text-xs text-[#6A5749] break-words">{matchedProfile.display_name}</p>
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
                      <span className="font-semibold text-[#4A3A2E]">Last seen: </span>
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

            {/* Desktop Table (>= 1024px) */}
            <div className="hidden lg:block rounded-3xl bg-white border border-[#EADFD2] shadow-xs overflow-x-auto">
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
                            <span className="font-semibold text-[#231B15] break-all">{entry.email}</span>
                            {isSelf ? (
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#E5ECFA] text-[#2B54A3]">
                                You
                              </span>
                            ) : null}
                          </div>
                          {matchedProfile?.display_name ? (
                            <p className="text-xs text-[#6A5749]">{matchedProfile.display_name}</p>
                          ) : null}
                        </td>
                        <td className="py-3.5 px-4 align-middle">
                          <select
                            aria-label={`Role for ${entry.email}`}
                            value={entry.role}
                            disabled={isSelf || isBusy}
                            onChange={(e) => handleRoleChange(entry, e.target.value)}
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
                              <span className="text-xs text-[#7A5438]">Protected (You)</span>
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
        title={confirmState.type === 'block' ? 'Block this email?' : 'Remove this email?'}
        message={
          confirmState.type === 'block'
            ? `Blocking ${confirmState.entry?.email} will immediately cut off their database access and sign them out on next check.`
            : `Remove ${confirmState.entry?.email} from the allowed list? They have never logged in and will no longer be able to request a login code.`
        }
        confirmLabel={confirmState.type === 'block' ? 'Yes, block' : 'Yes, remove'}
        destructive={confirmState.type === 'block'}
        busy={confirmBusy}
        onConfirm={handleConfirmAction}
        onCancel={() => {
          if (!confirmBusy) setConfirmState({ open: false, type: null, entry: null });
        }}
      />
    </div>
  );
}

// ============================================================================
// VISITORS TAB
// ============================================================================
function VisitorsTab({ onError, onSuccess }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [purgeConfirm, setPurgeConfirm] = useState(false);
  const [purgeBusy, setPurgeBusy] = useState(false);
  const searchTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, []);

  const fetchVisitors = useCallback(
    async (pg = 0, search = '') => {
      if (!supabase) return;
      setLoading(true);
      try {
        const from = pg * VISITORS_PER_PAGE;
        const to = from + VISITORS_PER_PAGE - 1;

        let query = supabase
          .from('visitor_log')
          .select('id, user_id, email, logged_in_at, user_agent', { count: 'exact' })
          .order('logged_in_at', { ascending: false })
          .range(from, to);

        if (search.trim()) {
          query = query.ilike('email', `%${search.trim()}%`);
        }

        const { data, error, count } = await query;

        if (error) {
          if (error.code === '42P01') {
            onError('Visitor log table not found. Run 004_admin_extras.sql first.');
          } else {
            onError('Could not load visitor log.');
          }
          setRows([]);
          setTotalCount(0);
          return;
        }

        setRows(data || []);
        setTotalCount(count ?? 0);
      } finally {
        setLoading(false);
      }
    },
    [onError]
  );

  useEffect(() => {
    fetchVisitors(page, searchQuery);
  }, [fetchVisitors, page, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(totalCount / VISITORS_PER_PAGE));

  function handleSearchChange(e) {
    const val = e.target.value;
    setSearchInput(val);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(() => {
      setSearchQuery(val);
      setPage(0);
    }, 350);
  }

  async function handlePurge() {
    setPurgeBusy(true);
    onError('');
    onSuccess('');
    try {
      const { data, error } = await supabase.rpc('purge_old_visitor_log', { days: 90 });
      if (error) {
        onError(error.message || 'Could not purge old entries.');
        return;
      }
      onSuccess(`Deleted ${data ?? 0} visitor log entries older than 90 days.`);
      setPurgeConfirm(false);
      setPage(0);
      fetchVisitors(0, searchQuery);
    } finally {
      setPurgeBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h2 className="text-base sm:text-lg font-extrabold text-[#231B15]">
          Visitor Log ({totalCount})
        </h2>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => fetchVisitors(page, searchQuery)}
            disabled={loading}
            aria-label="Refresh visitor log"
            className="min-h-[44px] min-w-[44px] px-3 py-2 rounded-xl bg-white border border-[#D8C7B6] hover:bg-[#F7EFE4] text-sm font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setPurgeConfirm(true)}
            disabled={purgeBusy}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] text-[#DC2626] font-semibold text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Delete entries older than 90 days</span>
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search
          className="w-4 h-4 text-[#8C7461] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="search"
          aria-label="Search visitor log by email"
          placeholder="Search by email..."
          value={searchInput}
          onChange={handleSearchChange}
          onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'nearest' })}
          className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 rounded-xl bg-[#FFFBF5] border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-2 focus:outline-[#E86A33]/30 text-base text-[#231B15] placeholder:text-[#9C8673]"
        />
      </div>

      {loading ? (
        <div className="rounded-3xl bg-white border border-[#EADFD2] p-8 flex items-center justify-center gap-3 text-[#5C4B3E]">
          <Loader2 className="w-5 h-5 animate-spin text-[#E86A33]" aria-hidden="true" />
          <span className="text-sm font-medium">Loading visitor log...</span>
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-3xl bg-white border border-[#EADFD2] p-6 text-center text-sm text-[#5C4B3E]">
          {searchQuery ? 'No visitor logins match that search.' : 'No visitor logins recorded yet.'}
        </div>
      ) : (
        <>
          {/* Mobile & Tablet Cards (< 1024px) */}
          <div className="lg:hidden space-y-3">
            {rows.map((row) => (
              <article
                key={row.id}
                className="rounded-2xl bg-white border border-[#EADFD2] p-4 shadow-xs space-y-2 min-w-0"
              >
                <p className="font-bold text-sm text-[#231B15] break-all">{row.email}</p>
                <p className="text-xs text-[#6A5749]">
                  <span className="font-semibold text-[#4A3A2E]">When (IST): </span>
                  {formatDateIST(row.logged_in_at)}
                </p>
                {row.user_agent ? (
                  <p className="text-xs text-[#8C7461] break-words">
                    {row.user_agent.slice(0, 150)}
                  </p>
                ) : null}
              </article>
            ))}
          </div>

          {/* Desktop Table (>= 1024px) */}
          <div className="hidden lg:block rounded-3xl bg-white border border-[#EADFD2] shadow-xs overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EADFD2] bg-[#FFF7EC] text-xs font-bold uppercase tracking-wider text-[#6A5749]">
                  <th className="py-3.5 px-4">Email</th>
                  <th className="py-3.5 px-4">Time (IST)</th>
                  <th className="py-3.5 px-4">Device / Browser</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2E9DF] text-sm">
                {rows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#FFFBF5]">
                    <td className="py-3.5 px-4 font-semibold text-[#231B15] break-all">{row.email}</td>
                    <td className="py-3.5 px-4 text-[#5C4B3E] whitespace-nowrap">
                      {formatDateIST(row.logged_in_at)}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#8C7461] break-words max-w-xs">
                      {(row.user_agent || '—').slice(0, 200)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="min-h-[44px] min-w-[44px] px-3 py-2 rounded-xl bg-white border border-[#D8C7B6] hover:bg-[#F7EFE4] disabled:opacity-40 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                <span>Prev</span>
              </button>
              <span className="text-sm text-[#5C4B3E] font-medium">
                {page + 1} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages - 1}
                onClick={() => setPage((p) => p + 1)}
                className="min-h-[44px] min-w-[44px] px-3 py-2 rounded-xl bg-white border border-[#D8C7B6] hover:bg-[#F7EFE4] disabled:opacity-40 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={purgeConfirm}
        title="Delete entries older than 90 days?"
        message="This permanently removes all visitor log entries older than 90 days. This helps keep the database small (500 MB free tier)."
        confirmLabel="Yes, delete"
        destructive
        busy={purgeBusy}
        onConfirm={handlePurge}
        onCancel={() => {
          if (!purgeBusy) setPurgeConfirm(false);
        }}
      />
    </div>
  );
}

// ============================================================================
// SETTINGS TAB (change admin code)
// ============================================================================
function SettingsTab({ onError, onSuccess }) {
  const [oldCode, setOldCode] = useState('');
  const [newCode, setNewCode] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [showCodes, setShowCodes] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleChangeCode(e) {
    e.preventDefault();
    onError('');
    onSuccess('');

    if (!oldCode) {
      onError('Enter your current admin code.');
      return;
    }
    if (newCode.length < 8 || newCode.trim().length < 8) {
      onError('New admin code must be at least 8 characters.');
      return;
    }
    if (newCode !== confirmCode) {
      onError('New codes do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.rpc('set_admin_code', {
        new_code: newCode,
        old_code: oldCode,
      });

      if (error) {
        const msg = String(error.message || '');
        const lower = msg.toLowerCase();
        if (lower.includes('current admin code is incorrect')) {
          onError('Your current admin code is wrong.');
        } else if (lower.includes('too many wrong attempts')) {
          onError(msg);
        } else {
          onError(msg || 'Could not change admin code.');
        }
        return;
      }

      setOldCode('');
      setNewCode('');
      setConfirmCode('');
      onSuccess('Admin code changed successfully.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-white border border-[#EADFD2] p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#FDE8DC] flex items-center justify-center shrink-0">
            <Key className="w-5 h-5 text-[#E86A33]" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-extrabold text-[#231B15] break-words">
              Change admin code
            </h2>
            <p className="text-xs sm:text-sm text-[#5C4B3E] break-words">
              Update the code you use to unlock the admin panel.
            </p>
          </div>
        </div>

        <form onSubmit={handleChangeCode} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="settings-old-code" className="block text-sm font-semibold text-[#231B15]">
              Current admin code
            </label>
            <div className="relative">
              <input
                id="settings-old-code"
                type={showCodes ? 'text' : 'password'}
                autoComplete="current-password"
                value={oldCode}
                onChange={(e) => setOldCode(e.target.value)}
                onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'nearest' })}
                placeholder="Enter current code"
                className="w-full min-h-[44px] pl-3.5 pr-12 py-2.5 rounded-xl bg-[#FFFBF5] border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-2 focus:outline-[#E86A33]/30 text-base text-[#231B15] placeholder:text-[#9C8673]"
              />
              <button
                type="button"
                onClick={() => setShowCodes((v) => !v)}
                aria-label={showCodes ? 'Hide codes' : 'Show codes'}
                className="absolute right-0.5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#7A5438] hover:bg-[#F7EFE4] cursor-pointer"
              >
                {showCodes ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="settings-new-code" className="block text-sm font-semibold text-[#231B15]">
              New admin code (at least 8 characters)
            </label>
            <input
              id="settings-new-code"
              type={showCodes ? 'text' : 'password'}
              autoComplete="new-password"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'nearest' })}
              placeholder="Enter new code"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FFFBF5] border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-2 focus:outline-[#E86A33]/30 text-base text-[#231B15] placeholder:text-[#9C8673]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="settings-confirm-code" className="block text-sm font-semibold text-[#231B15]">
              Confirm new code
            </label>
            <input
              id="settings-confirm-code"
              type={showCodes ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmCode}
              onChange={(e) => setConfirmCode(e.target.value)}
              onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'nearest' })}
              placeholder="Re-enter new code"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FFFBF5] border border-[#D8C7B6] focus:border-[#E86A33] focus:outline-2 focus:outline-[#E86A33]/30 text-base text-[#231B15] placeholder:text-[#9C8673]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !oldCode || newCode.trim().length < 8}
            className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-[#E86A33] hover:bg-[#D55924] disabled:opacity-60 text-white font-bold text-base transition-colors cursor-pointer"
          >
            {submitting ? 'Changing...' : 'Change admin code'}
          </button>
        </form>
      </section>
    </div>
  );
}
