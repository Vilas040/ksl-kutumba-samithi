import { describe, expect, it } from 'vitest';
import { APP_VERSION, PUSH_DATE_TIME } from './appVersion';

describe('appVersion module', () => {
  it('exports a valid semantic version string', () => {
    expect(APP_VERSION).toBeDefined();
    expect(typeof APP_VERSION).toBe('string');
    // Standard semantic version format: X.Y.Z
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('exports a valid pushed date and time string', () => {
    expect(PUSH_DATE_TIME).toBeDefined();
    expect(typeof PUSH_DATE_TIME).toBe('string');
    expect(PUSH_DATE_TIME.length).toBeGreaterThan(0);
  });
});

