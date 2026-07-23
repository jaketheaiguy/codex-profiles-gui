# Code Tour - Codex Profile Manager

This tour guides you through the codebase, highlighting key files and sections to make it easy for developers to understand the project structure and logic.

---

## 1. Electron Main Entry: `src/main.js`

This file handles file operations, CLI wrapping, and native shell execution.

- [src/main.js:7](file:///home/magicjj/OpenClaw/workspace/code/external/codex-profiles/src/main.js#L7-L25) (`createWindow`): Creates the main window, registers native icons, and loads the interface template.
- [src/main.js:40](file:///home/magicjj/OpenClaw/workspace/code/external/codex-profiles/src/main.js#L40-L48) (`runCmd`): Helper wrapper around `exec` to invoke CLI commands asynchronously.
- [src/main.js:51](file:///home/magicjj/OpenClaw/workspace/code/external/codex-profiles/src/main.js#L51-L84) (`check-cli-installed` / `install-cli` / `check-cli-update`): Checks global CLI availability and contacts the NPM registry to query updates.
- [src/main.js:86](file:///home/magicjj/OpenClaw/workspace/code/external/codex-profiles/src/main.js#L86-L113) (`list-profiles`): Runs `codex-profiles list --json` and parses the profile list payload.
- [src/main.js:115](file:///home/magicjj/OpenClaw/workspace/code/external/codex-profiles/src/main.js#L115-L162) (`load-profile`): Orchesrates the profile loading workflow:
  - Runs `taskkill /F /IM Codex.exe` to close any running client.
  - Runs `codex-profiles load` to swap profiles.
  - Triggers client re-launch using Windows Shell folders.

---

## 2. Secure Context Bridge: `src/preload.js`

- [src/preload.js:1](file:///home/magicjj/OpenClaw/workspace/code/external/codex-profiles/src/preload.js#L1-L21): Uses `contextBridge` to expose selective IPC invoke methods to the renderer process, preventing front-end access to Node's `child_process`.

---

## 3. UI Template: `src/index.html`

- [src/index.html:12](file:///home/magicjj/OpenClaw/workspace/code/external/codex-profiles/src/index.html#L12-L21): Houses the alert banner elements (checking installation, CLI missing warnings, and updates available).
- [src/index.html:26](file:///home/magicjj/OpenClaw/workspace/code/external/codex-profiles/src/index.html#L26-L34): Displays the main grid area for profile card rendering.
- [src/index.html:36](file:///home/magicjj/OpenClaw/workspace/code/external/codex-profiles/src/index.html#L36-L53): Renders the persistent bottom footer panel containing the settings toggles and new profile creation fields.

---

## 4. Design & Style System: `src/index.css`

- [src/index.css:7](file:///home/magicjj/OpenClaw/workspace/code/external/codex-profiles/src/index.css#L7-L24): Configures theme variables, layout presets, font families (`Outfit`), and background radial gradient styles matching the Codex glassmorphism design.
- [src/index.css:127](file:///home/magicjj/OpenClaw/workspace/code/external/codex-profiles/src/index.css#L127-L188): Formats profile cards, adding specialized border lights, active profile glows, hover transitions, and badge layouts.

---

## 5. Front-End Logic: `src/renderer.js`

- [src/renderer.js:1](file:///home/magicjj/OpenClaw/workspace/code/external/codex-profiles/src/renderer.js#L1-L15): Initializes the local settings state, including fetching the "auto-restart" value from `localStorage`.
- [src/renderer.js:46](file:///home/magicjj/OpenClaw/workspace/code/external/codex-profiles/src/renderer.js#L46-L100) (`loadProfiles`): Orchestrates listing of profiles, updates active DOM bindings, and maps profile objects to HTML card elements.
- [src/renderer.js:103](file:///home/magicjj/OpenClaw/workspace/code/external/codex-profiles/src/renderer.js#L103-L135) (`switchProfile`): Triggers the profile swapping handler on the back-end and handles visual state locks while the operation runs.
