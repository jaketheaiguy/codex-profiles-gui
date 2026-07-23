# Codex Profile Manager

A sleek, premium desktop GUI utility for managing and switching between multiple ChatGPT Desktop authorization profiles on Windows. This application wraps the `codex-profiles` CLI tool to orchestrate session state swaps, display remaining token limits, and automate process control for running instances in a beautiful glassmorphic dark-theme design.

<img src="docs/images/launch-instance.png" width="75%">

---

## Key Features

1. **Profile Management**: Displays saved profile states at a glance, showing remaining usage, plan type, and last update time.
2. **Instant Profile Switching**: One-click switching of active credentials without requiring a fresh authentication flow.
3. **Process Orchestration**:
   - **Switch Profile + Restart**: Swaps credentials, terminates the active ChatGPT Desktop client, and re-launches it automatically.
   - **Launch Instance**: Manages and launches multiple distinct instances of ChatGPT Desktop running separate profiles with isolated or shared workspaces.
4. **Auto-Update & CLI Checkers**: Automatically checks if the CLI tool is installed globally and prompts you if updates are available.
5. **Always-On Save Panel**: A persistent input area at the bottom to quickly save the current authentication state as a new profile label.

---

## Technical Architecture

The application uses Electron's security-first design:
- **Main Process (`src/main.js`)**: Executes system shell commands (`codex-profiles load`, `taskkill`, etc.) and manages process lifecycles.
- **Preload Bridge (`src/preload.js`)**: Exposes context-isolated APIs safely to the UI.
- **Renderer UI (`src/renderer.js`)**: Handles layout bindings, settings persistence in `localStorage`, and key navigation.

---

## Quick Start Guide

### Prerequisites
Make sure you have Node.js installed:
- **Node.js**: `v22.12.0+` or higher recommended
- **NPM**: `v10+` or higher

### 1. Setup & Installation
Clone or navigate to the directory and run:
```bash
# Install dependencies
npm install
```

### 2. Start the App locally
To boot the Electron desktop GUI, run:
```bash
npm start
```

---

## Packaging & Building Executables

This project uses `electron-builder` to package native desktop binaries. 

To package the application for **Windows** (installer + portable), run:
```bash
npm run build
```

To package the application for **Windows** and **Linux** concurrently, run:
```bash
npm run build:all
```

*Note: The application has been designed to support cross-platform configurations (macOS and Linux), but it has only been actively tested on Windows. Switch Profile + Restart and Launch Instance features rely on platform-specific shell protocols.*

---

## File Structure

```text
codex-profiles/
├── package.json        # Node configuration, scripts, and build targets (Electron)
├── icon/               # Application icons
│   ├── icon.png
│   └── icon.ico
├── src/                # Front-end and back-end source code
│   ├── main.js         # Electron main process (IPC handlers, process controls, CLI execution)
│   ├── preload.js      # Safe context bridge for IPC methods
│   ├── index.html      # Main app UI structure (Semantic HTML5)
│   ├── index.css       # Custom premium CSS (Dark glassmorphism, focus borders, animations)
│   └── renderer.js     # Front-end orchestration (UI events, key focus, visual states)
├── README.md          # Project user guide
├── ARCHITECTURE.md    # Technical architecture documentation
└── CODE_TOUR.md       # Visual code walk-through
```
