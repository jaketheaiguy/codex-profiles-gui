const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

const {
  CodexProfilesCli,
  resolveLocalCliExecutable,
} = require('../src/lib/codex-profiles-cli');

test('resolves the codex-profiles executable from this project', () => {
  const executable = resolveLocalCliExecutable();

  assert.match(executable, /node_modules[\\/]codex-profiles-/);
  assert.equal(path.isAbsolute(executable), true);
});

test('resolves to app.asar.unpacked when resolved within app.asar archive', () => {
  const mockResolve = () => 'C:\\Program Files\\Codex Profile Manager\\resources\\app.asar\\node_modules\\codex-profiles-win32-x64\\package.json';
  const executable = resolveLocalCliExecutable({
    platform: 'win32',
    arch: 'x64',
    resolve: mockResolve,
  });

  assert.equal(
    executable,
    'C:\\Program Files\\Codex Profile Manager\\resources\\app.asar.unpacked\\node_modules\\codex-profiles-win32-x64\\bin\\codex-profiles.exe'
  );
});

test('runs the locally installed CLI without a global npm bin on PATH', async () => {
  const cli = new CodexProfilesCli({
    env: { ...process.env, PATH: 'C:\\Windows\\System32' },
  });

  const result = await cli.version();

  assert.equal(result.version, '0.3.0');
});

test('status returns the usage payload for every profile', async () => {
  const cli = new CodexProfilesCli({
    run: async (args) => {
      assert.deepEqual(args, ['status', '--all', '--json']);
      return {
        stdout: JSON.stringify({
          profiles: [{
            id: 'work-plus',
            usage: {
              state: 'ok',
              buckets: [{
                id: 'codex',
                five_hour: { left_percent: 71, reset_at: 1784820495 },
                weekly: null,
              }],
            },
          }],
        }),
      };
    },
  });

  const result = await cli.statusAll();

  assert.equal(result.profiles[0].usage.buckets[0].five_hour.left_percent, 71);
});

test('status can target a specific saved profile', async () => {
  const cli = new CodexProfilesCli({
    run: async (args) => {
      assert.deepEqual(args, ['status', '--label', 'claw', '--json']);
      return {
        stdout: JSON.stringify({
          id: 'clawzoidbot@gmail.com-plus',
          label: 'claw',
          email: 'clawzoidbot@gmail.com',
        }),
      };
    },
  });

  const result = await cli.status({ label: 'claw' });

  assert.equal(result.email, 'clawzoidbot@gmail.com');
});

test('passes profile labels as process arguments instead of shell text', async () => {
  let receivedArgs;
  const cli = new CodexProfilesCli({
    run: async (args) => {
      receivedArgs = args;
      return { stdout: '' };
    },
  });

  await cli.load({ label: 'work & taskkill /F /IM Codex.exe' });

  assert.deepEqual(receivedArgs, [
    'load',
    '--label',
    'work & taskkill /F /IM Codex.exe',
  ]);
});

test('rejects invalid profile selectors at the IPC boundary', async () => {
  const cli = new CodexProfilesCli({ run: async () => ({ stdout: '' }) });

  await assert.rejects(() => cli.load({ label: '' }), /label or id/i);
  await assert.rejects(() => cli.load({ id: '../auth.json' }), /invalid profile id/i);
});
