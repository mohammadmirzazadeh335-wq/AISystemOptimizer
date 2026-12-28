# Banana OS: disposable Bazzite KDE test VM (Stage 3.1)

This directory holds the kit for a **disposable** Bazzite KDE Plasma test VM.
It is for system-level experiments only. It is not a production image, and it
does not install anything on a physical machine.

## Status

**Not yet booted.** The kit is written and tested, but the VM has not run. This
environment has no hardware virtualisation (`/dev/kvm` is missing) and cannot
download the Bazzite image. See `docs/STAGE3_1_REPORT.md` for the blocker and the
decisions needed.

## Requirements (host)

- Linux host with KVM: Intel VT-x or AMD-V enabled in firmware, `/dev/kvm` present.
- QEMU (`qemu-system-x86_64`, `qemu-img`) and OVMF (UEFI firmware).
- About 4 GB RAM free for the guest, 2 vCPUs, and about 40 GB of disk space in
  `vm/state/` (thin qcow2, grows on demand).
- A Bazzite ISO. Get it from the official Bazzite download page and verify its
  checksum. These scripts do not download it.

## Setup

```bash
cd banana-os/vm
host/create-vm.sh            # dry run: prints the plan and the QEMU command, changes nothing
host/create-vm.sh --run --iso=/path/to/bazzite-kde.iso   # creates vm/state/ files and boots
```

`--run` refuses to start without `/dev/kvm`. `--allow-tcg` permits software
emulation. It is very slow, and a result from it is not a valid test of the
desktop or of GPU behaviour.

Settings live in `config/vm.env` (RAM, vCPUs, disk size, GPU mode, networking).

## Verifying the guest

Inside the booted Bazzite guest, from a terminal in the Plasma session:

```bash
node guest/verify-session.mjs     # or copy the file in; read-only, prints JSON
```

It checks: Wayland session, `kwin_wayland` running, `plasmashell` running, KDE
desktop, Plasma 6, Bazzite OS, Wayland display, session D-Bus. It also reports
the GL renderer. The exit code is 0 only when every required check passes.
The renderer is reported as `hardware`, `software` (llvmpipe), `host-3d`
(virgl), or `unknown`. Software rendering is a valid result and is shown as such.

## Safety rules

- The scripts write only inside `vm/state/` (git-ignored). They never open a host
  disk or device, and they never change the host network.
- Networking is user-mode NAT. The guest has no bridge to the host LAN.
- The ISO path must be a file. Device paths are refused.

## Known limitations

- GPU acceleration is **not verified**. The default is `virtio-vga` (software).
  `VM_GL=1` asks for `virtio-vga-gl` (virgl). Whether it works depends on the host
  GPU, drivers, and QEMU build, and must be tested on a real host.
- 4 GB RAM and 2 vCPUs are tight for a Plasma session with a browser. Expect slow
  compositing and swap if the guest is pushed.
- Bazzite is an immutable (rpm-ostree) OS. Changes to the guest are not persisted
  to the image unless layered and rebooted. Treat the VM as disposable.
- Nothing here tests suspend, audio, controllers, or Steam.
