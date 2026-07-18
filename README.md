# Codex Profiles

Codex / ChatGPT Desktop does not accomodate users with multiple accounts. This utility provides a GUI you can use to save multiple authentication profiles for ChatGPT Desktop, view their remaining usage at a glance, and switch between them easily without requiring a fresh authentication flow each time.

<img src="docs/images/launch-instance.png" width="75%">

This app is an Electron GUI on top of the existing [`codex-profiles`](https://www.npmjs.com/package/codex-profiles) npm package ([midhunmonachan/codex-profiles](https://github.com/midhunmonachan/codex-profiles)), with additional features tailored towards managing multiple instances of ChatGPT Desktop.

## What it does

- Shows the remaining usage for saved profiles.
- Lets you manage multiple users in a single ChatGPT Desktop instance. One click to exit the application, switch authentication profiles, and re-launch it.
- Lets you manage multiple instances of ChatGPT Desktop, running a different authentication profile on each. Different profiles can use shared, or isolated workspaces.

## Install

You need Node.js 22.12+ and, for launching instances, Codex Desktop.

```powershell
npm install
npm start
```

`npm install` installs the local `codex-profiles` dependency and creates a launcher under `shortcuts/` for the current operating system. You can regenerate it anytime:

```powershell
npm run create-shortcut
```

The generated shortcut is kept in the project. You can drag or copy it where you want it:

- Windows: `shortcuts/windows/Codex Profiles.lnk` — pin it to Start or the taskbar.
- macOS: `shortcuts/macos/Codex Profiles.command` — move it to the Desktop or open it from Finder.
- Linux: `shortcuts/linux/codex-profiles-gui.desktop` — copy it to the Desktop or mark it trusted in your file manager.

If you want the project to "install" the shortcut into Start/Finder/Desktop automatically, run:

```powershell
npm run install-shortcut
```

## Platform notes

`codex-profiles` has native packages for Windows, macOS, and Linux, and this app is intended to run on all three. It was developed and tested on Windows only.

The basic profile and usage views are cross-platform. **Switch Profile + Restart** and **Launch Instance** are currently Windows-only because they need platform-specific Codex process handling. On macOS or Linux, use **Switch Profile**.

In **Launch Instance** mode, cards show whether an instance is running. The app is only able to identify this for instances of ChatGPT Desktop that were opened by this application.

## Development

```powershell
npm test
```
