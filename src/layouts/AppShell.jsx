import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useMatch } from 'react-router-dom';
import {
  Activity,
  CalendarPlus,
  Camera,
  ChevronRight,
  HandCoins,
  Home,
  IndianRupee,
  LogIn,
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
import OrganisePopupsHost from '../components/OrganisePopupsHost';
import { useAuth } from '../hooks/useAuth';
import { useChatUnread } from '../hooks/useChatUnread';
import { useSaalaWaitingCount } from '../hooks/useSaalaWaitingCount';
import { useSettleWaitingCount } from '../hooks/useSettleWaitingCount';
import { formatRoleLabel, hasRequiredRole } from '../lib/authHelpers';

export default function AppShell() {
  const { session, profile, role } = useAuth();
  const { unreadTotal } = useChatUnread();
  const { waitingCount } = useSettleWaitingCount();
  const { saalaWaitingCount } = useSaalaWaitingCount();
  const totalMenuWaiting = waitingCount + saalaWaitingCount;
  const location = useLocation();
  const isChatThreadRoute = Boolean(useMatch('/chat/:id'));
  const [moreOpen, setMoreOpen] = useState(false);

  const isMemberOrAdmin = hasRequiredRole(role, 'member');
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
        { to: '/', label: 'Home', icon: Home, end: true },
        { to: '/posts', label: 'Posts', icon: Camera },
        ...(isMemberOrAdmin
          ? [
              { to: '/chat', label: 'Chat', icon: MessageCircle },
              { to: '/expenses', label: 'Expenses', icon: IndianRupee },
            ]
          : []),
        { to: '/members', label: 'Members', icon: Users },
        ...(isMemberOrAdmin
          ? [
              { to: '/organise', label: 'Organise an event', icon: CalendarPlus },
              { to: '/daily', label: 'Daily expense', icon: Receipt },
              { to: '/settle', label: 'Settle up', icon: Wallet },
              { to: '/saala', label: 'Saala', icon: HandCoins },
            ]
          : []),
        ...(isAdmin
          ? [{ to: '/admin', label: 'Admin', icon: ShieldCheck }]
          : []),
        { to: '/profile', label: 'Profile', icon: User },
      ]
    : [
        { to: '/', label: 'Home', icon: Home, end: true },
        { to: '/posts', label: 'Posts', icon: Camera },
        { to: '/login', label: 'Log in', icon: LogIn },
      ];

  // Primary phone bottom bar: max 4 direct tabs + "Menu" drawer keeps every target >= 44px with 8px gap from 320px up
  const mobilePrimaryItems = session
    ? isMemberOrAdmin
      ? [
          { to: '/', label: 'Home', icon: Home, end: true },
          { to: '/posts', label: 'Posts', icon: Camera },
          { to: '/chat', label: 'Chat', icon: MessageCircle },
          { to: '/expenses', label: 'Expenses', icon: IndianRupee },
        ]
      : [
          { to: '/', label: 'Home', icon: Home, end: true },
          { to: '/posts', label: 'Posts', icon: Camera },
          { to: '/members', label: 'Members', icon: Users },
        ]
    : sidebarNavItems;

  const isMoreRouteActive = session
    ? isMemberOrAdmin
      ? ['/organise', '/daily', '/settle', '/saala', '/members', '/profile', '/admin', '/health'].some(
          (p) => location.pathname.startsWith(p)
        )
      : ['/profile', '/health'].some((p) => location.pathname.startsWith(p))
    : false;

  const drawerLinks = session
    ? [
        ...(isMemberOrAdmin
          ? [
              {
                to: '/organise',
                label: 'Organise an event',
                subtitle: 'Plan upcoming group outings & events',
                icon: CalendarPlus,
              },
              {
                to: '/daily',
                label: 'Daily expense',
                subtitle: 'Quick everyday tea, meals & bills',
                icon: Receipt,
              },
              {
                to: '/settle',
                label: 'Settle up',
                subtitle: 'Confirm receipts, daily totals & history',
                icon: Wallet,
              },
              {
                to: '/saala',
                label: 'Saala',
                subtitle: 'Friendly peer loans & repayments',
                icon: HandCoins,
              },
            ]
          : []),
        {
          to: '/members',
          label: 'Members Directory',
          subtitle: isMemberOrAdmin
            ? 'Profiles, WhatsApp & UPI details'
            : 'Member names, photos & bios (view-only)',
          icon: Users,
        },
        {
          to: '/profile',
          label: 'My Profile',
          subtitle: 'Name, bio, photo & account settings',
          icon: User,
        },
        ...(isAdmin
          ? [
              {
                to: '/admin',
                label: 'Admin Panel',
                subtitle: 'Approve members & view visitor log',
                icon: ShieldCheck,
              },
            ]
          : []),
        {
          to: '/health',
          label: 'System Health',
          subtitle: 'Supabase connection diagnostics',
          icon: Activity,
        },
      ]
    : [];

  return (
    <div className="min-h-dvh flex flex-col md:flex-row bg-[var(--ksl-bg)] text-[var(--ksl-text)]">
      {/* Desktop Left Sidebar */}
      <aside
        className="hidden md:flex md:flex-col md:w-[15.5rem] lg:w-[17rem] shrink-0 border-r border-[var(--ksl-border)] bg-[var(--ksl-surface)] sticky top-0 h-dvh"
        aria-label="Primary navigation"
      >
        <div className="p-5 border-b border-[var(--ksl-border)]">
          <NavLink
            to="/"
            className="flex items-center gap-3 min-w-0 min-h-[44px] rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ksl-saffron)]"
          >
            <BrandMark sizeClass="w-10 h-10" />
            <div className="min-w-0">
              <p className="font-extrabold text-base leading-tight text-[var(--ksl-text)] truncate">
                KSL Kutumba Samithi
              </p>
              <p className="text-xs text-[var(--ksl-text-muted)] truncate">
                Kumaraswamy Layout
              </p>
            </div>
          </NavLink>
        </div>

        <nav className="flex-1 p-3 flex flex-col gap-1.5 overflow-y-auto">
          {sidebarNavItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `min-h-[44px] px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-3 font-semibold text-sm transition-colors ${
                  isActive
                    ? 'bg-[var(--ksl-saffron)] text-white shadow-ksl-sm'
                    : 'text-[var(--ksl-text-muted)] hover:bg-[var(--ksl-surface-subtle)] hover:text-[var(--ksl-text)]'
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
                      className={`ksl-num min-w-[22px] h-[22px] px-1.5 rounded-full text-[11px] font-extrabold inline-flex items-center justify-center shrink-0 ${
                        isActive
                          ? 'bg-white text-[#A83A0B]'
                          : 'bg-[var(--ksl-saffron)] text-white'
                      }`}
                    >
                      {unreadTotal > 99 ? '99+' : unreadTotal}
                    </span>
                  ) : null}
                  {to === '/settle' && waitingCount > 0 ? (
                    <span
                      aria-label={`${waitingCount} payments waiting for confirmation`}
                      className={`ksl-num min-w-[22px] h-[22px] px-1.5 rounded-full text-[11px] font-extrabold inline-flex items-center justify-center shrink-0 ${
                        isActive
                          ? 'bg-white text-[#A83A0B]'
                          : 'bg-[var(--ksl-teal)] text-white'
                      }`}
                    >
                      {waitingCount > 99 ? '99+' : waitingCount}
                    </span>
                  ) : null}
                  {to === '/saala' && saalaWaitingCount > 0 ? (
                    <span
                      aria-label={`${saalaWaitingCount} Saala payments waiting for confirmation`}
                      className={`ksl-num min-w-[22px] h-[22px] px-1.5 rounded-full text-[11px] font-extrabold inline-flex items-center justify-center shrink-0 ${
                        isActive
                          ? 'bg-white text-[#A83A0B]'
                          : 'bg-[var(--ksl-teal)] text-white'
                      }`}
                    >
                      {saalaWaitingCount > 99 ? '99+' : saalaWaitingCount}
                    </span>
                  ) : null}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-[var(--ksl-border)] flex flex-col gap-2">
          {session ? (
            <div className="px-3 py-2.5 rounded-2xl bg-[var(--ksl-surface-subtle)] border border-[var(--ksl-border)] flex items-center gap-2.5 min-w-0">
              <Avatar
                src={profile?.avatar_url}
                name={profile?.display_name || session.user?.email}
                sizeClass="w-8 h-8 text-xs"
                roundedClass="rounded-xl"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-[var(--ksl-text)] truncate">
                  {profile?.display_name || session.user?.email}
                </p>
                <p className="text-[11px] text-[var(--ksl-text-muted)] truncate">
                  Role: {formatRoleLabel(role)}
                </p>
              </div>
            </div>
          ) : null}

          <NavLink
            to="/health"
            className={({ isActive }) =>
              `min-h-[44px] px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-[var(--ksl-teal)] text-white shadow-ksl-sm'
                  : 'text-[var(--ksl-text-muted)] hover:bg-[var(--ksl-surface-subtle)] hover:text-[var(--ksl-text)]'
              }`
            }
          >
            <Activity className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">System Health</span>
          </NavLink>
          <p className="px-3.5 pb-1 text-xs text-[var(--ksl-text-subtle)]">
            Bengaluru &bull; Private group hub
          </p>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="md:hidden sticky top-0 z-30 bg-[var(--ksl-bg)]/95 backdrop-blur-md border-b border-[var(--ksl-border)] safe-top safe-x">
        <div className="px-3 py-2 flex items-center justify-between gap-2 min-w-0">
          <NavLink
            to="/"
            className="flex items-center gap-2.5 min-w-0 min-h-[44px] py-1 pr-2 rounded-xl"
          >
            <BrandMark sizeClass="w-9 h-9" />
            <div className="min-w-0">
              <span className="block font-extrabold text-[clamp(0.95rem,3.8vw,1.1rem)] leading-tight text-[var(--ksl-text)] truncate">
                KSL Kutumba Samithi
              </span>
              <span className="block text-[0.7rem] text-[var(--ksl-text-muted)] leading-tight truncate">
                Kumaraswamy Layout
              </span>
            </div>
          </NavLink>

          <div className="flex items-center gap-2 shrink-0">
            {isAdmin ? (
              <NavLink
                to="/admin"
                aria-label="Admin panel"
                className={({ isActive }) =>
                  `min-h-[44px] min-w-[44px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-bold shrink-0 transition-colors ${
                    isActive
                      ? 'bg-[var(--ksl-saffron)] text-white shadow-ksl-sm'
                      : 'bg-[var(--ksl-saffron-soft)] text-[var(--ksl-saffron-text)] hover:opacity-90'
                  }`
                }
              >
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="hidden min-[380px]:inline">Admin</span>
              </NavLink>
            ) : null}

            <NavLink
              to="/health"
              aria-label="System Health"
              className={({ isActive }) =>
                `min-h-[44px] min-w-[44px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-bold shrink-0 transition-colors ${
                  isActive
                    ? 'bg-[var(--ksl-teal)] text-white shadow-ksl-sm'
                    : 'bg-[var(--ksl-surface-subtle)] text-[var(--ksl-text-muted)] hover:bg-[var(--ksl-surface-hover)]'
                }`
              }
            >
              <Activity className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden min-[380px]:inline">Health</span>
            </NavLink>
          </div>
        </div>
      </header>

      {/* Main Page Content */}
      <main
        className={`flex-1 min-w-0 safe-x ${
          isChatThreadRoute ? 'pb-0 md:pb-6' : 'pb-24 md:pb-10 mobile-main-pad'
        }`}
      >
        <div
          className={`w-full max-w-5xl mx-auto ${
            isChatThreadRoute
              ? 'px-0 md:px-6 lg:px-8 py-0 md:py-6'
              : 'px-4 sm:px-6 lg:px-8 py-4 sm:py-8'
          }`}
        >
          <Outlet />
        </div>
      </main>

      {/* Mobile Bottom Tab Bar */}
      {!isChatThreadRoute ? (
        <nav
          className="mobile-bottom-nav md:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--ksl-surface)]/95 backdrop-blur-md border-t border-[var(--ksl-border)] safe-bottom safe-x shadow-ksl-md"
          aria-label="Mobile navigation"
        >
          <div className="px-1.5 py-1.5 flex items-center justify-between gap-2">
            {mobilePrimaryItems.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `relative flex-1 min-w-[44px] min-h-[46px] px-1 py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
                    isActive
                      ? 'bg-[var(--ksl-saffron-soft)] text-[var(--ksl-saffron-text)] font-extrabold'
                      : 'text-[var(--ksl-text-muted)] font-semibold hover:bg-[var(--ksl-surface-subtle)]'
                  }`
                }
              >
                <span className="relative inline-flex">
                  <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                  {to === '/chat' && unreadTotal > 0 ? (
                    <span
                      aria-label={`${unreadTotal} unread chat messages`}
                      className="ksl-num absolute -top-1.5 -right-2.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[var(--ksl-saffron)] text-white text-[10px] font-extrabold inline-flex items-center justify-center leading-none"
                    >
                      {unreadTotal > 99 ? '99+' : unreadTotal}
                    </span>
                  ) : null}
                </span>
                <span className="text-[11px] leading-tight truncate max-w-full">
                  {label}
                </span>
              </NavLink>
            ))}

            {session ? (
              <button
                type="button"
                onClick={() => setMoreOpen(true)}
                aria-expanded={moreOpen}
                aria-haspopup="dialog"
                aria-label="Open navigation menu"
                className={`relative flex-1 min-w-[44px] min-h-[46px] px-1 py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  moreOpen || isMoreRouteActive
                    ? 'bg-[var(--ksl-saffron-soft)] text-[var(--ksl-saffron-text)] font-extrabold'
                    : 'text-[var(--ksl-text-muted)] font-semibold hover:bg-[var(--ksl-surface-subtle)]'
                }`}
              >
                <span className="relative inline-flex">
                  <Menu className="w-5 h-5 shrink-0" aria-hidden="true" />
                  {totalMenuWaiting > 0 ? (
                    <span
                      aria-label={`${totalMenuWaiting} payments waiting for confirmation`}
                      className="ksl-num absolute -top-1.5 -right-2.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[var(--ksl-teal)] text-white text-[10px] font-extrabold inline-flex items-center justify-center leading-none"
                    >
                      {totalMenuWaiting > 99 ? '99+' : totalMenuWaiting}
                    </span>
                  ) : null}
                </span>
                <span className="text-[11px] leading-tight truncate max-w-full">
                  Menu
                </span>
              </button>
            ) : null}
          </div>
        </nav>
      ) : null}

      {/* Mobile "More" Drawer Sheet */}
      {moreOpen && session ? (
        <div
          className="md:hidden fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-more-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMoreOpen(false);
          }}
        >
          <div className="w-full max-h-[85dvh] rounded-t-3xl bg-[var(--ksl-surface)] border-t border-[var(--ksl-border)] shadow-ksl-sheet flex flex-col overflow-hidden safe-bottom safe-x">
            <div className="px-4 py-3.5 border-b border-[var(--ksl-border)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar
                  src={profile?.avatar_url}
                  name={profile?.display_name || session.user?.email}
                  sizeClass="w-9 h-9 text-xs"
                  roundedClass="rounded-xl"
                />
                <div className="min-w-0">
                  <h2
                    id="mobile-more-title"
                    className="text-sm font-extrabold text-[var(--ksl-text)] truncate"
                  >
                    {profile?.display_name || session.user?.email}
                  </h2>
                  <p className="text-xs text-[var(--ksl-text-muted)] truncate">
                    Role: {formatRoleLabel(role)}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close navigation menu"
                className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--ksl-text-muted)] hover:bg-[var(--ksl-surface-subtle)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 space-y-2 overflow-y-auto">
              {drawerLinks.map(({ to, label, subtitle, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMoreOpen(false)}
                  className={({ isActive }) =>
                    `min-h-[54px] px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-3 transition-colors ${
                      isActive
                        ? 'bg-[var(--ksl-saffron-soft)] border-[var(--ksl-saffron)] text-[var(--ksl-saffron-text)]'
                        : 'bg-[var(--ksl-bg)] border-[var(--ksl-border)] text-[var(--ksl-text)] hover:bg-[var(--ksl-surface-subtle)]'
                    }`
                  }
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-[var(--ksl-surface)] border border-[var(--ksl-border)] flex items-center justify-center shrink-0 text-[var(--ksl-saffron-text)]">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="text-sm font-extrabold truncate">
                          {label}
                        </span>
                        {to === '/settle' && waitingCount > 0 ? (
                          <span
                            aria-label={`${waitingCount} payments waiting for confirmation`}
                            className="ksl-num min-w-[20px] h-[20px] px-1.5 rounded-full bg-[var(--ksl-teal)] text-white text-[10px] font-extrabold inline-flex items-center justify-center shrink-0"
                          >
                            {waitingCount > 99 ? '99+' : waitingCount}
                          </span>
                        ) : null}
                        {to === '/saala' && saalaWaitingCount > 0 ? (
                          <span
                            aria-label={`${saalaWaitingCount} Saala payments waiting for confirmation`}
                            className="ksl-num min-w-[20px] h-[20px] px-1.5 rounded-full bg-[var(--ksl-teal)] text-white text-[10px] font-extrabold inline-flex items-center justify-center shrink-0"
                          >
                            {saalaWaitingCount > 99 ? '99+' : saalaWaitingCount}
                          </span>
                        ) : null}
                      </span>
                      <span className="block text-xs text-[var(--ksl-text-muted)] truncate">
                        {subtitle}
                      </span>
                    </span>
                  </span>
                  <ChevronRight className="w-4 h-4 shrink-0 text-[var(--ksl-text-muted)]" aria-hidden="true" />
                </NavLink>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      <OrganisePopupsHost />
    </div>
  );
}
