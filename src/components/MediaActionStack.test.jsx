import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import MediaActionStack from './MediaActionStack';

describe('MediaActionStack', () => {
  it('renders Reply, React, and Delete buttons on desktop with height >= 168', () => {
    const html = renderToString(
      <MediaActionStack
        renderedHeightPx={200}
        isTouch={false}
        canDelete={true}
      />
    );

    expect(html).toContain('Reply to photo');
    expect(html).toContain('React to photo');
    expect(html).toContain('Delete photo');
  });

  it('renders reply button on touch devices for media', () => {
    const html = renderToString(
      <MediaActionStack
        renderedHeightPx={200}
        isTouch={true}
        canDelete={true}
      />
    );

    expect(html).toContain('Reply to photo');
    expect(html).toContain('React to photo');
    expect(html).toContain('Delete photo');
  });

  it('renders collapsed more button when height < 112', () => {
    const html = renderToString(
      <MediaActionStack
        renderedHeightPx={90}
        isTouch={false}
        canDelete={true}
      />
    );

    expect(html).toContain('Message options');
  });
});
