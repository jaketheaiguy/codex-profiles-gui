const { execFile, spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const WORKSPACE_EXCLUSIONS = new Set(['auth.json', 'profiles']);
const WINDOWS_RESERVED_FILENAMES = new Set([
  'con', 'prn', 'aux', 'nul',
  'com1', 'com2', 'com3', 'com4', 'com5', 'com6', 'com7', 'com8', 'com9',
  'lpt1', 'lpt2', 'lpt3', 'lpt4', 'lpt5', 'lpt6', 'lpt7', 'lpt8', 'lpt9',
]);

function execFileText(executable, args) {
  return new Promise((resolve, reject) => {
    execFile(executable, args, { windowsHide: true }, (error, stdout, stderr) => {
      if (error) {
        reject(new Error(String(stderr || '').trim() || error.message));
        return;
      }
      resolve(String(stdout || '').trim());
    });
  });
}

async function killProcessesByCommandLinePattern(pattern) {
  if (process.platform !== 'win32') return;
  const escapedPattern = pattern.replace(/'/g, "''");
  try {
    await execFileText('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `Get-CimInstance Win32_Process -Filter "Name = 'ChatGPT.exe'" | Where-Object { $_.CommandLine -like '*${escapedPattern}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }`,
    ]);
  } catch (error) {
    // Ignore errors
  }
}

async function killDefaultProcesses() {
  if (process.platform !== 'win32') return;
  try {
    await execFileText('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `Get-CimInstance Win32_Process -Filter "Name = 'ChatGPT.exe'" | Where-Object { $_.CommandLine -notlike '*profile-instances*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }`,
    ]);
  } catch (error) {
    // Ignore errors
  }
}

async function resolveCodexAppExecutable() {
  if (process.platform !== 'win32') {
    throw new Error('Launching isolated Codex Desktop instances is currently supported on Windows only');
  }
  const installLocation = await execFileText('powershell.exe', [
    '-NoProfile',
    '-NonInteractive',
    '-Command',
    '(Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1 -ExpandProperty InstallLocation)',
  ]);
  if (!installLocation) throw new Error('Codex Desktop is not installed');
  const executable = path.join(installLocation, 'app', 'ChatGPT.exe');
  await fs.access(executable);
  return executable;
}

function defaultSpawnProcess({ executable, args, env }) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, {
      env,
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve({ pid: child.pid });
    });
  });
}

async function defaultIsProcessRunning(pid, instance) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  if (process.platform === 'win32') {
    if (!instance || typeof instance.browserData !== 'string' || typeof instance.executable !== 'string') {
      return false;
    }
    try {
      const processJson = await execFileText('powershell.exe', [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `$process = Get-CimInstance Win32_Process -Filter "ProcessId = ${pid}"; if ($null -eq $process) { exit 3 }; $window = Get-Process -Id $process.ProcessId -ErrorAction Stop; [pscustomobject]@{ ProcessId = $process.ProcessId; ExecutablePath = $process.ExecutablePath; CommandLine = $process.CommandLine; MainWindowHandle = [int64]$window.MainWindowHandle } | ConvertTo-Json -Compress`,
      ]);
      const runningProcess = JSON.parse(processJson);
      const executableMatches = typeof runningProcess.ExecutablePath === 'string'
        && runningProcess.ExecutablePath.toLowerCase() === instance.executable.toLowerCase();
      const commandMatches = typeof runningProcess.CommandLine === 'string'
        && runningProcess.CommandLine.toLowerCase().includes(instance.browserData.toLowerCase());
      const hasVisibleWindow = Number(runningProcess.MainWindowHandle) > 0;
      return executableMatches && commandMatches && hasVisibleWindow;
    } catch {
      return false;
    }
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

async function defaultKillProcessTree(pid) {
  if (!Number.isInteger(pid) || pid <= 0) throw new TypeError('Invalid process id');
  await execFileText('taskkill.exe', ['/PID', String(pid), '/T', '/F']);
}

function validateProfile(profile) {
  if (!profile || typeof profile.id !== 'string' || profile.id.length === 0 || profile.id.length > 255) {
    throw new TypeError('Invalid profile id');
  }
  if (profile.id.includes('\0') || path.basename(profile.id) !== profile.id || profile.id === '.' || profile.id === '..') {
    throw new TypeError('Invalid profile id');
  }
  return {
    id: profile.id,
    label: typeof profile.label === 'string' ? profile.label.slice(0, 512) : '',
  };
}

function profileKey(profileId) {
  return crypto.createHash('sha256').update(profileId).digest('hex').slice(0, 24);
}

function sanitizeWorkspaceFolderName(name) {
  const candidate = String(name || '')
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^\.+/g, '')
    .replace(/[. ]+$/g, '')
    .slice(0, 96);
  const fallback = candidate || 'workspace';
  return WINDOWS_RESERVED_FILENAMES.has(fallback.toLowerCase()) ? `${fallback}-workspace` : fallback;
}

function validateWorkspacePath(workspacePath) {
  if (typeof workspacePath !== 'string' || workspacePath.length === 0 || workspacePath.length > 32767) {
    throw new TypeError('Invalid workspace path');
  }
  if (workspacePath.includes('\0')) {
    throw new TypeError('Invalid workspace path');
  }
  const resolved = path.resolve(workspacePath);
  if (!path.isAbsolute(resolved)) {
    throw new TypeError('Workspace path must be absolute');
  }
  return resolved;
}

async function removePath(targetPath) {
  await fs.rm(targetPath, { recursive: true, force: true });
}

async function linkFile(sourcePath, destinationPath) {
  try {
    await fs.symlink(sourcePath, destinationPath, 'file');
    return;
  } catch (error) {
    if (!['EPERM', 'EEXIST', 'UNKNOWN', 'EINVAL'].includes(error.code)) throw error;
  }

  try {
    await fs.link(sourcePath, destinationPath);
  } catch (error) {
    if (error.code === 'EXDEV') {
      await fs.copyFile(sourcePath, destinationPath);
      return;
    }
    if (error.code === 'EEXIST') {
      await removePath(destinationPath);
      return linkFile(sourcePath, destinationPath);
    }
    throw error;
  }
}

async function linkEntry(sourcePath, destinationPath, entry) {
  if (entry.isDirectory()) {
    try {
      await fs.symlink(sourcePath, destinationPath, 'junction');
    } catch (error) {
      if (error.code === 'EEXIST') {
        await removePath(destinationPath);
        await fs.symlink(sourcePath, destinationPath, 'junction');
        return;
      }
      throw error;
    }
    return;
  }

  await linkFile(sourcePath, destinationPath);
}

class ProfileInstanceManager {
  constructor({
    userDataPath,
    codexHomePath = process.env.CODEX_HOME || path.join(os.homedir(), '.codex'),
    resolveAppExecutable = resolveCodexAppExecutable,
    spawnProcess = defaultSpawnProcess,
    isProcessRunning = defaultIsProcessRunning,
    killProcessTree = defaultKillProcessTree,
  } = {}) {
    if (!userDataPath) throw new TypeError('userDataPath is required');
    this.userDataPath = userDataPath;
    this.codexHomePath = codexHomePath;
    this.registryPath = path.join(userDataPath, 'instances.json');
    this.instancesPath = path.join(userDataPath, 'profile-instances');
    this.workspacesPath = path.join(userDataPath, 'profile-workspaces');
    this.workspaceSettingsPath = path.join(userDataPath, 'workspaces.json');
    this.resolveAppExecutable = resolveAppExecutable;
    this.spawnProcess = spawnProcess;
    this.isProcessRunning = isProcessRunning;
    this.killProcessTree = killProcessTree;
    this.registryQueue = Promise.resolve();
  }

  async withRegistryLock(operation) {
    const previous = this.registryQueue;
    let release;
    this.registryQueue = new Promise((resolve) => { release = resolve; });
    await previous;
    try {
      return await operation();
    } finally {
      release();
    }
  }

  async readRegistry() {
    try {
      const parsed = JSON.parse(await fs.readFile(this.registryPath, 'utf8'));
      return parsed && parsed.instances && typeof parsed.instances === 'object'
        ? parsed
        : { instances: {} };
    } catch (error) {
      if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error;
      return { instances: {} };
    }
  }

  async writeRegistry(registry) {
    await fs.mkdir(this.userDataPath, { recursive: true });
    const temporaryPath = `${this.registryPath}.${process.pid}.tmp`;
    await fs.writeFile(temporaryPath, JSON.stringify(registry, null, 2), { mode: 0o600 });
    await fs.rename(temporaryPath, this.registryPath);
  }

  async readWorkspaceSettings() {
    try {
      const parsed = JSON.parse(await fs.readFile(this.workspaceSettingsPath, 'utf8'));
      return parsed && parsed.profiles && typeof parsed.profiles === 'object'
        ? parsed
        : { profiles: {} };
    } catch (error) {
      if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error;
      return { profiles: {} };
    }
  }

  async writeWorkspaceSettings(settings) {
    await fs.mkdir(this.userDataPath, { recursive: true });
    const temporaryPath = `${this.workspaceSettingsPath}.${process.pid}.tmp`;
    await fs.writeFile(temporaryPath, JSON.stringify(settings, null, 2), { mode: 0o600 });
    await fs.rename(temporaryPath, this.workspaceSettingsPath);
  }

  getSuggestedWorkspacePath(profileId, profileLabel = '') {
    return path.join(this.workspacesPath, sanitizeWorkspaceFolderName(profileLabel || profileId));
  }

  async getWorkspacePath(profileId) {
    const settings = await this.readWorkspaceSettings();
    const selected = settings.profiles[profileId] && settings.profiles[profileId].workspacePath;
    return selected ? validateWorkspacePath(selected) : this.codexHomePath;
  }

  getWorkspaceTooltip(workspacePath) {
    return workspacePath === this.codexHomePath ? 'Default Workspace' : workspacePath;
  }

  async getWorkspaceSelection(rawProfile) {
    const profile = validateProfile(rawProfile);
    const workspacePath = await this.getWorkspacePath(profile.id);
    return {
      profileId: profile.id,
      workspacePath,
      workspaceButtonTooltip: this.getWorkspaceTooltip(workspacePath),
      isDefaultWorkspace: workspacePath === this.codexHomePath,
    };
  }

  async setWorkspace(rawProfile, workspacePath) {
    const profile = validateProfile(rawProfile);
    const validatedWorkspace = validateWorkspacePath(workspacePath);
    return this.withRegistryLock(async () => {
      const settings = await this.readWorkspaceSettings();
      settings.profiles[profile.id] = {
        workspacePath: validatedWorkspace,
        updatedAt: new Date().toISOString(),
      };
      await this.writeWorkspaceSettings(settings);
      return {
        profileId: profile.id,
        workspacePath: validatedWorkspace,
      };
    });
  }

  async getWorkspaceOptions(rawProfile) {
    const profile = validateProfile(rawProfile);
    return this.withRegistryLock(async () => {
      const registry = await this.readRegistry();
      const settings = await this.readWorkspaceSettings();
      const selectedWorkspacePath = await this.getWorkspacePath(profile.id);
      const suggestedWorkspacePath = this.getSuggestedWorkspacePath(profile.id, profile.label);
      const optionMap = new Map();
      const addOption = (workspacePath, label, kind) => {
        const validatedPath = validateWorkspacePath(workspacePath);
        if (optionMap.has(validatedPath)) return;
        optionMap.set(validatedPath, {
          path: validatedPath,
          label,
          kind,
        });
      };

      addOption(this.codexHomePath, 'Default Workspace', 'default');
      addOption(
        suggestedWorkspacePath,
        `${sanitizeWorkspaceFolderName(profile.label || profile.id)} Workspace`,
        'suggested',
      );

      for (const [profileId, config] of Object.entries(settings.profiles || {})) {
        if (!config || !config.workspacePath) continue;
        addOption(
          config.workspacePath,
          profileId === profile.id ? 'Saved Workspace' : `Saved Workspace from ${profileId}`,
          'saved',
        );
      }

      for (const [profileId, instance] of Object.entries(registry.instances || {})) {
        if (!instance || !instance.workspacePath) continue;
        addOption(
          instance.workspacePath,
          instance.label ? `Tracked Workspace from ${instance.label}` : `Tracked Workspace from ${profileId}`,
          'tracked',
        );
      }

      addOption(selectedWorkspacePath, 'Selected Workspace', 'selected');

      return {
        profileId: profile.id,
        selectedWorkspacePath,
        suggestedWorkspacePath,
        workspaces: Array.from(optionMap.values()),
      };
    });
  }

  async getStatuses() {
    return this.withRegistryLock(async () => {
      const registry = await this.readRegistry();
      const statuses = {};
      let changed = false;
      for (const [profileId, instance] of Object.entries(registry.instances)) {
        if (await this.isProcessRunning(instance.pid, instance)) {
          statuses[profileId] = {
            isRunning: true,
            pid: instance.pid,
            label: instance.label || '',
            workspacePath: instance.workspacePath || '',
          };
        } else {
          delete registry.instances[profileId];
          changed = true;
        }
      }
      if (changed) await this.writeRegistry(registry);
      return statuses;
    });
  }

  async ensureWorkspaceSeeded(workspacePath) {
    await fs.mkdir(workspacePath, { recursive: true });
    const existingEntries = await fs.readdir(workspacePath, { withFileTypes: true });
    if (existingEntries.length > 0) return;

    const sourceEntries = await fs.readdir(this.codexHomePath, { withFileTypes: true });
    for (const entry of sourceEntries) {
      if (WORKSPACE_EXCLUSIONS.has(entry.name)) continue;
      const sourcePath = path.join(this.codexHomePath, entry.name);
      const destinationPath = path.join(workspacePath, entry.name);
      if (entry.isDirectory()) {
        await fs.cp(sourcePath, destinationPath, { recursive: true, force: false, errorOnExist: false });
      } else {
        await fs.copyFile(sourcePath, destinationPath);
      }
    }
  }

  async syncWorkspaceIntoHybridHome(codexHome, workspacePath) {
    await fs.mkdir(codexHome, { recursive: true });
    const existingEntries = await fs.readdir(codexHome, { withFileTypes: true });
    for (const entry of existingEntries) {
      if (entry.name === 'auth.json') continue;
      await removePath(path.join(codexHome, entry.name));
    }

    const workspaceEntries = await fs.readdir(workspacePath, { withFileTypes: true });
    for (const entry of workspaceEntries) {
      if (WORKSPACE_EXCLUSIONS.has(entry.name)) continue;
      const sourcePath = path.join(workspacePath, entry.name);
      const destinationPath = path.join(codexHome, entry.name);
      await linkEntry(sourcePath, destinationPath, entry);
    }
  }

  async prepareIsolatedHome(profileId, workspacePath) {
    const key = profileKey(profileId);
    const root = path.join(this.instancesPath, key);
    const codexHome = path.join(root, 'codex-home');
    const browserData = path.join(root, 'browser-data');
    const sourceAuth = path.join(this.codexHomePath, 'profiles', `${profileId}.json`);
    await fs.mkdir(browserData, { recursive: true });
    await this.ensureWorkspaceSeeded(workspacePath);
    await this.syncWorkspaceIntoHybridHome(codexHome, workspacePath);
    await fs.copyFile(sourceAuth, path.join(codexHome, 'auth.json'));
    await fs.chmod(path.join(codexHome, 'auth.json'), 0o600);
    return { codexHome, browserData, workspacePath };
  }

  async killConflictingProcesses(profileId, workspacePath) {
    const key = profileKey(profileId);
    const browserData = path.join(this.instancesPath, key, 'browser-data');
    
    // 1. Kill any processes for the current profile matching its browserData path
    await killProcessesByCommandLinePattern(browserData);

    // 2. Kill other profiles sharing the same workspace
    const settings = await this.readWorkspaceSettings();
    for (const [otherProfileId, config] of Object.entries(settings.profiles || {})) {
      if (config && config.workspacePath === workspacePath) {
        const otherKey = profileKey(otherProfileId);
        const otherBrowserData = path.join(this.instancesPath, otherKey, 'browser-data');
        await killProcessesByCommandLinePattern(otherBrowserData);
      }
    }

    // 3. If the workspace path is the default workspace path, kill default ChatGPT processes
    if (workspacePath === this.codexHomePath) {
      await killDefaultProcesses();
    }
  }

  async kill(rawProfile) {
    const profile = validateProfile(rawProfile);
    return this.withRegistryLock(async () => {
      const registry = await this.readRegistry();
      const existing = registry.instances[profile.id];
      
      const key = profileKey(profile.id);
      const browserData = path.join(this.instancesPath, key, 'browser-data');
      
      // Proactively clean up any matching process instances
      await killProcessesByCommandLinePattern(browserData);

      if (existing) {
        if (await this.isProcessRunning(existing.pid, existing)) {
          try {
            await this.killProcessTree(existing.pid);
          } catch (error) {
            // Ignore error
          }
        }
        delete registry.instances[profile.id];
        await this.writeRegistry(registry);
      }
      return {
        success: true,
        killed: existing ? true : false,
        pid: existing ? existing.pid : null,
      };
    });
  }

  async launch(rawProfile, { restartExisting = false } = {}) {
    if (typeof restartExisting !== 'boolean') {
      throw new TypeError('restartExisting must be a boolean');
    }
    const profile = validateProfile(rawProfile);
    return this.withRegistryLock(async () => {
      const registry = await this.readRegistry();
      const existing = registry.instances[profile.id];
      const workspacePath = await this.getWorkspacePath(profile.id);
      const key = profileKey(profile.id);
      const browserData = path.join(this.instancesPath, key, 'browser-data');

      if (existing && await this.isProcessRunning(existing.pid, existing)) {
        if (!restartExisting) {
          const error = new Error('A tracked Codex instance is already running for this profile');
          error.code = 'INSTANCE_RUNNING';
          error.pid = existing.pid;
          throw error;
        }
        try {
          await this.killProcessTree(existing.pid);
        } catch (error) {
          // Ignore error
        }
        await killProcessesByCommandLinePattern(browserData);
      } else {
        // Even if not tracked/detected as running, clean up any residual processes
        await killProcessesByCommandLinePattern(browserData);
      }

      let prepared = false;
      let attempts = 0;
      let codexHome, finalBrowserData;
      while (!prepared && attempts < 2) {
        try {
          const prep = await this.prepareIsolatedHome(profile.id, workspacePath);
          codexHome = prep.codexHome;
          finalBrowserData = prep.browserData;
          prepared = true;
        } catch (error) {
          attempts++;
          const isLockError = error.code === 'EBUSY' || error.code === 'EPERM' || 
                              String(error.message).toLowerCase().includes('busy') || 
                              String(error.message).toLowerCase().includes('locked');
          if (attempts < 2 && isLockError) {
            // Kill conflicting processes and wait briefly before retrying
            await this.killConflictingProcesses(profile.id, workspacePath);
            await new Promise((resolve) => setTimeout(resolve, 800));
            continue;
          }
          throw error;
        }
      }

      const executable = await this.resolveAppExecutable();
      const processResult = await this.spawnProcess({
        executable,
        args: [`--user-data-dir=${finalBrowserData}`],
        env: { ...process.env, CODEX_HOME: codexHome },
      });
      if (!processResult || !Number.isInteger(processResult.pid) || processResult.pid <= 0) {
        throw new Error('Codex Desktop did not return a process id');
      }

      registry.instances[profile.id] = {
        pid: processResult.pid,
        label: profile.label,
        executable,
        browserData: finalBrowserData,
        workspacePath,
        launchedAt: new Date().toISOString(),
      };
      await this.writeRegistry(registry);
      return {
        success: true,
        pid: processResult.pid,
        profileId: profile.id,
        codexHome,
        browserData: finalBrowserData,
        workspacePath,
      };
    });
  }
}

module.exports = {
  ProfileInstanceManager,
  resolveCodexAppExecutable,
};
