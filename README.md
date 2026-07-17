# Codex Profiles GUI

An Electron desktop manager for saved Codex authentication profiles. The app uses the project-local [`codex-profiles`](https://www.npmjs.com/package/codex-profiles) dependency, displays account usage, switches the active profile, and can launch Codex Desktop instances for multiple accounts with per-profile workspace selection.

## Features

- **Project-local CLI**: `npm install` installs the pinned `codex-profiles` package and the app resolves its executable directly from `node_modules`. No global install or global npm bin directory is required.
- **Live usage**: Runs `codex-profiles status --all --json` at startup, after profile operations, on manual refresh, when the window becomes visible, and every 10 seconds while visible.
- **Three persisted actions**: The choice is stored in Electron's per-user application-data directory (`preferences.json`), never in this Git checkout.
  - **Switch Profile + Restart** (default): switches the saved profile and restarts Codex.
  - **Switch Profile**: switches credentials without restarting Codex.
  - **Launch Instance**: starts a separate Codex Desktop process with isolated browser data and a hybrid per-profile Codex home.
- **Per-profile workspace selection**: Each saved profile can target the current Codex workspace, a suggested isolated workspace, another tracked workspace, or a folder chosen from the filesystem.
- **Default workspace behavior**: Every profile launches against the main Codex workspace unless you explicitly pick another workspace.
- **Current-session email display**: The app reads the email claim directly from the local `.codex/auth.json` ID-token payload. Refreshing the UI does not save, overwrite, or restore any profile.
- **Tracked instances**: Records the root PID, workspace path, and profile ID for instances launched by this app. Running cards can kill and replace their own tracked process tree after confirmation. Stale PIDs are removed automatically.
- **Keyboard-accessible cards**: Profile cards are native buttons with focus-specific instructions, usage progress semantics, and a workspace modal for per-profile launch settings.

## Requirements and platform support

- Node.js 22.12 or newer
- Codex Desktop for the **Launch Instance** action.

`codex-profiles` ships native npm packages for Windows, macOS, and Linux. This GUI uses those project-local packages, and its profile listing, usage polling, and **Switch Profile** action are designed to work on all three platforms. Windows is the only platform tested so far.

**Switch Profile + Restart** and **Launch Instance** are currently Windows-only because they depend on Windows process and Codex Desktop launch behavior. On macOS or Linux, choose **Switch Profile**. The generated shortcut/launcher is provided on all three platforms but is not yet cross-platform tested.

## Install and run

```powershell
npm install
npm start
```

The `start` script automatically uses `node_modules/.bin/electron`; neither Electron nor `codex-profiles` should be installed globally.

### App shortcut

`npm install` automatically generates a portable launcher for the current installation path under `shortcuts/`. Generate or refresh it manually with:

```powershell
npm run create-shortcut
```

- Windows: `shortcuts/windows/Codex Profiles.lnk`
- macOS: `shortcuts/macos/Codex Profiles.command`
- Linux: `shortcuts/linux/codex-profiles-gui.desktop`

These generated launcher folders are intentionally Git-ignored. Drag or copy the appropriate launcher wherever you prefer: on Windows, use the `.lnk` from Explorer and pin it to Start or the taskbar; on macOS, place the `.command` file on the Desktop and open it from Finder; on Linux, copy the `.desktop` file to the Desktop or make it trusted/executable in the file manager.

To explicitly integrate the launcher with the operating system instead of keeping it only in `shortcuts/`, run:

```powershell
npm run install-shortcut
```

That command copies the generated Windows shortcut to the Start Menu, the macOS launcher to the Desktop, or the Linux desktop entry to the application menu. It is never run automatically.

Run the automated checks with:

```powershell
npm test
```

## How launched instances work

For each launched profile, the manager creates a directory under its Electron user-data folder containing:

- a hybrid `CODEX_HOME` that keeps that profile's saved `auth.json` local while linking the rest of the selected Codex workspace into the launched home;
- a separate Chromium `--user-data-dir`; and
- an entry in `instances.json` containing the profile ID, label, workspace path, root PID, and launch timestamp.

The default workspace is your main Codex workspace. The suggested workspace remains available as a per-profile isolated workspace under the app's own data directory, using the saved profile label for its folder name. You can also point multiple saved profiles at the same workspace so projects and chats are shared while the launched auth stays profile-specific.

The app does not claim arbitrary Codex windows it did not launch. It only reports and restarts process trees recorded in its own registry.

## Project structure

```text
src/lib/                   Local CLI, auth-email parsing, preferences, instance, and status logic
src/main.js                Electron window and IPC handlers
src/preload.js             Context-isolated renderer bridge
src/profile-ui.js          Tested UI formatting and action helpers
src/renderer.js            Usage polling, card rendering, and interactions
src/index.html / index.css Accessible desktop UI
src/scripts/               Cross-platform shortcut generator
shortcuts/assets/          Checked-in icon and PowerShell shortcut wrapper
shortcuts/<platform>/      Git-ignored generated launchers
test/                      Node test suite
```

## IPC bridge

- `getCLIInfo()`
- `getProfileStatus()`
- `switchProfile({ label, id, restartCodex })`
- `getProfileInstances()`
- `launchProfileInstance({ profile, restartExisting })`
- `getProfileWorkspaceOptions({ profile })`
- `setProfileWorkspace({ profile, workspacePath })`
- `chooseWorkspaceFolder()`
- `killProfileInstance({ profile })`
- `saveProfile({ label })`
- `deleteProfile({ label, id })`
