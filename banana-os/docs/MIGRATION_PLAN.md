# Migration plan: from the web prototype to native Banana OS

Status: proposal, awaiting approval (Stage 3.0).

## 1. Approach

- **Gradual, one area at a time.** Each web feature is either kept as the reference until its native replacement passes its acceptance test, or it is retired with a stated reason. Nothing is rewritten all at once.
- **The prototype keeps working** throughout. It stays in `banana-os/` and its tests keep running (`npm test`). It is not deleted in any stage.
- **Visual identity is preserved.** The Banana theme (colours, radii, spacing, typography, the logo, and the single icon style) moves into a shared Qt theme first (Stage 3.2). Native pages are compared with the prototype screenshots.
- **Features are preserved, not copied line by line.** Where KDE already provides a feature well, the native version uses KDE's implementation and keeps Banana's look. Banana features that KDE does not provide are built natively.
- **Honest status.** A migrated feature keeps the prototype's rule: it is shown as working only when it uses a real system service.

## 2. Migration categories

| Category | Meaning |
|---|---|
| **Keep (KDE)** | The KDE app or Plasma component does the job. Banana only styles it or adds a Banana setting. |
| **Replace (native)** | A Banana Qt/QML app or service replaces the web feature. |
| **Port (logic)** | The pure logic moves to native code or QML JavaScript. The UI is rebuilt. |
| **Retire** | The web feature is not carried over. The reason is stated. |

## 3. Per-app plan

Stage numbers refer to `ROADMAP.md`.

| Prototype feature | Category | Native target | Stage | Preserved behaviour | Known gap or risk |
|---|---|---|---|---|---|
| **Boot and login** (boot log, logo, user select, password) | Replace | SDDM login theme with the Banana logo; Plymouth boot splash (to verify on Bazzite) | 3.2 (theme), 3.3 (system login) | Logo, boot sequence in simple form, Reduce Motion | Prototype boot log shows browser-only checks; native boot shows real system status only. Prototype accounts are not migrated; the system account is used. |
| **Desktop** (wallpaper, icons, context menu) | Replace | Plasma desktop containment with Banana Look-and-Feel and wallpapers | 3.2 | Wallpapers, desktop context menu, folder icons | Desktop icon layout depends on Plasma. |
| **Dock** (magnification, running indicators, pinned apps) | Replace | Banana dock (Option A: applet; Option B: layer-shell) | 3.2 | Pinned apps, running indicator, reorder, position (bottom, left, right) | Magnification may not match exactly. Measure before and after. |
| **Menu bar** (app menu, status items, clock, battery) | Replace | Plasma top panel with Banana layout | 3.2 | Clock, status items, battery from UPower | Global menus for Wayland apps depend on each app. |
| **Window manager** (drag, resize, snap, focus) | **Keep (KWin)** | KWin | — | Snap shortcuts become KWin rules or shortcuts | Prototype behaviour may differ in detail; accept KWin's behaviour. |
| **Control Center** (quick toggles) | Replace | Banana Control Center panel with real backends | 3.3 | Toggles for Wi-Fi, Bluetooth, power, brightness, volume, Do Not Disturb, Reduce motion, Gaming mode | Each toggle shown only when its backend exists. |
| **Notification Center** | Replace (styled) | Styled view over Plasma notifications | 3.2 | Recent list, Do Not Disturb, clear | Depends on a history interface (Experimental). |
| **Settings** (17 sections; display, appearance, sound, network, etc.) | Keep (KDE) + Replace (Banana pages) | KDE System Settings for system items; Banana KCM pages for Banana settings (theme, motion, dock, gaming mode, Game Center defaults) | 3.3 | Persistence, Reduce Motion, theme choice, dock side | Prototype settings stored in `localStorage` are imported once, optionally. |
| **File Manager** (grid, list, sidebar, breadcrumb, favourites, recent, search, preview, properties, drag and drop) | Keep (Dolphin) first; decide later | Dolphin with Banana styling; Banana File Manager only if a required feature is missing | 3.4 | Views, sorting, favourites, recent, search, properties, drag and drop (KIO) | Some prototype behaviour (quick access with custom order) may differ. Q4 in ARCHITECTURE. |
| **Game Center** (library, details, favourites, recent, personal games, per-game settings, `.exe` check) | Replace (native app) | Banana Game Center (QML + C++ game library service) | 3.4 | Library cards, details, favourites, recent, search and filter, personal entries, control notes | Per-game settings are stored but not applied until an engine or launcher supports them (labelled Not available, as in the prototype). Steam discovery is Experimental. |
| **Arcade** (Chess, Connect Four, Solitaire, Minesweeper, Snake, Pong, 2048, Tic Tac Toe, Sudoku) | Port (logic) + Replace (UI) | QML games using the existing JavaScript engines (`chess.js`, `solitaire.js`, `connect4.js`, `logic.js`) | 3.4 | Rules, perft-checked chess, AI opponents, modes, keyboard and gamepad controls | Gamepad path to be re-tested natively. |
| **Performance Center** (CPU, RAM, GPU, temperature, disk, network, charts; N/A where unavailable) | Replace | Banana monitor page over the hardware monitoring service | 3.3 | Real data, N/A for unavailable values, charts | GPU and temperature depend on drivers and hardware. Not verified on a GPU in the VM. |
| **Calculator** | Port (logic) + Replace (UI) | Native QML calculator; expression parser reused from the prototype (`calculator.js` tests reused) | 3.4 | Parser behaviour, keyboard input | Low risk. Alternative: KCalc (Keep). Decide in Stage 3.4. |
| **Text Editor** | Keep (KWrite or Kate) first | KWrite or Kate with Banana theme; Banana editor only if needed | 3.4 | Open, edit, save | Prototype stores documents in browser storage; those are not migrated. |
| **Terminal** (built-in command table, not a shell) | Retire (replaced by Keep) | Konsole | 3.4 | Command access; sandbox roots enforced by the user's real shell | The prototype's fixed command table is not a shell and is not carried over. The honest note is kept in the app list. |
| **Media Player** (lists and plays files in Music) | Keep (Elisa or Dragon Player) first | KDE media app, Banana entry in the launcher | 3.4 | Play local media | Prototype player has fewer features; the KDE app is more capable. |
| **Screenshot** | Keep (Spectacle) | Spectacle through the Screenshot portal | 3.4 | Take screenshot, save | Requires the user's permission through the portal. |
| **Screen Recorder** | Keep (KDE recording app or portal-based recorder) | Portal ScreenCast based recorder, to verify | 3.4 | Record screen | Not verified end to end in the prototype; treat as Experimental. |
| **Archive Manager** (planned in Stage 2 roadmap) | Keep (Ark) first | Ark through KIO; Banana entry | 3.4 | Compress, extract | Not in the prototype. |
| **Chrome launcher** (honest "not installed" status) | Replace | Desktop-entry based launcher for Chrome, Chromium or Flatpak browsers | 3.4 | Honest status, launch | Only if a browser is installed. |
| **Store** (install and uninstall built-in apps; external software listed) | Replace | Store as a view over Flathub and Flatpak state (Discover is the KDE alternative) | 3.4 | Real install state; no fake catalogue | Discover is the Keep option; decide in Stage 3.4. |
| **Settings: appearance and personalisation** (themes, dock, wallpapers) | Replace | Banana settings KCM pages over the settings service | 3.3 | Themes, dock position, wallpaper, motion | Custom themes need a format decision. |
| **Backend terminal and launcher endpoints** | Retire | Not needed; use the desktop and Konsole | 3.3 | — | — |
| **Backend file API** (`/api/fs/*`) | Retire | KIO and portals | 3.3 | Sandbox rules kept as tests | Security issues fixed in Stage 3.0.1 (ARCHITECTURE §10); residual risks in §10.4. |
| **Backend system metrics** (`/api/system`) | Replace | Hardware monitoring service over D-Bus | 3.3 | Real values, N/A rule | Source list in ARCHITECTURE §4.1 (9). |

## 4. What is kept as web

- The prototype remains as a runnable reference, in `banana-os/`.
- Its browser tests remain as the reference for UI flows until the native equivalents exist. Each native acceptance test names the prototype test it replaces.
- It is **not** shipped in the Bazzite image.

## 5. Order of work

1. **Stage 3.1** – Bazzite VM, Qt 6 and QML hello world, Wayland check. No migration yet.
2. **Stage 3.2** – Theme and shell: Banana theme module, icons, wallpapers, layout, dock, launcher, notifications. Replaces the look of Desktop, Dock, Menu bar and Notification Center.
3. **Stage 3.3** – System services: settings service, hardware monitoring service, Control Center toggles, login theme, Banana settings pages.
4. **Stage 3.4** – Applications: Game Center, Arcade, Performance page, Calculator, Store view, Chrome launcher; Keep decisions for File Manager, Text Editor, Media Player, Screenshot, Recorder, Archive, Terminal.
5. **Stage 3.5** – Custom Bazzite image prototype, which packages stages 3.2–3.4.

## 6. Migration rules

1. A native feature replaces the web one only after its acceptance test passes in the VM.
2. Each migrated feature keeps its status label. If the native version cannot do something the prototype did, the gap is written in `docs/STAGE3_*` reports, not hidden.
3. Data migration is one-way and optional. The prototype's `localStorage` data can be exported to JSON and imported; the import never deletes the source.
4. No migrated feature may claim a hardware or game capability that has not been tested on the target.
5. The prototype's tests are not deleted when the feature moves; they are ported or referenced.

## 7. Feature parity checklist (acceptance for the whole migration)

| Requirement from Stages 2–2.7 | Must hold at Stage 3.5 |
|---|---|
| Startup animation with logo; effects can be disabled | Native boot and login theme; motion off switch works |
| Game Center: library, details, favourites, recent, personal games, per-game settings labelled Not available | Native Game Center passes the same checks as `tests/browser/gameCenter.mjs` (ported) |
| Arcade: Chess (vs computer and 2-player), Solitaire, Minesweeper, Connect Four, classics | Each game playable with mouse and keyboard; engine tests pass (ported) |
| Performance Center: real data, N/A where unavailable | Native monitor shows only sourced values |
| File Manager: grid, list, sidebar, breadcrumb, favourites, recent, search, preview, properties, sorting, drag and drop | Dolphin or Banana File Manager meets each item; any gap is listed |
| Control Center with honest limits | Each toggle has a real backend or is marked Not available |
| Terminal, Media Player, Screenshot, Recorder, Archive, Chrome launcher with honest status | Each has a real backend or an honest status |
| Settings persist across restart | KConfig persistence test in the VM |
| Reduce Motion | Native effects follow the setting |
| Keyboard and gamepad controls | Re-tested natively for arcade games |

## 8. What is not migrated

- The browser account system. The system account replaces it.
- The browser window manager. KWin replaces it.
- The HTTP API as a public interface.
- Any web-only feature that claimed a capability the browser does not have (for example, battery in the browser). The native version uses the real service or shows Not available.
