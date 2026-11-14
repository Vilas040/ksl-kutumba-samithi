import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import EmojiPickerSheet from './EmojiPickerSheet';

describe('EmojiPickerSheet', () => {
  it('renders quick reactions and title in react mode', () => {
    const html = renderToString(
      <EmojiPickerSheet
        isOpen={true}
        onClose={() => {}}
        quickReactions={['😂', '😭', '❤️', '😮']}
      />
    );

    expect(html).toContain('React to message');
    expect(html).toContain('Customize');
    expect(html).toContain('Search emojis...');
    expect(html).toContain('😂');
    expect(html).toContain('❤️');
  });

  it('renders nothing when closed', () => {
    const html = renderToString(
      <EmojiPickerSheet
        isOpen={false}
        onClose={() => {}}
      />
    );
    expect(html).toBe('');
  });
});
