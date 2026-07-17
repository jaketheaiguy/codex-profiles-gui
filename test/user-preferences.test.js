const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { UserPreferences } = require('../src/lib/user-preferences');

test('persists the action outside the project directory in Electron user data', async (t) => {
  const userDataPath = await fs.mkdtemp(path.join(os.tmpdir(), 'codex-profiles-preferences-'));
  t.after(() => fs.rm(userDataPath, { recursive: true, force: true }));
  const preferences = new UserPreferences({ userDataPath });

  assert.equal(await preferences.getAction(), '');
  await preferences.setAction('launch');
  assert.equal(await preferences.getAction(), 'launch');
  assert.equal(JSON.parse(await fs.readFile(path.join(userDataPath, 'preferences.json'), 'utf8')).action, 'launch');
});
