import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import ReplyBar from './ReplyBar';

describe('ReplyBar', () => {
  it('renders nothing when replyTarget is null', () => {
    const html = renderToString(<ReplyBar replyTarget={null} onCancel={() => {}} />);
    expect(html).toBe('');
  });

  it('renders target message sender name and preview text', () => {
    const replyTarget = {
      id: 'msg-123',
      sender_id: 'user-abc',
      display_name: 'Varshitha',
      body: 'See you all at the event tomorrow morning!',
      kind: 'text',
    };

    const html = renderToString(
      <ReplyBar
        replyTarget={replyTarget}
        onCancel={() => {}}
        currentUserId="my-uid"
        nicknames={{ 'user-abc': 'Varshu' }}
      />
    );

    expect(html).toContain('Replying to Varshu');
    expect(html).toContain('See you all at the event tomorrow morning!');
    expect(html).toContain('Cancel reply');
  });

  it('renders "You" when replying to own message', () => {
    const replyTarget = {
      id: 'msg-me',
      sender_id: 'my-uid',
      body: 'My own message',
      kind: 'text',
    };

    const html = renderToString(
      <ReplyBar
        replyTarget={replyTarget}
        onCancel={() => {}}
        currentUserId="my-uid"
      />
    );

    expect(html).toContain('Replying to You');
    expect(html).toContain('My own message');
  });
});
