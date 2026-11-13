import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Crown,
  Eye,
  EyeOff,
  Key,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MoreHorizontal,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import Avatar from '../components/Avatar';
import ConfirmDialog from '../components/ConfirmDialog';
import AdminNotePopup from '../components/AdminNotePopup';
import { emitAdminNotesUpdated } from '../hooks/useAdminNotes';
import {
  Badge,
  CONTROL_INPUT_CLASSES,
  Card,
  CardListSkeleton,
  EmptyState,
  SubPageHeader,
  getButtonClasses,
} from '../components/ui';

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
      <div className="min-h-[40dvh] flex flex-col items-center justify-center gap-3 text-[var(--ksl-text-secondary)]">
        <Loader2 className="w-7 h-7 animate-spin text-[var(--ksl-accent-text)]" aria-hidden="true" />
        <p className="text-sm font-medium">Checking admin access...</p>
      </div>
    );
  }

  if (migrationMissing) {
    return (
      <section className="max-w-md mx-auto py-4 sm:py-8">
        <Card variant="elevated" padding="p-5 sm:p-7" className="space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[var(--ksl-warn-soft)] flex items-center justify-center">
            <AlertTriangle className="w-7 h-7 text-[var(--ksl-warn-text)]" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 min-w-0">
            <h1 className="text-xl font-semibold text-[var(--ksl-text-primary)] break-words">
              Run database update first
            </h1>
            <p className="text-sm text-[var(--ksl-text-secondary)] leading-relaxed break-words">
              Paste and run <code>supabase/migrations/004_admin_extras.sql</code>{' '}
              in your Supabase SQL Editor, then tap Retry.
            </p>
          </div>
          <button
            type="button"
            onClick={checkUnlockStatus}
            className={getButtonClasses({ variant: 'primary', fullWidth: true })}
          >
            <RefreshCw className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </Card>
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
    <section className="max-w-md mx-auto py-4 sm:py-8 space-y-4">
      <SubPageHeader title="Admin setup" fallbackPath="/" />
      <Card variant="elevated" padding="p-5 sm:p-7" className="space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-[var(--ksl-accent-soft)] flex items-center justify-center">
          <Key className="w-7 h-7 text-[var(--ksl-accent-text)]" aria-hidden="true" />
        </div>
        <div className="space-y-1.5 min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold text-[var(--ksl-text-primary)] break-words">
            Set your admin code
          </h1>
          <p className="text-sm text-[var(--ksl-text-secondary)] break-words leading-relaxed">
            This adds a second layer of protection beyond your email OTP. You
            will need to enter this code to unlock the admin panel.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="new-admin-code" className="block text-sm font-semibold text-[var(--ksl-text-primary)]">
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
                className={`${CONTROL_INPUT_CLASSES} pr-12`}
              />
              <button
                type="button"
                onClick={() => setShowCode((v) => !v)}
                aria-label={showCode ? 'Hide code' : 'Show code'}
                className="absolute right-0.5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--ksl-text-secondary)] hover:bg-[var(--ksl-surface-muted)] cursor-pointer"
              >
                {showCode ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="confirm-admin-code" className="block text-sm font-semibold text-[var(--ksl-text-primary)]">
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
              className={CONTROL_INPUT_CLASSES}
            />
          </div>

          {error ? (
            <p
              role="alert"
              className="text-sm font-semibold text-[var(--ksl-danger-text)] bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] rounded-xl px-3.5 py-2.5 break-words"
            >
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={submitting || code.trim().length < 8}
            className={getButtonClasses({ variant: 'primary', fullWidth: true })}
          >
            {submitting ? 'Setting code...' : 'Set admin code'}
          </button>
        </form>
      </Card>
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
    <section className="max-w-md mx-auto py-4 sm:py-8 space-y-4">
      <SubPageHeader title="Admin panel" fallbackPath="/" />
      <Card variant="elevated" padding="p-5 sm:p-7" className="space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-[var(--ksl-accent-soft)] flex items-center justify-center">
          <Lock className="w-7 h-7 text-[var(--ksl-accent-text)]" aria-hidden="true" />
        </div>
        <div className="space-y-1.5 min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold text-[var(--ksl-text-primary)] break-words">
            Enter admin code
          </h1>
          <p className="text-sm text-[var(--ksl-text-secondary)] break-words leading-relaxed">
            You are logged in as an admin. Enter your admin code to unlock the
            admin panel for this session (8 hours).
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="unlock-admin-code" className="block text-sm font-semibold text-[var(--ksl-text-primary)]">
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
                className={`${CONTROL_INPUT_CLASSES} pr-12`}
              />
              <button
                type="button"
                onClick={() => setShowCode((v) => !v)}
                aria-label={showCode ? 'Hide code' : 'Show code'}
                className="absolute right-0.5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--ksl-text-secondary)] hover:bg-[var(--ksl-surface-muted)] cursor-pointer"
              >
                {showCode ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {error ? (
            <p
              role="alert"
              className="text-sm font-semibold text-[var(--ksl-danger-text)] bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] rounded-xl px-3.5 py-2.5 break-words"
            >
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={submitting || !code}
            className={getButtonClasses({ variant: 'primary', fullWidth: true })}
          >
            {submitting ? 'Verifying...' : 'Unlock admin panel'}
          </button>
        </form>
      </Card>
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
  { key: 'circles', label: 'Circles', icon: CircleDot },
  { key: 'notes', label: 'Notes', icon: Mail },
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
      <SubPageHeader
        title="Admin panel"
        fallbackPath="/"
        rightSlot={
          <button
            type="button"
            onClick={handleLockAdmin}
            disabled={locking}
            className={getButtonClasses({
              variant: 'secondary',
              size: 'sm',
            })}
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">{locking ? 'Locking...' : 'Lock admin'}</span>
          </button>
        }
      />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 min-w-0">
        <div className="space-y-1.5 min-w-0">
          <Badge variant="teal" icon={ShieldCheck}>
            Admin Panel
          </Badge>
          <h1 className="text-[clamp(1.5rem,4vw,2.1rem)] font-semibold text-[var(--ksl-text-primary)] tracking-[-0.01em] break-words">
            Manage KSL Kutumba
          </h1>
        </div>
      </div>

      {/* Desktop / >= 420px Tab Bar */}
      <div className="hidden min-[420px]:flex items-center gap-2 flex-wrap p-1.5 rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] w-fit max-w-full">
        {ADMIN_TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => selectTab(key)}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold inline-flex items-center gap-2 shrink-0 transition-colors cursor-pointer ${
              activeTab === key
                ? 'bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)] shadow-ksl-sm'
                : 'text-[var(--ksl-text-secondary)] hover:bg-[var(--ksl-surface)]/80 hover:text-[var(--ksl-text-primary)]'
            }`}
          >
            <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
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
            className={`flex-1 min-h-[44px] px-2.5 py-2 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'emails'
                ? 'bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)] shadow-ksl-sm'
                : 'bg-[var(--ksl-surface)] border border-[var(--ksl-border-strong)] text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)]'
            }`}
          >
            <Users className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Emails</span>
          </button>

          <button
            type="button"
            onClick={() => selectTab('visitors')}
            className={`flex-1 min-h-[44px] px-2.5 py-2 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'visitors'
                ? 'bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)] shadow-ksl-sm'
                : 'bg-[var(--ksl-surface)] border border-[var(--ksl-border-strong)] text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)]'
            }`}
          >
            <Eye className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Visitors</span>
          </button>

          <button
            type="button"
            aria-expanded={moreOpen}
            aria-haspopup="menu"
            onClick={() => setMoreOpen((v) => !v)}
            className={`min-h-[44px] min-w-[44px] px-3 py-2 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
              activeTab === 'settings' || activeTab === 'circles' || activeTab === 'notes' || moreOpen
                ? 'bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)] shadow-ksl-sm'
                : 'bg-[var(--ksl-surface)] border border-[var(--ksl-border-strong)] text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)]'
            }`}
          >
            <MoreHorizontal className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>More</span>
          </button>
        </div>

        {moreOpen ? (
          <div
            role="menu"
            className="mt-2 rounded-2xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] shadow-ksl-md p-2 space-y-1.5"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => selectTab('circles')}
              className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl text-sm font-bold flex items-center gap-3 cursor-pointer ${
                activeTab === 'circles'
                  ? 'bg-[var(--ksl-accent-soft)] text-[var(--ksl-accent-text)]'
                  : 'text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)]'
              }`}
            >
              <CircleDot className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Circles</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => selectTab('notes')}
              className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl text-sm font-bold flex items-center gap-3 cursor-pointer ${
                activeTab === 'notes'
                  ? 'bg-[var(--ksl-accent-soft)] text-[var(--ksl-accent-text)]'
                  : 'text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)]'
              }`}
            >
              <Mail className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Notes</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => selectTab('settings')}
              className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl text-sm font-bold flex items-center gap-3 cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-[var(--ksl-accent-soft)] text-[var(--ksl-accent-text)]'
                  : 'text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)]'
              }`}
            >
              <Settings className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Settings (Admin code)</span>
            </button>
          </div>
        ) : null}
      </div>

      {/* Feedback alerts */}
      {actionError ? (
        <div
          role="alert"
          className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-4 text-sm font-semibold text-[var(--ksl-danger-text)] break-words"
        >
          {actionError}
        </div>
      ) : null}
      {actionSuccess ? (
        <div
          role="status"
          className="rounded-2xl bg-[var(--ksl-accent-soft)] border border-[var(--ksl-border)] p-4 text-sm font-semibold text-[var(--ksl-accent-text)] flex items-start gap-3 break-words"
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
      {activeTab === 'circles' && (
        <CirclesTab onError={setActionError} onSuccess={setActionSuccess} />
      )}
      {activeTab === 'notes' && (
        <NotesTab onError={setActionError} onSuccess={setActionSuccess} />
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
      <Card as="section" className="space-y-3">
        <div className="flex items-start justify-between gap-4 min-w-0">
          <div className="space-y-1 min-w-0">
            <h2 className="text-base sm:text-lg font-semibold text-[var(--ksl-text-primary)] break-words">
              Let anyone log in as a visitor
            </h2>
            <p className="text-sm text-[var(--ksl-text-secondary)] break-words">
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
            className={`min-w-[56px] min-h-[44px] px-1.5 rounded-full flex items-center shrink-0 transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ksl-accent)] ${
              openVisitorLogin ? 'bg-[var(--ksl-accent)]' : 'bg-[var(--ksl-border-strong)]'
            }`}
          >
            <span
              className={`w-7 h-7 rounded-full bg-[var(--ksl-surface)] shadow-ksl-sm transform transition-transform ${
                openVisitorLogin ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
        <div
          className={`rounded-2xl p-3.5 text-xs sm:text-sm flex items-start gap-3 border ${
            openVisitorLogin
              ? 'bg-[var(--ksl-warn-soft)] border-[var(--ksl-border)] text-[var(--ksl-warn-text)]'
              : 'bg-[var(--ksl-surface-muted)] border-[var(--ksl-border)] text-[var(--ksl-text-secondary)]'
          }`}
        >
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="min-w-0 break-words">
            {openVisitorLogin
              ? 'Warning: Open visitor login is ON. Anyone with a valid email can log in as a Visitor (they can view Home and Photo Posts, not Chat or Expenses).'
              : 'Warning: If you turn this on, anyone with any email can log in as a Visitor without being on your list first.'}
          </p>
        </div>
      </Card>

      {/* Add Emails Batch Form */}
      <Card as="section" className="space-y-4">
        <div className="space-y-1 min-w-0">
          <h2 className="text-base sm:text-lg font-semibold text-[var(--ksl-text-primary)] flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
            <span>Add emails</span>
          </h2>
          <p className="text-sm text-[var(--ksl-text-secondary)] break-words">
            Paste one or more emails separated by commas, spaces, or new lines.
          </p>
        </div>
        <form onSubmit={handleAddEmails} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="batch-emails" className="block text-sm font-semibold text-[var(--ksl-text-primary)]">
              Email addresses
            </label>
            <textarea
              id="batch-emails"
              rows={3}
              value={emailsText}
              onChange={(e) => setEmailsText(e.target.value)}
              onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'nearest' })}
              placeholder={'friend1@gmail.com, friend2@gmail.com\nfriend3@outlook.com'}
              className={`${CONTROL_INPUT_CLASSES} min-h-[88px] py-3`}
            />
          </div>
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="space-y-1.5 sm:w-48">
              <label htmlFor="batch-role" className="block text-sm font-semibold text-[var(--ksl-text-primary)]">
                Role for this batch
              </label>
              <select
                id="batch-role"
                value={batchRole}
                onChange={(e) => setBatchRole(e.target.value)}
                className={CONTROL_INPUT_CLASSES}
              >
                <option value="member">Member</option>
                <option value="visitor">Visitor</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={addingEmails || !emailsText.trim()}
              className={getButtonClasses({ variant: 'primary', size: 'md' })}
            >
              <UserPlus className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>{addingEmails ? 'Adding...' : 'Add emails'}</span>
            </button>
          </div>
        </form>
      </Card>

      {/* Allowed Emails List */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
          <h2 className="text-base sm:text-lg font-semibold text-[var(--ksl-text-primary)] ksl-num">
            Allowed emails ({counts.total})
          </h2>
          <div className="flex items-center gap-3">
            <p className="text-xs sm:text-sm text-[var(--ksl-text-secondary)] ksl-num">
              {counts.active} active &bull; {counts.blocked} blocked
            </p>
            <button
              type="button"
              onClick={fetchAdminData}
              disabled={loading}
              aria-label="Refresh allowed emails"
              className={getButtonClasses({ variant: 'secondary', size: 'sm', className: 'shrink-0' })}
            >
              <RefreshCw className={`w-5 h-5 shrink-0 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>

        {loadError ? (
          <div
            role="alert"
            className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-4 text-sm font-medium text-[var(--ksl-danger-text)] break-words"
          >
            {loadError}
          </div>
        ) : loading ? (
          <CardListSkeleton count={3} />
        ) : entries.length === 0 ? (
          <EmptyState
            illustration="members"
            title="No emails on the allowed list yet"
            description="Add friends' email addresses above to invite them to the hub."
          />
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
                  <Card
                    as="article"
                    key={entry.email}
                    padding="p-4"
                    className="rounded-2xl space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-bold text-sm text-[var(--ksl-text-primary)] break-all">{entry.email}</p>
                        {matchedProfile?.display_name ? (
                          <p className="text-xs text-[var(--ksl-text-secondary)] break-words">{matchedProfile.display_name}</p>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {isSelf ? (
                          <Badge variant="info">You</Badge>
                        ) : null}
                        <Badge variant={isBlocked ? 'danger' : 'teal'}>
                          {isBlocked ? 'Blocked' : 'Active'}
                        </Badge>
                      </div>
                    </div>
                    <p className="text-xs text-[var(--ksl-text-secondary)] break-words ksl-num">
                      <span className="font-semibold text-[var(--ksl-text-primary)]">Last seen: </span>
                      {formatLastSeen(matchedProfile)}
                    </p>
                    <div className="space-y-1.5">
                      <label
                        htmlFor={`mobile-role-${entry.email}`}
                        className="block text-xs font-semibold text-[var(--ksl-text-primary)]"
                      >
                        Role
                      </label>
                      <select
                        id={`mobile-role-${entry.email}`}
                        value={entry.role}
                        disabled={isSelf || isBusy}
                        onChange={(e) => handleRoleChange(entry, e.target.value)}
                        className={`${CONTROL_INPUT_CLASSES} disabled:opacity-60`}
                      >
                        <option value="member">Member</option>
                        <option value="visitor">Visitor</option>
                        <option value="admin">Admin</option>
                      </select>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {isSelf ? (
                        <span className="text-xs text-[var(--ksl-text-secondary)]">
                          Your admin account cannot be blocked or demoted.
                        </span>
                      ) : (
                        <>
                          {isBlocked ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleUnblock(entry)}
                              className={getButtonClasses({ variant: 'teal', size: 'sm', className: 'flex-1' })}
                            >
                              <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                              <span>Unblock</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => openBlockConfirm(entry)}
                              className={getButtonClasses({ variant: 'dangerSoft', size: 'sm', className: 'flex-1' })}
                            >
                              <Ban className="w-5 h-5 shrink-0" aria-hidden="true" />
                              <span>Block</span>
                            </button>
                          )}
                          {hasLoggedIn ? (
                            <button
                              type="button"
                              onClick={() => openRemoveConfirm(entry)}
                              className={getButtonClasses({ variant: 'subtle', size: 'sm', className: 'text-xs' })}
                            >
                              <Trash2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                              <span>Block instead</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => openRemoveConfirm(entry)}
                              className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
                            >
                              <Trash2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                              <span>Remove</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>

            {/* Desktop Table (>= 1024px) */}
            <Card padding="p-0" className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--ksl-border)] bg-[var(--ksl-surface-muted)] text-xs font-bold uppercase tracking-wider text-[var(--ksl-text-secondary)]">
                    <th className="py-3.5 px-4">Email</th>
                    <th className="py-3.5 px-4">Role</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4">Last seen</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ksl-border)] text-sm">
                  {entries.map((entry) => {
                    const matchedProfile = profilesByEmail[entry.email] || null;
                    const isSelf = entry.email === myEmail;
                    const hasLoggedIn = Boolean(matchedProfile);
                    const isBusy = busyEmail === entry.email;
                    const isBlocked = entry.status === 'blocked';
                    return (
                      <tr key={entry.email} className="hover:bg-[var(--ksl-surface-muted)]/50 transition-colors">
                        <td className="py-3.5 px-4 align-middle min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-[var(--ksl-text-primary)] break-all">{entry.email}</span>
                            {isSelf ? (
                              <Badge variant="info">You</Badge>
                            ) : null}
                          </div>
                          {matchedProfile?.display_name ? (
                            <p className="text-xs text-[var(--ksl-text-secondary)]">{matchedProfile.display_name}</p>
                          ) : null}
                        </td>
                        <td className="py-3.5 px-4 align-middle">
                          <select
                            aria-label={`Role for ${entry.email}`}
                            value={entry.role}
                            disabled={isSelf || isBusy}
                            onChange={(e) => handleRoleChange(entry, e.target.value)}
                            className={`${CONTROL_INPUT_CLASSES} disabled:opacity-60`}
                          >
                            <option value="member">Member</option>
                            <option value="visitor">Visitor</option>
                            <option value="admin">Admin</option>
                          </select>
                        </td>
                        <td className="py-3.5 px-4 align-middle">
                          <Badge variant={isBlocked ? 'danger' : 'teal'}>
                            {isBlocked ? 'Blocked' : 'Active'}
                          </Badge>
                        </td>
                        <td className="py-3.5 px-4 align-middle text-xs text-[var(--ksl-text-secondary)] ksl-num">
                          {formatLastSeen(matchedProfile)}
                        </td>
                        <td className="py-3.5 px-4 align-middle">
                          <div className="flex items-center justify-end gap-2">
                            {isSelf ? (
                              <span className="text-xs text-[var(--ksl-text-secondary)]">Protected (You)</span>
                            ) : (
                              <>
                                {isBlocked ? (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleUnblock(entry)}
                                    className={getButtonClasses({ variant: 'teal', size: 'sm' })}
                                  >
                                    <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                                    <span>Unblock</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => openBlockConfirm(entry)}
                                    className={getButtonClasses({ variant: 'dangerSoft', size: 'sm' })}
                                  >
                                    <Ban className="w-5 h-5 shrink-0" aria-hidden="true" />
                                    <span>Block</span>
                                  </button>
                                )}
                                {hasLoggedIn ? (
                                  <button
                                    type="button"
                                    onClick={() => openRemoveConfirm(entry)}
                                    title="Already logged in — block instead of removing"
                                    className={getButtonClasses({ variant: 'subtle', size: 'sm', className: 'text-xs' })}
                                  >
                                    <Trash2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                                    <span>Block instead</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => openRemoveConfirm(entry)}
                                    className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
                                  >
                                    <Trash2 className="w-5 h-5 shrink-0" aria-hidden="true" />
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
            </Card>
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
        <h2 className="text-base sm:text-lg font-semibold text-[var(--ksl-text-primary)] ksl-num">
          Visitor Log ({totalCount})
        </h2>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => fetchVisitors(page, searchQuery)}
            disabled={loading}
            aria-label="Refresh visitor log"
            className={getButtonClasses({ variant: 'secondary', size: 'sm', className: 'shrink-0' })}
          >
            <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setPurgeConfirm(true)}
            disabled={purgeBusy}
            className={getButtonClasses({ variant: 'dangerSoft', size: 'sm' })}
          >
            <Trash2 className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Delete entries older than 90 days</span>
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search
          className="w-4 h-4 text-[var(--ksl-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="search"
          aria-label="Search visitor log by email"
          placeholder="Search by email..."
          value={searchInput}
          onChange={handleSearchChange}
          onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'nearest' })}
          className={`${CONTROL_INPUT_CLASSES} pl-10`}
        />
      </div>

      {loading ? (
        <CardListSkeleton count={3} />
      ) : rows.length === 0 ? (
        <EmptyState
          illustration="members"
          title={searchQuery ? 'No matching visitor logins' : 'No visitor logins yet'}
          description={
            searchQuery
              ? 'Try clearing or changing your email search filter.'
              : 'Visitor sign-ins will show up here once guests log in.'
          }
        />
      ) : (
        <>
          {/* Mobile & Tablet Cards (< 1024px) */}
          <div className="lg:hidden space-y-3">
            {rows.map((row) => (
              <Card
                as="article"
                key={row.id}
                padding="p-4"
                className="rounded-2xl space-y-2"
              >
                <p className="font-bold text-sm text-[var(--ksl-text-primary)] break-all">{row.email}</p>
                <p className="text-xs text-[var(--ksl-text-secondary)] ksl-num">
                  <span className="font-semibold text-[var(--ksl-text-primary)]">When (IST): </span>
                  {formatDateIST(row.logged_in_at)}
                </p>
                {row.user_agent ? (
                  <p className="text-xs text-[var(--ksl-text-muted)] break-words">
                    {row.user_agent.slice(0, 150)}
                  </p>
                ) : null}
              </Card>
            ))}
          </div>

          {/* Desktop Table (>= 1024px) */}
          <Card padding="p-0" className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--ksl-border)] bg-[var(--ksl-surface-muted)] text-xs font-bold uppercase tracking-wider text-[var(--ksl-text-secondary)]">
                  <th className="py-3.5 px-4">Email</th>
                  <th className="py-3.5 px-4">Time (IST)</th>
                  <th className="py-3.5 px-4">Device / Browser</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ksl-border)] text-sm">
                {rows.map((row) => (
                  <tr key={row.id} className="hover:bg-[var(--ksl-surface-muted)]/50 transition-colors">
                    <td className="py-3.5 px-4 font-semibold text-[var(--ksl-text-primary)] break-all">{row.email}</td>
                    <td className="py-3.5 px-4 text-[var(--ksl-text-secondary)] whitespace-nowrap ksl-num">
                      {formatDateIST(row.logged_in_at)}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[var(--ksl-text-muted)] break-words max-w-xs">
                      {(row.user_agent || '—').slice(0, 200)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
              >
                <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                <span>Prev</span>
              </button>
              <span className="text-sm text-[var(--ksl-text-secondary)] font-medium ksl-num">
                {page + 1} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages - 1}
                onClick={() => setPage((p) => p + 1)}
                className={getButtonClasses({ variant: 'secondary', size: 'sm' })}
              >
                <span>Next</span>
                <ChevronRight className="w-5 h-5" aria-hidden="true" />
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
      <Card as="section" className="space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[var(--ksl-accent-soft)] flex items-center justify-center shrink-0">
            <Key className="w-5 h-5 text-[var(--ksl-accent-text)]" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-semibold text-[var(--ksl-text-primary)] break-words">
              Change admin code
            </h2>
            <p className="text-xs sm:text-sm text-[var(--ksl-text-secondary)] break-words">
              Update the code you use to unlock the admin panel.
            </p>
          </div>
        </div>

        <form onSubmit={handleChangeCode} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="settings-old-code" className="block text-sm font-semibold text-[var(--ksl-text-primary)]">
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
                className={`${CONTROL_INPUT_CLASSES} pr-12`}
              />
              <button
                type="button"
                onClick={() => setShowCodes((v) => !v)}
                aria-label={showCodes ? 'Hide codes' : 'Show codes'}
                className="absolute right-0.5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--ksl-text-secondary)] hover:bg-[var(--ksl-surface-muted)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--ksl-accent)]"
              >
                {showCodes ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="settings-new-code" className="block text-sm font-semibold text-[var(--ksl-text-primary)]">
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
              className={CONTROL_INPUT_CLASSES}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="settings-confirm-code" className="block text-sm font-semibold text-[var(--ksl-text-primary)]">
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
              className={CONTROL_INPUT_CLASSES}
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !oldCode || newCode.trim().length < 8}
            className={getButtonClasses({ variant: 'primary', size: 'md', fullWidth: true })}
          >
            {submitting ? 'Changing...' : 'Change admin code'}
          </button>
        </form>
      </Card>
    </div>
  );
}

// ============================================================================
// CIRCLES TAB (owners + member circle memberships)
// ============================================================================
function CirclesTab({ onError, onSuccess }) {
  const { user, refreshCircles } = useAuth();
  const [circles, setCircles] = useState([]);
  const [members, setMembers] = useState([]);
  const [ownerInputs, setOwnerInputs] = useState({});
  const [searchQuery, setSearchQuery] = useState('');

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [savingOwnerId, setSavingOwnerId] = useState('');
  const [busyMemberId, setBusyMemberId] = useState('');
  const [removeConfirm, setRemoveConfirm] = useState(null);

  const loadCircleData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setLoadError('');
    try {
      const [circlesRes, membersRes] = await Promise.all([
        supabase.rpc('admin_list_circles'),
        supabase.rpc('admin_list_circle_members'),
      ]);

      if (circlesRes.error || membersRes.error) {
        const err = circlesRes.error || membersRes.error;
        if (isMissingMigrationError(err)) {
          setLoadError(
            'Run supabase/migrations/012_friend_circles.sql in your Supabase SQL Editor first, then tap Refresh.'
          );
        } else {
          setLoadError(
            err?.message || 'Could not load circles right now. Try refreshing.'
          );
        }
        return;
      }

      const circleList = Array.isArray(circlesRes.data) ? circlesRes.data : [];
      const memberList = Array.isArray(membersRes.data) ? membersRes.data : [];

      setCircles(circleList);
      setMembers(memberList);

      const initialOwners = {};
      for (const c of circleList) {
        initialOwners[c.id] = c.owner_email || '';
      }
      setOwnerInputs(initialOwners);
    } catch {
      setLoadError('Could not load circles right now. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCircleData();
  }, [loadCircleData]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        String(m.display_name || '')
          .toLowerCase()
          .includes(q) ||
        String(m.email || '')
          .toLowerCase()
          .includes(q)
    );
  }, [members, searchQuery]);

  async function handleSaveOwner(circle) {
    if (!supabase || !circle || savingOwnerId) return;
    onError('');
    onSuccess('');

    const trimmedEmail = String(ownerInputs[circle.id] || '')
      .trim()
      .toLowerCase();

    if (trimmedEmail && !EMAIL_REGEX.test(trimmedEmail)) {
      onError('Enter a valid owner email address (or leave blank to clear).');
      return;
    }

    setSavingOwnerId(circle.id);
    try {
      const { error } = await supabase.rpc('admin_set_circle_owner', {
        circle_id: circle.id,
        email: trimmedEmail || null,
      });

      if (error) {
        onError(error.message || 'Could not update circle owner.');
        return;
      }

      onSuccess(
        trimmedEmail
          ? `Set ${trimmedEmail} as ${circle.label}'s circle owner (auto-added to both circles).`
          : `Cleared owner email for ${circle.label}'s circle.`
      );
      await loadCircleData();
      await refreshCircles();
    } catch {
      onError('Could not update circle owner. Please try again.');
    } finally {
      setSavingOwnerId('');
    }
  }

  async function applyMemberCircles(member, nextCircleIds, actionLabel) {
    if (!supabase || !member) return;
    onError('');
    onSuccess('');
    setBusyMemberId(member.user_id);

    try {
      const { error } = await supabase.rpc('admin_set_member_circles', {
        user_id: member.user_id,
        circle_ids: nextCircleIds,
      });

      if (error) {
        onError(error.message || 'Could not update circle membership.');
        return;
      }

      onSuccess(actionLabel);
      await loadCircleData();
      if (member.user_id === user?.id) {
        await refreshCircles();
      }
    } catch {
      onError('Could not update circle membership. Please try again.');
    } finally {
      setBusyMemberId('');
      setRemoveConfirm(null);
    }
  }

  function handleToggleCircle(member, circle) {
    if (!member || !circle || busyMemberId) return;
    const currentIds = Array.isArray(member.circle_ids) ? member.circle_ids : [];
    const currentlyIn = currentIds.includes(circle.id);
    const name = member.display_name?.trim() || member.email || 'Member';

    const isOwnerProtected =
      member.is_owner ||
      circle.owner_user_id === member.user_id ||
      (member.role === 'admin' && circle.owner_user_id === user?.id && member.user_id === user?.id);

    if (currentlyIn && isOwnerProtected) {
      onError('Circle owners stay in both circles and cannot be removed from their own circle.');
      return;
    }

    if (currentlyIn) {
      const nextIds = currentIds.filter((cid) => cid !== circle.id);
      setRemoveConfirm({
        member,
        circle,
        memberName: name,
        nextIds,
      });
      return;
    }

    const nextIds = [...currentIds, circle.id];
    applyMemberCircles(member, nextIds, `Added ${name} to ${circle.label}'s circle.`);
  }

  if (loading) {
    return <CardListSkeleton count={3} />;
  }

  if (loadError) {
    return (
      <div
        role="alert"
        className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-5 space-y-3 text-sm text-[var(--ksl-danger-text)]"
      >
        <p className="font-semibold break-words">{loadError}</p>
        <button
          type="button"
          onClick={loadCircleData}
          className={getButtonClasses({ variant: 'danger', size: 'sm' })}
        >
          <RefreshCw className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Section 1: Circle Owners */}
      <Card as="section" className="space-y-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="space-y-1 min-w-0">
            <h2 className="text-base sm:text-lg font-semibold text-[var(--ksl-text-primary)] flex items-center gap-2">
              <Crown className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
              <span>Circle Owners</span>
            </h2>
            <p className="text-xs sm:text-sm text-[var(--ksl-text-secondary)] break-words">
              Owners are automatically added to both circles and both circle chats (either right now or as soon as they first log in).
            </p>
          </div>

          <button
            type="button"
            onClick={loadCircleData}
            className={getButtonClasses({ variant: 'secondary', size: 'sm', className: 'shrink-0' })}
          >
            <RefreshCw className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {circles.map((circle) => {
            const isSelfOwner = circle.owner_user_id === user?.id;
            const isSaving = savingOwnerId === circle.id;
            const inputId = `circle-owner-${circle.id}`;

            return (
              <div
                key={circle.id}
                className="rounded-2xl bg-[var(--ksl-bg)] border border-[var(--ksl-border)] p-4 space-y-3 min-w-0"
              >
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="min-w-0">
                    <p className="text-base font-semibold text-[var(--ksl-text-primary)] truncate">
                      {circle.label}
                    </p>
                    <p className="text-xs text-[var(--ksl-text-secondary)] truncate">
                      Chat: {circle.name}
                    </p>
                  </div>
                  {circle.owner_user_id ? (
                    <Badge variant="teal">
                      {circle.owner_display_name || 'Linked owner'}
                    </Badge>
                  ) : circle.owner_email ? (
                    <Badge variant="warn">Pending first login</Badge>
                  ) : (
                    <Badge variant="muted">Owner not set</Badge>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor={inputId}
                    className="block text-xs font-bold uppercase tracking-wider text-[var(--ksl-text-muted)]"
                  >
                    Owner email
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      id={inputId}
                      type="email"
                      inputMode="email"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      readOnly={isSelfOwner}
                      value={ownerInputs[circle.id] ?? ''}
                      onChange={(e) =>
                        setOwnerInputs((prev) => ({
                          ...prev,
                          [circle.id]: e.target.value,
                        }))
                      }
                      onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'nearest' })}
                      placeholder="owner@example.com"
                      className={`${CONTROL_INPUT_CLASSES} flex-1 min-w-0 bg-[var(--ksl-surface)]`}
                    />

                    {!isSelfOwner ? (
                      <button
                        type="button"
                        disabled={Boolean(savingOwnerId)}
                        onClick={() => handleSaveOwner(circle)}
                        className={getButtonClasses({
                          variant: 'primary',
                          size: 'sm',
                          className: 'shrink-0',
                        })}
                      >
                        {isSaving ? (
                          <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
                        ) : (
                          <Save className="w-5 h-5 shrink-0" aria-hidden="true" />
                        )}
                        <span>{isSaving ? 'Saving...' : 'Save owner'}</span>
                      </button>
                    ) : null}
                  </div>
                  {isSelfOwner ? (
                    <p className="text-[11px] text-[var(--ksl-text-secondary)]">
                      Your own admin circle stays locked to your account.
                    </p>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Section 2: Member Circles */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-base sm:text-lg font-semibold text-[var(--ksl-text-primary)] ksl-num">
            Member Circles ({members.length})
          </h2>
          <p className="text-xs text-[var(--ksl-text-secondary)]">
            A member can be in none, one, or both circles.
          </p>
        </div>

        <div className="relative">
          <Search
            className="w-4 h-4 text-[var(--ksl-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Filter circle members by name or email"
            placeholder="Search members by name or email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'nearest' })}
            className={`${CONTROL_INPUT_CLASSES} pl-10`}
          />
        </div>

        {filteredMembers.length === 0 ? (
          <EmptyState
            illustration="members"
            title="No matching members"
            description={
              searchQuery
                ? 'Try clearing your search filter.'
                : 'Add approved members in the Emails tab first.'
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredMembers.map((member) => {
              const name = member.display_name?.trim() || 'KSL Friend';
              const memberCircleIds = Array.isArray(member.circle_ids)
                ? member.circle_ids
                : [];
              const sources = member.sources || {};
              const isBusy = busyMemberId === member.user_id;

              return (
                <Card
                  as="article"
                  key={member.user_id}
                  padding="p-4"
                  className="rounded-2xl space-y-3.5 min-w-0"
                >
                  <div className="flex items-start justify-between gap-3 min-w-0">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar
                        src={member.avatar_url}
                        name={name}
                        sizeClass="w-11 h-11 text-sm"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-[var(--ksl-text-primary)] truncate">
                          {name}
                        </p>
                        <p className="text-xs text-[var(--ksl-text-secondary)] truncate">
                          {member.email}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                      {member.is_owner ? (
                        <Badge variant="teal" icon={Crown}>
                          Owner
                        </Badge>
                      ) : member.role === 'admin' ? (
                        <Badge variant="teal">Admin</Badge>
                      ) : (
                        <Badge variant="saffron">Member</Badge>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    {circles.map((circle) => {
                      const inCircle = memberCircleIds.includes(circle.id);
                      const source = sources[circle.id];
                      const locked =
                        inCircle &&
                        (member.is_owner || circle.owner_user_id === member.user_id);

                      return (
                        <button
                          key={circle.id}
                          type="button"
                          aria-pressed={inCircle}
                          disabled={isBusy || locked}
                          onClick={() => handleToggleCircle(member, circle)}
                          className={`flex-1 min-h-[46px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors ${
                            locked
                              ? 'bg-[var(--ksl-accent-soft)] border-[var(--ksl-accent)]/50 text-[var(--ksl-accent-text)] cursor-default'
                              : inCircle
                                ? 'bg-[var(--ksl-accent-soft)] border-[var(--ksl-accent)] text-[var(--ksl-accent-text)] cursor-pointer hover:opacity-90'
                                : 'bg-[var(--ksl-bg)] border-[var(--ksl-border-strong)] text-[var(--ksl-text-secondary)] cursor-pointer hover:bg-[var(--ksl-surface-muted)]'
                          } disabled:opacity-80`}
                        >
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold truncate">
                              {circle.label}
                            </span>
                            <span className="block text-[11px] opacity-85 truncate">
                              {locked
                                ? 'Owner (locked)'
                                : inCircle
                                  ? source === 'self'
                                    ? 'Chose self'
                                    : 'Added by admin'
                                  : 'Not in circle'}
                            </span>
                          </span>

                          <span
                            className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                              locked
                                ? 'bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)]'
                                : inCircle
                                  ? 'bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)]'
                                  : 'border border-[var(--ksl-border-strong)] bg-[var(--ksl-surface)]'
                            }`}
                            aria-hidden="true"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : locked ? (
                              <Lock className="w-3.5 h-3.5" />
                            ) : inCircle ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(removeConfirm)}
        title={
          removeConfirm
            ? `Remove ${removeConfirm.memberName} from ${removeConfirm.circle.label}'s circle?`
            : 'Remove from circle?'
        }
        message={
          removeConfirm
            ? `They will immediately leave the "${removeConfirm.circle.name}" group chat (old messages stay, and you can re-add them anytime).`
            : ''
        }
        confirmLabel="Yes, remove"
        cancelLabel="Cancel"
        destructive
        busy={Boolean(busyMemberId)}
        onConfirm={() => {
          if (removeConfirm) {
            applyMemberCircles(
              removeConfirm.member,
              removeConfirm.nextIds,
              `Removed ${removeConfirm.memberName} from ${removeConfirm.circle.label}'s circle.`
            );
          }
        }}
        onCancel={() => {
          if (!busyMemberId) setRemoveConfirm(null);
        }}
      />
    </div>
  );
}

// ============================================================================
// NOTES TAB (Milestone 14 Admin Notes writing & history)
// ============================================================================
function NotesTab({ onError, onSuccess }) {
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [fetchError, setFetchError] = useState('');

  // Form fields
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [audience, setAudience] = useState('members');
  const [expiry, setExpiry] = useState('never');

  // Preview popup
  const [previewOpen, setPreviewOpen] = useState(false);

  // Retire confirm dialog
  const [retireTarget, setRetireTarget] = useState(null);
  const [retireBusy, setRetireBusy] = useState(false);

  const fetchNotes = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setFetchError('');
    try {
      const { data, error } = await supabase.rpc('admin_list_notes');
      if (error) throw error;
      setNotes(data || []);
    } catch (err) {
      setFetchError(err.message || 'Could not load admin notes.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotes();
  }, [fetchNotes]);

  async function handleSendNote(e) {
    e.preventDefault();
    if (!message.trim() || sending) return;
    onError('');
    onSuccess('');
    setSending(true);

    try {
      const expiryHours = expiry === 'never' ? null : Number(expiry);
      const { error } = await supabase.rpc('create_admin_note', {
        title: title.trim() || null,
        body: message.trim(),
        audience,
        expires_in_hours: expiryHours,
      });

      if (error) {
        if (error.message?.includes('Maximum limit')) {
          onError('Maximum limit of 10 active admin notes reached. Please retire an existing note first.');
        } else {
          onError(error.message || 'Could not send admin note.');
        }
        return;
      }

      onSuccess('Admin note sent successfully.');
      setTitle('');
      setMessage('');
      setAudience('members');
      setExpiry('never');
      await fetchNotes();
      emitAdminNotesUpdated();
    } catch (err) {
      onError(err.message || 'Could not send admin note.');
    } finally {
      setSending(false);
    }
  }

  async function handleConfirmRetire() {
    if (!retireTarget) return;
    setRetireBusy(true);
    onError('');
    onSuccess('');
    try {
      const { error } = await supabase.rpc('retire_admin_note', {
        note_id: retireTarget.id,
      });
      if (error) throw error;
      onSuccess('Admin note retired.');
      setRetireTarget(null);
      await fetchNotes();
      emitAdminNotesUpdated();
    } catch (err) {
      onError(err.message || 'Could not retire note.');
    } finally {
      setRetireBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Create Note Card */}
      <Card as="section" className="space-y-4">
        <div className="space-y-1 min-w-0">
          <h2 className="text-base sm:text-lg font-semibold text-[var(--ksl-text-primary)] flex items-center gap-2">
            <Mail className="w-5 h-5 text-[var(--ksl-accent-text)] shrink-0" aria-hidden="true" />
            <span>Send admin note</span>
          </h2>
          <p className="text-sm text-[var(--ksl-text-secondary)] break-words">
            Send an announcement to members or visitors. Shows as a central popup and stays in the header notes tray.
          </p>
        </div>

        <form onSubmit={handleSendNote} className="space-y-4">
          {/* Title */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="admin-note-title"
                className="block text-sm font-semibold text-[var(--ksl-text-primary)]"
              >
                Title <span className="text-xs font-normal text-[var(--ksl-text-secondary)]">(optional)</span>
              </label>
              <span className="text-xs text-[var(--ksl-text-secondary)]">{title.length}/60</span>
            </div>
            <input
              id="admin-note-title"
              type="text"
              maxLength={60}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Gathering this Sunday at 5 PM"
              className={CONTROL_INPUT_CLASSES}
            />
          </div>

          {/* Message */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="admin-note-message"
                className="block text-sm font-semibold text-[var(--ksl-text-primary)]"
              >
                Message
              </label>
              <span className="text-xs text-[var(--ksl-text-secondary)]">{message.length}/600</span>
            </div>
            <textarea
              id="admin-note-message"
              rows={4}
              maxLength={600}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Type your announcement or note..."
              className={`${CONTROL_INPUT_CLASSES} min-h-[100px] py-3`}
            />
          </div>

          {/* Audience & Expiry selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="admin-note-audience"
                className="block text-sm font-semibold text-[var(--ksl-text-primary)]"
              >
                Audience
              </label>
              <select
                id="admin-note-audience"
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className={CONTROL_INPUT_CLASSES}
              >
                <option value="members">Members only</option>
                <option value="everyone">Everyone who logs in</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="admin-note-expiry"
                className="block text-sm font-semibold text-[var(--ksl-text-primary)]"
              >
                Expiry
              </label>
              <select
                id="admin-note-expiry"
                value={expiry}
                onChange={(e) => setExpiry(e.target.value)}
                className={CONTROL_INPUT_CLASSES}
              >
                <option value="never">Never (stays until retired)</option>
                <option value="24">24 hours</option>
                <option value="168">7 days</option>
              </select>
            </div>
          </div>

          {/* Buttons: Preview & Send */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              disabled={!message.trim()}
              className={getButtonClasses({
                variant: 'secondary',
                size: 'md',
                className: 'min-w-[100px]',
              })}
            >
              Preview
            </button>

            <button
              type="submit"
              disabled={sending || !message.trim()}
              className={getButtonClasses({
                variant: 'primary',
                size: 'md',
                className: 'min-w-[120px]',
              })}
            >
              {sending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                  <span>Sending...</span>
                </>
              ) : (
                'Send note'
              )}
            </button>
          </div>
        </form>
      </Card>

      {/* Preview Modal */}
      {previewOpen ? (
        <AdminNotePopup
          previewNote={{
            id: 'preview',
            title: title.trim() || null,
            body: message,
            created_at: new Date().toISOString(),
          }}
          onPreviewClose={() => setPreviewOpen(false)}
        />
      ) : null}

      {/* Notes List Section */}
      <Card as="section" className="space-y-4">
        <div className="flex items-center justify-between gap-3 min-w-0">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-[var(--ksl-text-primary)]">
              Notes history
            </h2>
            <p className="text-xs sm:text-sm text-[var(--ksl-text-secondary)]">
              Latest 50 admin notes with seen and read statistics.
            </p>
          </div>
          <button
            type="button"
            onClick={fetchNotes}
            disabled={loading}
            aria-label="Refresh notes"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--ksl-text-secondary)] hover:bg-[var(--ksl-surface-muted)] cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {fetchError ? (
          <div
            role="alert"
            className="rounded-2xl bg-[var(--ksl-danger-soft)] border border-[var(--ksl-danger-border)] p-4 text-sm font-semibold text-[var(--ksl-danger-text)] break-words"
          >
            {fetchError}
          </div>
        ) : loading && notes.length === 0 ? (
          <CardListSkeleton count={3} />
        ) : notes.length === 0 ? (
          <EmptyState
            title="No admin notes yet"
            description="Notes you send will appear here with delivery statistics and retirement controls."
          />
        ) : (
          <div className="space-y-3">
            {notes.map((note) => {
              const displayTitle =
                note.title ||
                (note.body.length > 50 ? `${note.body.slice(0, 50)}...` : note.body);

              return (
                <article
                  key={note.id}
                  className="rounded-2xl p-4 sm:p-5 bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] space-y-3"
                >
                  <div className="flex items-start justify-between gap-3 min-w-0">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold text-sm sm:text-base text-[var(--ksl-text-primary)] break-words font-display">
                          {displayTitle}
                        </h3>
                        <Badge
                          variant={
                            note.status === 'active'
                              ? 'info'
                              : note.status === 'expired'
                              ? 'warn'
                              : 'neutral'
                          }
                        >
                          {note.status === 'active'
                            ? 'Active'
                            : note.status === 'expired'
                            ? 'Expired'
                            : 'Retired'}
                        </Badge>
                        <Badge variant={note.audience === 'everyone' ? 'teal' : 'saffron'}>
                          {note.audience === 'everyone' ? 'Everyone' : 'Members only'}
                        </Badge>
                      </div>
                      <p className="text-xs text-[var(--ksl-text-secondary)]">
                        Sent: {formatDateIST(note.created_at)}
                        {note.expires_at ? ` · Expires: ${formatDateIST(note.expires_at)}` : ''}
                        {note.retired_at ? ` · Retired: ${formatDateIST(note.retired_at)}` : ''}
                      </p>
                    </div>

                    {note.status === 'active' ? (
                      <button
                        type="button"
                        onClick={() => setRetireTarget(note)}
                        className={getButtonClasses({
                          variant: 'danger',
                          size: 'sm',
                          className: 'shrink-0',
                        })}
                      >
                        Retire
                      </button>
                    ) : null}
                  </div>

                  <div className="text-xs sm:text-sm text-[var(--ksl-text-primary)] whitespace-pre-wrap break-words leading-relaxed border-t border-[var(--ksl-border)]/60 pt-2.5">
                    {note.body}
                  </div>

                  <div className="flex items-center justify-between text-xs text-[var(--ksl-text-secondary)] pt-1">
                    <span>
                      Seen by {note.seen_count ?? 0}, read by {note.read_count ?? 0}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </Card>

      {/* Retire ConfirmDialog */}
      <ConfirmDialog
        open={Boolean(retireTarget)}
        title="Retire this note?"
        message="This will immediately retire the note. Members will no longer see it pop up or find it in their notes list."
        confirmLabel="Retire note"
        cancelLabel="Cancel"
        destructive={true}
        busy={retireBusy}
        onConfirm={handleConfirmRetire}
        onCancel={() => setRetireTarget(null)}
      />
    </div>
  );
}
