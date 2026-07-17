const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

function getCurrentAuthPath(homeDir = os.homedir()) {
  return path.join(homeDir, '.codex', 'auth.json');
}

function emailFromIdToken(idToken) {
  if (typeof idToken !== 'string') return '';
  const parts = idToken.split('.');
  if (parts.length !== 3 || !parts[1]) return '';
  try {
    const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return typeof claims.email === 'string' ? claims.email.trim() : '';
  } catch {
    return '';
  }
}

async function readCurrentSessionEmail({ authPath = getCurrentAuthPath() } = {}) {
  try {
    const auth = JSON.parse(await fs.readFile(authPath, 'utf8'));
    return emailFromIdToken(auth?.tokens?.id_token);
  } catch {
    return '';
  }
}

module.exports = { emailFromIdToken, getCurrentAuthPath, readCurrentSessionEmail };
