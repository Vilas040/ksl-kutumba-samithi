import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Camera, IndianRupee, MessageCircle } from 'lucide-react';
import { AuthProvider, useAuth } from './hooks/useAuth';
import AppShell from './layouts/AppShell';
import FirstLoginScreen from './components/FirstLoginScreen';
import { RequireAuth, RequireRole } from './components/RouteGuards';
import AccessRemovedPage from './pages/AccessRemovedPage';
import AdminPage from './pages/AdminPage';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import MemberDetailPage from './pages/MemberDetailPage';
import MembersPage from './pages/MembersPage';
import ProfilePage from './pages/ProfilePage';
import ComingSoonPage from './pages/ComingSoonPage';
import HealthPage from './pages/HealthPage';

function AppRoutes() {
  const { session, profile, isBlocked, loading } = useAuth();

  if (isBlocked) {
    return <AccessRemovedPage />;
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
        <Route
          path="/posts"
          element={
            <ComingSoonPage
              title="Photo Posts"
              description="Share compressed group photos, like memories, drop comments, and relive our Kumaraswamy Layout hangouts."
              milestoneLabel="Milestone 5"
              icon={Camera}
            />
          }
        />
        <Route path="/health" element={<HealthPage />} />

        <Route element={<RequireAuth />}>
          <Route path="/profile" element={<ProfilePage />} />
        </Route>

        <Route element={<RequireRole role="member" />}>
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
