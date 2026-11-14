import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import HomeBalanceCard, { REMIND_EVENT } from './HomeBalanceCard';

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'test-user-123' },
    role: 'member',
    session: { user: { id: 'test-user-123' } },
  }),
}));

vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: vi.fn().mockResolvedValue({ data: [] }),
  },
}));

describe('HomeBalanceCard', () => {
  it('renders initial loading skeleton for members during SSR', () => {
    const html = renderToString(
      <MemoryRouter>
        <HomeBalanceCard />
      </MemoryRouter>
    );
    expect(html).toContain('animate-pulse');
  });

  it('exports REMIND_EVENT constant for event dispatch', () => {
    expect(REMIND_EVENT).toBe('ksl:send-payment-reminder');
  });
});
