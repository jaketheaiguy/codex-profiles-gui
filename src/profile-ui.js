(function registerProfileUi(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ProfileUI = api;
}(typeof window !== 'undefined' ? window : globalThis, function createProfileUi() {
  const ACTIONS = Object.freeze({
    SWITCH_RESTART: 'switch-restart',
    SWITCH: 'switch',
    LAUNCH: 'launch',
  });

  const supportedActions = new Set(Object.values(ACTIONS));

  function normalizeStoredAction(value) {
    return supportedActions.has(value) ? value : ACTIONS.SWITCH_RESTART;
  }

  function describeUsageWindow(label, usageWindow, dateFormatter = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  })) {
    const numericPercent = Number(usageWindow && usageWindow.left_percent);
    const percent = Number.isFinite(numericPercent)
      ? Math.min(100, Math.max(0, numericPercent))
      : 0;
    const resetAt = Number(usageWindow && usageWindow.reset_at);
    const resetDetail = Number.isFinite(resetAt) && resetAt > 0
      ? ` · resets ${dateFormatter.format(new Date(resetAt * 1000))}`
      : '';
    return {
      label,
      percent,
      detail: `${Math.round(percent)}% left${resetDetail}`,
    };
  }

  function getCardPrompt(action, isFocused, isRunning) {
    if (action === ACTIONS.LAUNCH) {
      if (isRunning) return isFocused ? 'Press Enter or click to restart instance' : 'Instance Running';
      return isFocused ? 'Press Enter or click to spawn new instance' : 'Spawn New Instance';
    }
    return isFocused ? 'Press Enter or click to switch' : 'Click to Switch';
  }

  return {
    ACTIONS,
    describeUsageWindow,
    getCardPrompt,
    normalizeStoredAction,
  };
}));
