/**
 * Determines whether to navigate back (-1) or fall back to a parent path.
 *
 * @param {Object} historyState - window.history.state
 * @param {string} fallbackPath - Default path to navigate to when no in-app history exists
 * @returns {{ type: 'back' } | { type: 'navigate', path: string, replace: boolean }}
 */
export function resolveBackNavigation(historyState, fallbackPath = '/') {
  if (
    historyState &&
    typeof historyState.idx === 'number' &&
    historyState.idx > 0
  ) {
    return { type: 'back' };
  }
  return { type: 'navigate', path: fallbackPath || '/', replace: true };
}

