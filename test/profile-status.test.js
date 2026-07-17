const assert = require('node:assert/strict');
const test = require('node:test');

const { mergeProfileStatus } = require('../src/lib/profile-status');

test('associates an unsaved current session with its matching saved profile', () => {
  const profiles = mergeProfileStatus({
    savedProfiles: [
      { id: 'jake-plus', label: 'jake', email: 'jake@example.com', plan: 'Plus', is_saved: true },
      { id: 'claw-plus', label: 'claw', email: 'claw@example.com', plan: 'Plus', is_saved: true },
    ],
    statusProfiles: [
      {
        id: null,
        label: null,
        email: 'jake@example.com',
        plan: 'Plus',
        is_current: true,
        is_saved: false,
        usage: { state: 'ok' },
      },
      { id: 'claw-plus', label: 'claw', email: 'claw@example.com', plan: 'Plus', is_current: false },
    ],
    hiddenLabel: '_codex-profiles-gui-temp',
  });

  assert.deepEqual(profiles.map((profile) => profile.id), ['jake-plus', 'claw-plus']);
  assert.equal(profiles[0].label, 'jake');
  assert.equal(profiles[0].is_current, true);
  assert.deepEqual(profiles[0].usage, { state: 'ok' });
});

test('never exposes the hidden temporary profile', () => {
  const profiles = mergeProfileStatus({
    savedProfiles: [
      { id: 'temp-plus', label: '_codex-profiles-gui-temp', email: 'jake@example.com' },
      { id: 'claw-plus', label: 'claw', email: 'claw@example.com' },
    ],
    statusProfiles: [],
    hiddenLabel: '_codex-profiles-gui-temp',
  });

  assert.deepEqual(profiles.map((profile) => profile.label), ['claw']);
});
