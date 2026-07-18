const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { ProfileInstanceManager } = require('../src/lib/profile-instances');

async function makeFixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'codex-profile-manager-'));
  const codexHome = path.join(root, 'global-codex-home');
  const profilesDir = path.join(codexHome, 'profiles');
  const userData = path.join(root, 'manager-data');
  await fs.mkdir(profilesDir, { recursive: true });
  await fs.writeFile(
    path.join(profilesDir, 'work-plus.json'),
    JSON.stringify({ auth_mode: 'chatgpt', tokens: { access_token: 'test-only' } }),
  );
  await fs.writeFile(path.join(codexHome, 'config.toml'), 'model = "gpt-5"\n');
  await fs.writeFile(path.join(codexHome, '.codex-global-state.json'), '{"workspace":"main"}\n');
  await fs.mkdir(path.join(codexHome, 'sessions'), { recursive: true });
  await fs.writeFile(path.join(codexHome, 'sessions', 'existing.jsonl'), '{"id":"seed"}\n');
  return { root, codexHome, profilesDir, userData };
}

test('launch creates isolated Codex and browser homes and persists the tracked PID', async (t) => {
  const fixture = await makeFixture();
  t.after(() => fs.rm(fixture.root, { recursive: true, force: true }));
  let spawnRequest;
  const manager = new ProfileInstanceManager({
    userDataPath: fixture.userData,
    codexHomePath: fixture.codexHome,
    resolveAppExecutable: async () => 'C:\\Program Files\\OpenAI\\ChatGPT.exe',
    spawnProcess: async (request) => {
      spawnRequest = request;
      return { pid: 4242 };
    },
    isProcessRunning: async (pid) => pid === 4242,
    killProcessTree: async () => {},
  });

  const launched = await manager.launch({ id: 'work-plus', label: 'Work' });
  const auth = JSON.parse(await fs.readFile(path.join(launched.codexHome, 'auth.json'), 'utf8'));
  const config = await fs.readFile(path.join(launched.codexHome, 'config.toml'), 'utf8');
  const registry = JSON.parse(await fs.readFile(path.join(fixture.userData, 'instances.json'), 'utf8'));

  assert.equal(auth.auth_mode, 'chatgpt');
  assert.equal(config, 'model = "gpt-5"\n');
  assert.equal(spawnRequest.env.CODEX_HOME, launched.codexHome);
  assert.deepEqual(spawnRequest.args, ['--user-data-dir=' + launched.browserData]);
  assert.equal(registry.instances['work-plus'].pid, 4242);
  assert.equal(registry.instances['work-plus'].label, 'Work');
  assert.equal(registry.instances['work-plus'].browserData, launched.browserData);
  assert.equal(registry.instances['work-plus'].workspacePath, launched.workspacePath);
  assert.equal(launched.workspacePath, fixture.codexHome);
});

test('reports only live tracked profile instances', async (t) => {
  const fixture = await makeFixture();
  t.after(() => fs.rm(fixture.root, { recursive: true, force: true }));
  await fs.mkdir(fixture.userData, { recursive: true });
  await fs.writeFile(path.join(fixture.userData, 'instances.json'), JSON.stringify({
    instances: {
      'work-plus': { pid: 100, label: 'Work', browserData: 'work-browser-data' },
      'old-plus': { pid: 101, label: 'Old', browserData: 'old-browser-data' },
    },
  }));
  const inspectedBrowserData = {};
  const manager = new ProfileInstanceManager({
    userDataPath: fixture.userData,
    codexHomePath: fixture.codexHome,
    isProcessRunning: async (pid, instance) => {
      inspectedBrowserData[pid] = instance.browserData;
      return pid === 100;
    },
  });

  const statuses = await manager.getStatuses();

  assert.deepEqual(statuses, {
    'work-plus': { isRunning: true, pid: 100, label: 'Work', workspacePath: '' },
  });
  assert.deepEqual(inspectedBrowserData, {
    100: 'work-browser-data',
    101: 'old-browser-data',
  });
});

test('removes a tracked instance when its visible Codex window has closed', async (t) => {
  const fixture = await makeFixture();
  t.after(() => fs.rm(fixture.root, { recursive: true, force: true }));
  await fs.mkdir(fixture.userData, { recursive: true });
  await fs.writeFile(path.join(fixture.userData, 'instances.json'), JSON.stringify({
    instances: {
      'work-plus': { pid: 4242, label: 'Work', browserData: 'C:\\tracked-window', executable: 'C:\\Codex.exe' },
    },
  }));
  const manager = new ProfileInstanceManager({
    userDataPath: fixture.userData,
    codexHomePath: fixture.codexHome,
    isProcessRunning: async () => false,
  });

  assert.deepEqual(await manager.getStatuses(), {});
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(fixture.userData, 'instances.json'), 'utf8')).instances, {});
});

test('launch uses the configured shared workspace while keeping per-profile auth isolated', async (t) => {
  const fixture = await makeFixture();
  t.after(() => fs.rm(fixture.root, { recursive: true, force: true }));
  const sharedWorkspace = path.join(fixture.root, 'shared-workspace');
  await fs.mkdir(path.join(sharedWorkspace, 'sessions'), { recursive: true });
  await fs.writeFile(path.join(sharedWorkspace, '.codex-global-state.json'), '{"workspace":"shared"}\n');
  await fs.writeFile(path.join(sharedWorkspace, 'config.toml'), 'model = "gpt-5-mini"\n');
  await fs.writeFile(path.join(sharedWorkspace, 'sessions', 'shared.jsonl'), '{"id":"shared"}\n');
  const manager = new ProfileInstanceManager({
    userDataPath: fixture.userData,
    codexHomePath: fixture.codexHome,
    resolveAppExecutable: async () => 'C:\\Program Files\\OpenAI\\ChatGPT.exe',
    spawnProcess: async () => ({ pid: 4242 }),
    isProcessRunning: async () => true,
    killProcessTree: async () => {},
  });

  await manager.setWorkspace({ id: 'work-plus', label: 'Work' }, sharedWorkspace);
  const launched = await manager.launch({ id: 'work-plus', label: 'Work' });

  assert.equal(launched.workspacePath, sharedWorkspace);
  assert.equal(
    await fs.readFile(path.join(launched.codexHome, '.codex-global-state.json'), 'utf8'),
    '{"workspace":"shared"}\n',
  );
  assert.equal(
    await fs.readFile(path.join(launched.codexHome, 'config.toml'), 'utf8'),
    'model = "gpt-5-mini"\n',
  );
  assert.equal(
    await fs.readFile(path.join(launched.codexHome, 'sessions', 'shared.jsonl'), 'utf8'),
    '{"id":"shared"}\n',
  );
  const auth = JSON.parse(await fs.readFile(path.join(launched.codexHome, 'auth.json'), 'utf8'));
  assert.equal(auth.auth_mode, 'chatgpt');
});

test('workspace options include current, suggested, saved, and tracked workspaces', async (t) => {
  const fixture = await makeFixture();
  t.after(() => fs.rm(fixture.root, { recursive: true, force: true }));
  const trackedWorkspace = path.join(fixture.root, 'tracked-workspace');
  const savedWorkspace = path.join(fixture.root, 'saved-workspace');
  await fs.mkdir(trackedWorkspace, { recursive: true });
  await fs.mkdir(savedWorkspace, { recursive: true });
  await fs.mkdir(fixture.userData, { recursive: true });
  await fs.writeFile(path.join(fixture.userData, 'instances.json'), JSON.stringify({
    instances: {
      'other-plus': {
        pid: 101,
        label: 'Other',
        browserData: 'browser',
        executable: 'app.exe',
        workspacePath: trackedWorkspace,
      },
    },
  }));
  const manager = new ProfileInstanceManager({
    userDataPath: fixture.userData,
    codexHomePath: fixture.codexHome,
  });

  await manager.setWorkspace({ id: 'work-plus', label: 'Work' }, savedWorkspace);
  const options = await manager.getWorkspaceOptions({ id: 'work-plus', label: 'Work' });

  assert.equal(options.selectedWorkspacePath, savedWorkspace);
  assert.equal(options.suggestedWorkspacePath, manager.getSuggestedWorkspacePath('work-plus', 'Work'));
  assert.ok(options.workspaces.some((workspace) => workspace.path === fixture.codexHome && workspace.kind === 'default'));
  assert.ok(options.workspaces.some((workspace) => workspace.path === savedWorkspace && workspace.kind === 'saved'));
  assert.ok(options.workspaces.some((workspace) => workspace.path === trackedWorkspace && workspace.kind === 'tracked'));
  assert.ok(options.workspaces.some((workspace) => workspace.path === options.suggestedWorkspacePath && workspace.kind === 'suggested'));
});

test('profiles use the default workspace unless a saved workspace is selected', async (t) => {
  const fixture = await makeFixture();
  t.after(() => fs.rm(fixture.root, { recursive: true, force: true }));
  const manager = new ProfileInstanceManager({
    userDataPath: fixture.userData,
    codexHomePath: fixture.codexHome,
  });

  const defaultSelection = await manager.getWorkspaceSelection({ id: 'work-plus', label: 'Work Plus' });

  assert.equal(defaultSelection.workspacePath, fixture.codexHome);
  assert.equal(defaultSelection.workspaceButtonTooltip, 'Default Workspace');
  assert.equal(defaultSelection.isDefaultWorkspace, true);

  const customWorkspace = path.join(fixture.root, 'custom-workspace');
  await fs.mkdir(customWorkspace, { recursive: true });
  await manager.setWorkspace({ id: 'work-plus', label: 'Work Plus' }, customWorkspace);

  const customSelection = await manager.getWorkspaceSelection({ id: 'work-plus', label: 'Work Plus' });

  assert.equal(customSelection.workspacePath, customWorkspace);
  assert.equal(customSelection.workspaceButtonTooltip, customWorkspace);
  assert.equal(customSelection.isDefaultWorkspace, false);
});

test('kills only the tracked profile instance and removes it from the registry', async (t) => {
  const fixture = await makeFixture();
  t.after(() => fs.rm(fixture.root, { recursive: true, force: true }));
  await fs.mkdir(fixture.userData, { recursive: true });
  await fs.writeFile(path.join(fixture.userData, 'instances.json'), JSON.stringify({
    instances: {
      'work-plus': { pid: 111, label: 'Work', browserData: 'work-browser-data', executable: 'app.exe', workspacePath: 'C:\\workspace-a' },
      'other-plus': { pid: 222, label: 'Other', browserData: 'other-browser-data', executable: 'app.exe', workspacePath: 'C:\\workspace-b' },
    },
  }));
  const killed = [];
  const manager = new ProfileInstanceManager({
    userDataPath: fixture.userData,
    codexHomePath: fixture.codexHome,
    isProcessRunning: async (pid) => pid === 111,
    killProcessTree: async (pid) => { killed.push(pid); },
  });

  const result = await manager.kill({ id: 'work-plus', label: 'Work' });
  const registry = JSON.parse(await fs.readFile(path.join(fixture.userData, 'instances.json'), 'utf8'));

  assert.deepEqual(killed, [111]);
  assert.equal(result.killed, true);
  assert.equal(registry.instances['work-plus'], undefined);
  assert.equal(registry.instances['other-plus'].pid, 222);
});

test('requires confirmation before replacing a running tracked instance', async (t) => {
  const fixture = await makeFixture();
  t.after(() => fs.rm(fixture.root, { recursive: true, force: true }));
  let killedPid = null;
  let nextPid = 500;
  const manager = new ProfileInstanceManager({
    userDataPath: fixture.userData,
    codexHomePath: fixture.codexHome,
    resolveAppExecutable: async () => 'C:\\Program Files\\OpenAI\\ChatGPT.exe',
    spawnProcess: async () => ({ pid: nextPid++ }),
    isProcessRunning: async (pid) => pid === 500 && killedPid !== 500,
    killProcessTree: async (pid) => { killedPid = pid; },
  });

  await manager.launch({ id: 'work-plus', label: 'Work' });
  await assert.rejects(
    () => manager.launch({ id: 'work-plus', label: 'Work' }),
    (error) => error.code === 'INSTANCE_RUNNING',
  );

  const relaunched = await manager.launch(
    { id: 'work-plus', label: 'Work' },
    { restartExisting: true },
  );

  assert.equal(killedPid, 500);
  assert.equal(relaunched.pid, 501);
});

test('rejects profile ids that could escape the profile store', async (t) => {
  const fixture = await makeFixture();
  t.after(() => fs.rm(fixture.root, { recursive: true, force: true }));
  const manager = new ProfileInstanceManager({
    userDataPath: fixture.userData,
    codexHomePath: fixture.codexHome,
  });

  await assert.rejects(
    () => manager.launch({ id: '..\\auth' }),
    /invalid profile id/i,
  );
  await assert.rejects(
    () => manager.launch({ id: 'work-plus' }, { restartExisting: 'false' }),
    /restartExisting must be a boolean/i,
  );
});

test('serializes stale PID cleanup with a concurrent instance launch', async (t) => {
  const fixture = await makeFixture();
  t.after(() => fs.rm(fixture.root, { recursive: true, force: true }));
  await fs.mkdir(fixture.userData, { recursive: true });
  await fs.writeFile(path.join(fixture.userData, 'instances.json'), JSON.stringify({
    instances: {
      'old-plus': { pid: 101, label: 'Old', browserData: 'old', executable: 'old.exe' },
    },
  }));
  let releaseInspection;
  let inspectionStarted;
  let spawnStarted;
  const inspectionGate = new Promise((resolve) => { releaseInspection = resolve; });
  const inspectionReady = new Promise((resolve) => { inspectionStarted = resolve; });
  const spawnReady = new Promise((resolve) => { spawnStarted = resolve; });
  const manager = new ProfileInstanceManager({
    userDataPath: fixture.userData,
    codexHomePath: fixture.codexHome,
    resolveAppExecutable: async () => 'C:\\Program Files\\OpenAI\\ChatGPT.exe',
    spawnProcess: async () => {
      spawnStarted();
      return { pid: 500 };
    },
    isProcessRunning: async (pid) => {
      if (pid === 101) {
        inspectionStarted();
        await inspectionGate;
      }
      return false;
    },
  });

  const cleanup = manager.getStatuses();
  await inspectionReady;
  const launch = manager.launch({ id: 'work-plus', label: 'Work' });
  const spawnedBeforeCleanupFinished = await Promise.race([
    spawnReady.then(() => true),
    new Promise((resolve) => setTimeout(() => resolve(false), 30)),
  ]);
  releaseInspection();
  await Promise.all([cleanup, launch]);

  const registry = JSON.parse(await fs.readFile(path.join(fixture.userData, 'instances.json'), 'utf8'));
  assert.equal(spawnedBeforeCleanupFinished, false);
  assert.equal(registry.instances['work-plus'].pid, 500);
  assert.equal(registry.instances['old-plus'], undefined);
});

test('launch retries preparation on EBUSY by invoking killConflictingProcesses', async (t) => {
  const fixture = await makeFixture();
  t.after(() => fs.rm(fixture.root, { recursive: true, force: true }));

  let prepareCalls = 0;
  let killedConflicts = false;

  class TestInstanceManager extends ProfileInstanceManager {
    async prepareIsolatedHome(profileId, workspacePath) {
      prepareCalls++;
      if (prepareCalls === 1) {
        const error = new Error('resource busy or locked');
        error.code = 'EBUSY';
        throw error;
      }
      return super.prepareIsolatedHome(profileId, workspacePath);
    }

    async killConflictingProcesses(profileId, workspacePath) {
      killedConflicts = true;
    }
  }

  const manager = new TestInstanceManager({
    userDataPath: fixture.userData,
    codexHomePath: fixture.codexHome,
    resolveAppExecutable: async () => 'C:\\Program Files\\OpenAI\\ChatGPT.exe',
    spawnProcess: async () => ({ pid: 500 }),
    isProcessRunning: async () => false,
  });

  const launched = await manager.launch({ id: 'work-plus', label: 'Work' });

  assert.equal(prepareCalls, 2);
  assert.equal(killedConflicts, true);
  assert.equal(launched.pid, 500);
});

