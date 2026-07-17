const { execFile } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const APP_NAME = 'Codex Profiles';
const projectRoot = path.resolve(__dirname, '..', '..');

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
  const icon = path.join(root, 'shortcut', 'icon.ico');
  const iconLocation = await fs.access(icon).then(() => icon).catch(() => `${electron},0`);
  const shortcut = path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', `${APP_NAME}.lnk`);
  const ps = `$shell = New-Object -ComObject WScript.Shell; $link = $shell.CreateShortcut('${shortcut.replaceAll("'", "''")}'); $link.TargetPath = '${electron.replaceAll("'", "''")}'; $link.Arguments = '"${root.replaceAll("'", "''")}"'; $link.WorkingDirectory = '${root.replaceAll("'", "''")}'; $link.Description = 'Codex profiles desktop manager'; $link.IconLocation = '${iconLocation.replaceAll("'", "''")}'; $link.Save()`;
  await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps]);
  return shortcut;
}

async function createMacLauncher(root) {
  const desktop = path.join(os.homedir(), 'Desktop');
  const destination = path.join(await fs.access(desktop).then(() => desktop).catch(() => os.homedir()), `${APP_NAME}.command`);
  await fs.writeFile(destination, `#!/bin/sh\ncd ${shellQuote(root)}\nexec npm start\n`, { mode: 0o755 });
  await fs.chmod(destination, 0o755);
  return destination;
}

async function createLinuxLauncher(root) {
  const dataHome = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
  const launcherDir = path.join(dataHome, 'codex-profiles-gui');
  const launcher = path.join(launcherDir, 'launch.sh');
  const desktopEntry = path.join(dataHome, 'applications', 'codex-profiles-gui.desktop');
  await fs.mkdir(path.dirname(desktopEntry), { recursive: true });
  await fs.mkdir(launcherDir, { recursive: true });
  await fs.writeFile(launcher, `#!/bin/sh\ncd ${shellQuote(root)}\nexec npm start\n`, { mode: 0o755 });
  await fs.chmod(launcher, 0o755);
  await fs.writeFile(desktopEntry, `[Desktop Entry]\nType=Application\nName=${APP_NAME}\nComment=Codex profiles desktop manager\nExec=${launcher}\nTerminal=false\nCategories=Development;\n`);
  return desktopEntry;
}

async function createShortcut(root = projectRoot) {
  if (process.platform === 'win32') return createWindowsShortcut(root);
  if (process.platform === 'darwin') return createMacLauncher(root);
  if (process.platform === 'linux') return createLinuxLauncher(root);
  throw new Error(`Shortcut generation is not supported on ${process.platform}`);
}

if (require.main === module) {
  createShortcut().then((destination) => console.log(`Shortcut created: ${destination}`)).catch((error) => {
    console.warn(`Shortcut was not created: ${error.message}`);
  });
}

module.exports = { createShortcut, createWindowsShortcut, createMacLauncher, createLinuxLauncher };
