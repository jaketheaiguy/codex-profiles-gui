# Architecture - Codex Profile Manager

This document explains the technical design, process coordination, and IPC bridge interface of the **Codex Profile Manager** application.

---

## 1. Process Separation Model

The application uses Electron's security-best-practice architecture, dividing operations between a privileged Node.js environment and an isolated Chromium-based web browser:

```mermaid
graph TD
    subgraph Renderer Process (Chromium UI)
        UI[src/renderer.js / UI Event Loop]
        LS[(localStorage)]
    end

    subgraph Preload Bridge (Secure Sandbox)
        PB[src/preload.js - contextBridge]
    end

    subgraph Main Process (Node.js Engine)
        MP[src/main.js - IPC Router]
        CLI[codex-profiles CLI tool]
        CX[Codex Desktop client]
    end

    UI -->|Invoke IPC| PB
    PB -->|Expose Secure APIs| UI
    PB -->|IPC Channel Request| MP
    MP -->|Exec CLI Command| CLI
    MP -->|Manage Process| CX
    UI -->|Read/Save Settings| LS
```

### Main Process (`src/main.js`)
- Runs in a full Node.js environment.
- Controls window creation, lifecycle, and native shell/desktop integrations.
- Orchestrates shell executions and CLI wrapping (`codex-profiles` commands).
- Manages process control, including closing the Codex client process (`taskkill` on Windows) and re-launching it.
- Exposes privileged functions to the renderer via IPC handler registration (`ipcMain.handle`).

### Preload Bridge (`src/preload.js`)
- Acts as a secure intermediary layer with `contextIsolation: true` and `nodeIntegration: false`.
- Prevents the front-end renderer from having direct access to Node.js APIs (`fs`, `child_process`, etc.) to mitigate security vulnerabilities.
- Exposes a minimal, type-safe API under `window.api`.

### Renderer Process (`src/renderer.js`)
- Runs in a browser context, managing the HTML DOM and stylesheet bindings.
- Tracks UI state (available profiles, active profile indicators, update banner displays).
- Invokes profile switches, Duplicates, and Save operations through IPC bridges.
- Stores persistent layout settings (like the "Auto-restart Codex" option) in the browser's native `localStorage`.

---

## 2. CLI Wrapper & Process Control

The application interacts with the underlying `codex-profiles` command line tool by running shell calls using `child_process.exec`.

### Profile Swapping Flow
When a user clicks on a profile card to swap it:
1. **Process Termination**: If the auto-restart setting is checked, the main process terminates all running instances of `Codex.exe` using `taskkill /F /IM Codex.exe`.
2. **Credential Swapping**: Runs `codex-profiles load --label "[LabelName]"` to update local credential tokens.
3. **Client Re-Launch**: Automatically re-boots the Codex application using Windows Shell folder protocols:
   `explorer.exe shell:AppsFolder\OpenAI.Codex_2p2nqsd0c76g0!App`

---

## 3. Data Schema & Contracts

### IPC Methods
The following methods are exposed through the preload bridge:
```typescript
interface window.api {
  checkCLIInstalled(): Promise<{ installed: boolean; version: string | null }>;
  installCLI(): Promise<{ success: boolean; error: string | null }>;
  checkCLIUpdate(localVersion: string): Promise<{ updateAvailable: boolean; latestVersion: string | null }>;
  listProfiles(): Promise<{ success: boolean; profiles: ProfileItem[]; error?: string }>;
  loadProfile(params: { label?: string; id?: string; autoRestart?: boolean }): Promise<{ success: boolean; error?: string }>;
  saveProfile(params: { label: string }): Promise<{ success: boolean; error?: string }>;
  deleteProfile(params: { label?: string; id?: string }): Promise<{ success: boolean; error?: string }>;
}

interface ProfileItem {
  id: string;
  label: string;
  isActive: boolean;
  plan?: string;
  updatedAt?: string;
}
```
