import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import FloatingReactionBar from './FloatingReactionBar';

describe('FloatingReactionBar', () => {
  const dummyRect = {
    top: 200,
    bottom: 250,
    left: 100,
    right: 250,
    width: 150,
    height: 50,
  };

  it('renders quick emojis and action options when open', () => {
    const html = renderToString(
      <FloatingReactionBar
        isOpen={true}
        onClose={() => {}}
        targetRect={dummyRect}
        message={{ id: 'm1', kind: 'text', body: 'Hello world' }}
        quickReactions={['😂', '😭', '❤️', '😮']}
        myEmoji="❤️"
        canDelete={true}
      />
    );

    expect(html).toContain('😂');
    expect(html).toContain('😭');
    expect(html).toContain('❤️');
    expect(html).toContain('😮');
    expect(html).not.toContain('Reply');
    expect(html).toContain('Copy text');
    expect(html).toContain('Delete message');
  });

  it('does not render when closed', () => {
    const html = renderToString(
      <FloatingReactionBar
        isOpen={false}
        onClose={() => {}}
        targetRect={dummyRect}
      />
    );
    expect(html).toBe('');
  });
});
