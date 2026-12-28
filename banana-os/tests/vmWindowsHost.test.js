// Tests for the Windows (Hyper-V) VM host script, vm/host/create-vm.ps1.
//
// Two layers:
//  1. Static safety checks that run everywhere. They read the script and enforce the rules:
//     no feature enablement, no reboot, no firmware/BIOS change, no partition or disk
//     cmdlets, and every Hyper-V change sits behind the -Run guard.
//  2. Runtime checks (self-test and dry run). They need PowerShell (pwsh). They are skipped
//     when pwsh is missing, and the skip is reported. Nothing here runs Windows cmdlets that
//     change the host: the self-test uses fixtures, and the dry run only reads host facts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PS1 = path.join(ROOT, 'vm', 'host', 'create-vm.ps1');
const PSD1 = path.join(ROOT, 'vm', 'config', 'vm-windows.psd1');

const src = fs.readFileSync(PS1, 'utf8');
const psd = fs.readFileSync(PSD1, 'utf8');
const lines = src.split(/\r?\n/);

// Code lines only: drop comment-only lines and the comment-based help block.
const helpEnd = src.indexOf('#>');
const codeText = src.slice(helpEnd + 2)
  .split(/\r?\n/)
  .filter((l) => !/^\s*#/.test(l))
  .join('\n');

test('windows: the script and its config exist', () => {
  assert.ok(fs.existsSync(PS1));
  assert.ok(fs.existsSync(PSD1));
});

test('windows: configuration has conservative defaults', () => {
  const val = (k) => Number(new RegExp(`${k}\\s*=\\s*(\\d+)`).exec(psd)?.[1]);
  assert.equal(val('MemoryMB'), 3072, 'proposed guest RAM is 3072 MB');
  assert.equal(val('MemoryReserveMB'), 1024);
  assert.equal(val('Processors'), 2);
  assert.ok(val('DiskGB') >= 30 && val('DiskGB') <= 80);
  assert.match(psd, /SecureBootTemplate\s*=\s*'MicrosoftUEFICertificateAuthority'/);
  assert.match(psd, /SwitchName\s*=\s*'Default Switch'/);
});

test('windows: memory is bounded in the script (2048-4096 MB)', () => {
  assert.match(src, /\$Memory -ge 2048 -and \$Memory -le 4096/);
});

test('windows: dry run is the default; -Run is an explicit switch', () => {
  assert.match(src, /\[switch\]\$Run/);
  assert.match(src, /\[switch\]\$Start/);
  assert.match(src, /if \(-not \$Run\)/);
});

test('windows: nothing that enables features, reboots, changes firmware or touches disks/partitions', () => {
  const forbidden = [
    'Enable-WindowsOptionalFeature', 'Disable-WindowsOptionalFeature', 'Enable-WindowsFeature',
    'Install-\\w+', 'Uninstall-\\w+', 'Restart-Computer', 'Stop-Computer', 'Restart-VM',
    'Remove-VM\\b', 'Remove-Item', 'Clear-Disk', 'Format-Volume', 'New-Partition', 'Remove-Partition',
    'Initialize-Disk', 'Set-Partition', 'Set-Disk', 'bcdedit', 'Set-ItemProperty', 'Set-Service',
    'Start-Process', 'Invoke-WebRequest', 'Invoke-RestMethod', 'Expand-Archive', 'choco\\b', 'winget\\b',
  ];
  for (const f of forbidden) {
    const re = new RegExp(`(^|[^\\w-])${f}`, 'm');
    assert.doesNotMatch(codeText, re, `forbidden operation found: ${f}`);
  }
});

test('windows: Hyper-V is never enabled by the script (no Enable-* on any line)', () => {
  assert.doesNotMatch(codeText, /\bEnable-/);
  assert.doesNotMatch(codeText, /\bDisable-/);
});

test('windows: mutating Hyper-V cmdlets only appear inside Invoke-Create (run path)', () => {
  const mutating = /^\s*(New-VHD|New-VM|Set-VM\w*|Add-VMDvdDrive|Start-VM)\b/;
  const fnStart = lines.findIndex((l) => /^function Invoke-Create\b/.test(l));
  const fnEnd = lines.findIndex((l, i) => i > fnStart && /^}/.test(l));
  assert.ok(fnStart > 0 && fnEnd > fnStart, 'Invoke-Create found');
  lines.forEach((l, i) => {
    if (mutating.test(l)) {
      assert.ok(i > fnStart && i < fnEnd || /^if \(\$Start\)/.test(lines[i - 1] || '') || /Start-VM -Name/.test(l),
        `mutating cmdlet outside the run path at line ${i + 1}: ${l.trim()}`);
    }
  });
});

test('windows: Invoke-Create is reachable only after the plan is ready and -Run is set', () => {
  const callIdx = lines.findIndex((l) => /^Invoke-Create -Config/.test(l));
  const readyGuard = lines.findIndex((l) => /if \(-not \$plan\.Ready\)/.test(l));
  const runGuard = lines.findIndex((l) => /if \(-not \$Run\)/.test(l));
  assert.ok(callIdx > 0 && readyGuard > 0 && runGuard > 0);
  assert.ok(readyGuard < callIdx && runGuard < callIdx, 'both guards precede the create call');
});

test('windows: Start-VM runs only with -Start, and -Start requires -Run', () => {
  const startIdx = lines.findIndex((l) => /^\s*Start-VM -Name/.test(l));
  assert.ok(startIdx > 0);
  const before = lines.slice(0, startIdx).reverse().find((l) => /^if \(/.test(l));
  assert.match(before, /^if \(\$Start\)/);
  assert.match(src, /if \(\$Start -and -not \$Run\)/);
});

test('windows: no VM is overwritten and existing VM names are refused', () => {
  assert.match(src, /A VM named .* already exists/);
  assert.match(src, /Name -eq \$Config|VmExists/);
});

test('windows: device paths are refused for the ISO and in path checks', () => {
  assert.match(src, /PhysicalDrive/);
  assert.match(src, /Refusing a device path/);
});

test('windows: state paths are checked against the state directory (no escape)', () => {
  assert.match(src, /function Test-PathInside/);
  assert.match(src, /GetFullPath/);
  assert.match(src, /OrdinalIgnoreCase/);
});

test('windows: a missing Hyper-V makes the plan not ready (no silent fallback)', () => {
  assert.match(src, /Hyper-V is not enabled\. This script will not enable it/);
});

test('windows: all user-visible pass/fail labels use plain text', () => {
  assert.doesNotMatch(src, /[\u2713\u2717\u2714\u2718]/);
});

// ---- runtime checks (need pwsh) ----

const pwsh = spawnSync('pwsh', ['-NoProfile', '-Command', '$PSVersionTable.PSVersion.Major'], { encoding: 'utf8' });
const havePwsh = pwsh.status === 0;
const skipReason = 'PowerShell (pwsh) is not installed here; run on the Windows host: pwsh -File vm/host/create-vm.ps1 -SelfTest';

test('windows runtime: self-test passes on fixtures', { skip: havePwsh ? false : skipReason }, () => {
  const r = spawnSync('pwsh', ['-NoProfile', '-File', PS1, '-SelfTest'], { encoding: 'utf8', timeout: 120000 });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /SELF TEST PASSED/);
});

test('windows runtime: dry run changes nothing and creates no state', { skip: havePwsh ? false : skipReason }, () => {
  const state = path.join(ROOT, 'vm', 'state');
  const before = fs.existsSync(state);
  const r = spawnSync('pwsh', ['-NoProfile', '-File', PS1], { encoding: 'utf8', timeout: 120000 });
  assert.ok(r.status === 0 || r.status === 2, r.stdout + r.stderr);
  assert.match(r.stdout, /dry run/);
  assert.equal(fs.existsSync(state), before, 'dry run created vm/state');
});

test('windows runtime: -Start without -Run is refused', { skip: havePwsh ? false : skipReason }, () => {
  const r = spawnSync('pwsh', ['-NoProfile', '-File', PS1, '-Start'], { encoding: 'utf8', timeout: 120000 });
  assert.equal(r.status, 64);
});
