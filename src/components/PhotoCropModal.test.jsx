import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import PhotoCropModal from './PhotoCropModal';

describe('PhotoCropModal', () => {
  it('renders null when open is false', () => {
    const html = renderToString(
      <PhotoCropModal
        open={false}
        file={null}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />
    );
    expect(html).toBe('');
  });

  it('renders modal dialog with crop controls when open is true', () => {
    const html = renderToString(
      <PhotoCropModal
        open={true}
        file="https://example.com/test-photo.jpg"
        title="Adjust photo"
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />
    );
    expect(html).toContain('Adjust photo');
    expect(html).toContain('Drag to position');
    expect(html).toContain('Set photo');
    expect(html).toContain('Cancel');
  });

  it('renders with custom title cleanly', () => {
    const html = renderToString(
      <PhotoCropModal
        open={true}
        file="https://example.com/test-group.jpg"
        title="Adjust group photo"
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />
    );
    expect(html).toContain('Adjust group photo');
  });
});

