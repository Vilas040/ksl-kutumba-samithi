import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: '00000000-0000-0000-0000-000000000001' },
    role: 'member',
  }),
}));

vi.mock('../lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => Promise.resolve({ data: [], error: null }),
        in: () => ({
          eq: () => ({
            order: () => Promise.resolve({ data: [], error: null }),
          }),
        }),
      }),
    }),
    rpc: () => Promise.resolve({ data: [], error: null }),
    storage: {
      from: () => ({
        upload: () => Promise.resolve({ data: {}, error: null }),
        getPublicUrl: () => ({ data: { publicUrl: 'https://example.com/avatar.webp' } }),
      }),
    },
  },
}));

import GroupInfoSheet from './GroupInfoSheet';

describe('GroupInfoSheet Render', () => {
  it('renders closed GroupInfoSheet as null without hook violation', () => {
    const conv = {
      id: '11111111-1111-1111-1111-111111111111',
      type: 'group',
      name: 'KSL Kutumba Samithi',
    };

    const html = renderToString(
      <GroupInfoSheet
        open={false}
        conversation={conv}
        nicknames={{}}
        onClose={vi.fn()}
      />
    );
    expect(html).toBe('');
  });

  it('renders open GroupInfoSheet without crashing for a main group', () => {
    const conv = {
      id: '11111111-1111-1111-1111-111111111111',
      type: 'group',
      name: 'KSL Kutumba Samithi',
      circle_id: null,
      avatar_url: null,
      description: null,
    };

    const html = renderToString(
      <GroupInfoSheet
        open={true}
        conversation={conv}
        nicknames={{}}
        onClose={vi.fn()}
      />
    );
    expect(html).toContain('Group Info');
    expect(html).toContain('KSL Kutumba Samithi');
  });

  it('renders open GroupInfoSheet without crashing for a circle group', () => {
    const conv = {
      id: '22222222-2222-2222-2222-222222222222',
      type: 'group',
      name: 'Corner Boys',
      circle_id: '33333333-3333-3333-3333-333333333333',
      avatar_url: 'https://example.com/avatar.webp',
      description: 'Circle hangout chat',
    };

    const html = renderToString(
      <GroupInfoSheet
        open={true}
        conversation={conv}
        nicknames={{}}
        onClose={vi.fn()}
      />
    );
    expect(html).toContain('Group Info');
    expect(html).toContain('Corner Boys');
    expect(html).toContain('Circle hangout chat');
  });

  it('renders safely when conversation is undefined or has null attributes', () => {
    const html = renderToString(
      <GroupInfoSheet
        open={true}
        conversation={null}
        nicknames={null}
        onClose={vi.fn()}
      />
    );
    expect(html).toContain('Group Info');
    expect(html).toContain('KSL Kutumba Samithi');
  });
});
