import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import ChatMessageBubble from '../components/ChatMessageBubble';

describe('ChatMessageBubble Image Rendering', () => {
  it('renders photo with aspect ratio container and loading placeholder', () => {
    const msg = {
      id: 'msg-1',
      kind: 'image',
      sender_id: 'user-1',
      media_w: 800,
      media_h: 600,
      created_at: new Date().toISOString(),
    };

    const html = renderToString(
      <ChatMessageBubble
        message={msg}
        currentUserId="user-2"
        isMine={false}
        isGroup={false}
        mediaUrl="https://example.com/photo.webp"
      />
    );

    expect(html).toContain('https://example.com/photo.webp');
    expect(html).toContain('aspect-ratio:800 / 600');
    expect(html).toContain('Shared photo in chat');
    expect(html).toContain('decoding="async"');
  });

  it('renders placeholder with correct aspect ratio while mediaUrl is not yet resolved', () => {
    const msg = {
      id: 'msg-2',
      kind: 'image',
      sender_id: 'user-1',
      media_w: 1080,
      media_h: 1920,
      created_at: new Date().toISOString(),
    };

    const html = renderToString(
      <ChatMessageBubble
        message={msg}
        currentUserId="user-2"
        isMine={false}
        isGroup={false}
        mediaUrl=""
      />
    );

    expect(html).toContain('Loading photo...');
    expect(html).toContain('aspect-ratio:1080 / 1920');
  });
});
