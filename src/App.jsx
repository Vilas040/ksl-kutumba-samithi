import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { IndianRupee, MessageCircle } from 'lucide-react';
import { AuthProvider, useAuth } from './hooks/useAuth';
import AppShell from './layouts/AppShell';
import FirstLoginScreen from './components/FirstLoginScreen';
import { RequireAuth, RequireRole } from './components/RouteGuards';
import AccessRemovedPage from './pages/AccessRemovedPage';
import AccountLoadErrorPage from './pages/AccountLoadErrorPage';
import AdminPage from './pages/AdminPage';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import MemberDetailPage from './pages/MemberDetailPage';
import MembersPage from './pages/MembersPage';
import NewPostPage from './pages/NewPostPage';
import PostDetailPage from './pages/PostDetailPage';
import PostsPage from './pages/PostsPage';
import ProfilePage from './pages/ProfilePage';
import ComingSoonPage from './pages/ComingSoonPage';
import HealthPage from './pages/HealthPage';

function AppRoutes() {
  const { session, profile, isBlocked, profileLoadFailed, loading } = useAuth();

  if (isBlocked) {
    return <AccessRemovedPage />;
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

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/health" element={<HealthPage />} />

        <Route element={<RequireAuth />}>
          <Route path="/posts" element={<PostsPage />} />
          <Route path="/posts/:id" element={<PostDetailPage />} />
          <Route path="/profile" element={<ProfilePage />} />
        </Route>

        <Route element={<RequireRole role="member" />}>
          <Route path="/posts/new" element={<NewPostPage />} />
          <Route
            path="/chat"
            element={
              <ComingSoonPage
                title="Group & 1:1 Chat"
                description="Private group and one-to-one messaging with custom KSL sticker packs and shared media is on its way."
                milestoneLabel="Milestone 8"
                icon={MessageCircle}
              />
            }
          />
          <Route
            path="/expenses"
            element={
              <ComingSoonPage
                title="Expense Splitter"
                description="Split hangout bills fairly, track balances, and settle up easily with UPI links and QR codes."
                milestoneLabel="Milestones 6 & 7"
                icon={IndianRupee}
              />
            }
          />
          <Route path="/members" element={<MembersPage />} />
          <Route path="/members/:id" element={<MemberDetailPage />} />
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
