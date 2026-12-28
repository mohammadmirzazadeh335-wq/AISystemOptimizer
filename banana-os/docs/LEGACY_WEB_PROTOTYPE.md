# Banana OS – legacy web prototype architecture (Stage 1–2)

> This document describes the HTML/CSS/JavaScript + Node.js prototype. It is kept as the **design reference and test bed** for the native Banana OS (see `ARCHITECTURE.md`). It is not the target architecture for the operating system.

## Principles

1. **No fake data.** Every value is either read from the machine or shown as `N/A` / "not available".
2. **Every visible control works** or is clearly marked as unavailable with its stage.
3. **Shell and services are separate.** The browser shell talks to the backend only through `/api/*`,
   so a native shell (Wayland compositor, Qt/GTK, or Electron-like host) can replace the UI later
   without changing the services.
4. **No hidden coupling.** Modules talk through a small event bus (`core/bus.js`); apps receive a
   narrow context (`body`, `win`, `title`, `params`) instead of reaching into the shell.
5. **Zero runtime dependencies** in Stage 1, so it runs anywhere with Node 18.15+.

## Layers (target design)

```
┌────────────────────────────────────────────────────────────┐
│ Apps: File Manager · Game Center · Arcade · Store · …      │  public/js/apps
├────────────────────────────────────────────────────────────┤
│ Desktop Shell: WM · Dock · Menu bar · Panels · Login       │  public/js/{wm,shell}
├────────────────────────────────────────────────────────────┤
│ Core: bus · store · api client · users · notify · inputs   │  public/js/core
├────────────────────────────────────────────────────────────┤
│ Banana OS backend (Node): sandboxed FS · system sampler    │  server/
├────────────────────────────────────────────────────────────┤
│ Stage 4+: Linux kernel · systemd services · Wayland ·      │  (planned)
│ GPU drivers · Wine/Proton/DXVK · Waydroid · package mgr ·  │
│ power management · security services · installer           │
└────────────────────────────────────────────────────────────┘
```

## Module map (Stage 1)

| Module | Responsibility |
|---|---|
| `server/index.js` | HTTP server, static files, JSON API routing |
| `server/lib/fsService.js` | Host file access. Realpath checks keep every path inside the allowed roots (home + mounted USB). |
| `server/lib/systemSampler.js` | Real metrics from `/proc`, `/sys`, `os`, and `nvidia-smi` if installed |
| `public/js/main.js` | Session orchestration, settings application, global shortcuts |
| `public/js/shell/boot.js` | Startup sequence and login / account setup |
| `public/js/shell/desktop.js` | Wallpaper, desktop icons, folders, shortcuts |
| `public/js/shell/dock.js` | Dock with magnification and running indicators |
| `public/js/shell/menubar.js` | Menu bar, status items, battery |
| `public/js/shell/panels.js` | Control Center, Notification Center, toasts |
| `public/js/shell/dialog.js`, `contextMenu.js` | Modal prompts and context menus |
| `public/js/wm/windowManager.js` | Windows: move, resize, snap, focus, minimize, maximize |
| `public/js/core/*` | Bus, persisted store, API client, users (PBKDF2), notifications, gamepad input |
| `public/js/apps/*` | One module per application; `registry.js` lists them |
| `public/js/games/logic.js` | Pure game rules (unit-tested) |
| `public/js/games/views.js` | Canvas/DOM views for the arcade games |

## Adding an app

1. Create `public/js/apps/<name>.js` exporting `app = { id, name, icon, tone, size, mount(ctx) }`.
2. Register it in `public/js/apps/registry.js`.
3. Add it to `DOCK_ORDER` if it should be in the dock.
4. Add its catalogue entry in `BUILTIN` (`apps/store.js`) for description and category.

`mount(ctx)` gets `body` (the window content element), `win`, `title(text)`, `params`,
and returns an optional `{ destroy() }` for cleanup.

## Roadmap

| Stage | Scope | Status |
|---|---|---|
| 1 | Desktop shell UI, real backend services, arcade games | **This release** |
| 2 | Hardening of window/app behaviour, persistence, accessibility, keyboard navigation everywhere | next |
| 3 | Backend services: package-manager facade, archive manager, terminal (PTY bridge), settings persistence to disk | planned |
| 4 | Linux distribution: kernel config, systemd services, Wayland compositor, power and GPU drivers, network/Bluetooth managers | planned |
| 5 | Windows compatibility (Wine, Proton, DXVK, VKD3D-Proton, per-game compatibility tests), Banana Droid (Waydroid), Steam, save management | planned |
| 6 | Installer (UEFI live ISO, Bootable USB, install alongside Windows, partitioning), secure updates, firewall, system restore | planned |
| 7 | Testing and optimisation: boot time, RAM/CPU budgets, GPU paths, hardware matrix | planned |

## Testing

- `npm test`: backend (sandbox, API, metrics parsers), game rules, calculator parser.
- Browser smoke test (not part of the repo): startup → account creation → desktop → apps,
  checked with a headless Chromium. No JavaScript errors were logged.
