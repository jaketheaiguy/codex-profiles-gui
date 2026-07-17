const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const {
  backupSavedProfile,
  restoreSavedProfile,
} = require('../lib/current-session-profile');

async function makeProfilesFixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'codex-current-session-'));
  const profilesDir = path.join(root, '.codex', 'profiles');
  await fs.mkdir(profilesDir, { recursive: true });
  return { root, profilesDir };
}

test('restores a previously saved hidden temp profile after probing the current session', async (t) => {
  const fixture = await makeProfilesFixture();
  t.after(() => fs.rm(fixture.root, { recursive: true, force: true }));
  const tempProfileId = 'saved-temp';
  const previousIndex = {
    version: 3,
    profiles: {
      [tempProfileId]: { id: tempProfileId, label: '_codex-profiles-gui-temp', email: 'saved@example.com' },
      claw: { id: 'claw', label: 'claw', email: 'claw@example.com' },
    },
  };
  const previousProfileJson = JSON.stringify({ auth_mode: 'chatgpt', email: 'saved@example.com' });
  await fs.writeFile(path.join(fixture.profilesDir, 'profiles.json'), JSON.stringify(previousIndex), 'utf8');
  await fs.writeFile(path.join(fixture.profilesDir, `${tempProfileId}.json`), previousProfileJson, 'utf8');
  await fs.writeFile(path.join(fixture.profilesDir, 'new-temp.json'), '{"email":"live@example.com"}', 'utf8');

  const backup = await backupSavedProfile({
    profilesDir: fixture.profilesDir,
    statusSnapshot: {
      profiles: [
        { id: tempProfileId, label: '_codex-profiles-gui-temp', email: 'saved@example.com' },
      ],
    },
    label: '_codex-profiles-gui-temp',
  });

  await fs.writeFile(path.join(fixture.profilesDir, 'profiles.json'), JSON.stringify({
    version: 3,
    profiles: {
      'new-temp': { id: 'new-temp', label: '_codex-profiles-gui-temp', email: 'live@example.com' },
    },
  }), 'utf8');

  await restoreSavedProfile(backup);

  assert.equal(await fs.readFile(path.join(fixture.profilesDir, `${tempProfileId}.json`), 'utf8'), previousProfileJson);
  await assert.rejects(
    () => fs.access(path.join(fixture.profilesDir, 'new-temp.json')),
    /ENOENT/,
  );
  assert.deepEqual(
    JSON.parse(await fs.readFile(path.join(fixture.profilesDir, 'profiles.json'), 'utf8')),
    previousIndex,
  );
});

test('removes the temporary hidden profile when none existed before probing', async (t) => {
  const fixture = await makeProfilesFixture();
  t.after(() => fs.rm(fixture.root, { recursive: true, force: true }));
  const previousIndex = {
    version: 3,
    profiles: {
      claw: { id: 'claw', label: 'claw', email: 'claw@example.com' },
    },
  };
  await fs.writeFile(path.join(fixture.profilesDir, 'profiles.json'), JSON.stringify(previousIndex), 'utf8');
  await fs.writeFile(path.join(fixture.profilesDir, 'new-temp.json'), '{"email":"live@example.com"}', 'utf8');

  const backup = await backupSavedProfile({
    profilesDir: fixture.profilesDir,
    statusSnapshot: { profiles: [{ id: 'claw', label: 'claw', email: 'claw@example.com' }] },
    label: '_codex-profiles-gui-temp',
  });

  await fs.writeFile(path.join(fixture.profilesDir, 'profiles.json'), JSON.stringify({
    version: 3,
    profiles: {
      claw: { id: 'claw', label: 'claw', email: 'claw@example.com' },
      'new-temp': { id: 'new-temp', label: '_codex-profiles-gui-temp', email: 'live@example.com' },
    },
  }), 'utf8');

  await restoreSavedProfile(backup);

  await assert.rejects(
    () => fs.access(path.join(fixture.profilesDir, 'new-temp.json')),
    /ENOENT/,
  );
  assert.deepEqual(
    JSON.parse(await fs.readFile(path.join(fixture.profilesDir, 'profiles.json'), 'utf8')),
    previousIndex,
  );
});
