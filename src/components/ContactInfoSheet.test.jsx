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
      }),
    }),
    rpc: () => Promise.resolve({ data: [], error: null }),
  },
}));

import ContactInfoSheet from './ContactInfoSheet';

describe('ContactInfoSheet', () => {
  it('renders closed sheet as null without error', () => {
    const html = renderToString(
      <ContactInfoSheet
        open={false}
        userId="00000000-0000-0000-0000-000000000002"
        fallbackName="Vilas"
        onClose={vi.fn()}
      />
    );
    expect(html).toBe('');
  });

  it('renders open sheet cleanly with string userId', () => {
    const html = renderToString(
      <ContactInfoSheet
        open={true}
        userId="00000000-0000-0000-0000-000000000002"
        fallbackName="Vilas"
        nicknames={{ '00000000-0000-0000-0000-000000000002': 'Vilas Macha' }}
        onClose={vi.fn()}
      />
    );
    expect(html).toContain('Contact Info');
    expect(html).toContain('Vilas Macha');
  });

  it('safely handles object userId without throwing', () => {
    const html = renderToString(
      <ContactInfoSheet
        open={true}
        userId={{ id: '00000000-0000-0000-0000-000000000002' }}
        fallbackName="Vilas"
        onClose={vi.fn()}
      />
    );
    expect(html).toContain('Contact Info');
  });
});

