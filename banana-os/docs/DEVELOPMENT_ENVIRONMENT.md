# Development environment: Bazzite KDE virtual machine

Status: proposal (Stage 3.0). Nothing here has been installed. Commands marked **(verify)** must be checked in Stage 3.1 before they are relied on.

## 1. Rule: system experiments happen only in a disposable VM

- The developer's physical host is not changed. No Bazzite, Plasma, Qt, Flatpak or test tool is installed on it for this project.
- All system-level work (login sessions, KWin scripts, D-Bus services, Flatpak installs, image builds) runs in a **disposable VM**.
- The VM is recreated from a snapshot or from the image. A snapshot is taken before each stage and after each passing acceptance test.
- The VM is not used for hardware claims. See §6.

## 2. Recommended VM configuration

| Resource | Recommendation | Reason |
|---|---|---|
| Hypervisor | QEMU/KVM with virt-manager, or VirtualBox, on the host | Both are common. The choice is the developer's. Document what is used in the Stage 3.1 report. |
| CPU | 4 vCPU (host CPU model passed through if possible) | Qt builds and KWin need several cores. |
| RAM | 8 GB minimum, 16 GB recommended | Plasma, KWin, a Qt build and a Flatpak runtime together need more than 8 GB under load. |
| Disk | 80 GB virtual disk, thin provisioned | Bazzite images, Flatpak runtimes, Qt SDK and build trees. |
| Firmware | UEFI (OVMF), Secure Boot off for the first test | Bazzite is UEFI. Secure Boot may be enabled later with the custom key (Stage 3.5). |
| Display | virtio-gpu, with and without 3D acceleration as two separate test configurations | Acceleration cannot be assumed (see §5). |
| Network | NAT for package downloads; no bridged access to the host LAN by default | Limits exposure of the test system. |
| Input | virtio keyboard and tablet (absolute pointer) | Mouse behaviour in Wayland sessions. |
| Gamepad | Passthrough is **optional** and only for Stage 3.4 controller tests | Not needed for the desktop stages. |

The VM image is the Bazzite ISO or the existing Bazzite image (`ghcr.io/ublue-os/bazzite:stable` installed through the installer). The installed system is then rebased to the custom image in Stage 3.5. The exact variant is an open question (ARCHITECTURE Q3).

## 3. Required tools inside the VM

Tools are installed in the VM host system (the VM's Bazzite) only where the image allows, otherwise in a **toolbox or distrobox container**. Bazzite's Fedora Atomic base keeps `/usr` read-only, so layering is done with `rpm-ostree` only when needed, and most development uses a container. **(verify which tools the Bazzite image already includes.)**

| Tool | Purpose | Where |
|---|---|---|
| git, gh | Repository access; pull requests | Container or host |
| podman, distrobox or toolbox | Development containers, image builds | Host (Bazzite provides these) **(verify)** |
| Qt 6 SDK: qtbase, qtdeclarative (QML), qtdeclarative-devel tools (qmllint, qmlformat, qmltestrunner) | Build and test QML and C++ | Development container |
| KDE Frameworks 6 development packages: KConfig, KIO, KService, KCoreAddons, KI18n, KNotifications | Settings, file access, app discovery | Development container |
| LayerShellQt development package | Only for Option B shell prototypes | Development container |
| CMake, Ninja, GCC/Clang | Build | Development container |
| `busctl`, `systemctl --user`, `journalctl --user` | Inspect D-Bus and user services | Host (systemd) |
| `qdbus6` / `gdbus` | Call KWin and Plasma D-Bus interfaces (KWin scripting) | Host |
| `kpackagetool6` | Install and list KPackage packages (KWin scripts, Look-and-Feel) | Host **(verify)** |
| `flatpak`, `flatpak-builder` | Build and run Banana Flatpaks | Host or container |
| `cosign` | Sign images in Stage 3.5 | Host or CI |
| `bootc`, `rpm-ostree`, `podman` | Build and switch the custom image in Stage 3.5 | VM host |
| Node.js ≥ 18.15 | Run the legacy prototype tests | Host or container |

Example package names for Fedora-based systems (taken from a third-party Plasma 6 project, to be verified in Stage 3.1): `qt6-qtbase-devel`, `qt6-qtdeclarative-devel`, `kf6-kconfig-devel`, `layer-shell-qt-devel`, `cmake`, `gcc-c++`.

## 4. QML and Qt development workflow

1. **Edit on the host** (the editor runs on the physical host, outside the VM). The project directory is shared into the VM or cloned inside it. **(verify which share method works on the chosen hypervisor.)**
2. **Build inside the container:**
   ```
   cmake -B build -G Ninja
   cmake --build build
   ```
3. **Run C++ unit tests:** `ctest --test-dir build --output-on-failure`
4. **Lint QML:** `qmllint` over the QML directory; formatting with `qmlformat` (check mode in CI).
5. **Run QML tests:** `qmltestrunner` on the `tests/qml` directory.
6. **Run a shell component** inside the VM Plasma Wayland session. Use the Plasma desktop scripting console for quick checks, and a KPackage install for Look-and-Feel and KWin script packages.
7. **Hot reload:** QML files can be reloaded by restarting the component. A full Plasma restart is only needed for applets and the Look-and-Feel package. **(verify)**
8. **Logs:** `journalctl --user -f` and the Qt log categories (`QT_LOGGING_RULES`).

## 5. Wayland testing approach

- Each acceptance test runs in a **Plasma 6 Wayland session inside the VM**. X11 sessions are not tested, because Banana targets Wayland only (see ARCHITECTURE §2.3).
- **Acceleration is not assumed.** Two configurations are tested:
  1. *Software rendering* (Qt Quick software backend, for example `QT_QUICK_BACKEND=software`, and Mesa's software GL). Used for functional tests and layout tests. This is the required baseline.
  2. *Virtual GPU with 3D* (virtio-gpu with virgl, if the host supports it). Used only to check that the GPU path starts and renders. **(verify that virgl is available on the chosen hypervisor.)**
- Every test run records the renderer: output of `eglinfo` or `glxinfo -B`, and the Qt graphics backend in the log. A test report without the renderer string is not accepted.
- **Performance numbers from the VM are not reported as hardware results.** Frame time, CPU and memory use are measured and labelled "VM, software rendering". Real numbers come from real hardware in a later stage.
- Screenshot tests compare against a reference image taken from the same configuration. Tolerances are stated in the test.
- Input tests use `ydotool` or the virtual input device for keyboard and pointer; gamepad tests (Stage 3.4) need a virtual gamepad or the optional passthrough. **(verify tool availability.)**

## 6. Hardware claims

No hardware claim (GPU, battery, Bluetooth, Wi-Fi, brightness, temperature, game compatibility) is made from the VM. A feature that depends on hardware is tested for its honest state in the VM:
- If the backend reports the value, the UI shows it.
- If the backend does not exist, the UI shows Not available.
- A hardware claim is only made after a test on a named real machine, recorded in the stage report.

## 7. Git workflow

- The working branch for the current task is used for all commits. No other branch is created or pushed by the stage work unless the owner asks.
- Commits are scoped to one stage or one task, with a message that names the stage (for example "Stage 3.0: architecture documents").
- Changes to the legacy prototype are kept separate from native changes, so the prototype's history stays readable.
- Files that belong to the unrelated Windows product at the repository root are not touched.
- Generated artifacts (build directories, VM images, Flatpak repositories, ISOs, package outputs) are never committed. They are listed in `.gitignore` before the first build.
- Signing keys and secrets are never committed. The cosign private key is a CI secret (Stage 3.5).
- Before a push: run the prototype tests (`npm test`) and, from Stage 3.1, the native tests (`ctest`, `qmltestrunner`).

## 8. Build and test commands

| Command | Scope | Status |
|---|---|---|
| `npm test` (in `banana-os/`) | Legacy prototype unit tests (116, including the security tests) | **Existing, passing** |
| `npm run test:security-browser` | Legacy prototype security browser checks (needs Chrome and puppeteer-core) | **Existing** |
| `npm run test:game-center` | Legacy prototype Game Center browser checks (needs Chrome and puppeteer-core) | **Existing** |
| `npm run test:browser` | Legacy prototype browser smoke suite | **Existing** |
| `cmake -B build -G Ninja && cmake --build build` | Native build | **Planned (Stage 3.1)** |
| `ctest --test-dir build --output-on-failure` | Native C++ tests | **Planned (Stage 3.1)** |
| `qmltestrunner -input tests/qml` | Native QML tests | **Planned (Stage 3.1)** |
| `qmllint` / `qmlformat --check` | QML static checks | **Planned (Stage 3.1)** |
| `flatpak-builder` | Banana Flatpak builds | **Planned (Stage 3.4)** |
| `podman build -f image/Containerfile` | Custom image build | **Planned (Stage 3.5)** |
| VM acceptance scripts (`tests/vm/`) | Login, shell, services, settings persistence | **Planned (Stage 3.2 onward)** |

No command in this table is claimed to work for the native project until its stage has run it in the VM.

## 9. Snapshots and reset

- Snapshot after the base install, after the development container is created, and after every passing acceptance test.
- A broken VM is restored from the last snapshot, not repaired by hand, so every result is reproducible.
- The VM's disk and snapshots are kept outside the repository.
