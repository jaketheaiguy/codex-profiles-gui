# Codex Profiles

Codex and ChatGPT do not make it easy to keep more than one signed-in profile around. I made this so I could save a few Codex profiles, see their remaining usage at a glance, and move between them without constantly signing in and out.

![Codex Profiles launch-instance view](docs/images/launch-instance.png)

This app is a desktop UI on top of the existing [`codex-profiles`](https://www.npmjs.com/package/codex-profiles) npm package ([midhunmonachan/codex-profiles](https://github.com/midhunmonachan/codex-profiles)). It keeps the CLI local to the project—no global install needed.

## What it does

- Shows the remaining usage for saved profiles and refreshes it every 10 seconds.
- Lets you switch one Codex installation between saved profiles.
- Lets you launch separate Codex instances under different saved profiles at the same time.
- Lets each launched profile use the default Codex workspace, a shared workspace, or its own separate workspace.

In **Launch Instance** mode, cards show whether an instance is running. That status only covers instances launched by this app; it cannot identify the account behind arbitrary Codex windows that were already open.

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

The generated file is kept in the project so you can drag or copy it where you want it:

- Windows: `shortcuts/windows/Codex Profiles.lnk` — pin it to Start or the taskbar.
- macOS: `shortcuts/macos/Codex Profiles.command` — move it to the Desktop or open it from Finder.
- Linux: `shortcuts/linux/codex-profiles-gui.desktop` — copy it to the Desktop or mark it trusted in your file manager.

If you want the project to put the launcher in the operating system's normal location instead, run:

```powershell
npm run install-shortcut
```

That adds it to the Windows Start Menu, macOS Desktop, or Linux application menu. It is never done automatically.

## Platform notes

`codex-profiles` has native packages for Windows, macOS, and Linux, and this app is intended to run on all three. It was developed and tested on Windows only.

The basic profile and usage views are cross-platform. **Switch Profile + Restart** and **Launch Instance** are currently Windows-only because they need platform-specific Codex process handling. On macOS or Linux, use **Switch Profile**.

## Development

```powershell
npm test
```
