import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

let mockAuthState = {
  session: null,
  profile: null,
  role: 'visitor',
  loading: false,
  signOut: vi.fn(),
  circles: [],
  birthday: null,
  birthdayLoaded: true,
  refreshProfile: vi.fn(),
  setMyBirthday: vi.fn(),
};

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => mockAuthState,
}));

vi.mock('../hooks/useTheme', () => ({
  useTheme: () => ({ theme: 'dark', toggleTheme: vi.fn() }),
}));

vi.mock('../hooks/useAdminNotes', () => ({
  useAdminNotesContext: () => ({ unreadCount: 0, setSheetOpen: vi.fn(), sheetOpen: false }),
}));

vi.mock('../hooks/useRestrictedNotice', () => ({
  useRestrictedNotice: () => ({ lastBurstId: 0, vibratedTargetKey: null, triggerRestricted: vi.fn() }),
}));

vi.mock('../hooks/useChatUnread', () => ({
  useChatUnread: () => ({ unreadTotal: 0 }),
}));

vi.mock('../hooks/useSettleWaitingCount', () => ({
  useSettleWaitingCount: () => ({ waitingCount: 0 }),
}));

vi.mock('../hooks/useSaalaWaitingCount', () => ({
  useSaalaWaitingCount: () => ({ saalaWaitingCount: 0 }),
}));

import LandingPage from '../pages/LandingPage';
import ProfilePage from '../pages/ProfilePage';
import SubPageHeader from '../components/ui/SubPageHeader';

describe('Render Smoke Tests', () => {
  it('renders logged-out LandingPage without throwing ReferenceError', () => {
    mockAuthState.session = null;
    const html = renderToString(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );
    expect(html).toContain('KSL');
  });

  it('renders logged-in LandingPage without throwing ReferenceError', () => {
    mockAuthState.session = { user: { id: 'u1', email: 'test@example.com' } };
    mockAuthState.profile = { id: 'u1', display_name: 'Test Member', role: 'member' };
    mockAuthState.role = 'member';
    const html = renderToString(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );
    expect(html).toContain('Test Member');
  });

  it('renders ProfilePage without crashing', () => {
    mockAuthState.session = { user: { id: 'u1', email: 'test@example.com' } };
    mockAuthState.profile = { id: 'u1', display_name: 'Test Member', role: 'member' };
    mockAuthState.role = 'member';
    const html = renderToString(
      <MemoryRouter>
        <ProfilePage />
      </MemoryRouter>
    );
    expect(html).toContain('Hello!');
    expect(html).toContain('Test Member');
    expect(html).toContain('Log out');
  });

  it('renders SubPageHeader without crashing', () => {
    const html = renderToString(
      <MemoryRouter>
        <SubPageHeader title="Test Title" />
      </MemoryRouter>
    );
    expect(html).toContain('Test Title');
  });
});
