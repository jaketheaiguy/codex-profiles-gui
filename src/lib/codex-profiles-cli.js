const { execFile } = require('node:child_process');
const path = require('node:path');

function resolveLocalCliExecutable({
  platform = process.platform,
  arch = process.arch,
  resolve = require.resolve,
} = {}) {
  const packageName = `codex-profiles-${platform}-${arch}`;
  const packageJsonPath = resolve(`${packageName}/package.json`);
  const executableName = platform === 'win32' ? 'codex-profiles.exe' : 'codex-profiles';
  return path.join(path.dirname(packageJsonPath), 'bin', executableName);
}

function execFileResult(executable, args, options, allowNonZero = false) {
  return new Promise((resolve, reject) => {
    execFile(executable, args, options, (error, stdout, stderr) => {
      if (error && !allowNonZero) {
        const detail = String(stderr || '').trim() || error.message;
        const cliError = new Error(detail);
        cliError.code = error.code;
        reject(cliError);
        return;
      }
      resolve({ stdout: String(stdout || '').trim(), stderr: String(stderr || '').trim() });
    });
  });
}

function validateText(value, name) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 512 || value.includes('\0')) {
    throw new TypeError(`Invalid ${name}`);
  }
  return value;
}

function selectorArgs({ label, id } = {}) {
  if (label) return ['--label', validateText(label, 'profile label')];
  if (id) {
    validateText(id, 'profile id');
    if (path.basename(id) !== id || id === '.' || id === '..') {
      throw new TypeError('Invalid profile id');
    }
    return ['--id', id];
  }
  throw new TypeError('A profile label or id is required');
}

function parseProfilesJson(stdout, operation) {
  let data;
  try {
    data = JSON.parse(stdout);
  } catch {
    throw new Error(`codex-profiles returned invalid JSON for ${operation}`);
  }
  if (!data || !Array.isArray(data.profiles)) {
    throw new Error(`codex-profiles returned an invalid profile list for ${operation}`);
  }
  return data;
}

function parseProfileJson(stdout, operation) {
  let data;
  try {
    data = JSON.parse(stdout);
  } catch {
    throw new Error(`codex-profiles returned invalid JSON for ${operation}`);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error(`codex-profiles returned an invalid profile payload for ${operation}`);
  }
  return data;
}

class CodexProfilesCli {
  constructor({ executable, env = process.env, run } = {}) {
    this.executable = executable || resolveLocalCliExecutable();
    this.env = {
      ...env,
      CODEX_PROFILES_COMMAND: 'codex-profiles',
      CODEX_PROFILES_MANAGED_BY_NPM: '1',
    };
    this.run = run || ((args) => execFileResult(this.executable, args, {
      env: this.env,
      timeout: 45_000,
      windowsHide: true,
      maxBuffer: 2 * 1024 * 1024,
    }, args[0] === '--version'));
  }

  async version() {
    const { stdout, stderr = '' } = await this.run(['--version']);
    const match = `${stdout}\n${stderr}`.match(/(?:codex-profiles\s+)?(\d+\.\d+\.\d+)/);
    if (!match) throw new Error('Unable to determine the bundled codex-profiles version');
    return { version: match[1] };
  }

  async list() {
    const { stdout } = await this.run(['list', '--json']);
    return parseProfilesJson(stdout, 'list');
  }

  async statusAll() {
    const { stdout } = await this.run(['status', '--all', '--json']);
    return parseProfilesJson(stdout, 'status');
  }

  async status(selector) {
    const { stdout } = await this.run(['status', ...selectorArgs(selector), '--json']);
    return parseProfileJson(stdout, 'status');
  }

  async load(selector) {
    await this.run(['load', ...selectorArgs(selector)]);
    return { success: true };
  }

  async save({ label } = {}) {
    await this.run(['save', '--label', validateText(label, 'profile label')]);
    return { success: true };
  }

  async delete(selector) {
    await this.run(['delete', '--yes', ...selectorArgs(selector)]);
    return { success: true };
  }
}

module.exports = {
  CodexProfilesCli,
  resolveLocalCliExecutable,
  selectorArgs,
};
