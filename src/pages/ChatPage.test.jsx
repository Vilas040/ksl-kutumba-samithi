import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: '00000000-0000-0000-0000-000000000001', email: 'test@ksl.com' },
    session: { user: { id: '00000000-0000-0000-0000-000000000001' } },
    profile: { id: '00000000-0000-0000-0000-000000000001', display_name: 'Tester' },
    role: 'member',
    loading: false,
  }),
}));

vi.mock('../hooks/useTheme', () => ({
  useTheme: () => ({ theme: 'dark', toggleTheme: vi.fn() }),
}));

vi.mock('../lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          order: () => ({
            order: () => ({
              limit: () => Promise.resolve({ data: [], error: null }),
            }),
          }),
          neq: () => ({
            maybeSingle: () => Promise.resolve({ data: null, error: null }),
          }),
        }),
      }),
    }),
    rpc: () =>
      Promise.resolve({
        data: [
          {
            id: '11111111-1111-1111-1111-111111111111',
            type: 'group',
            name: 'KSL Kutumba Samithi',
            circle_id: null,
            avatar_url: null,
            description: 'Official group chat',
            unread_count: 0,
            last_message_preview: 'Welcome!',
            last_message_at: new Date().toISOString(),
          },
        ],
        error: null,
      }),
    storage: {
      from: () => ({
        createSignedUrls: () => Promise.resolve({ data: [] }),
      }),
    },
    channel: () => ({
      on: function () {
        return this;
      },
      subscribe: function () {
        return this;
      },
    }),
    removeChannel: () => Promise.resolve(),
  },
}));

import ChatPage from './ChatPage';

describe('ChatPage Smoke Render', () => {
  it('renders ChatPage without crashing when no chat id is active', () => {
    const html = renderToString(
      <MemoryRouter initialEntries={['/chat']}>
        <Routes>
          <Route path="/chat" element={<ChatPage />} />
          <Route path="/chat/:id" element={<ChatPage />} />
        </Routes>
      </MemoryRouter>
    );
    expect(html).toContain('Chats');
  });

  it('renders ChatPage without crashing when a chat id is active', () => {
    const html = renderToString(
      <MemoryRouter initialEntries={['/chat/11111111-1111-1111-1111-111111111111']}>
        <Routes>
          <Route path="/chat" element={<ChatPage />} />
          <Route path="/chat/:id" element={<ChatPage />} />
        </Routes>
      </MemoryRouter>
    );
    expect(html).toBeDefined();
    expect(html).toContain('Tap here for contact info');
    expect(html).toContain('Type a message...');
  });
});
