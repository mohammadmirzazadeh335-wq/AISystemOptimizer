// Static safety checks for vm/host/get-bazzite-iso.ps1 (PowerShell, Windows host).
// PowerShell cannot run in this sandbox, so these tests read the source and enforce the rules:
// plan-only by default, https and one allowed host, checksum before download, verify before
// keeping the file, and no writes outside the chosen destination.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PS1 = path.join(ROOT, 'vm', 'host', 'get-bazzite-iso.ps1');
const src = fs.readFileSync(PS1, 'utf8');
const code = src.slice(src.indexOf('#>') + 2)
  .split(/\r?\n/).filter((l) => !/^\s*#/.test(l)).join('\n');
const idx = (re) => code.search(re);

test('bazzite download: the script exists and uses the official host only', () => {
  assert.ok(fs.existsSync(PS1));
  assert.match(code, /\$AllowedHost = 'download\.bazzite\.gg'/);
  assert.match(code, /\$u\.Scheme -eq 'https'/);
  assert.match(code, /\$u\.Host -eq \$AllowedHost/);
});

test('bazzite download: the image is the KDE AMD/Intel live ISO', () => {
  assert.match(code, /FileName\s*=\s*'bazzite-stable-live-amd64\.iso'/);
  assert.match(code, /Url\s*=\s*'https:\/\/download\.bazzite\.gg\/bazzite-stable-live-amd64\.iso'/);
  assert.match(code, /ChecksumUrl\s*=\s*'https:\/\/download\.bazzite\.gg\/bazzite-stable-live-amd64\.iso-CHECKSUM'/);
});

test('bazzite download: plan only unless -Download is given', () => {
  assert.match(code, /\[switch\]\$Download/);
  const guard = idx(/if \(-not \$Download\)/);
  const download = idx(/Invoke-WebRequest -Uri \$Image\.Url/);
  assert.ok(guard > 0 && download > guard, 'the -Download guard must precede the ISO download');
});

test('bazzite download: the official checksum is read before the ISO is downloaded', () => {
  const sum = idx(/Invoke-WebRequest -Uri \$Image\.ChecksumUrl/);
  const refuse = idx(/No checksum available\. Refusing/);
  const download = idx(/Invoke-WebRequest -Uri \$Image\.Url/);
  assert.ok(sum > 0 && refuse > sum && download > refuse,
    'checksum fetch, then refusal without a checksum, then download');
});

test('bazzite download: the file is written to .part and only moved after the hash matches', () => {
  assert.match(code, /-OutFile \$PartPath/);
  const verify = idx(/\$got -ne \$expected/);
  const move = idx(/Move-Item -LiteralPath \$PartPath/);
  assert.ok(verify > 0 && move > verify, 'hash check precedes the move into place');
  assert.match(code, /NOT VERIFIED/);
});

test('bazzite download: a mismatched download is deleted, never kept', () => {
  const block = code.slice(code.indexOf('$got -ne $expected'));
  assert.match(block.slice(0, 200), /Remove-Item -LiteralPath \$PartPath -Force/);
});

test('bazzite download: hash comparison is exact (lower-cased SHA-256, 64 hex digits)', () => {
  assert.match(code, /\[0-9a-fA-F\]\{64\}/);
  assert.match(code, /Get-FileHash -LiteralPath \$PartPath -Algorithm SHA256/);
});

test('bazzite download: deletes only the .part file, never an ISO', () => {
  const removes = [...code.matchAll(/Remove-Item -LiteralPath (\$\w+)/g)].map((m) => m[1]);
  assert.ok(removes.length > 0);
  for (const r of removes) {
    assert.equal(r, '$PartPath', `unexpected delete target ${r}`);
  }
});

test('bazzite download: a same-name ISO with a wrong hash is moved aside, not deleted', () => {
  assert.match(code, /Move-Item -LiteralPath \$IsoPath -Destination \$aside/);
  assert.match(code, /MOVED \(not deleted\)/);
  assert.ok(!/Remove-Item -LiteralPath \$IsoPath/.test(code), 'the ISO path must never be deleted');
});

test('bazzite download: default destination is inside vm/state', () => {
  assert.match(code, /Join-Path \$VmDir 'state\\iso'/);
});

test('bazzite download: no installer, no disk write, no privilege change, no execution of downloaded data', () => {
  const forbidden = ['Invoke-Expression', 'iex\\b', 'Start-Process', 'Start-BitsTransfer',
    'Write-VolumeCache', 'Format-Volume', 'Clear-Disk', 'Set-Disk', 'Restart-Computer',
    'Enable-WindowsOptionalFeature', 'Install-\\w+', 'Set-ExecutionPolicy', 'Add-VMDvdDrive',
    'dd\\s', 'rufus', 'Rufus', 'Start-VM', 'Start-Service'];
  for (const f of forbidden) {
    assert.doesNotMatch(code, new RegExp(`(^|[^\\w-])${f}`, 'm'), `forbidden: ${f}`);
  }
});

test('bazzite download: free space is checked before download (9 GB minimum)', () => {
  assert.match(code, /MinFreeGB\s*=\s*9/);
  const space = idx(/Get-FreeGB -Path \$Destination/);
  const download = idx(/Invoke-WebRequest -Uri \$Image\.Url/);
  assert.ok(space > 0 && space < download);
});

test('bazzite download: the source cites the official build definition and checksum format', () => {
  assert.match(src, /build\.py/);
  assert.match(src, /build_iso\.yml/);
  assert.match(src, /sha256sum/);
  assert.match(src, /NOT downloaded during verification/);
});
