import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useMatch } from 'react-router-dom';
import {
  CalendarPlus,
  Camera,
  ChevronRight,
  HandCoins,
  Home,
  IndianRupee,
  Lock,
  Mail,
  Menu,
  MessageCircle,
  Receipt,
  ShieldCheck,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import Avatar from '../components/Avatar';
import BrandMark from '../components/BrandMark';
import DesktopBengaluruDoodles from '../components/DesktopBengaluruDoodles';
import OrganisePopupsHost from '../components/OrganisePopupsHost';
import ThemeToggleButton from '../components/ThemeToggleButton';
import AdminNotePopup from '../components/AdminNotePopup';
import AdminNotesSheet from '../components/AdminNotesSheet';
import AdminNotesHeaderButton from '../components/AdminNotesHeaderButton';
import { AdminNotesProvider, useAdminNotesContext } from '../context/AdminNotesContext';
import { useAuth } from '../hooks/useAuth';
import { useChatUnread } from '../hooks/useChatUnread';
import { useRestrictedNotice } from '../hooks/useRestrictedNotice';
import { useSaalaWaitingCount } from '../hooks/useSaalaWaitingCount';
import { useSettleWaitingCount } from '../hooks/useSettleWaitingCount';
import { useScrollLock } from '../hooks/useScrollLock';
import { formatRoleLabel, hasRequiredRole } from '../lib/authHelpers';

export default function AppShell() {
  return (
    <AdminNotesProvider>
      <AppShellInner />
    </AdminNotesProvider>
  );
}

function AppShellInner() {
  const { session, profile, role } = useAuth();
  const { unreadCount: adminNotesUnread, setSheetOpen, sheetOpen } = useAdminNotesContext();
  const { lastBurstId, vibratedTargetKey, triggerRestricted } = useRestrictedNotice();
  const { unreadTotal } = useChatUnread();
  const { waitingCount } = useSettleWaitingCount();
  const { saalaWaitingCount } = useSaalaWaitingCount();
  const totalMenuWaiting = waitingCount + saalaWaitingCount;
  const location = useLocation();
  const isChatThreadRoute = Boolean(useMatch('/chat/:id'));
  const isLandingRoute = location.pathname === '/';
  const [moreOpen, setMoreOpen] = useState(false);
  useScrollLock(moreOpen);

  const isMemberOrAdmin = hasRequiredRole(role, 'member');
  const isVisitor = Boolean(session) && !isMemberOrAdmin;
  const isAdmin = role === 'admin';

  // Close mobile "More" drawer automatically on route navigation
  useEffect(() => {
    setMoreOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!moreOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moreOpen]);

  const sidebarNavItems = session
    ? [
        { id: 'sidebar-home', to: '/', label: 'Home', icon: Home, end: true },
        { id: 'sidebar-posts', to: '/posts', label: 'Posts', icon: Camera },
        { id: 'sidebar-chat', to: '/chat', label: 'Chat', icon: MessageCircle, locked: isVisitor },
        { id: 'sidebar-expenses', to: '/expenses', label: 'Expenses', icon: IndianRupee, locked: isVisitor },
        { id: 'sidebar-members', to: '/members', label: 'Members', icon: Users, locked: isVisitor },
        { id: 'sidebar-organise', to: '/organise', label: 'Organise an event', icon: CalendarPlus, locked: isVisitor },
        { id: 'sidebar-daily', to: '/daily', label: 'Daily expense', icon: Receipt, locked: isVisitor },
        { id: 'sidebar-settle', to: '/settle', label: 'Settle up', icon: Wallet, locked: isVisitor },
        { id: 'sidebar-saala', to: '/saala', label: 'Saala', icon: HandCoins, locked: isVisitor },
        ...(isAdmin
          ? [{ id: 'sidebar-admin', to: '/admin', label: 'Admin', icon: ShieldCheck }]
          : []),
        { id: 'sidebar-profile', to: '/profile', label: 'Profile', icon: User },
      ]
    : [];

  // Primary phone bottom bar: 5 items (Home, Posts, Chat, Notes, Profile). Chat is exact centre (3rd of 5).
  const mobilePrimaryItems = session
    ? [
        { id: 'mob-tab-home', to: '/', label: 'Home', icon: Home, end: true },
        { id: 'mob-tab-posts', to: '/posts', label: 'Posts', icon: Camera },
        { id: 'mob-tab-chat', to: '/chat', label: 'Chat', icon: MessageCircle, locked: isVisitor },
        {
          id: 'mob-tab-notes',
          label: 'Notes',
          icon: Mail,
          isAction: true,
          isActive: sheetOpen,
          onClick: () => setSheetOpen(true),
          badgeCount: adminNotesUnread,
        },
        { id: 'mob-tab-profile', to: '/profile', label: 'Profile', icon: User },
      ]
    : [];

  const isMoreRouteActive = session
    ? isMemberOrAdmin
      ? ['/organise', '/daily', '/settle', '/saala', '/members', '/profile', '/admin'].some(
          (p) => location.pathname.startsWith(p)
        )
      : ['/profile'].some((p) => location.pathname.startsWith(p))
    : false;

  const drawerLinks = session
    ? [
        {
          id: 'drawer-organise',
          to: '/organise',
          label: 'Organise an event',
          subtitle: 'Plan upcoming group outings & events',
          icon: CalendarPlus,
          locked: isVisitor,
        },
        {
          id: 'drawer-daily',
          to: '/daily',
          label: 'Daily expense',
          subtitle: 'Quick everyday tea, meals & bills',
          icon: Receipt,
          locked: isVisitor,
        },
        {
          id: 'drawer-settle',
          to: '/settle',
          label: 'Settle up',
          subtitle: 'Confirm receipts, daily totals & history',
          icon: Wallet,
          locked: isVisitor,
        },
        {
          id: 'drawer-saala',
          to: '/saala',
          label: 'Saala',
          subtitle: 'Friendly peer loans & repayments',
          icon: HandCoins,
          locked: isVisitor,
        },
        {
          id: 'drawer-members',
          to: '/members',
          label: 'Members Directory',
          subtitle: 'Profiles, WhatsApp & UPI details',
          icon: Users,
          locked: isVisitor,
        },
        {
          id: 'drawer-profile',
          to: '/profile',
          label: 'My Profile',
          subtitle: 'Name, bio, photo & account settings',
          icon: User,
        },
        ...(isAdmin
          ? [
              {
                id: 'drawer-admin',
                to: '/admin',
                label: 'Admin Panel',
                subtitle: 'Approve members & view visitor log',
                icon: ShieldCheck,
              },
            ]
          : []),
      ]
    : [];

  return (
    <div className="min-h-dvh flex flex-col md:flex-row bg-[var(--ksl-bg)] text-[var(--ksl-text-primary)]">
      {/* Desktop Left Sidebar (hidden on landing page `/` so landing stays clean & spacious) */}
      {!isLandingRoute ? (
        <aside
          className="hidden md:flex md:flex-col md:w-[15.5rem] lg:w-[17rem] shrink-0 border-r border-[var(--ksl-border)] bg-[var(--ksl-surface)] sticky top-0 z-20 h-dvh"
          aria-label="Primary navigation"
        >
        <div className="px-4 py-4 border-b border-[var(--ksl-border)]">
          <NavLink
            to="/"
            className="flex items-center gap-2.5 min-w-0 min-h-[44px] rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ksl-accent)]"
          >
            <BrandMark sizeClass="w-9 h-9" />
            <div className="min-w-0">
              <p className="font-bold text-sm leading-tight text-[var(--ksl-text-primary)] truncate">
                KSL Kutumba Samithi
              </p>
              <p className="text-[11px] text-[var(--ksl-text-muted)] truncate">
                Kumaraswamy Layout
              </p>
            </div>
          </NavLink>
        </div>

        <nav className="flex-1 p-3 flex flex-col gap-1.5 overflow-y-auto">
          {sidebarNavItems.map(({ id, to, label, icon: Icon, end, locked }) =>
            locked ? (
              <button
                key={id}
                type="button"
                onClick={() => triggerRestricted(label, `sidebar-${id}`)}
                aria-label={`${label} (restricted to members only)`}
                className="relative min-h-[44px] px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-3 font-semibold text-sm text-[var(--ksl-text-secondary)] bg-[var(--ksl-surface-muted)]/55 border border-[var(--ksl-border)] overflow-hidden cursor-pointer hover:border-[var(--ksl-border-strong)] transition-colors"
              >
                <span
                  aria-hidden="true"
                  className="flex items-center gap-3 min-w-0 blur-[2px] opacity-55 select-none"
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className="truncate">{label}</span>
                </span>
                <span
                  className={`relative z-10 w-7 h-7 rounded-full bg-[var(--ksl-surface)]/95 border border-[var(--ksl-border-strong)] text-[var(--ksl-warn-text)] inline-flex items-center justify-center shrink-0 shadow-ksl-sm ${
                    vibratedTargetKey === `sidebar-${id}` ? 'ksl-lock-vibrate' : ''
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </button>
            ) : (
              <NavLink
                key={id}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `min-h-[44px] px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-3 font-semibold text-sm transition-colors ${
                    isActive
                      ? 'bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)] shadow-ksl-sm'
                      : 'text-[var(--ksl-text-secondary)] hover:bg-[var(--ksl-surface-muted)] hover:text-[var(--ksl-text-primary)]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{label}</span>
                    </span>
                    {to === '/chat' && unreadTotal > 0 ? (
                      <span
                        aria-label={`${unreadTotal} unread chat messages`}
                        className={`ksl-num min-w-[22px] h-[22px] px-1.5 rounded-full text-[11px] font-semibold inline-flex items-center justify-center shrink-0 ${
                          isActive
                            ? 'bg-[var(--ksl-surface)] text-[var(--ksl-accent-text)]'
                            : 'bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)]'
                        }`}
                      >
                        {unreadTotal > 99 ? '99+' : unreadTotal}
                      </span>
                    ) : null}
                    {to === '/settle' && waitingCount > 0 ? (
                      <span
                        aria-label={`${waitingCount} payments waiting for confirmation`}
                        className={`ksl-num min-w-[22px] h-[22px] px-1.5 rounded-full text-[11px] font-semibold inline-flex items-center justify-center shrink-0 ${
                          isActive
                            ? 'bg-[var(--ksl-surface)] text-[var(--ksl-accent-text)]'
                            : 'bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)]'
                        }`}
                      >
                        {waitingCount > 99 ? '99+' : waitingCount}
                      </span>
                    ) : null}
                    {to === '/saala' && saalaWaitingCount > 0 ? (
                      <span
                        aria-label={`${saalaWaitingCount} Saala payments waiting for confirmation`}
                        className={`ksl-num min-w-[22px] h-[22px] px-1.5 rounded-full text-[11px] font-semibold inline-flex items-center justify-center shrink-0 ${
                          isActive
                            ? 'bg-[var(--ksl-surface)] text-[var(--ksl-accent-text)]'
                            : 'bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)]'
                        }`}
                      >
                        {saalaWaitingCount > 99 ? '99+' : saalaWaitingCount}
                      </span>
                    ) : null}
                  </>
                )}
              </NavLink>
            )
          )}
        </nav>

        <div className="p-3 border-t border-[var(--ksl-border)] flex flex-col gap-2">
          {session ? (
            <div className="px-3 py-2.5 rounded-2xl bg-[var(--ksl-surface-muted)] border border-[var(--ksl-border)] flex items-center gap-3 min-w-0">
              <Avatar
                src={profile?.avatar_url}
                name={profile?.display_name || session.user?.email}
                sizeClass="w-8 h-8 text-xs"
                roundedClass="rounded-full"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-[var(--ksl-text-primary)] truncate">
                  {profile?.display_name || session.user?.email}
                </p>
                <p className="text-[11px] text-[var(--ksl-text-secondary)] truncate">
                  Role: {formatRoleLabel(role)}
                </p>
              </div>
            </div>
          ) : null}

          <p className="px-3 py-1 text-xs text-[var(--ksl-text-muted)]">
            Bengaluru &bull; Private group hub
          </p>
        </div>
        </aside>
      ) : null}

      {/* Mobile Top Bar */}
      <header className="md:hidden sticky top-0 z-30 ksl-glass border-b border-[var(--ksl-border)] safe-top safe-x">
        <div className="h-14 px-3 flex items-center justify-between gap-2 min-w-0">
          <NavLink
            to="/"
            className="flex items-center gap-3 min-w-0 flex-1 h-full pr-1 rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ksl-accent)]"
          >
            <BrandMark sizeClass="w-9 h-9" />
            <div className="min-w-0">
              <span className="block text-sm font-semibold leading-tight text-[var(--ksl-text-primary)] truncate">
                KSL Kutumba Samithi
              </span>
              <span className="block text-xs text-[var(--ksl-text-muted)] leading-tight truncate">
                Kumaraswamy Layout
              </span>
            </div>
          </NavLink>

          <div className="flex items-center gap-1 shrink-0">
            {isAdmin ? (
              <NavLink
                to="/admin"
                aria-label="Admin panel"
                title="Admin panel"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0 rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ksl-accent)]"
              >
                {({ isActive }) => (
                  <span
                    className={`h-9 min-w-[36px] px-2 rounded-control border inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors duration-150 ${
                      isActive
                        ? 'border-[var(--ksl-accent)] bg-[var(--ksl-accent-soft)] text-[var(--ksl-accent-text)]'
                        : 'border-[var(--ksl-border)] bg-transparent text-[var(--ksl-text-secondary)] active:bg-[var(--ksl-surface-muted)]'
                    }`}
                  >
                    <ShieldCheck className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                    <span className="hidden min-[440px]:inline">Admin</span>
                  </span>
                )}
              </NavLink>
            ) : null}

            <ThemeToggleButton />
          </div>
        </div>
      </header>

      {/* Main Column (Desktop slim top bar + scrollable content) */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="hidden md:flex items-center justify-between gap-4 px-6 lg:px-8 py-2.5 border-b border-[var(--ksl-border)] bg-[var(--ksl-bg)]/78 backdrop-blur-lg sticky top-0 z-20">
          {isLandingRoute ? (
            <div className="flex items-center justify-between gap-6 w-full max-w-6xl mx-auto">
              <NavLink
                to="/"
                className="flex items-center gap-2.5 min-w-0 min-h-[44px] rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ksl-accent)]"
              >
                <BrandMark sizeClass="w-8 h-8" />
                <span className="font-display font-bold text-sm text-[var(--ksl-text-primary)] truncate">
                  KSL Kutumba Samithi
                </span>
              </NavLink>

              <nav className="flex items-center gap-1" aria-label="Landing quick navigation">
                {session ? (
                  <>
                    <NavLink
                      to="/posts"
                      className="min-h-[44px] px-3 rounded-full inline-flex items-center text-xs font-semibold text-[var(--ksl-text-secondary)] hover:text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)] transition-colors"
                    >
                      Posts
                    </NavLink>
                    {isMemberOrAdmin ? (
                      <>
                        <NavLink
                          to="/chat"
                          className="min-h-[44px] px-3 rounded-full inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ksl-text-secondary)] hover:text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)] transition-colors"
                        >
                          <span>Chat</span>
                          {unreadTotal > 0 ? (
                            <span className="ksl-num min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)] text-[10px] inline-flex items-center justify-center">
                              {unreadTotal > 99 ? '99+' : unreadTotal}
                            </span>
                          ) : null}
                        </NavLink>
                        <NavLink
                          to="/expenses"
                          className="min-h-[44px] px-3 rounded-full inline-flex items-center text-xs font-semibold text-[var(--ksl-text-secondary)] hover:text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)] transition-colors"
                        >
                          Expenses
                        </NavLink>
                        <NavLink
                          to="/organise"
                          className="min-h-[44px] px-3 rounded-full inline-flex items-center text-xs font-semibold text-[var(--ksl-text-secondary)] hover:text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)] transition-colors"
                        >
                          Organise
                        </NavLink>
                        <NavLink
                          to="/members"
                          className="min-h-[44px] px-3 rounded-full inline-flex items-center text-xs font-semibold text-[var(--ksl-text-secondary)] hover:text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)] transition-colors"
                        >
                          Members
                        </NavLink>
                      </>
                    ) : (
                      <>
                        {[
                          { label: 'Chat', key: 'top-chat' },
                          { label: 'Expenses', key: 'top-expenses' },
                          { label: 'Members', key: 'top-members' },
                        ].map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => triggerRestricted(item.label, item.key)}
                            className="relative min-h-[44px] px-3 rounded-full inline-flex items-center gap-1 text-xs font-semibold text-[var(--ksl-text-secondary)] cursor-pointer hover:bg-[var(--ksl-surface-muted)]"
                          >
                            <span className="blur-[2px] opacity-60">{item.label}</span>
                            <Lock
                              className={`w-3.5 h-3.5 text-[var(--ksl-warn-text)] shrink-0 ${
                                vibratedTargetKey === item.key ? 'ksl-lock-vibrate' : ''
                              }`}
                              aria-hidden="true"
                            />
                          </button>
                        ))}
                      </>
                    )}
                    {isAdmin ? (
                      <NavLink
                        to="/admin"
                        className="min-h-[44px] px-3 rounded-full inline-flex items-center text-xs font-semibold text-[var(--ksl-accent-text)] hover:bg-[var(--ksl-accent-soft)] transition-colors"
                      >
                        Admin
                      </NavLink>
                    ) : null}
                  </>
                ) : null}
                {session ? <AdminNotesHeaderButton /> : null}
                <ThemeToggleButton showLabel />
              </nav>
            </div>
          ) : (
            <>
              <NavLink
                to="/"
                className="min-h-[44px] inline-flex items-center gap-2 text-xs font-semibold text-[var(--ksl-text-primary)] hover:text-[var(--ksl-accent-text)] transition-colors truncate"
              >
                <span>KSL Kutumba Samithi</span>
                <span className="text-[var(--ksl-text-muted)] font-normal">&bull; Kumaraswamy Layout</span>
              </NavLink>
              <div className="flex items-center gap-2 shrink-0">
                {session ? <AdminNotesHeaderButton /> : null}
                <ThemeToggleButton showLabel />
              </div>
            </>
          )}
        </div>

        <main
          className={`relative flex-1 min-w-0 safe-x ${
            isLandingRoute ? 'overflow-hidden' : ''
          } ${
            isChatThreadRoute
              ? 'pb-0 md:pb-6'
              : session
                ? 'pb-[calc(60px+env(safe-area-inset-bottom))] md:pb-10 mobile-main-pad'
                : 'pb-6 md:pb-10'
          }`}
        >
          <DesktopBengaluruDoodles isLandingRoute={isLandingRoute} />
          <div
            className={`relative z-10 ksl-page-in w-full mx-auto ${
              isLandingRoute ? 'max-w-6xl' : 'max-w-5xl'
            } ${
              isChatThreadRoute
                ? 'px-0 md:px-6 lg:px-8 py-0 md:py-4'
                : 'px-4 sm:px-6 lg:px-8 py-4 sm:py-6'
            }`}
          >
            <Outlet />
          </div>
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (ONLY shown when logged in; logged-out uses header site name + landing buttons) */}
      {session && !isChatThreadRoute ? (
        <nav
          className="mobile-bottom-nav md:hidden fixed bottom-0 inset-x-0 z-40 ksl-glass border-t border-[var(--ksl-border)] safe-bottom safe-x"
          aria-label="Mobile navigation"
        >
          <div className="h-[60px] flex items-stretch">
            {mobilePrimaryItems.map((item) => {
              const {
                id,
                to,
                label,
                icon: Icon,
                end,
                locked,
                isAction,
                onClick,
                badgeCount,
                isActive: itemIsActive,
              } = item;

              if (isAction) {
                return (
                  <button
                    key={id}
                    type="button"
                    data-admin-notes-trigger="true"
                    onClick={onClick}
                    aria-label={
                      badgeCount > 0
                        ? badgeCount > 1
                          ? `Admin notes, ${badgeCount} unread`
                          : 'unread admin note'
                        : 'Admin notes'
                    }
                    className={`relative flex-1 basis-0 min-w-0 min-h-[44px] px-1 flex flex-col items-center justify-center gap-1 transition-colors duration-150 cursor-pointer ${
                      itemIsActive
                        ? 'text-[var(--ksl-accent-text)]'
                        : 'text-[var(--ksl-text-muted)] active:text-[var(--ksl-text-secondary)] hover:text-[var(--ksl-text-primary)]'
                    }`}
                  >
                    {itemIsActive ? (
                      <span
                        className="ksl-tab-indicator absolute top-0 inset-x-0 h-[3px] bg-[var(--ksl-accent)]"
                        aria-hidden="true"
                      />
                    ) : null}
                    <span className="relative inline-flex">
                      <Icon className="w-[22px] h-[22px] shrink-0" aria-hidden="true" />
                      {badgeCount > 0 ? (
                        <span
                          aria-hidden="true"
                          className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[var(--accent-red)] ring-2 ring-[var(--surface)]"
                        />
                      ) : null}
                    </span>
                    <span className="text-[11px] font-medium leading-none truncate max-w-full">
                      {label}
                    </span>
                  </button>
                );
              }

              if (locked) {
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => triggerRestricted(label, `mob-${id}`)}
                    aria-label={`${label} (restricted to members only)`}
                    className="relative flex-1 basis-0 min-w-0 min-h-[44px] px-1 flex flex-col items-center justify-center gap-1 cursor-pointer overflow-hidden"
                  >
                    <span
                      aria-hidden="true"
                      className="flex flex-col items-center gap-1 blur-[2px] opacity-45 select-none text-[var(--ksl-text-muted)]"
                    >
                      <Icon className="w-[22px] h-[22px] shrink-0" />
                      <span className="text-[11px] font-medium leading-none truncate max-w-full">
                        {label}
                      </span>
                    </span>
                    <span
                      className={`absolute inset-0 flex items-center justify-center ${
                        vibratedTargetKey === `mob-${id}` ? 'ksl-lock-vibrate' : ''
                      }`}
                    >
                      <span className="w-7 h-7 rounded-full bg-[var(--ksl-surface)]/95 border border-[var(--ksl-border-strong)] text-[var(--ksl-warn-text)] shadow-ksl-sm inline-flex items-center justify-center">
                        <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                    </span>
                  </button>
                );
              }

              return (
                <NavLink
                  key={id}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `relative flex-1 basis-0 min-w-0 min-h-[44px] px-1 flex flex-col items-center justify-center gap-1 transition-colors duration-150 ${
                      isActive
                        ? 'text-[var(--ksl-accent-text)]'
                        : 'text-[var(--ksl-text-muted)] active:text-[var(--ksl-text-secondary)]'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive ? (
                        <span
                          className="ksl-tab-indicator absolute top-0 inset-x-0 h-[3px] bg-[var(--ksl-accent)]"
                          aria-hidden="true"
                        />
                      ) : null}
                      <span className="relative inline-flex">
                        <Icon className="w-[22px] h-[22px] shrink-0" aria-hidden="true" />
                        {to === '/chat' && unreadTotal > 0 ? (
                          <span
                            aria-label={`${unreadTotal} unread chat messages`}
                            className="ksl-num absolute -top-1.5 -right-2.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)] text-[10px] font-medium inline-flex items-center justify-center leading-none"
                          >
                            {unreadTotal > 99 ? '99+' : unreadTotal}
                          </span>
                        ) : null}
                      </span>
                      <span className="text-[11px] font-medium leading-none truncate max-w-full">
                        {label}
                      </span>
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>
        </nav>
      ) : null}

      {/* Mobile "More" Drawer Sheet */}
      {moreOpen && session ? (
        <div
          className="md:hidden fixed inset-0 z-50 flex items-end justify-center bg-[var(--ksl-overlay)] touch-none"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-more-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMoreOpen(false);
          }}
          onTouchMove={(e) => {
            if (e.target === e.currentTarget) e.preventDefault();
          }}
        >
          <div className="w-full max-h-[85dvh] rounded-t-2xl bg-[var(--ksl-surface)] border-t border-[var(--ksl-border)] flex flex-col overflow-hidden safe-bottom safe-x touch-auto overscroll-contain">
            <div className="shrink-0 pt-2.5 pb-1 flex justify-center" aria-hidden="true">
              <span className="w-9 h-1 rounded-full bg-[var(--ksl-border-strong)]" />
            </div>

            <div className="px-4 py-3.5 border-b border-[var(--ksl-border)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar
                  src={profile?.avatar_url}
                  name={profile?.display_name || session.user?.email}
                  sizeClass="w-9 h-9 text-xs"
                  roundedClass="rounded-full"
                />
                <div className="min-w-0">
                  <h2
                    id="mobile-more-title"
                    className="text-sm font-semibold text-[var(--ksl-text-primary)] truncate"
                  >
                    {profile?.display_name || session.user?.email}
                  </h2>
                  <p className="text-xs text-[var(--ksl-text-secondary)] truncate">
                    Role: {formatRoleLabel(role)}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close navigation menu"
                className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--ksl-text-secondary)] hover:bg-[var(--ksl-surface-muted)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 space-y-2 overflow-y-auto">
              {drawerLinks.map(({ id, to, label, subtitle, icon: Icon, locked }) =>
                locked ? (
                  <button
                    key={id}
                    type="button"
                    onClick={() => triggerRestricted(label, `drawer-${id}`)}
                    aria-label={`${label} (restricted to members only)`}
                    className="relative w-full text-left ksl-pressable min-h-[54px] px-3.5 py-2.5 rounded-2xl border border-[var(--ksl-border)] bg-[var(--ksl-bg)] flex items-center justify-between gap-3 overflow-hidden cursor-pointer"
                  >
                    <span
                      aria-hidden="true"
                      className="flex items-center gap-3 min-w-0 blur-[2.5px] opacity-55 select-none"
                    >
                      <span className="w-10 h-10 rounded-xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] flex items-center justify-center shrink-0 text-[var(--ksl-accent-text)]">
                        <Icon className="w-5 h-5" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold truncate text-[var(--ksl-text-primary)]">
                          {label}
                        </span>
                        <span className="block text-xs text-[var(--ksl-text-secondary)] truncate">
                          {subtitle}
                        </span>
                      </span>
                    </span>
                    <span
                      className={`relative z-10 w-9 h-9 rounded-full bg-[var(--ksl-surface)]/95 border border-[var(--ksl-border-strong)] text-[var(--ksl-warn-text)] shadow-ksl-sm inline-flex items-center justify-center shrink-0 ${
                        vibratedTargetKey === `drawer-${id}` ? 'ksl-lock-vibrate' : ''
                      }`}
                    >
                      <Lock className="w-4 h-4" aria-hidden="true" />
                    </span>
                  </button>
                ) : (
                  <NavLink
                    key={id}
                    to={to}
                    onClick={() => setMoreOpen(false)}
                    className={({ isActive }) =>
                      `ksl-pressable min-h-[54px] px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-3 ${
                        isActive
                          ? 'bg-[var(--ksl-accent-soft)] border-[var(--ksl-accent)] text-[var(--ksl-accent-text)]'
                          : 'bg-[var(--ksl-bg)] border-[var(--ksl-border)] text-[var(--ksl-text-primary)] hover:bg-[var(--ksl-surface-muted)]'
                      }`
                    }
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span className="w-10 h-10 rounded-xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] flex items-center justify-center shrink-0 text-[var(--ksl-accent-text)]">
                        <Icon className="w-5 h-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-2 min-w-0">
                          <span className="text-sm font-semibold truncate">
                            {label}
                          </span>
                          {to === '/settle' && waitingCount > 0 ? (
                            <span
                              aria-label={`${waitingCount} payments waiting for confirmation`}
                              className="ksl-num min-w-[20px] h-[20px] px-1.5 rounded-full bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)] text-[10px] font-semibold inline-flex items-center justify-center shrink-0"
                            >
                              {waitingCount > 99 ? '99+' : waitingCount}
                            </span>
                          ) : null}
                          {to === '/saala' && saalaWaitingCount > 0 ? (
                            <span
                              aria-label={`${saalaWaitingCount} Saala payments waiting for confirmation`}
                              className="ksl-num min-w-[20px] h-[20px] px-1.5 rounded-full bg-[var(--ksl-accent)] text-[var(--ksl-on-accent)] text-[10px] font-semibold inline-flex items-center justify-center shrink-0"
                            >
                              {saalaWaitingCount > 99 ? '99+' : saalaWaitingCount}
                            </span>
                          ) : null}
                        </span>
                        <span className="block text-xs text-[var(--ksl-text-secondary)] truncate">
                          {subtitle}
                        </span>
                      </span>
                    </span>
                    <ChevronRight className="w-5 h-5 shrink-0 text-[var(--ksl-text-secondary)]" aria-hidden="true" />
                  </NavLink>
                )
              )}
            </div>
          </div>
        </div>
      ) : null}

      <OrganisePopupsHost />
      <AdminNotePopup />
      <AdminNotesSheet />
    </div>
  );
}
