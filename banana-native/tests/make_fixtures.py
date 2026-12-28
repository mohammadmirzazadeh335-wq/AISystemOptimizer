#!/usr/bin/env python3
"""Writes the committed fixture trees under tests/fixtures/.

Each fixture is a small, hand-checked copy of the sysfs and procfs paths the scanner reads.
The values are fictional or taken from public documentation. They are not a record of any
real machine. Run this script only when a fixture needs to change, then review the diff.
"""
import os
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent / "fixtures"

AMD_FLAGS = "fpu vme de pse tsc msr pae mce cx8 apic sep mtrr pge sse sse2 ht nx lm svm extapic"
INTEL_FLAGS = "fpu vme de pse tsc msr pae mce cx8 apic sep sse sse2 ht nx lm vmx est tm2 ssse3 sse4_1 sse4_2 avx avx2"
NO_VIRT_FLAGS = "fpu vme de pse tsc msr pae mce cx8 apic sep sse sse2 ht nx lm"

def cpuinfo(vendor, model, flags, extra_blocks=()):
    blocks = [
        f"processor\t: 0\nvendor_id\t: {vendor}\nmodel name\t: {model}\nflags\t\t: {flags}\n",
    ]
    for i, (m, f) in enumerate(extra_blocks, start=1):
        blocks.append(f"processor\t: {i}\nvendor_id\t: {vendor}\nmodel name\t: {m}\nflags\t\t: {f}\n")
    return "\n".join(blocks)

def write(base, rel, content):
    path = base / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    if isinstance(content, bytes):
        path.write_bytes(content)
    else:
        path.write_text(content)

def secure_boot(enabled):
    # 4 attribute bytes, then one value byte (1 = enabled, 0 = disabled).
    return bytes([0x06, 0x00, 0x00, 0x00, 1 if enabled else 0])

SECURE_BOOT = "sys/firmware/efi/efivars/SecureBoot-8be4df61-93ca-11d2-aa0d-00e098032b8c"
DMI = {"sys_vendor": "Fixture Systems", "product_name": "Fixture Laptop 14"}

def base_dmi(base):
    write(base, "sys/class/dmi/id/sys_vendor", DMI["sys_vendor"] + "\n")
    write(base, "sys/class/dmi/id/product_name", DMI["product_name"] + "\n")

def gpu(base, card, vendor, device, driver=None):
    dev = f"sys/class/drm/{card}/device"
    write(base, f"{dev}/vendor", vendor + "\n")
    write(base, f"{dev}/device", device + "\n")
    uevent = "DRIVER=" + driver + "\n" if driver else "PCI_SLOT_NAME=0000:04:00.0\n"
    write(base, f"{dev}/uevent", uevent)

def connector(base, card, name, status):
    write(base, f"sys/class/drm/{card}-{name}/status", status + "\n")

def net(base, name, wireless=False):
    write(base, f"sys/class/net/{name}/operstate", "up\n")
    if wireless:
        write(base, f"sys/class/net/{name}/wireless", "")

def block(base, name, rotational, model, nvme_controller=None):
    write(base, f"sys/block/{name}/queue/rotational", f"{rotational}\n")
    if nvme_controller:
        write(base, f"sys/class/nvme/{nvme_controller}/model", model + "\n")
    else:
        write(base, f"sys/block/{name}/device/model", model + "\n")

def sound(base, card, card_id, driver):
    write(base, f"sys/class/sound/{card}/id", card_id + "\n")
    write(base, f"sys/class/sound/{card}/device/uevent", f"DRIVER={driver}\n")

def build(name, fn):
    base = ROOT / name
    if base.exists():
        for p in sorted(base.rglob("*"), reverse=True):
            if p.is_file():
                p.unlink()
            else:
                p.rmdir()
    base.mkdir(parents=True)
    fn(base)

def amd_amdgpu(b):
    write(b, "proc/cpuinfo", cpuinfo("AuthenticAMD", "AMD Ryzen 5 5500U with Radeon Graphics", AMD_FLAGS,
                                     extra_blocks=[("AMD Ryzen 5 5500U with Radeon Graphics", NO_VIRT_FLAGS)]))
    write(b, SECURE_BOOT, secure_boot(True))
    base_dmi(b)
    gpu(b, "card0", "0x1002", "0x1638", "amdgpu")
    connector(b, "card0", "eDP-1", "connected")
    connector(b, "card0", "HDMI-A-1", "disconnected")
    write(b, "sys/class/drm/renderD128/dev", "226:128\n")
    net(b, "lo")
    net(b, "wlan0", wireless=True)
    net(b, "eth0")
    write(b, "sys/class/bluetooth/hci0/type", "primary\n")
    sound(b, "card0", "Generic", "snd_hda_intel")
    block(b, "nvme0n1", 0, "FIXTURE NVME 512G", nvme_controller="nvme0")

def intel_i915(b):
    write(b, "proc/cpuinfo", cpuinfo("GenuineIntel", "Intel(R) Core(TM) i5-1135G7 @ 2.40GHz", INTEL_FLAGS))
    write(b, SECURE_BOOT, secure_boot(False))
    base_dmi(b)
    gpu(b, "card0", "0x8086", "0x9a49", "i915")
    connector(b, "card0", "eDP-1", "connected")
    write(b, "sys/class/drm/renderD128/dev", "226:128\n")
    net(b, "lo")
    net(b, "wlan0", wireless=True)
    write(b, "sys/class/bluetooth/hci0/type", "primary\n")
    sound(b, "card1", "PCH", "snd_hda_intel")
    block(b, "sda", 1, "FIXTURE HDD 1T")

def nvidia_hybrid(b):
    write(b, "proc/cpuinfo", cpuinfo("AuthenticAMD", "AMD Ryzen 7 5800H", AMD_FLAGS))
    write(b, SECURE_BOOT, secure_boot(True))
    base_dmi(b)
    gpu(b, "card0", "0x1002", "0x1638", "amdgpu")
    gpu(b, "card1", "0x10de", "0x2520", "nvidia")
    connector(b, "card0", "eDP-1", "connected")
    write(b, "sys/class/drm/renderD128/dev", "226:128\n")
    write(b, "sys/class/drm/renderD129/dev", "226:129\n")
    net(b, "lo")
    sound(b, "card0", "Generic", "snd_hda_intel")
    block(b, "nvme0n1", 0, "FIXTURE NVME 1T", nvme_controller="nvme0")

def legacy_nouveau(b):
    # No /sys/firmware/efi: legacy BIOS. No vmx/svm flag: virtualization off or absent.
    write(b, "proc/cpuinfo", cpuinfo("GenuineIntel", "Intel(R) Core(TM)2 Duo CPU", NO_VIRT_FLAGS))
    base_dmi(b)
    gpu(b, "card0", "0x10de", "0x0a65", "nouveau")
    connector(b, "card0", "LVDS-1", "connected")
    net(b, "lo")
    block(b, "sda", 1, "FIXTURE HDD 320G")
    # The Bluetooth class directory is intentionally absent: its visibility is unknown.

def unknown_hardware(b):
    write(b, "proc/cpuinfo", cpuinfo("HypotheticalVendor", "Unrecognised Processor 9000", NO_VIRT_FLAGS))
    write(b, SECURE_BOOT, secure_boot(False))
    base_dmi(b)
    gpu(b, "card0", "0xdead", "0xbeef")                 # unknown vendor, no driver bound
    gpu(b, "card1", "not-a-hex-value", "0x0001", "vendor-x")  # malformed vendor file, unknown driver
    net(b, "lo")
    sound(b, "card0", "Unknown", "vendor_x_audio")
    block(b, "sdb", 0, "FIXTURE SSD")

def malformed_sysfs(b):
    write(b, "proc/cpuinfo", "processor : 0\nvendor_id : GenuineIntel\n")  # no flags line
    write(b, SECURE_BOOT, bytes([0x06, 0, 0, 0]))         # too short
    base_dmi(b)
    gpu(b, "card0", "0x8086", "0x9a49", "i915")
    write(b, "sys/class/drm/card0/device/uevent", "DRIVER=i915\n")
    net(b, "lo")
    net(b, "wlan0", wireless=True)
    block(b, "sda", 2, "FIXTURE ODD VALUE")                 # rotational value not 0 or 1

FIXTURES = {
    "amd-amdgpu": amd_amdgpu,
    "intel-i915": intel_i915,
    "nvidia-hybrid": nvidia_hybrid,
    "legacy-nouveau": legacy_nouveau,
    "unknown-hardware": unknown_hardware,
    "malformed-sysfs": malformed_sysfs,
}

if __name__ == "__main__":
    for name, fn in FIXTURES.items():
        build(name, fn)
        print("wrote", name)
