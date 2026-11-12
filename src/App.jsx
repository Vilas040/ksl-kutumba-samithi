import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Camera, IndianRupee, MessageCircle, User } from 'lucide-react';
import AppShell from './layouts/AppShell';
import LandingPage from './pages/LandingPage';
import ComingSoonPage from './pages/ComingSoonPage';
import HealthPage from './pages/HealthPage';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<LandingPage />} />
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
          <Route
            path="/profile"
            element={
              <ComingSoonPage
                title="Your Profile"
                description="Member profiles with bio, optional phone & UPI ID privacy toggles, and quick WhatsApp call links will live here."
                milestoneLabel="Milestone 3"
                icon={User}
              />
            }
          />
          <Route path="/health" element={<HealthPage />} />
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
    </BrowserRouter>
  );
}

