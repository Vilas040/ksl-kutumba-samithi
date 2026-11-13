import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { RestrictedNoticeProvider } from './hooks/useRestrictedNotice';
import { ThemeProvider } from './hooks/useTheme';
import { needsCircleChoice } from './lib/circleHelpers';
import AppShell from './layouts/AppShell';
import AuthLayout from './layouts/AuthLayout';
import FirstLoginScreen from './components/FirstLoginScreen';
import BirthdayRequiredScreen from './components/BirthdayRequiredScreen';
import ErrorBoundary from './components/ErrorBoundary';
import { RequireAuth, RequireRole } from './components/RouteGuards';
import AccessRemovedPage from './pages/AccessRemovedPage';
import AccountLoadErrorPage from './pages/AccountLoadErrorPage';
import AdminPage from './pages/AdminPage';
import ChatPage from './pages/ChatPage';
import DailyPage from './pages/DailyPage';
import EventDetailPage from './pages/EventDetailPage';
import EventsPage from './pages/EventsPage';
import FriendOfPage from './pages/FriendOfPage';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import MemberDetailPage from './pages/MemberDetailPage';
import MembersPage from './pages/MembersPage';
import NewEventPage from './pages/NewEventPage';
import NewPostPage from './pages/NewPostPage';
import OrganiseEventDetailPage from './pages/OrganiseEventDetailPage';
import OrganiseEventPage from './pages/OrganiseEventPage';
import PostDetailPage from './pages/PostDetailPage';
import PostsPage from './pages/PostsPage';
import ProfilePage from './pages/ProfilePage';
import SaalaPage from './pages/SaalaPage';
import SettlePage from './pages/SettlePage';
import SharedPostPublicPage from './pages/SharedPostPublicPage';
import ComingSoonPage from './pages/ComingSoonPage';
import HealthPage from './pages/HealthPage';

function RedirectEventDetail() {
  const { id } = useParams();
  return <Navigate to={id ? `/expenses/${id}` : '/expenses'} replace />;
}

function SessionHydrationScreen() {
  return (
    <div
      className="min-h-dvh bg-[var(--ksl-bg)] text-[var(--ksl-text-secondary)] flex flex-col items-center justify-center gap-3 px-4"
      role="status"
      aria-live="polite"
    >
      <Loader2 className="w-8 h-8 animate-spin text-[var(--ksl-accent-text)]" aria-hidden="true" />
      <p className="text-sm font-semibold">Checking your session...</p>
    </div>
  );
}

function AppRoutes() {
  const {
    session,
    profile,
    role,
    circles,
    circlesLoaded,
    birthday,
    birthdayLoaded,
    isBlocked,
    profileLoadFailed,
    loading,
  } = useAuth();
  const location = useLocation();

  if (isBlocked) {
    return <AccessRemovedPage />;
  }

  if (session && loading) {
    return <SessionHydrationScreen />;
  }

  if (profileLoadFailed) {
    return <AccountLoadErrorPage />;
  }

  const needsDisplayName =
    Boolean(session) &&
    !loading &&
    Boolean(profile) &&
    !(profile.display_name || '').trim();

  if (needsDisplayName) {
    return <FirstLoginScreen />;
  }

  const mustChooseCircle = needsCircleChoice({
    session,
    profile,
    role,
    isBlocked,
    circles,
    circlesLoaded,
  });

  if (mustChooseCircle) {
    if (location.pathname !== '/friend-of') {
      return <Navigate to="/friend-of" replace />;
    }
    return <FriendOfPage />;
  }

  const isMemberOrAdmin = Boolean(
    session && !loading && Boolean(profile) && ['member', 'admin'].includes(role)
  );

  const needsBirthday = isMemberOrAdmin && birthdayLoaded && !birthday;
  if (needsBirthday) {
    return <BirthdayRequiredScreen />;
  }

  return (
    <Routes>
      <Route
        path="/friend-of"
        element={<Navigate to={session ? '/' : '/login'} replace />}
      />
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
      </Route>
      <Route path="/p/:postId" element={<SharedPostPublicPage />} />
      <Route element={<AppShell />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/health" element={<HealthPage />} />

        <Route element={<RequireAuth />}>
          <Route path="/posts" element={<PostsPage />} />
          <Route path="/posts/:id" element={<PostDetailPage />} />
          <Route path="/profile" element={<ProfilePage />} />
        </Route>

        <Route element={<RequireRole role="member" />}>
          <Route path="/members" element={<MembersPage />} />
          <Route path="/members/:id" element={<MemberDetailPage />} />
          <Route path="/posts/new" element={<NewPostPage />} />
          <Route path="/chat" element={<ChatPage />} />
          <Route path="/chat/:id" element={<ChatPage />} />
          <Route path="/expenses" element={<EventsPage />} />
          <Route path="/expenses/new" element={<NewEventPage />} />
          <Route path="/expenses/:id" element={<EventDetailPage />} />
          <Route path="/events" element={<Navigate to="/expenses" replace />} />
          <Route path="/events/new" element={<Navigate to="/expenses/new" replace />} />
          <Route path="/events/:id" element={<RedirectEventDetail />} />
          <Route path="/organise" element={<OrganiseEventPage />} />
          <Route path="/organise/:id" element={<OrganiseEventDetailPage />} />
          <Route path="/daily" element={<DailyPage />} />
          <Route path="/settle" element={<SettlePage />} />
          <Route path="/saala" element={<SaalaPage />} />
        </Route>

        <Route element={<RequireRole role="admin" />}>
          <Route path="/admin" element={<AdminPage />} />
        </Route>

        <Route
          path="*"
          element={
            <ComingSoonPage
              title="Page not found"
              description="We couldn't find that page. Head back home to explore KSL Kutumba Samithi."
              milestoneLabel="Navigation"
            />
          }
        />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <RestrictedNoticeProvider>
            <ErrorBoundary>
              <AppRoutes />
            </ErrorBoundary>
          </RestrictedNoticeProvider>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
