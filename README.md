# Codex Profiles GUI

A Windows desktop manager for saved Codex authentication profiles. The app uses the project-local [`codex-profiles`](https://www.npmjs.com/package/codex-profiles) dependency, displays account usage, switches the active profile, and can launch Codex Desktop instances for multiple accounts with per-profile workspace selection.

## Features

- **Project-local CLI**: `npm install` installs the pinned `codex-profiles` package and the app resolves its executable directly from `node_modules`. No global install or global npm bin directory is required.
- **Live usage**: Runs `codex-profiles status --all --json` at startup, after profile operations, on manual refresh, when the window becomes visible, and every 10 seconds while visible.
- **Three persisted actions**:
  - **Switch Profile + Restart** (default): switches the saved profile and restarts Codex.
  - **Switch Profile**: switches credentials without restarting Codex.
  - **Launch Instance**: starts a separate Codex Desktop process with isolated browser data and a hybrid per-profile Codex home.
- **Per-profile workspace selection**: Each saved profile can target the current Codex workspace, a suggested isolated workspace, another tracked workspace, or a folder chosen from the filesystem.
- **Default workspace behavior**: Every profile launches against the main Codex workspace unless you explicitly pick another workspace.
- **Current-session email display**: The app keeps a hidden `_codex-profiles-gui-temp` saved profile refreshed in the background so it can show the currently active account email next to the save-current form.
- **Tracked instances**: Records the root PID, workspace path, and profile ID for instances launched by this app. Running cards can kill and replace their own tracked process tree after confirmation. Stale PIDs are removed automatically.
- **Keyboard-accessible cards**: Profile cards are native buttons with focus-specific instructions, usage progress semantics, and a workspace modal for per-profile launch settings.

## Requirements

- Windows 10 or 11
- Node.js 22.12 or newer
- Codex Desktop for the **Launch Instance** action

## Install and run

```powershell
npm install
npm start
```

The `start` script automatically uses `node_modules/.bin/electron`; neither Electron nor `codex-profiles` should be installed globally.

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
lib/codex-profiles-cli.js  Local CLI resolution and argument-safe commands
lib/profile-instances.js   Isolated Codex launch and PID registry
main.js                    Electron window and IPC handlers
preload.js                 Context-isolated renderer bridge
profile-ui.js              Tested UI formatting and action helpers
renderer.js                Usage polling, card rendering, and interactions
index.html / index.css     Accessible desktop UI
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
