import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import ReactionChips from './ReactionChips';

describe('ReactionChips', () => {
  it('renders nothing when there are no reactions', () => {
    const html = renderToString(<ReactionChips reactions={[]} currentUserId="u1" />);
    expect(html).toBe('');
  });

  it('renders emojis and total count', () => {
    const reactions = [
      { id: '1', emoji: '😂', user_id: 'u1' },
      { id: '2', emoji: '😂', user_id: 'u2' },
      { id: '3', emoji: '❤️', user_id: 'u3' },
    ];

    const html = renderToString(
      <ReactionChips
        reactions={reactions}
        currentUserId="u1"
      />
    );

    expect(html).toContain('😂');
    expect(html).toContain('❤️');
    expect(html).toContain('3');
    expect(html).toContain('reactions:');
  });

  it('indicates user reaction highlight ring', () => {
    const reactions = [{ id: '1', emoji: '🔥', user_id: 'me' }];
    const html = renderToString(<ReactionChips reactions={reactions} currentUserId="me" />);
    expect(html).toContain('border-[var(--ksl-accent)]');
  });
});
