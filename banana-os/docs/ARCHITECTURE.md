# Banana OS – native architecture (Stage 3.0)

Status: **proposal, awaiting approval.** No native code exists yet. Stage 3.1 does not start until this document, `MIGRATION_PLAN.md`, `DEVELOPMENT_ENVIRONMENT.md` and `ROADMAP.md` are approved.

Labels used below:

- **Existing**: in the repository today, as a web prototype. Tested in this environment.
- **Planned**: decided here, to be built in the stage named.
- **Experimental**: a choice that needs a proof in the VM before it can be relied on. The proof is part of the named stage.

## 1. Principles

1. **Build on Bazzite, not beside it.** Banana OS is a custom Bazzite image. The kernel, drivers, Flatpak runtime, update system and rollback come from Bazzite and Fedora. Banana does not build a kernel, a compositor or a package manager.
2. **Desktop first.** The first native milestone is a desktop people can log into and use. Gaming tools come after the desktop works.
3. **Use what KDE already provides.** Windows are managed by KWin. Notifications, power, networking, Bluetooth, displays and file operations use the KDE and freedesktop services. Banana adds the look, the glue and the gaming features. It does not re-implement them.
4. **No fake capability.** A feature is shown as working only when it runs against a real system service. Anything that cannot run yet is shown as "Not available" or "Simulation", with the reason. This rule carries over from the web prototype.
5. **Keep the web prototype as the design reference.** It is not shipped. Its tests and pure game logic move into the native project.
6. **Reduce effects on weak systems.** Animations are optional and can be switched off, as in the prototype's Reduce Motion setting. Native QML effects follow the same switch.
7. **Hardware independence.** Banana OS is for global public release. No development machine, vendor or model is a hardware target or an architectural assumption. Hardware-specific behaviour is detected at run time, labelled, and has a fallback (§2.4).

## 2. Foundation

### 2.1 Bazzite Desktop (Planned)

Bazzite is a custom Fedora Atomic image built with Universal Blue. Facts used here come from the Bazzite and Universal Blue documentation:

- Desktop variants include `bazzite` (KDE Plasma, AMD and Intel GPUs), `bazzite-nvidia` and `bazzite-nvidia-open` (KDE Plasma, NVIDIA GPUs), and `bazzite-deck` (KDE Plasma with Steam Gaming Mode, for handhelds and HTPCs). Source: https://docs.bazzite.gg/General/FAQ/
- The operating system is an image. Updates are staged and take effect after a reboot. Rollback to a previous image is supported. Source: https://docs.bazzite.gg/General/FAQ/
- Software layered on the system uses `rpm-ostree`. Most user software is expected to come from Flatpak. Source: https://docs.bazzite.gg/General/FAQ/
- Custom images are built from a `Containerfile` that starts from a Universal Blue base image (`FROM`), are signed with cosign, and are switched to with `bootc` or `rpm-ostree rebase`. Source: https://github.com/Themihas/bazzite-custom (template) and https://github.com/otonm/bazzite-custom (example).

Banana OS will use `ghcr.io/ublue-os/bazzite:stable` as its base (see §11 for the variant decision).

Consequences:

- `/usr` is read-only on the installed system. Banana files go into the image at build time, not into `/usr` at runtime.
- User data and configuration live in the home folder, which survives image updates and rollbacks.
- Development tools are installed in a container (for example a toolbox or distrobox), not on the host. See `DEVELOPMENT_ENVIRONMENT.md`.

### 2.2 KDE Plasma and KWin (Planned)

| Component | Responsibility in Banana OS | Banana changes it |
|---|---|---|
| **KWin** (Wayland compositor) | Window management, decorations, tiling, focus, effects, input routing, screen output | No changes to KWin. Window behaviour is adjusted through KWin rules and KWin scripts (see §6.2). |
| **plasmashell** | Desktop, panels, system tray, Plasma notifications, launcher menu | Banana adds a Look-and-Feel package (theme, wallpaper, layouts) and Banana panels and applets (§4). |
| **Plasma System Settings** | Settings UI for display, power, network, Bluetooth, input, users | Banana adds its own settings pages as KCM modules for Banana-specific options. |
| **Power, network, Bluetooth, audio, displays** | Provided by PowerDevil, NetworkManager, BlueZ, PipeWire, KScreen | Banana reads and controls these through their existing interfaces. |

Source for the KWin facts: KWin is the default Wayland session in Plasma 6, with QML and JavaScript scripting and support for the xdg-shell and wlr-layer-shell protocols. Source: https://grokipedia.com/page/KWin (a summary; the upstream documentation must be checked in Stage 3.1). Plasma 6.8 removes the X11 session; the reference target is Wayland only. Source: https://en.wikipedia.org/wiki/KDE_Plasma_6

### 2.3 Wayland (Planned)

- All Banana components must run as Wayland clients. There is no X11 path.
- Global shortcuts, window placement and screenshots use the compositor's or the portal's interfaces. Components do not try to read or move other windows directly.
- Overlay components (for example an optional top bar or dock) that need to sit outside normal windows use **wlr-layer-shell**, through LayerShellQt. This is the same mechanism used by third-party Plasma overlay projects, for example https://github.com/PatrickLmbn/dynamic-island (an example only; not a dependency).

### 2.4 Hardware independence and compatibility (Planned, global requirement)

The owner's laptop is the first development and test machine. It is **not** the hardware target and must not shape the design. Requirements:

- **Architecture.** x86-64 only for the first release. Support both AMD and Intel CPUs. No code path is keyed to a CPU vendor except where the upstream kernel or Mesa requires it, and then it goes through detection, not a hard-coded name.
- **Firmware.** UEFI only. Secure Boot policy is documented for each supported image variant (Bazzite's signing chain applies). Legacy BIOS is not supported.
- **Vendors.** No vendor-specific tooling is required. Vendor utilities (for example, an OEM fan or battery tool) can be detected and used as optional integrations, never as a dependency.
- **GPU.** Three driver paths, each with its own documented limits:
  - AMD: `amdgpu` kernel driver and Mesa (RADV, radeonsi). Usually works with the `bazzite` variant.
  - Intel: `i915` or `xe` kernel driver and Mesa (ANV, iris). Usually works with the `bazzite` variant.
  - NVIDIA: proprietary or open kernel modules. Requires a `bazzite-nvidia` variant. Hybrid graphics (PRIME, Optimus) and Wayland support depend on the driver version. Limits are listed in the compatibility matrix. **NVIDIA proprietary driver support is optional. The base installation does not depend on it** (owner decision, Q9).
- **Wi-Fi, Bluetooth, audio, storage, displays.** Banana ships no drivers of its own. It relies on the kernel and firmware in the base image and reports what is detected. If a device needs non-free firmware, the image variant and the limitation are documented.
- **Fallbacks.** Each optional capability has an explicit fallback:
  - No hardware GPU acceleration: software rendering, with effects reduced and the reason shown.
  - No battery, no Bluetooth, no Wi-Fi, no webcam: the related UI is hidden or shows "Not available", with the reason.
  - Unknown device: shown as detected but unclassified. It is never guessed.
- **Virtual machines** are a separate class. A VM report is labelled as virtual (from `systemd-detect-virt` and DMI). It never counts as a hardware test.

### 2.5 Support tiers (Planned)

Every hardware claim in documentation and release notes uses one of these tiers. The tier is written next to the claim.

| Tier | Meaning | Who can claim it |
|---|---|---|
| **T1 Tested** | A named model was booted, the compatibility report was produced, and the record is in `HARDWARE_COMPATIBILITY.md` with the date, image version and results. | Project, with the record |
| **T2 Reported** | An owner or tester sent a report with logs. Not verified by the project. | Labelled as reported |
| **T3 Expected** | Same CPU or GPU family as a T1 machine, not tested. | Labelled as expected, never as supported |
| **T4 Unknown** | No evidence. | Not claimed |

Release notes list T1 hardware as supported. T2 and T3 are shown separately. No marketing claim uses T3 or T4 wording.

## 3. Application framework: Qt 6 and QML (Planned)

- **Language split.** C++ (Qt 6) for system-facing code (services, D-Bus, file access, hardware monitoring, Flatpak and desktop-entry handling). QML for all user interface. Plain JavaScript for pure game rules, which QML imports directly.
- **Qt modules.** Qt Core, Gui, Qml, Quick, Quick Controls, DBus, Concurrent, Test, plus KDE Frameworks 6 where they already provide the feature (KConfig, KIO, KService, KCoreAddons, KNotifications, KI18n). KDE Frameworks 6 is on Qt 6.
- **Model–view separation.** Each data source is a C++ `QAbstractListModel` or `QObject` exposed to QML. QML contains no system calls.
- **Theming.** Banana colours, radii, spacing and typography are defined once in a Qt theme module (`BananaTheme`). The values come from the web prototype's design tokens (`main.css`, `appearance.css`). Every component uses the theme; none hard-codes colours.
- **Icons.** One icon style for the whole system. The prototype's `icons.js` set is the source for SVG icons. Icons are shipped as SVG and used through a single `BananaIcon` component.
- **Motion.** Animation durations are read from the settings service. "Reduce motion" sets them to zero. This matches Stage 2 behaviour.
- **Localisation.** Strings are wrapped for `KI18n`/Qt translation from the first native commit.
- **UI toolkit decision (open).** Qt Quick Controls with a custom Banana style is the default. KDE's Kirigami would give better integration with KDE apps but imposes its own look. See §12, open question Q2.

## 4. Banana Desktop Shell

The shell is the set of components that make the desktop look and behave like Banana OS. Two implementation options are proposed. The choice is an open decision (§12, Q1), to be tested in Stage 3.2.

**Option A (recommended): Plasma-hosted shell.** Banana is a Look-and-Feel package (layouts, theme, wallpaper, default panels) plus Banana panel and dock applets that run inside plasmashell. KWin, plasmashell and the system tray stay as they are.
- Pros: the stable KDE session stays intact; less code; updates to Plasma keep working; the desktop, panels and tray are already real.
- Cons: the dock and bar are limited to what Plasma's containment API allows; the magnification and motion effects are harder to match exactly.

**Option B: standalone layer-shell shell.** plasmashell is kept for the tray and the desktop, while Banana draws its own dock and top bar as separate Qt/QML processes using layer-shell.
- Pros: full control of the look and motion.
- Cons: two shells compete for the screen edges; more Wayland and input-region work; higher risk of layout bugs on other screens.

**Rejected: replacing plasmashell.** Replacing the shell removes the tray, the notification server and the KDE settings integration. It is not planned.

### 4.1 Component designs

Each component lists responsibilities, technology, interfaces, dependencies and testing.

**(1) Banana Shell (the package and session glue)**
- Responsibilities: ship the Look-and-Feel package, default layouts, the wallpaper, the autostart entries for Banana services, and the first-run setup.
- Technology: Plasma Look-and-Feel package (metadata and QML), KPackage, autostart desktop entries.
- Interfaces: the Look-and-Feel package name `org.bananaos.desktop`; autostart entries under `/usr/share/autostart/`.
- Dependencies: plasmashell, KPackage.
- Testing: install the package in the VM, log in, check the layout and the autostarted services with `systemctl --user` and `busctl --user`. Screenshot comparison against a reference.

**(2) Desktop Workspace**
- Responsibilities: wallpaper, desktop icons for user folders and favourites, the desktop context menu (Open, Change wallpaper, Settings).
- Technology: Plasma desktop containment, QML desktop applet, `KIO` for folder contents.
- Interfaces: desktop folder items are `.desktop` files or file URLs.
- Dependencies: plasmashell, KIO.
- Testing: QML tests for the context menu actions; VM test that each action opens the right window.

**(3) Dock**
- Responsibilities: pinned and running applications, running indicators, drag to reorder, the app launch action, a right-click menu.
- Technology: Plasma panel applet (Option A) or a layer-shell QML process (Option B). Data from KWin's window list (through the Plasma tasks model) and from the desktop-entry model.
- Interfaces: pinned list in `bananaosrc`; app launch through §5.
- Dependencies: plasmashell's tasks model or KWin.
- Testing: QML unit tests for the model logic (pin, unpin, reorder). VM test: a launched app shows the running indicator and is removed when closed.

**(4) Application Launcher**
- Responsibilities: search and open installed applications, Flatpak apps and games, with categories and recents.
- Technology: Plasma application launcher model (Option A) or a QML grid over the desktop-entry model (Option B). Search uses the desktop-entry names and keywords.
- Interfaces: `ApplicationModel` from §5; launch through `KIO::ApplicationLauncherJob`.
- Dependencies: KService, KIO, the Flatpak export directories.
- Testing: QML tests with a fixture set of desktop entries; VM test that searching for a known app opens it.

**(5) Control Center**
- Responsibilities: quick toggles (Wi-Fi, Bluetooth, power profile, display brightness, audio volume, Do Not Disturb, Reduce motion, Gaming mode), with links to full settings pages.
- Technology: QML panel. Each toggle calls an existing service: NetworkManager and BlueZ over D-Bus, PowerDevil, PipeWire through its D-Bus or `wpctl`, KScreen for displays, the Banana settings service for Banana toggles.
- Interfaces: §7 (settings service) and §8 (hardware service) for read-only data. Toggles change the real system through the owning service.
- Dependencies: NetworkManager, BlueZ, PowerDevil, PipeWire, KScreen.
- Testing: unit tests for the state mapping with mocked service objects; VM test for each toggle that the system state changes (for example `nmcli radio wifi`). A toggle with no backend on the machine is hidden or shown as "Not available", never as a working switch.

**(6) Notification Center**
- Responsibilities: list of recent notifications, Do Not Disturb, clearing, and grouping by application.
- Technology: the freedesktop Notifications service is owned by plasmashell. Banana does not replace it. Banana provides a styled QML view over the notification history that Plasma exposes, if the interface exists (to be confirmed in Stage 3.2).
- Interfaces: `org.freedesktop.Notifications` (existing Plasma service). Banana does not register that name.
- Dependencies: plasmashell notification service.
- Testing: VM test: send `notify-send`, check that the entry appears and that Do Not Disturb suppresses the popup. If the Plasma history interface is not available, the Notification Center shows "Not available" and the Plasma tray remains the source.

**(7) Window integration**
- Responsibilities: window rules for Banana apps and games (for example, a game window opens fullscreen when Gaming mode is on), window snapping shortcuts, and the Banana window decoration if one is chosen.
- Technology: KWin rules (declarative, in KDE settings) and, where rules are not enough, a KWin script (JavaScript or QML) loaded through KWin's scripting D-Bus interface (`org.kde.kwin.Scripting`). KWin scripts are documented in the KWin scripting API (see §2.2 sources).
- Interfaces: the rule files in `kwinrulesrc` and the script package `org.bananaos.windowing`.
- Dependencies: KWin.
- Testing: the KWin script runs in the VM Plasma Wayland session; a test script moves a test window and the result is checked with the window list. No changes to KWin itself.

**(8) Settings service**
- Responsibilities: read and write Banana settings, emit change signals, validate values, migrate from the prototype's `localStorage` format on first run.
- Technology: C++ and KConfig with KConfigXT schema (`bananaos.kcfg`). Stored in `~/.config/bananaosrc` (user) and `/usr/share/banana/defaults/` (defaults in the image).
- Interfaces: D-Bus object `org.bananaos.Settings` on the session bus. Methods: `Get(group, key)`, `Set(group, key, value)`. Signal: `Changed(group, key)`. Values are validated against the schema before they are written.
- Dependencies: KConfig, Qt DBus.
- Testing: unit tests (Qt Test) for schema validation, defaults, and migration of a sample prototype export. VM test: change a setting, log out and in, check that it persists.

**(9) Hardware monitoring service**
- Responsibilities: CPU, memory, GPU, disk, network, temperature, battery and power profile, each with its source and an explicit "not available" state.
- Technology: C++ service `bananad-hw` running as a user service (`systemd --user`). Sources:
  - CPU, memory, network counters, thermal zones: `/proc` and `/sys` (the prototype's `systemSampler.js` is the reference).
  - Disk usage: `statfs`.
  - Battery and power profile: UPower and PowerDevil over D-Bus.
  - NVIDIA GPU: NVML (`libnvidia-ml`) if present, else `nvidia-smi`. AMD and Intel GPU: sysfs, only if the driver exposes it (to verify on real hardware).
- Interfaces: D-Bus object `org.bananaos.Hardware`. Each metric has a `value` and an `available` flag. Unavailable metrics are `available=false`, never zero.
- Dependencies: Qt DBus, UPower, PowerDevil, optional NVML.
- Testing: unit tests with recorded fixtures of `/proc` and `/sys` text (the prototype's parser tests move here). VM test: each metric is either a plausible live value or `available=false`. No simulated metrics in the shipped service.

### 4.2 Hardware detection and compatibility reporting (Planned, Stage 3.3)

A first-class system component, separate from the shell:

- **Read-only.** It reads sysfs, procfs, DRM, DMI, udev, PipeWire, NetworkManager, BlueZ, lsblk and Plasma display data through their existing interfaces. It writes nothing to the system.
- **Source labels.** Every fact records its source (for example `sysfs:/sys/class/drm`, `eglinfo`) and a status: `detected`, `not-detected`, or `error`. A missing value is reported as not detected. It is never filled in.
- **Report.** The output is a versioned JSON compatibility report with CPU, GPU and renderer, displays, Wi-Fi, Bluetooth, audio, storage, firmware mode, Secure Boot state, virtualisation, and the image version.
- **Rules as data.** Feature decisions (for example, "enable blur") come from a rule table. Each rule names the facts it needs and its fallback. There are no per-vendor branches in code. Rules are tested with fixtures taken from matrix entries.
- **Consumers.** The shell (for effects and dock behaviour), Settings ("Not available" labels), and bug reports. The report can be saved and attached to an issue.
- **Virtual machines** are marked as virtual and are excluded from the matrix.

## 5. Application discovery and launching (Planned)

- **Discovery.** Desktop entries (`.desktop` files) are read from `/usr/share/applications`, `~/.local/share/applications`, and the Flatpak export directories (`/var/lib/flatpak/exports/share/applications` and the per-user equivalent). KService exposes them as a model.
- **Games.** Games appear in the same model when they have a desktop entry. Steam games are listed through Steam's library data (the Steam client's `libraryfolders.vdf` and app manifests) in Stage 3.4. Steam's own launch URI (`steam://rungameid/<id>`) is used to start them; Banana does not run game binaries itself.
- **Launching.** `KIO::ApplicationLauncherJob` or the desktop-entry `Exec` line through the portal (see §6.1). No shell string concatenation. Launch failures are reported to the user with the reason.
- **Status.** A launched application is shown as running only when KWin reports a window for it, not when the process starts.

## 6. File access and permission model

### 6.1 Files and sandboxing (Planned)

- **Native Banana apps are Flatpak apps.** Each app declares only the permissions it needs in its manifest (`finish-args`). Default: no home folder access, no network, no device access.
- **File dialogs** use the **xdg-desktop-portal** FileChooser. A sandboxed app receives only the file the user picks.
- **Opening files** uses the OpenURI portal.
- **Screenshots and screen recording** use the Screenshot and ScreenCast portals. Banana does not capture the screen directly. The user grants permission through the portal.
- **Notifications** use the freedesktop Notifications interface (portal-compatible).
- **Unsandboxed Banana services** (the settings service and hardware service) run as the user, inside the user's session, with no root rights.
- The web prototype's sandbox rule ("every path must resolve inside the allowed roots, checked with `realpath`") is kept as a test specification for the native file layer, even though KIO and portals enforce it differently.

### 6.2 Files managed by the File Manager (Planned)

Dolphin (the KDE file manager, using KIO) is the first file manager. A Banana-styled File Manager is considered in Stage 3.4 only if Dolphin cannot meet the prototype's requirements (see `MIGRATION_PLAN.md`).

### 6.3 Privileged actions (Planned)

- No Banana service runs as root in Stages 3.0–3.4.
- Any privileged action (for example installing a system package) goes through **polkit**, with an action ID under `org.bananaos.*` and a clear prompt. The default is to deny.
- Package installation at system level is done in the **image build**, not at runtime.

## 7. Settings persistence (Planned)

| Scope | Storage | Owner |
|---|---|---|
| Banana desktop preferences (theme, dock items, motion, gaming mode) | `~/.config/bananaosrc`, KConfig with `bananaos.kcfg` schema | Settings service |
| Game library personal entries and per-game settings | `~/.local/share/banana/games.json` (versioned JSON, written atomically) | Game library service (Stage 3.4) |
| Favourites and recent items (files, games) | KConfig group in `bananaosrc` | Settings service |
| System settings (display, power, network) | Their existing stores (KScreen, PowerDevil, NetworkManager) | Owning service |
| Account | The system account (`/etc/passwd`, PAM) | Login system. The prototype's browser accounts are not migrated. |

Rules:

- Writes are atomic (write to a temporary file, then rename).
- Every file has a schema version. An unknown version is not overwritten; the service reports it and keeps the defaults.
- The prototype's `localStorage` values (keys `banana.*`) can be imported once from an exported JSON file. The import is optional and is tested in Stage 3.3.

## 8. Flatpak application integration (Planned)

- **Banana apps.** Each native Banana app ships as a Flatpak with the app ID `org.bananaos.<AppName>`. Manifests live in the repository, and the builds are tested in the VM.
- **Third-party apps.** Flathub is the source for Steam (if not already in the base image), Chromium or Chrome, media players, and other tools. Banana's Store page is a view over Flathub metadata and the installed list. It does not run its own package store.
- **Flatpak status is real.** The Store shows installed and updatable states from `flatpak list` and the Flathub API, never a made-up catalogue status.
- **Runtime.** Banana apps use the Freedesktop or KDE Flatpak runtime. Qt 6 and KDE Frameworks 6 are provided by the KDE runtime.
- **Bazzite defaults.** Bazzite already installs its own Flatpak set. Banana does not remove it; it only adds.

## 9. Custom Bazzite image strategy (Planned, prototype in Stage 3.5)

Build outline:

1. A repository directory `image/` contains a `Containerfile` starting from `FROM ghcr.io/ublue-os/bazzite:stable` (or the chosen variant).
2. The build copies in: the Banana RPM packages (built in a build stage from the native sources), the default settings files, the wallpapers and icons, the Look-and-Feel package, and the autostart entries.
3. The build removes nothing from Bazzite. Any package removal is a documented, reviewed change.
4. The image is built and signed with cosign in CI (following the Universal Blue template). The signing key is stored as a repository secret.
5. Users switch with `bootc switch` or `rpm-ostree rebase ostree-image-signed:docker://ghcr.io/<owner>/<image>`. Rollback is through the boot menu or `rpm-ostree rollback`.
6. An installer ISO is **not** built in Stage 3.x. A bootable production ISO is out of scope until a later stage.

Rules for the image:

- The image must boot in a VM before any hardware target is claimed.
- Every package added to the image is listed in the image's `packages.md` with its reason.
- No driver is added unless it is needed for a named hardware target and tested.

## 10. Security boundaries

| Boundary | Protection | Status |
|---|---|---|
| Web prototype HTTP API, from other web pages | Host, Sec-Fetch-Site, Origin, Content-Type and a session token on every change (§10.2) | **Existing, fixed in Stage 3.0.1.** Residual limits in §10.4. |
| Web prototype HTTP API, from the network | Binds to `127.0.0.1` by default. A non-loopback bind needs `BANANA_ALLOW_NON_LOCAL=1` (§10.3). | **Existing, fixed in Stage 3.0.1.** |
| Web prototype file access | Every path is resolved with `realpath` and must stay inside the roots. Symlink escapes are refused (§10.2). | **Existing, sound.** Verified by tests in Stage 3.0.1. |
| Native apps ↔ files | Flatpak permissions and portals | Planned |
| Native services ↔ session bus | Only the same user's session can call them. Any process running as the same user can still call them; methods that change state must validate input and report errors. | Planned |
| Privileged operations | polkit, default deny | Planned |
| Image supply chain | cosign signature, verified by Bazzite's tooling on update | Planned (Stage 3.5) |
| Game binaries | Not run by Banana. Run by Steam, Proton or the user's launcher, in their own sandbox or process. | Planned |
| Telemetry | None planned. Any future network call is listed in the privacy notes. | Planned |

### 10.1 What was wrong (root cause, Stage 3.0.1)

- **Cross-site writes.** The API had no authentication and no origin check. `readBody` parsed any body, so a web page could send `POST /api/fs/delete` or `POST /api/fs/mkdir` to the local server with a form or a `no-cors` `fetch`. The browser sent the request and the server acted on it. The file-path sandbox did not help, because the attack used paths that were inside the allowed roots.
- **Network exposure.** The server listened on `0.0.0.0` by default, so the same unauthenticated API was reachable from other machines on the network.
- **What was not wrong.** The path sandbox held: with the request checks disabled, every symlink, traversal and absolute-path test still passed. The flaw was request authorisation, not path resolution.

### 10.2 Controls in place (Stage 3.0.1)

Implemented in `server/lib/security.js` and applied to every request in `server/index.js` before any route, file access, launcher or terminal runs. Checks run in this order and the first failure stops the request:

1. **Host header** must be `localhost`, `127.0.0.1` or `[::1]` with the server's port (or an explicitly configured host). This blocks DNS rebinding.
2. **Cross-site requests** (`Sec-Fetch-Site: cross-site`) are refused, for reads and changes.
3. **Changes (POST)** need an **Origin** that exactly matches an allowed origin. A missing or unknown Origin is refused (403).
4. **Changes** need `Content-Type: application/json` (parameters such as `charset` are allowed). Anything else is refused (415). This check describes the request shape; it is not CSRF protection on its own.
5. **Changes** need the **session token** in the `X-Banana-Session` header. The token is 32 random bytes (base64url), created when the server starts, compared in constant time. A missing token gets 401 `token-missing`, a wrong one 401 `token-invalid`.
6. **No CORS.** No `Access-Control-*` header is ever sent, and `OPTIONS` requests are refused (405). Other origins cannot read responses.
7. **Responses** carry `Cross-Origin-Resource-Policy: same-origin` and `X-Content-Type-Options: nosniff`.

The token reaches the browser only inside the `index.html` that the server itself serves (`<meta name="banana-session">`). The front end reads it once and sends it on every change. Reads (GET) do not need the token, because media elements cannot send headers; they are protected by checks 1, 2 and by the browser's same-origin policy.

Every rejection returns a plain-language message (for example "Blocked: session token is invalid or expired. Reload Banana OS to start a new session."). The File Manager shows it as a notification, so a user sees why an action did not happen.

Filesystem changes made in Stage 3.0.1 (on top of the sandbox that already existed):

- Relative paths are refused (400). Before, they resolved against the server's working directory.
- Name collisions check the link itself (`lstat`), so a dangling symlink is never written through. Before, `existsSync` ignored dangling links.

### 10.3 Bind address and non-local binding

- The default bind address is **`127.0.0.1`**. Only programs on the same machine can connect.
- `HOST` changes the bind address. A non-loopback value (for example `0.0.0.0` or a LAN address) is **refused at start-up** unless `BANANA_ALLOW_NON_LOCAL=1` is also set.
- With `BANANA_ALLOW_NON_LOCAL=1` the server starts and prints a warning. The operator must also list the origins and hosts that will be used, with `BANANA_ALLOWED_ORIGINS` (full origins, for example `https://files.example:8443`) and `BANANA_ALLOWED_HOSTS` (Host values, for example `192.168.1.20:8080`). Anything not listed is refused.

**Security implications of a non-local bind:**

- Anyone who can reach the port can read files in the allowed roots (by default the whole home folder) with `GET` requests, because reads need no token.
- The traffic is plain HTTP. Nothing encrypts the token or the file contents. Use it only on a network you trust, or put a TLS proxy in front of it and list the proxy's origin.
- The token is still required for changes, and the Origin check still applies, so a page on another machine cannot change files without the token. A person or program on the network can obtain the page (and so the token) because the page is served without authentication. Treat a non-local bind as exposing the file-read API to the network.
- The start-up warning is printed each time the server starts this way.

### 10.4 Residual risks and limits

| Risk | Why it remains | Mitigation or next step |
|---|---|---|
| A program running as the same user can read the page, obtain the token and call the API | The token protects against web pages, not against code already running as the user. Localhost is reachable by every process of that user. | Accepted for the prototype. The native design uses session-bus identity and polkit (ARCHITECTURE §6). |
| Any script that runs on the Banana OS page can use the token | Cross-site scripting in the UI would expose the token. The UI escapes names with `escapeHtml`, but there is no Content-Security-Policy. | Add a Content-Security-Policy in the native shell; keep escaping rules tested. |
| File reads (GET) need no token | Media and image elements cannot send custom headers | Protected by the Host check, Sec-Fetch-Site and the same-origin policy. A future change could use a short-lived URL token. |
| Time-of-check/time-of-use race on symlinks | Paths are checked, then used. Another process of the same user could swap a directory for a symlink in between. | Accepted for the prototype (same-user attacker). Native code should use `openat`-style operations. |
| The whole home folder is a root | A valid session can change any file in home. This is by design for the File Manager. | Narrow the roots or add a per-folder permission prompt in the native File Manager. |
| The session token changes on every restart and never expires | The page must be reloaded after a restart. | The UI tells the user to reload (tested). |
| No TLS | Loopback only in normal use | Required before any non-local use (see §10.3). |
| Sandbox platforms may forward loopback ports to other addresses | Observed in this development sandbox: a port the server listens on at `127.0.0.1` was reachable through the sandbox's interface address. The request was then refused by the Host check. | The guard, not the bind address alone, is what protects the API in that case. |

## 11. Existing, planned and experimental: summary

| Item | Status |
|---|---|
| Web prototype (HTML/CSS/JS + Node.js) | **Existing.** Tested (116 unit tests, browser checks). Design reference only. |
| Prototype API security | **Existing, fixed in Stage 3.0.1** (loopback bind, Origin, Content-Type, session token, no CORS). Residual limits in §10.4. |
| Pure game rules (chess, solitaire, Connect Four, Minesweeper) | **Existing.** Reused in the native project. |
| Bazzite as base image | **Planned.** Not yet installed or tested. |
| Variant choice (`bazzite`, `bazzite-nvidia`, `bazzite-deck`) | **Planned.** Decision in Stage 3.1 based on the VM and the first hardware target. |
| Plasma 6 on Wayland with KWin | **Planned.** Verified in the VM in Stage 3.1. |
| Shell option A or B | **Experimental.** Proof in Stage 3.2. |
| Qt 6 / QML application framework | **Planned.** Build in Stage 3.1 with a hello-world app. |
| Settings service (KConfig + D-Bus) | **Planned.** Stage 3.3. |
| Hardware monitoring service | **Planned.** Stage 3.3. Source list is a design, values not yet read. |
| Hardware detection and compatibility report (§4.2) | **Planned.** Stage 3.3. Global requirement, not tied to any machine. |
| Hardware compatibility matrix (`HARDWARE_COMPATIBILITY.md`) | **Existing as a template.** Contains no results yet. Tiers in §2.5. |
| Lenovo development laptop | **Existing as a test machine only.** Not a target and not an assumption. |
| Notification Center history interface | **Experimental.** Depends on what Plasma exposes. |
| Flatpak integration | **Planned.** Stage 3.4. |
| Steam library discovery | **Experimental.** Needs a Steam install in the VM. |
| Wine/Proton/DXVK | **Needs real OS and real games.** Not in any stage here. |
| Custom image | **Planned.** Prototype in Stage 3.5. Not a production ISO. |

## 12. Open questions

- **Q1. Shell option A (Plasma-hosted) or B (standalone layer-shell)?** Decided by a proof in Stage 3.2.
- **Q2. UI toolkit: Qt Quick Controls with custom style, or Kirigami?** Default is Qt Quick Controls.
- **Q3. Base variant:** `bazzite` (AMD/Intel) for the first VM target, or the NVIDIA variant? Default: `bazzite` for the VM. Release support for NVIDIA needs a separate `bazzite-nvidia` test record. Target choice is no longer tied to one owner's machine (§2.4).
- **Q4. File manager:** Dolphin first, or a Banana-styled File Manager from the start?
- **Q5. Gaming launcher policy:** should Banana depend on Steam being installed in the image, or install it as Flatpak on first run?
- **Q6. Repository layout:** a new top-level native project (for example `banana-native/`) next to `banana-os/` (the prototype), or inside it? Default: separate directory, so the prototype stays runnable.
- **Q7. Licensing:** the repository's `banana-os` package is `UNLICENSED`. The license of the native code and of the image must be chosen before publication. The root project has its own license.
- **Q8. Hardware targets:** which machines enter the T1 (tested) tier first? The matrix must include a spread of CPU vendors (AMD, Intel), GPU vendors (AMD, Intel, NVIDIA, hybrid), manufacturers, Wi-Fi and audio chipsets, displays and storage controllers. No hardware claim is made until one is tested. **Decision (owner, approved):** the set is a long-term coverage target, implemented incrementally. Full coverage is not claimed until each physical device has been tested. Status: approved; 0 physical devices tested.
- **Q9. Release hardware policy:** the minimum supported CPU generation, the minimum RAM and storage, and the policy for NVIDIA proprietary drivers at first release. **Decision (owner):** no minimum CPU generation, RAM or storage requirement is set until real performance and compatibility results exist. NVIDIA proprietary driver support is optional, not mandatory for the base installation. Status: decided; measurements pending.

## 13. Technical risks

| Risk | Impact | Mitigation |
|---|---|---|
| Plasma or KWin changes break Look-and-Feel or applets | Shell breaks after an update | Pin the Plasma version in the image; add a VM test to CI |
| Shell option A cannot match the dock motion | Visual gap with the prototype | Accept the gap, or pick option B (Q1) |
| The Notification Center cannot read Plasma's history | Missing feature | Show "Not available"; rely on the tray |
| GPU acceleration is not available in the VM | Rendering and performance tests are not valid | Do not claim GPU results from the VM. Test on real hardware. Record the renderer string. |
| Steam or Proton behaviour changes | Game launch breaks | Launch through Steam's own URI; test each supported game; do not guarantee a game |
| Web prototype API used from another web page | Files deleted or overwritten | **Fixed in Stage 3.0.1** (§10.2). Residual risks in §10.4. Retire the prototype API from any shared setup. |
| Image updates break user settings | Settings lost | Schema versions, atomic writes, migration tests |
| Repository contains an unrelated Windows product | Confusion, larger clone | Documented in the audit; a decision on splitting is needed (Q6) |
| Scope creep into a kernel, compositor or installer | Schedule failure | Out of scope by rule; each stage has acceptance criteria |
| Licence not chosen | Cannot publish | Q7 |
| The first test machine becomes the implicit target | Other hardware breaks, unsupported claims | §2.4 and §2.5; the matrix requires a spread of vendors; no per-model code |
| Hardware features break on other machines (Wi-Fi, audio, display, storage) | Failed installs and support load | Detection with fallbacks (§4.2); T1 test set; T2 reports labelled |
| NVIDIA driver and Wayland limits | Poor experience or black screen on some systems | Separate `bazzite-nvidia` test record; documented limits; software fallback |
| Virtual machine results mistaken for hardware results | False support claims | VM reports labelled virtual and excluded from the matrix (§4.2) |
| Hardware data or IDs leak in reports | Privacy issue | Report is local, user-saved, with the serial number and MAC addresses excluded by default |

## 14. What this document does not decide

- The first hardware test set (Q8) and the release hardware policy (Q9).
- Whether Steam, Lutris or Waydroid are kept in the image (to be checked in the VM, Stage 3.1).
- The installer.
- Any compatibility claim for any game.
