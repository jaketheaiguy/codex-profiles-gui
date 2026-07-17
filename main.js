const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const { execFile } = require('node:child_process');
const path = require('node:path');

const { CodexProfilesCli } = require('./lib/codex-profiles-cli');
const {
  backupSavedProfile,
  restoreSavedProfile,
} = require('./lib/current-session-profile');
const { mergeProfileStatus } = require('./lib/profile-status');
const { ProfileInstanceManager } = require('./lib/profile-instances');

let mainWindow;
const TEMP_PROFILE_LABEL = '_codex-profiles-gui-temp';

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 680,
    height: 760,
    minWidth: 520,
    minHeight: 600,
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    autoHideMenuBar: true,
    title: 'Codex Profile Manager',
  });

  mainWindow.loadFile('index.html');
}

function execFileSafe(executable, args, { ignoreFailure = false } = {}) {
  return new Promise((resolve, reject) => {
    execFile(executable, args, { windowsHide: true }, (error, stdout, stderr) => {
      if (error && !ignoreFailure) {
        reject(new Error(String(stderr || '').trim() || error.message));
        return;
      }
      resolve({ stdout: String(stdout || '').trim(), stderr: String(stderr || '').trim() });
    });
  });
}

function success(value = {}) {
  return { success: true, ...value };
}

function failure(error) {
  return {
    success: false,
    error: error instanceof Error ? error.message : String(error),
    code: error && error.code ? String(error.code) : undefined,
  };
}

function registerIpcHandlers(cli, instances) {
  ipcMain.handle('get-cli-info', async () => {
    try {
      return success({ packageName: 'codex-profiles', ...(await cli.version()) });
    } catch (error) {
      return failure(error);
    }
  });

  ipcMain.handle('get-profile-status', async () => {
    try {
      const status = await cli.statusAll();
      const savedProfiles = await cli.list();
      let currentSessionEmail = '';
      const tempProfileBackup = await backupSavedProfile({
        statusSnapshot: status,
        label: TEMP_PROFILE_LABEL,
      });
      try {
        await cli.save({ label: TEMP_PROFILE_LABEL });
        const currentStatus = await cli.status({ label: TEMP_PROFILE_LABEL });
        currentSessionEmail = typeof currentStatus.email === 'string' ? currentStatus.email : '';
      } catch {
        currentSessionEmail = '';
      } finally {
        await restoreSavedProfile(tempProfileBackup);
      }

      const visibleProfiles = [];
      const profilesWithStatus = mergeProfileStatus({
        statusProfiles: status.profiles,
        savedProfiles: savedProfiles.profiles,
        hiddenLabel: TEMP_PROFILE_LABEL,
      });
      for (const profile of profilesWithStatus) {
        const workspaceSelection = await instances.getWorkspaceSelection({
          id: profile.id,
          label: profile.label || '',
        });
        visibleProfiles.push({
          ...profile,
          workspacePath: workspaceSelection.workspacePath,
          workspaceButtonTooltip: workspaceSelection.workspaceButtonTooltip,
          isDefaultWorkspace: workspaceSelection.isDefaultWorkspace,
        });
      }
      return success({ profiles: visibleProfiles, currentSessionEmail });
    } catch (error) {
      return failure(error);
    }
  });

  ipcMain.handle('switch-profile', async (_event, { label, id, restartCodex = true } = {}) => {
    try {
      if (typeof restartCodex !== 'boolean') {
        throw new TypeError('restartCodex must be a boolean');
      }
      if (restartCodex) {
        await execFileSafe('taskkill.exe', ['/F', '/IM', 'Codex.exe'], { ignoreFailure: true });
      }
      await cli.load({ label, id });
      if (restartCodex) {
        await execFileSafe('explorer.exe', ['shell:AppsFolder\\OpenAI.Codex_2p2nqsd0c76g0!App']);
      }
      return success();
    } catch (error) {
      return failure(error);
    }
  });

  ipcMain.handle('get-profile-instances', async () => {
    try {
      return success({ instances: await instances.getStatuses() });
    } catch (error) {
      return failure(error);
    }
  });

  ipcMain.handle('launch-profile-instance', async (_event, { profile, restartExisting = false } = {}) => {
    try {
      return success(await instances.launch(profile, { restartExisting }));
    } catch (error) {
      return failure(error);
    }
  });

  ipcMain.handle('save-profile', async (_event, params) => {
    try {
      return success(await cli.save(params));
    } catch (error) {
      return failure(error);
    }
  });

  ipcMain.handle('delete-profile', async (_event, params) => {
    try {
      return success(await cli.delete(params));
    } catch (error) {
      return failure(error);
    }
  });

  ipcMain.handle('get-profile-workspace-options', async (_event, { profile } = {}) => {
    try {
      return success(await instances.getWorkspaceOptions(profile));
    } catch (error) {
      return failure(error);
    }
  });

  ipcMain.handle('set-profile-workspace', async (_event, { profile, workspacePath } = {}) => {
    try {
      return success(await instances.setWorkspace(profile, workspacePath));
    } catch (error) {
      return failure(error);
    }
  });

  ipcMain.handle('choose-workspace-folder', async () => {
    try {
      const result = await dialog.showOpenDialog(mainWindow, {
        title: 'Choose Workspace Folder',
        properties: ['openDirectory', 'createDirectory'],
      });
      if (result.canceled || !Array.isArray(result.filePaths) || result.filePaths.length === 0) {
        return success({ canceled: true });
      }
      return success({ canceled: false, workspacePath: result.filePaths[0] });
    } catch (error) {
      return failure(error);
    }
  });

  ipcMain.handle('kill-profile-instance', async (_event, { profile } = {}) => {
    try {
      return success(await instances.kill(profile));
    } catch (error) {
      return failure(error);
    }
  });
}

app.whenReady().then(() => {
  const cli = new CodexProfilesCli();
  const instances = new ProfileInstanceManager({ userDataPath: app.getPath('userData') });
  registerIpcHandlers(cli, instances);
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
