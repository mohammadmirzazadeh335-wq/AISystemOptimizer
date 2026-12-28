// Tests for the Stage 3.1 VM setup kit: the guest session verifier and the
// host VM script. These tests do not start a VM. They check the decision logic,
// the dry-run plan, and the safety rules of the host script.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { collectFacts, evaluate, classifyAcceleration } from '../vm/guest/verify-session.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'vm', 'host', 'create-vm.sh');
const STATE = path.join(ROOT, 'vm', 'state');

/** A session that matches the Banana OS target. Tests change one field at a time. */
function targetFacts(overrides = {}) {
  const base = {
    env: {
      XDG_SESSION_TYPE: 'wayland',
      XDG_CURRENT_DESKTOP: 'KDE',
      WAYLAND_DISPLAY: 'wayland-0',
      DBUS_SESSION_BUS_ADDRESS: 'unix:path=/run/user/1000/bus',
    },
    processes: { kwin_wayland: true, kwin_x11: false, plasmashell: true },
    plasmaVersion: 6,
    osIsBazzite: true,
    osName: 'Bazzite 43 (KDE Plasma Desktop Edition)',
    glRenderer: 'AMD Radeon Graphics (radeonsi, renoir)',
    glSource: 'eglinfo',
  };
  return { ...base, ...overrides, env: { ...base.env, ...(overrides.env || {}) }, processes: { ...base.processes, ...(overrides.processes || {}) } };
}

const byId = (report, id) => report.checks.find((c) => c.id === id);

test('verifier: the Banana OS target session passes every required check', () => {
  const r = evaluate(targetFacts());
  assert.equal(r.overall, 'pass');
  assert.ok(r.checks.every((c) => c.status === 'pass'), JSON.stringify(r.checks.filter((c) => c.status !== 'pass')));
  assert.equal(r.acceleration.status, 'hardware');
});

test('verifier: an X11 session fails the Wayland check', () => {
  const r = evaluate(targetFacts({ env: { XDG_SESSION_TYPE: 'x11' }, processes: { kwin_wayland: false, kwin_x11: true } }));
  assert.equal(r.overall, 'fail');
  assert.equal(byId(r, 'session-wayland').status, 'fail');
  assert.equal(byId(r, 'kwin-wayland').status, 'fail');
  assert.match(byId(r, 'kwin-wayland').detail, /kwin_x11/);
});

test('verifier: no graphical session at all fails with a plain reason', () => {
  const r = evaluate(targetFacts({ env: { XDG_SESSION_TYPE: null, WAYLAND_DISPLAY: null }, processes: { kwin_wayland: false, plasmashell: false } }));
  assert.equal(r.overall, 'fail');
  assert.match(byId(r, 'session-wayland').detail, /not a graphical login session/);
  assert.equal(byId(r, 'plasmashell').status, 'fail');
});

test('verifier: a Plasma 5 session fails, an unknown version is not verified', () => {
  assert.equal(byId(evaluate(targetFacts({ plasmaVersion: 5 })), 'plasma-6').status, 'fail');
  const unknown = evaluate(targetFacts({ plasmaVersion: null }));
  assert.equal(byId(unknown, 'plasma-6').status, 'not-verified');
  assert.equal(unknown.overall, 'incomplete');
});

test('verifier: a non-Bazzite system fails the OS check', () => {
  const r = evaluate(targetFacts({ osIsBazzite: false, osName: 'Debian GNU/Linux 12' }));
  assert.equal(r.overall, 'fail');
  assert.match(byId(r, 'bazzite-os').detail, /not a Bazzite system/);
});

test('verifier: software rendering is reported as software, and does not change the pass result', () => {
  const r = evaluate(targetFacts({ glRenderer: 'llvmpipe (LLVM 15.0.6, 256 bits)' }));
  assert.equal(r.acceleration.status, 'software');
  assert.match(r.acceleration.detail, /not hardware-accelerated/);
  assert.equal(r.overall, 'pass');
});

test('verifier: an unknown renderer is recorded as unknown, never as accelerated', () => {
  const none = evaluate(targetFacts({ glRenderer: null, glSource: null }));
  assert.equal(none.acceleration.status, 'unknown');
  assert.equal(classifyAcceleration('Some Unknown Device 9000').status, 'unknown');
});

test('verifier: virtio-gpu 3D (virgl) is labelled as host-dependent, not as local hardware', () => {
  const a = classifyAcceleration('virgl (AMD Radeon Graphics)');
  assert.equal(a.status, 'host-3d');
  assert.match(a.detail, /host GPU use must be verified/);
});

test('verifier: collectFacts reads the session from the environment and parses the renderer', () => {
  const run = (cmd, args) => {
    if (cmd === 'pgrep') return { ok: args[1] === 'kwin_wayland' || args[1] === 'plasmashell', stdout: '' };
    if (cmd === 'eglinfo') return { ok: true, stdout: 'EGL driver\nOpenGL renderer string: llvmpipe (LLVM 15, 256 bits)\n' };
    if (cmd === 'plasmashell') return { ok: true, stdout: 'plasmashell 6.3.4\n' };
    if (cmd === 'rpm-ostree') return { ok: true, stdout: 'AutomaticUpdatePolicy: none\n  ostree-image-signed:docker://ghcr.io/ublue-os/bazzite:stable\n' };
    return { ok: false, stdout: '' };
  };
  const read = (file) => (file === '/etc/os-release' ? 'PRETTY_NAME="Bazzite 43"\nID=bazzite\n' : null);
  const facts = collectFacts({ env: { XDG_SESSION_TYPE: 'wayland', XDG_CURRENT_DESKTOP: 'KDE', WAYLAND_DISPLAY: 'wayland-0', DBUS_SESSION_BUS_ADDRESS: 'x' }, run, read });
  assert.equal(facts.processes.kwin_wayland, true);
  assert.equal(facts.processes.kwin_x11, false);
  assert.equal(facts.plasmaVersion, 6);
  assert.equal(facts.osIsBazzite, true);
  assert.equal(facts.osName, 'Bazzite 43');
  assert.equal(facts.glRenderer, 'llvmpipe (LLVM 15, 256 bits)');
  assert.equal(facts.glSource, 'eglinfo');
  const report = evaluate(facts);
  assert.equal(report.overall, 'pass');
  assert.equal(report.acceleration.status, 'software');
});

test('verifier: collectFacts tolerates missing tools (no crash, honest unknowns)', () => {
  const facts = collectFacts({ env: {}, run: () => ({ ok: false, stdout: '', error: 'ENOENT' }), read: () => null });
  assert.equal(facts.plasmaVersion, null);
  assert.equal(facts.glRenderer, null);
  assert.equal(facts.osIsBazzite, false);
  assert.equal(evaluate(facts).overall, 'fail');
});

// ---- host script ----

function runScript(args = [], env = {}) {
  return spawnSync('bash', [SCRIPT, ...args], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, ...env }, timeout: 20000 });
}

test('host script: the dry run prints the plan with the configured resources', () => {
  const r = runScript(['--dry-run']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /-m 4096/);
  assert.match(r.stdout, /-smp 2/);
  assert.match(r.stdout, /disk=40GB/);
  assert.match(r.stdout, /virtio-vga/);
  assert.match(r.stdout, /dry run: nothing was created or started/);
});

test('host script: the dry run never touches the host (no host disks, no network bridge, no state written)', () => {
  const before = fs.existsSync(STATE);
  const r = runScript(['--dry-run']);
  assert.equal(r.status, 0);
  assert.equal(fs.existsSync(STATE), before, 'dry run created vm/state');
  assert.doesNotMatch(r.stdout, /\/dev\/(sd|nvme|vd|hd|mmcblk|disk)/);
  assert.doesNotMatch(r.stdout, /bridge|tap/);
  assert.match(r.stdout, /only location this script writes/);
});

test('host script: a device path is refused as the ISO', () => {
  const r = runScript(['--dry-run', '--iso=/dev/sda']);
  assert.equal(r.status, 64);
  assert.match(r.stderr, /refusing a device path/);
});

test('host script: an unknown option is refused', () => {
  assert.equal(runScript(['--surprise']).status, 64);
});

test('host script: --run refuses to start without KVM (no silent software emulation)', (t) => {
  if (fs.existsSync('/dev/kvm')) {
    t.skip('this host has /dev/kvm; the refusal path is not exercised here');
    return;
  }
  const r = runScript(['--run']);
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stderr, /\/dev\/kvm is not available/);
  assert.equal(fs.existsSync(path.join(STATE, 'disk.qcow2')), false, 'a disk was created despite the refusal');
});

test('host script: the VM configuration keeps the conservative 8 GB host defaults', () => {
  const env = fs.readFileSync(path.join(ROOT, 'vm', 'config', 'vm.env'), 'utf8');
  const get = (k) => Number(new RegExp(`^${k}=(\\d+)`, 'm').exec(env)?.[1]);
  assert.equal(get('VM_RAM_MB'), 4096);
  assert.equal(get('VM_CPUS'), 2);
  assert.ok(get('VM_DISK_GB') >= 30 && get('VM_DISK_GB') <= 80);
  assert.match(env, /^VM_GL=0/m, 'GL must be opt-in until tested');
});

test('host script: generated state paths are git-ignored', () => {
  const gi = fs.readFileSync(path.join(ROOT, '..', '.gitignore'), 'utf8');
  assert.match(gi, /banana-os\/vm\/state\//);
  assert.match(gi, /\*\.qcow2/);
  assert.match(gi, /\*\.iso/);
});
