const fs = require('node:fs/promises');
const path = require('node:path');

class UserPreferences {
  constructor({ userDataPath }) {
    if (!userDataPath) throw new TypeError('userDataPath is required');
    this.filePath = path.join(userDataPath, 'preferences.json');
  }

  async read() {
    try {
      const preferences = JSON.parse(await fs.readFile(this.filePath, 'utf8'));
      return preferences && typeof preferences === 'object' ? preferences : {};
    } catch (error) {
      if (error.code === 'ENOENT' || error instanceof SyntaxError) return {};
      throw error;
    }
  }

  async getAction() {
    const preferences = await this.read();
    return typeof preferences.action === 'string' ? preferences.action : '';
  }

  async setAction(action) {
    if (typeof action !== 'string' || action.length === 0 || action.length > 64) {
      throw new TypeError('Invalid action preference');
    }
    const preferences = await this.read();
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    await fs.writeFile(this.filePath, JSON.stringify({ ...preferences, action }, null, 2), { mode: 0o600 });
    return action;
  }
}

module.exports = { UserPreferences };
