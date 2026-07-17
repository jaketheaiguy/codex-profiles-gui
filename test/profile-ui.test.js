const assert = require('node:assert/strict');
const test = require('node:test');

const {
  ACTIONS,
  describeUsageWindow,
  getCardPrompt,
  normalizeStoredAction,
} = require('../src/profile-ui');

test('defaults persisted actions to switch and restart', () => {
  assert.equal(normalizeStoredAction(null), ACTIONS.SWITCH_RESTART);
  assert.equal(normalizeStoredAction('unexpected'), ACTIONS.SWITCH_RESTART);
});

test('keeps each supported persisted action', () => {
  assert.equal(normalizeStoredAction(ACTIONS.SWITCH), ACTIONS.SWITCH);
  assert.equal(normalizeStoredAction(ACTIONS.LAUNCH), ACTIONS.LAUNCH);
});

test('describes remaining usage and its reset time', () => {
  const result = describeUsageWindow(
    '5 hour',
    { left_percent: 71, reset_at: 1784820495 },
    new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }),
  );

  assert.equal(result.label, '5 hour');
  assert.equal(result.percent, 71);
  assert.match(result.detail, /^71% left · resets /);
});

test('clamps malformed usage percentages to the visible range', () => {
  assert.equal(describeUsageWindow('Weekly', { left_percent: 180 }).percent, 100);
  assert.equal(describeUsageWindow('Weekly', { left_percent: -12 }).percent, 0);
  assert.equal(describeUsageWindow('Weekly', { left_percent: 'bad' }).percent, 0);
});

test('card prompts reflect keyboard focus and launch status', () => {
  assert.equal(getCardPrompt(ACTIONS.SWITCH, false, false), 'Click to Switch');
  assert.equal(getCardPrompt(ACTIONS.SWITCH, true, false), 'Press Enter or click to switch');
  assert.equal(getCardPrompt(ACTIONS.LAUNCH, false, true), 'Instance Running');
  assert.equal(getCardPrompt(ACTIONS.LAUNCH, true, false), 'Press Enter or click to spawn new instance');
  assert.equal(getCardPrompt(ACTIONS.LAUNCH, true, true), 'Press Enter or click to restart instance');
});
