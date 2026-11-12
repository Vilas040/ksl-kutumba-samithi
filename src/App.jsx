import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { HandCoins, Loader2, Receipt } from 'lucide-react';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { needsCircleChoice } from './lib/circleHelpers';
import AppShell from './layouts/AppShell';
import FirstLoginScreen from './components/FirstLoginScreen';
import { RequireAuth, RequireRole } from './components/RouteGuards';
import AccessRemovedPage from './pages/AccessRemovedPage';
import AccountLoadErrorPage from './pages/AccountLoadErrorPage';
import AdminPage from './pages/AdminPage';
import ChatPage from './pages/ChatPage';
import EventDetailPage from './pages/EventDetailPage';
import EventsPage from './pages/EventsPage';
import FriendOfPage from './pages/FriendOfPage';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import MemberDetailPage from './pages/MemberDetailPage';
import MembersPage from './pages/MembersPage';
import NewEventPage from './pages/NewEventPage';
import NewPostPage from './pages/NewPostPage';
import OrganiseEventPage from './pages/OrganiseEventPage';
import PostDetailPage from './pages/PostDetailPage';
import PostsPage from './pages/PostsPage';
import ProfilePage from './pages/ProfilePage';
import ComingSoonPage from './pages/ComingSoonPage';
import HealthPage from './pages/HealthPage';

function RedirectEventDetail() {
  const { id } = useParams();
  return <Navigate to={id ? `/expenses/${id}` : '/expenses'} replace />;
}

function SessionHydrationScreen() {
  return (
    <div
      className="min-h-dvh bg-[var(--ksl-bg)] text-[var(--ksl-text-muted)] flex flex-col items-center justify-center gap-3 px-4"
      role="status"
      aria-live="polite"
    >
      <Loader2 className="w-8 h-8 animate-spin text-[var(--ksl-saffron-text)]" aria-hidden="true" />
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

  return (
    <Routes>
      <Route
        path="/friend-of"
        element={<Navigate to={session ? '/' : '/login'} replace />}
      />
      <Route element={<AppShell />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/health" element={<HealthPage />} />

        <Route element={<RequireAuth />}>
          <Route path="/posts" element={<PostsPage />} />
          <Route path="/posts/:id" element={<PostDetailPage />} />
          <Route path="/members" element={<MembersPage />} />
          <Route path="/members/:id" element={<MemberDetailPage />} />
          <Route path="/profile" element={<ProfilePage />} />
        </Route>

        <Route element={<RequireRole role="member" />}>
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
          <Route
            path="/daily"
            element={
              <ComingSoonPage
                title="Daily expense"
                description="Coming soon — a quick spot for logging everyday chai, auto fares, and small daily group expenses."
                milestoneLabel="Coming soon"
                icon={Receipt}
                illustration="daily"
              />
            }
          />
          <Route
            path="/saala"
            element={
              <ComingSoonPage
                title="Saala (Loan)"
                description="Coming soon — post friendly loan requests straight into group chat and keep track of contributions."
                milestoneLabel="Coming soon"
                icon={HandCoins}
                illustration="saala"
              />
            }
          />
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
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
