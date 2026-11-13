import { describe, expect, it } from 'vitest';
import { resolveBackNavigation } from './navigationHelpers';

describe('resolveBackNavigation helper', () => {
  it('navigates back when prior in-app history exists (idx > 0)', () => {
    expect(resolveBackNavigation({ idx: 1 }, '/settle')).toEqual({ type: 'back' });
    expect(resolveBackNavigation({ idx: 5 }, '/')).toEqual({ type: 'back' });
  });

  it('falls back to parent path when opened directly (idx is 0 or null)', () => {
    expect(resolveBackNavigation({ idx: 0 }, '/settle')).toEqual({
      type: 'navigate',
      path: '/settle',
      replace: true,
    });
    expect(resolveBackNavigation(null, '/settle')).toEqual({
      type: 'navigate',
      path: '/settle',
      replace: true,
    });
    expect(resolveBackNavigation(undefined, '/posts')).toEqual({
      type: 'navigate',
      path: '/posts',
      replace: true,
    });
  });

  it('falls back to "/" if no fallbackPath provided', () => {
    expect(resolveBackNavigation(null)).toEqual({
      type: 'navigate',
      path: '/',
      replace: true,
    });
  });
});

