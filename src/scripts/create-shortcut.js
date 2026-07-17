const { execFile } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const APP_NAME = 'Codex Profiles';
const projectRoot = path.resolve(__dirname, '..', '..');

function shortcutPaths(root, platform = process.platform) {
  const platformName = platform === 'win32' ? 'windows' : platform === 'darwin' ? 'macos' : 'linux';
  const directory = path.join(root, 'shortcuts', platformName);
  if (platform === 'win32') return { directory, launcher: path.join(directory, `${APP_NAME}.lnk`) };
  if (platform === 'darwin') return { directory, launcher: path.join(directory, `${APP_NAME}.command`) };
  return {
    directory,
    launcher: path.join(directory, 'codex-profiles-gui.desktop'),
    script: path.join(directory, 'launch.sh'),
  };
}

function run(executable, args) {
  return new Promise((resolve, reject) => {
    execFile(executable, args, { windowsHide: true }, (error, stdout, stderr) => {
      if (error) reject(new Error(String(stderr || '').trim() || error.message));
      else resolve(String(stdout || '').trim());
    });
  });
}

function shellQuote(value) {
  return `'${String(value).replaceAll("'", "'\\''")}'`;
}

async function createWindowsShortcut(root) {
  const electron = path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe');
  await fs.access(electron);
  const icon = path.join(root, 'shortcuts', 'assets', 'icon.ico');
  const iconLocation = await fs.access(icon).then(() => icon).catch(() => `${electron},0`);
  const { directory, launcher: shortcut } = shortcutPaths(root, 'win32');
  await fs.mkdir(directory, { recursive: true });
  const ps = `$shell = New-Object -ComObject WScript.Shell; $link = $shell.CreateShortcut('${shortcut.replaceAll("'", "''")}'); $link.TargetPath = '${electron.replaceAll("'", "''")}'; $link.Arguments = '"${root.replaceAll("'", "''")}"'; $link.WorkingDirectory = '${root.replaceAll("'", "''")}'; $link.Description = 'Codex profiles desktop manager'; $link.IconLocation = '${iconLocation.replaceAll("'", "''")}'; $link.Save()`;
  await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps]);
  return shortcut;
}

async function createMacLauncher(root) {
  const { directory, launcher: destination } = shortcutPaths(root, 'darwin');
  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(destination, `#!/bin/sh\ncd ${shellQuote(root)}\nexec npm start\n`, { mode: 0o755 });
  await fs.chmod(destination, 0o755);
  return destination;
}

async function createLinuxLauncher(root) {
  const { directory, launcher, script } = shortcutPaths(root, 'linux');
  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(script, `#!/bin/sh\ncd ${shellQuote(root)}\nexec npm start\n`, { mode: 0o755 });
  await fs.chmod(script, 0o755);
  await fs.writeFile(launcher, `[Desktop Entry]\nType=Application\nName=${APP_NAME}\nComment=Codex profiles desktop manager\nExec=${script}\nTerminal=false\nCategories=Development;\n`);
  return launcher;
}

async function createShortcut(root = projectRoot) {
  if (process.platform === 'win32') return createWindowsShortcut(root);
  if (process.platform === 'darwin') return createMacLauncher(root);
  if (process.platform === 'linux') return createLinuxLauncher(root);
  throw new Error(`Shortcut generation is not supported on ${process.platform}`);
}

async function installShortcut(root = projectRoot) {
  const generated = await createShortcut(root);
  if (process.platform === 'win32') {
    const destination = path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', `${APP_NAME}.lnk`);
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.copyFile(generated, destination);
    return destination;
  }
  if (process.platform === 'darwin') {
    const desktop = path.join(os.homedir(), 'Desktop');
    const destination = path.join(await fs.access(desktop).then(() => desktop).catch(() => os.homedir()), `${APP_NAME}.command`);
    await fs.copyFile(generated, destination);
    await fs.chmod(destination, 0o755);
    return destination;
  }
  if (process.platform === 'linux') {
    const dataHome = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
    const destination = path.join(dataHome, 'applications', 'codex-profiles-gui.desktop');
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.copyFile(generated, destination);
    return destination;
  }
  throw new Error(`Shortcut installation is not supported on ${process.platform}`);
}

if (require.main === module) {
  const operation = process.argv.includes('--install') ? installShortcut : createShortcut;
  operation().then((destination) => console.log(`Shortcut created: ${destination}`)).catch((error) => {
    console.warn(`Shortcut was not created: ${error.message}`);
  });
}

module.exports = { createShortcut, createWindowsShortcut, createMacLauncher, createLinuxLauncher, installShortcut, shortcutPaths };
