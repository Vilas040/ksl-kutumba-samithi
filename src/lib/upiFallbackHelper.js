/**
 * Detects common in-app browsers (Instagram, Facebook, Messenger, WhatsApp)
 * that commonly intercept or block custom upi:// schemes.
 */
export function isInAppBrowser(userAgent = '') {
  const ua = userAgent || (typeof navigator !== 'undefined' ? navigator.userAgent : '') || '';
  return /FBAN|FBAV|Instagram|Messenger|WhatsApp/i.test(ua);
}

/**
 * Creates an event-driven watcher for UPI deep link opening.
 *
 * Starts a timer (default 2500ms). If an app opens, the browser fires
 * visibilitychange (hidden), window blur, or pagehide, which cancels the timer.
 * If the timer expires while the page is still visible and focused, onFallback is called.
 * If the page later becomes hidden, onDismiss is called to dismiss the fallback card.
 */
export function createUpiLaunchWatcher({
  onFallback,
  onDismiss,
  timeoutMs = 2500,
  targetWindow = typeof window !== 'undefined' ? window : null,
  targetDocument = typeof document !== 'undefined' ? document : null,
}) {
  let timerId = null;
  let isWatching = false;

  function cleanupListeners() {
    if (!targetWindow || !targetDocument) return;
    targetDocument.removeEventListener('visibilitychange', handleVisibilityChange);
    targetWindow.removeEventListener('blur', handleBlur);
    targetWindow.removeEventListener('pagehide', handlePageHide);
  }

  function cancelTimer() {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  }

  function handleVisibilityChange() {
    if (!targetDocument) return;
    if (targetDocument.visibilityState === 'hidden') {
      cancelTimer();
      if (typeof onDismiss === 'function') {
        onDismiss();
      }
    }
  }

  function handleBlur() {
    cancelTimer();
  }

  function handlePageHide() {
    cancelTimer();
    if (typeof onDismiss === 'function') {
      onDismiss();
    }
  }

  function start() {
    cancelTimer();
    isWatching = true;

    if (!targetWindow || !targetDocument) {
      return;
    }

    cleanupListeners();
    targetDocument.addEventListener('visibilitychange', handleVisibilityChange);
    targetWindow.addEventListener('blur', handleBlur);
    targetWindow.addEventListener('pagehide', handlePageHide);

    timerId = setTimeout(() => {
      timerId = null;
      if (!isWatching) return;

      const isVisible = targetDocument.visibilityState === 'visible';
      const isFocused =
        typeof targetDocument.hasFocus === 'function' ? targetDocument.hasFocus() : true;

      if (isVisible && isFocused) {
        if (typeof onFallback === 'function') {
          onFallback();
        }
      }
    }, timeoutMs);
  }

  function stop() {
    isWatching = false;
    cancelTimer();
    cleanupListeners();
  }

  return {
    start,
    stop,
  };
}

/**
 * Robust clipboard copy with document.execCommand fallback.
 */
export async function copyToClipboard(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const success = document.execCommand('copy');
      document.body.removeChild(textarea);
      return Boolean(success);
    } catch {
      return false;
    }
  }
  return false;
}

