#!/usr/bin/env bash
# Creates and boots the DISPOSABLE Bazzite KDE test VM described in vm/README.md.
#
# Default is --dry-run: prints the plan and the QEMU command and changes nothing.
#   --run          create vm/state/disk.qcow2 (if missing) and start the VM
#   --allow-tcg    allow software emulation when /dev/kvm is missing (very slow)
#   --iso=PATH     Bazzite ISO path (default: vm/state/bazzite.iso)
#
# Every file this script writes is inside vm/state/. It never opens a host disk
# or device. The only device it looks at is /dev/kvm, and only to check that it exists.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VM_DIR="$(cd "$HERE/.." && pwd)"
STATE_DIR="$VM_DIR/state"
# shellcheck source=../config/vm.env
. "$VM_DIR/config/vm.env"

MODE=dry-run
ALLOW_TCG=0
ISO="$STATE_DIR/bazzite.iso"
for arg in "$@"; do
  case "$arg" in
    --dry-run) MODE=dry-run ;;
    --run) MODE=run ;;
    --allow-tcg) ALLOW_TCG=1 ;;
    --iso=*) ISO="${arg#--iso=}" ;;
    -h|--help) sed -n '2,10p' "$0"; exit 0 ;;
    *) echo "unknown option: $arg" >&2; exit 64 ;;
  esac
done

case "$ISO" in
  /dev/*) echo "error: refusing a device path for the ISO" >&2; exit 64 ;;
esac

# Acceleration: KVM is required for a usable VM.
ACCEL=kvm
if [ ! -e /dev/kvm ]; then
  if [ "$MODE" = run ] && [ "$ALLOW_TCG" -ne 1 ]; then
    echo "error: /dev/kvm is not available, so this host cannot run the VM with hardware acceleration." >&2
    echo "       Run on a host with KVM (Intel VT-x or AMD-V enabled), or use --allow-tcg for a slow test." >&2
    exit 2
  fi
  ACCEL=tcg
  echo "warning: /dev/kvm not found: the plan uses TCG software emulation (very slow)." >&2
fi

# UEFI firmware (Bazzite boots UEFI). Search the usual distribution paths.
OVMF_CODE=""
for c in /usr/share/OVMF/OVMF_CODE_4M.fd /usr/share/OVMF/OVMF_CODE.fd \
         /usr/share/edk2/ovmf/OVMF_CODE.fd /usr/share/edk2-ovmf/x64/OVMF_CODE.fd; do
  if [ -f "$c" ]; then OVMF_CODE="$c"; break; fi
done
OVMF_VARS_TEMPLATE=""
for c in /usr/share/OVMF/OVMF_VARS_4M.fd /usr/share/OVMF/OVMF_VARS.fd \
         /usr/share/edk2/ovmf/OVMF_VARS.fd /usr/share/edk2-ovmf/x64/OVMF_VARS.fd; do
  if [ -f "$c" ]; then OVMF_VARS_TEMPLATE="$c"; break; fi
done
if [ -z "$OVMF_CODE" ] || [ -z "$OVMF_VARS_TEMPLATE" ]; then
  echo "warning: UEFI firmware (OVMF) not found. Install the OVMF package for your distribution." >&2
  if [ "$MODE" = run ]; then exit 3; fi
fi

DISK="$STATE_DIR/disk.qcow2"
VARS="$STATE_DIR/OVMF_VARS.fd"

if [ "$MODE" = run ]; then
  if [ ! -f "$DISK" ] && [ ! -f "$ISO" ]; then
    echo "error: no disk yet and no ISO at $ISO. Download the Bazzite ISO and pass --iso=PATH." >&2
    exit 4
  fi
  mkdir -p "$STATE_DIR"
  if [ ! -f "$DISK" ]; then
    command -v qemu-img >/dev/null || { echo "error: qemu-img not installed" >&2; exit 5; }
    qemu-img create -f qcow2 "$DISK" "${VM_DISK_GB}G"
  fi
  if [ ! -f "$VARS" ]; then
    [ -n "$OVMF_VARS_TEMPLATE" ] || { echo "error: OVMF vars template missing" >&2; exit 3; }
    cp "$OVMF_VARS_TEMPLATE" "$VARS"
  fi
fi

# GPU: virtio-vga is the baseline (software). virtio-vga-gl asks the host for 3D (virgl).
if [ "$VM_GL" = 1 ]; then
  GPU=(-device virtio-vga-gl -display "${VM_DISPLAY:-gtk},gl=on")
else
  GPU=(-device virtio-vga -display "${VM_DISPLAY:-gtk}")
fi

CPU_ARGS=(-cpu host)
if [ "$ACCEL" = tcg ]; then CPU_ARGS=(-cpu max); fi

CMD=(qemu-system-x86_64
  -name "$VM_NAME"
  -machine "q35,accel=$ACCEL"
  "${CPU_ARGS[@]}"
  -smp "$VM_CPUS"
  -m "$VM_RAM_MB"
  -drive "if=pflash,format=raw,readonly=on,file=${OVMF_CODE:-OVMF_CODE_NOT_FOUND}"
  -drive "if=pflash,format=raw,file=${VARS}"
  -drive "file=${DISK},if=virtio,format=qcow2"
)
if [ -f "$ISO" ]; then
  CMD+=(-drive "file=${ISO},media=cdrom,readonly=on" -boot order=dc)
fi
CMD+=("${GPU[@]}"
  -device qemu-xhci -device usb-kbd -device usb-tablet
  -netdev "${VM_NET},id=net0" -device virtio-net-pci,netdev=net0
)

echo "== Banana Bazzite KDE test VM: $MODE"
echo "   name=$VM_NAME  ram=${VM_RAM_MB}MB  vcpus=$VM_CPUS  disk=${VM_DISK_GB}GB  accel=$ACCEL  gl=$VM_GL"
echo "   state directory: $STATE_DIR  (the only location this script writes)"
if [ ! -f "$ISO" ]; then echo "   note: no ISO at $ISO (needed for a first install)"; fi
printf '   command:'; printf ' %q' "${CMD[@]}"; echo

if [ "$MODE" = dry-run ]; then
  echo "dry run: nothing was created or started. Use --run to start the VM."
  exit 0
fi

mkdir -p "$STATE_DIR"
exec "${CMD[@]}"
