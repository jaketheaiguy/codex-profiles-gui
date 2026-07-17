const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

const { shortcutPaths } = require('../src/scripts/create-shortcut');

test('generates each platform launcher beneath the project shortcuts folder', () => {
  const root = path.join('C:', 'project', 'codex-profiles');

  assert.match(shortcutPaths(root, 'win32').launcher, /shortcuts[\\/]windows[\\/]Codex Profiles\.lnk$/);
  assert.match(shortcutPaths(root, 'darwin').launcher, /shortcuts[\\/]macos[\\/]Codex Profiles\.command$/);
  assert.match(shortcutPaths(root, 'linux').launcher, /shortcuts[\\/]linux[\\/]codex-profiles-gui\.desktop$/);
});
