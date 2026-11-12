import { NavLink, Outlet, useMatch } from 'react-router-dom';
import {
  Activity,
  Camera,
  Home,
  IndianRupee,
  LogIn,
  MessageCircle,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import BrandMark from '../components/BrandMark';
import { useAuth } from '../hooks/useAuth';
import { useChatUnread } from '../hooks/useChatUnread';
import { formatRoleLabel, hasRequiredRole } from '../lib/authHelpers';

export default function AppShell() {
  const { session, profile, role } = useAuth();
  const { unreadTotal } = useChatUnread();
  const isChatThreadRoute = Boolean(useMatch('/chat/:id'));

  const isMemberOrAdmin = hasRequiredRole(role, 'member');
  const isAdmin = role === 'admin';

  const sidebarNavItems = session
    ? [
        { to: '/', label: 'Home', icon: Home, end: true },
        { to: '/posts', label: 'Posts', icon: Camera },
        ...(isMemberOrAdmin
          ? [
              { to: '/chat', label: 'Chat', icon: MessageCircle },
              { to: '/expenses', label: 'Expenses', icon: IndianRupee },
              { to: '/members', label: 'Members', icon: Users },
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

  // Mobile bottom bar keeps max 6 tabs so all targets stay >= 44px with 8px gap at 320px.
  // For admins, the Admin shortcut sits in the mobile top bar.
  const mobileBottomItems = session
    ? [
        { to: '/', label: 'Home', icon: Home, end: true },
        { to: '/posts', label: 'Posts', icon: Camera },
        ...(isMemberOrAdmin
          ? [
              { to: '/chat', label: 'Chat', icon: MessageCircle },
              { to: '/expenses', label: 'Expenses', icon: IndianRupee },
              { to: '/members', label: 'Members', icon: Users },
            ]
          : []),
        { to: '/profile', label: 'Profile', icon: User },
      ]
    : sidebarNavItems;

  return (
    <div className="min-h-dvh flex flex-col md:flex-row bg-[#FFFBF5] text-[#231B15]">
      {/* Desktop Left Sidebar */}
      <aside
        className="hidden md:flex md:flex-col md:w-[15.5rem] lg:w-[17rem] shrink-0 border-r border-[#EADFD2] bg-[#FFF7EC] sticky top-0 h-dvh"
        aria-label="Primary navigation"
      >
        <div className="p-5 border-b border-[#EADFD2]">
          <NavLink
            to="/"
            className="flex items-center gap-3 min-w-0 min-h-[44px] rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E86A33]"
          >
            <BrandMark sizeClass="w-10 h-10" />
            <div className="min-w-0">
              <p className="font-extrabold text-base leading-tight text-[#231B15] truncate">
                KSL Kutumba Samithi
              </p>
              <p className="text-xs text-[#7A5438] truncate">
                Kumaraswamy Layout
              </p>
            </div>
          </NavLink>
        </div>

        <nav className="flex-1 p-3 flex flex-col gap-2 overflow-y-auto">
          {sidebarNavItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `min-h-[44px] px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-3 font-semibold text-sm transition-colors ${
                  isActive
                    ? 'bg-[#E86A33] text-white shadow-xs'
                    : 'text-[#4A3A2E] hover:bg-[#F7EAD9]'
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
                      className={`min-w-[22px] h-[22px] px-1.5 rounded-full text-[11px] font-extrabold inline-flex items-center justify-center shrink-0 ${
                        isActive
                          ? 'bg-white text-[#E86A33]'
                          : 'bg-[#E86A33] text-white'
                      }`}
                    >
                      {unreadTotal > 99 ? '99+' : unreadTotal}
                    </span>
                  ) : null}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-[#EADFD2] flex flex-col gap-2">
          {session ? (
            <div className="px-3.5 py-2 rounded-xl bg-white/80 border border-[#EADFD2] min-w-0">
              <p className="text-xs font-bold text-[#231B15] truncate">
                {profile?.display_name || session.user?.email}
              </p>
              <p className="text-[11px] text-[#7A5438] truncate">
                Role: {formatRoleLabel(role)}
              </p>
            </div>
          ) : null}

          <NavLink
            to="/health"
            className={({ isActive }) =>
              `min-h-[44px] px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-[#2D6A4F] text-white'
                  : 'text-[#5C4B3E] hover:bg-[#F7EAD9]'
              }`
            }
          >
            <Activity className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">System Health</span>
          </NavLink>
          <p className="px-3.5 pb-1 text-xs text-[#8C7461]">
            Bengaluru &bull; Private group hub
          </p>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="md:hidden sticky top-0 z-30 bg-[#FFFBF5]/95 backdrop-blur-sm border-b border-[#EADFD2] safe-top safe-x">
        <div className="px-3 py-2 flex items-center justify-between gap-2 min-w-0">
          <NavLink
            to="/"
            className="flex items-center gap-2.5 min-w-0 min-h-[44px] py-1 pr-2 rounded-xl"
          >
            <BrandMark sizeClass="w-9 h-9" />
            <div className="min-w-0">
              <span className="block font-extrabold text-[clamp(0.95rem,3.8vw,1.1rem)] leading-tight text-[#231B15] truncate">
                KSL Kutumba Samithi
              </span>
              <span className="block text-[0.7rem] text-[#7A5438] leading-tight truncate">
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
                  `min-h-[44px] min-w-[44px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-semibold shrink-0 transition-colors ${
                    isActive
                      ? 'bg-[#E86A33] text-white'
                      : 'bg-[#FDE8DC] text-[#C94F1D] hover:bg-[#FAD6C2]'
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
                `min-h-[44px] min-w-[44px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-semibold shrink-0 transition-colors ${
                  isActive
                    ? 'bg-[#2D6A4F] text-white'
                    : 'bg-[#F7EFE4] text-[#5C4B3E] hover:bg-[#EFE1CE]'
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
          className="mobile-bottom-nav md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#FFF7EC]/95 backdrop-blur-md border-t border-[#EADFD2] safe-bottom safe-x"
          aria-label="Mobile navigation"
        >
          <div className="px-1 py-1.5 flex items-center justify-between gap-2">
            {mobileBottomItems.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `relative flex-1 min-w-[44px] min-h-[46px] px-0.5 py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
                    isActive
                      ? 'bg-[#E86A33]/15 text-[#C94F1D] font-bold'
                      : 'text-[#6A5749] font-medium hover:bg-[#F7EAD9]'
                  }`
                }
              >
                <span className="relative inline-flex">
                  <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                  {to === '/chat' && unreadTotal > 0 ? (
                    <span
                      aria-label={`${unreadTotal} unread chat messages`}
                      className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#E86A33] text-white text-[9px] font-extrabold inline-flex items-center justify-center leading-none"
                    >
                      {unreadTotal > 99 ? '99+' : unreadTotal}
                    </span>
                  ) : null}
                </span>
                <span className="text-[10px] sm:text-xs leading-tight truncate max-w-full">
                  {label}
                </span>
              </NavLink>
            ))}
          </div>
        </nav>
      ) : null}
    </div>
  );
}
