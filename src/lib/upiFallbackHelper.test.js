import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createUpiLaunchWatcher,
  isInAppBrowser,
} from './upiFallbackHelper';

describe('isInAppBrowser', () => {
  it('detects Instagram, Facebook, Messenger, and WhatsApp user agents', () => {
    expect(
      isInAppBrowser(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 290.0'
      )
    ).toBe(true);
    expect(
      isInAppBrowser(
        'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 FBAN/EMA;FBAV/360.0;'
      )
    ).toBe(true);
    expect(
      isInAppBrowser(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 16_1 like Mac OS X) AppleWebKit/605.1.15 MessengerLite'
      )
    ).toBe(true);
    expect(
      isInAppBrowser(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 WhatsApp/2.23.20'
      )
    ).toBe(true);
  });

  it('returns false for standard mobile Chrome and Safari', () => {
    expect(
      isInAppBrowser(
        'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'
      )
    ).toBe(false);
    expect(
      isInAppBrowser(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'
      )
    ).toBe(false);
  });
});

describe('createUpiLaunchWatcher', () => {
  let mockWindow;
  let mockDocument;
  let windowListeners;
  let documentListeners;

  beforeEach(() => {
    vi.useFakeTimers();
    windowListeners = {};
    documentListeners = {};

    mockWindow = {
      addEventListener: (type, fn) => {
        windowListeners[type] = fn;
      },
      removeEventListener: (type) => {
        delete windowListeners[type];
      },
    };

    mockDocument = {
      visibilityState: 'visible',
      hasFocus: () => true,
      addEventListener: (type, fn) => {
        documentListeners[type] = fn;
      },
      removeEventListener: (type) => {
        delete documentListeners[type];
      },
    };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('triggers onFallback after 2500ms if page remains visible and focused', () => {
    const onFallback = vi.fn();
    const onDismiss = vi.fn();

    const watcher = createUpiLaunchWatcher({
      onFallback,
      onDismiss,
      timeoutMs: 2500,
      targetWindow: mockWindow,
      targetDocument: mockDocument,
    });

    watcher.start();
    expect(onFallback).not.toHaveBeenCalled();

    vi.advanceTimersByTime(2499);
    expect(onFallback).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onFallback).toHaveBeenCalledTimes(1);
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('cancels timer if page becomes hidden before timeout (app opened)', () => {
    const onFallback = vi.fn();
    const onDismiss = vi.fn();

    const watcher = createUpiLaunchWatcher({
      onFallback,
      onDismiss,
      timeoutMs: 2500,
      targetWindow: mockWindow,
      targetDocument: mockDocument,
    });

    watcher.start();
    vi.advanceTimersByTime(1000);

    // Page becomes hidden (app launched)
    mockDocument.visibilityState = 'hidden';
    documentListeners['visibilitychange']?.();

    vi.advanceTimersByTime(2000);
    expect(onFallback).not.toHaveBeenCalled();
    expect(onDismiss).toHaveBeenCalled();
  });

  it('cancels timer if window blurs (app chooser opened)', () => {
    const onFallback = vi.fn();
    const onDismiss = vi.fn();

    const watcher = createUpiLaunchWatcher({
      onFallback,
      onDismiss,
      timeoutMs: 2500,
      targetWindow: mockWindow,
      targetDocument: mockDocument,
    });

    watcher.start();
    vi.advanceTimersByTime(1500);

    // Window blurs
    windowListeners['blur']?.();

    vi.advanceTimersByTime(2000);
    expect(onFallback).not.toHaveBeenCalled();
  });

  it('cancels timer on pagehide', () => {
    const onFallback = vi.fn();
    const onDismiss = vi.fn();

    const watcher = createUpiLaunchWatcher({
      onFallback,
      onDismiss,
      timeoutMs: 2500,
      targetWindow: mockWindow,
      targetDocument: mockDocument,
    });

    watcher.start();
    vi.advanceTimersByTime(800);

    windowListeners['pagehide']?.();

    vi.advanceTimersByTime(3000);
    expect(onFallback).not.toHaveBeenCalled();
    expect(onDismiss).toHaveBeenCalled();
  });

  it('dismisses fallback card if page later becomes hidden', () => {
    const onFallback = vi.fn();
    const onDismiss = vi.fn();

    const watcher = createUpiLaunchWatcher({
      onFallback,
      onDismiss,
      timeoutMs: 2500,
      targetWindow: mockWindow,
      targetDocument: mockDocument,
    });

    watcher.start();
    vi.advanceTimersByTime(2500);
    expect(onFallback).toHaveBeenCalledTimes(1);

    // Later page becomes hidden
    mockDocument.visibilityState = 'hidden';
    documentListeners['visibilitychange']?.();
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('restarts timer cleanly on subsequent tap', () => {
    const onFallback = vi.fn();

    const watcher = createUpiLaunchWatcher({
      onFallback,
      timeoutMs: 2500,
      targetWindow: mockWindow,
      targetDocument: mockDocument,
    });

    watcher.start();
    vi.advanceTimersByTime(2000);
    // User taps again at 2000ms
    watcher.start();

    vi.advanceTimersByTime(1000); // 3000ms from start, but only 1000ms from 2nd tap
    expect(onFallback).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1500); // reaches 2500ms from 2nd tap
    expect(onFallback).toHaveBeenCalledTimes(1);
  });
});

