import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  acquireScrollLock,
  getScrollLockCount,
  releaseScrollLock,
  resetScrollLockForTest,
} from './useScrollLock';

describe('useScrollLock hook & utilities', () => {
  let mockDoc;

  beforeEach(() => {
    mockDoc = {
      documentElement: { style: { overflow: '' } },
      body: { style: { overflow: '' } },
    };
    globalThis.document = mockDoc;
    resetScrollLockForTest();
  });

  afterEach(() => {
    delete globalThis.document;
  });

  it('acquires and releases scroll lock via helper functions', () => {
    expect(getScrollLockCount()).toBe(0);
    acquireScrollLock();
    expect(getScrollLockCount()).toBe(1);
    expect(globalThis.document.documentElement.style.overflow).toBe('hidden');
    expect(globalThis.document.body.style.overflow).toBe('hidden');
    expect(globalThis.document.documentElement.style.overscrollBehavior).toBe('none');
    expect(globalThis.document.body.style.overscrollBehavior).toBe('none');

    releaseScrollLock();
    expect(getScrollLockCount()).toBe(0);
    expect(globalThis.document.documentElement.style.overflow).toBe('');
    expect(globalThis.document.body.style.overflow).toBe('');
    expect(globalThis.document.documentElement.style.overscrollBehavior).toBe('');
    expect(globalThis.document.body.style.overscrollBehavior).toBe('');
  });

  it('supports reference counting for nested locks', () => {
    acquireScrollLock(); // lock 1
    acquireScrollLock(); // lock 2
    expect(getScrollLockCount()).toBe(2);
    expect(globalThis.document.body.style.overflow).toBe('hidden');

    releaseScrollLock(); // release 1
    expect(getScrollLockCount()).toBe(1);
    expect(globalThis.document.body.style.overflow).toBe('hidden'); // still hidden!

    releaseScrollLock(); // release 2
    expect(getScrollLockCount()).toBe(0);
    expect(globalThis.document.body.style.overflow).toBe(''); // now unlocked
  });

  it('handles multiple releases gracefully without going negative', () => {
    expect(getScrollLockCount()).toBe(0);
    releaseScrollLock();
    expect(getScrollLockCount()).toBe(0);
    expect(globalThis.document.body.style.overflow).toBe('');
  });

  it('preserves and restores existing inline overflow styles', () => {
    globalThis.document.documentElement.style.overflow = 'auto';
    globalThis.document.body.style.overflow = 'scroll';

    acquireScrollLock();
    expect(globalThis.document.documentElement.style.overflow).toBe('hidden');
    expect(globalThis.document.body.style.overflow).toBe('hidden');

    releaseScrollLock();
    expect(globalThis.document.documentElement.style.overflow).toBe('auto');
    expect(globalThis.document.body.style.overflow).toBe('scroll');
  });
});
