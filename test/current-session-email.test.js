const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { readCurrentSessionEmail } = require('../src/lib/current-session-email');

function jwtWithPayload(payload) {
  return `header.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.signature`;
}

test('reads the current session email from the id token in auth.json', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'codex-session-email-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const authPath = path.join(root, 'auth.json');
  await fs.writeFile(authPath, JSON.stringify({
    tokens: { id_token: jwtWithPayload({ email: 'current@example.com' }) },
  }));

  assert.equal(await readCurrentSessionEmail({ authPath }), 'current@example.com');
});

test('returns an empty string for a missing or malformed auth token', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'codex-session-email-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const authPath = path.join(root, 'auth.json');
  await fs.writeFile(authPath, JSON.stringify({ tokens: { id_token: 'not-a-jwt' } }));

  assert.equal(await readCurrentSessionEmail({ authPath }), '');
  assert.equal(await readCurrentSessionEmail({ authPath: path.join(root, 'missing.json') }), '');
});
