import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import PullToRefresh from './PullToRefresh';

describe('PullToRefresh Component', () => {
  it('renders null when not pulled', () => {
    const html = renderToString(<PullToRefresh onRefresh={vi.fn()} />);
    expect(html).toBe('');
  });

  it('safely handles non-browser environment without throwing', () => {
    expect(() => renderToString(<PullToRefresh onRefresh={vi.fn()} />)).not.toThrow();
  });
});
