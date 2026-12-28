# Stage 3.1: Windows 11 Pro host feasibility (feasibility only)

Status: **feasibility report. Nothing has been installed, no BIOS setting changed,
no VM started, and no host script written.** Implementation waits for approval.

Target host (user-reported, not verified on the machine):
- Windows 11 Pro, AMD Ryzen 5 5500U (Lucienne, Zen 2, 6C/12T)
- 8 GB RAM, integrated AMD Radeon graphics (Radeon 7 / Vega-based, 7 CUs)

## Hardware facts (vendor specifications)

- The 5500U lists **AMD-V (SVM)** support. AMD-V must be enabled in firmware.
  Sources: [cpus-data.com](https://cpus-data.com/cpu/amd_ryzen_5_5500u), [AMD product page](https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-5000-series/amd-ryzen-5-5500u.html).
- The integrated GPU is the Radeon 7 (Renoir/Lucienne family). It has no separate VRAM
  and cannot be passed through to a VM on a consumer Windows 11 Pro host.

## Option A: Hyper-V (built into Windows 11 Pro)

Pros
- Already in Windows 11 Pro. No third-party installer. Gen 2 VMs use UEFI, which Bazzite needs.
- Simplest route to a booted guest with the least extra software.

Cons and risks
- **No GPU acceleration for this host.** GPU partitioning (GPU-P) and device assignment
  (DDA) are not supported on Windows 11 Pro hosts, and the 5500U iGPU is not a partitionable
  GPU. The guest gets a synthetic display (Linux `hyperv_drm`). Plasma Wayland may run,
  but expect software rendering only. This must be measured, not assumed.
  Source: [Microsoft GPU-P guidance](https://learn.microsoft.com/en-us/windows-server/virtualization/hyper-v/gpu-partitioning).
- **Enabling Hyper-V needs a reboot and a host configuration change.** It also changes how
  Windows uses virtualisation: once Hyper-V is enabled, Windows runs on top of the Hyper-V
  hypervisor for the whole system, including Virtualisation-Based Security features.
- Gen 2 Linux guests need Secure Boot set to the **Microsoft UEFI Certificate Authority**
  template, or Secure Boot disabled in the VM. This is per Microsoft's Linux guidance and is
  unverified for the current Bazzite image.
- Dynamic Memory must be off for a predictable test; the VM takes its RAM from the 8 GB host.

Verdict: **feasible for boot and Plasma Wayland. Not feasible for GPU acceleration on this host.**

## Option B: VirtualBox 7 (third-party, free)

Pros
- Runs on Windows 11 Pro without Hyper-V. Native VT-x/AMD-V mode is much faster when
  Hyper-V is off.
- Has a VMSVGA adapter with OpenGL 2.1 3D acceleration for Linux guests (documented as
  experimental). This is a better chance for Plasma compositing than Hyper-V's synthetic
  display. It is still not the host's Radeon GPU. Expect no Vulkan.

Cons and risks
- **Hyper-V or the Windows Hypervisor Platform must be off for native speed.** VirtualBox
  documents poor performance when Hyper-V or WHP is active. Turning them off also disables
  WSL2, Virtual Machine Platform, Windows Sandbox, and Virtualisation-Based Security features.
  Source: [VirtualBox 7 known limitations](https://www.virtualbox.org/manual/ch14.html).
- Installing VirtualBox is third-party software installation on the host, and it needs approval.
- VirtualBox's 3D support is marked experimental. Whether KWin under Plasma Wayland works with
  it on Bazzite is **unverified**.

Verdict: **feasible, with a real performance and feature trade-off. Keep as the fallback
for GPU or 3D tests.**

## Option C: QEMU on Windows

Not recommended now. Windows QEMU builds exist, but the WHPX accelerator is less mature
than KVM, and the setup is more complex. It adds risk without a clear gain over A or B.

## Option D: WSL2

Not a VM host for this purpose. The user has already ruled out WSL as a KVM replacement.

## Memory budget (8 GB host)

Windows 11 idle commonly uses about 2.5–3.5 GB, depending on what runs. This is an
estimate, not a measurement on the laptop. Measure it before choosing a value.

| Guest RAM | Fit on 8 GB host | Recommendation |
|---|---|---|
| 2048 MB | Safe, too small for Plasma with browser | Only a boot smoke test |
| 3072 MB | Fits if the host is mostly idle | **Default proposal for Windows** |
| 4096 MB | Tight: little headroom for Windows and swap | Use only after measuring host free memory |

The Linux `vm.env` default of 4096 MB stays for KVM hosts. On Windows the value must be
configurable and conservative, with 3072 MB as the proposed default.

## Proposed approach (only after approval)

1. **Primary: Hyper-V Gen 2 VM** for the first boot and Plasma Wayland check. It is the
   simplest reliable option on this edition. No software installed except the Bazzite ISO.
2. The VM disk and state files stay in `banana-os/vm/state/` (git-ignored), set with
   `New-VM -Path` and the VHDX path. Nothing is written to host partitions or physical disks.
3. A PowerShell host script with the same dry-run-by-default behaviour as the Linux script.
   Real actions need explicit flags. It refuses to run as a physical-disk target.
4. **Fallback: VirtualBox**, only if GL or 3D testing is needed and the user accepts disabling
   Hyper-V features on the host.

## Decisions needed before implementation

1. Approve **Hyper-V** as the primary Windows path. This means enabling the Hyper-V feature
   and rebooting the laptop, which changes WSL2/VBS-related behaviour.
2. Approve the **3 GB** guest default for Windows, or give another value after you check
   free RAM with Windows idle.
3. Confirm the laptop is the **first boot machine** for the real hardware test. Booting
   Bazzite on this machine uses its Radeon iGPU driver path, but the result is still only a
   VM result, not a physical-install result.
4. Confirm that a Windows dry-run script is wanted now. Without Windows to run it, it can
   only be tested for syntax and planning logic on Linux, and that limits its test value.

## Not verified

- Whether AMD-V is enabled in this laptop's firmware. This must be checked by the user.
- Whether Bazzite boots in Hyper-V Gen 2 with the chosen Secure Boot setting.
- Plasma Wayland under Hyper-V (`hyperv_drm`) and under VirtualBox VMSVGA.
- Any GPU acceleration in the guest on this hardware. Current expectation: none on Hyper-V.

## Sources

- AMD Ryzen 5 5500U specifications: [cpus-data.com](https://cpus-data.com/cpu/amd_ryzen_5_5500u), [cpu-compare.com](https://www.cpu-compare.com/cpu/amd_ryzen_5_5500u)
- Hyper-V requirements: [Microsoft Learn](https://learn.microsoft.com/en-us/virtualization/hyper-v-on-windows/reference/hyper-v-requirements)
- GPU-P and DDA host support: [Microsoft Learn, GPU partitioning](https://learn.microsoft.com/en-us/windows-server/virtualization/hyper-v/gpu-partitioning), [Troubleshooting](https://learn.microsoft.com/en-us/troubleshoot/windows-server/virtualization/troubleshoot-hyper-v-gpu-assignment-partitioning-passthrough-issues)
- VirtualBox 7 known limitations: [virtualbox.org manual ch14](https://www.virtualbox.org/manual/ch14.html)
- VirtualBox graphics controllers: [Baeldung](https://www.baeldung.com/linux/vboxvga-vmsvga-vboxsvga-virtualbox)
- Hyper-V and VirtualBox coexistence: [VirtualBox forum, 2025](https://forums.virtualbox.org/viewtopic.php?t=114014)
