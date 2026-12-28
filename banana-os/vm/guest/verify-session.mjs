#!/usr/bin/env node
// Runs INSIDE the Bazzite guest (or any Linux desktop) to report whether the
// session is the one Banana OS targets: KDE Plasma 6 on Wayland, with KWin.
// Read-only: it changes nothing. It prints a JSON report and exits 0 only when
// every required check passes.
//
// Acceleration is reported, not judged: software rendering is a valid result
// that must be recorded, not hidden.
//
// Design: collectFacts() gathers raw facts (injectable for tests); evaluate()
// turns facts into checks. Only evaluate() decides pass or fail.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/** Runs a command read-only with a timeout. Missing commands return ok=false. */
export function defaultRun(cmd, args = []) {
  try {
    const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 8000 });
    if (r.error) return { ok: false, stdout: '', error: r.error.code || String(r.error) };
    return { ok: r.status === 0, stdout: r.stdout || '', error: null };
  } catch (err) {
    return { ok: false, stdout: '', error: String(err) };
  }
}

const readText = (file) => {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
};

/** Collects raw facts. `run` and `read` can be replaced in tests. */
export function collectFacts({ env = process.env, run = defaultRun, read = readText } = {}) {
  const procs = (name) => run('pgrep', ['-x', name]).ok;
  const osRelease = read('/etc/os-release') || '';
  const rpmStatus = run('rpm-ostree', ['status']);
  const eglinfo = run('eglinfo', []);
  const glxinfo = run('glxinfo', ['-B']);
  const rendererSource = eglinfo.ok ? eglinfo.stdout : glxinfo.ok ? glxinfo.stdout : '';
  const renderer = /OpenGL renderer string:\s*(.+)/.exec(rendererSource);
  const plasma = run('plasmashell', ['--version']);
  const plasmaVersion = /(\d+)\.(\d+)(?:\.(\d+))?/.exec(plasma.stdout || '');
  return {
    env: {
      XDG_SESSION_TYPE: env.XDG_SESSION_TYPE || null,
      XDG_CURRENT_DESKTOP: env.XDG_CURRENT_DESKTOP || null,
      WAYLAND_DISPLAY: env.WAYLAND_DISPLAY || null,
      DBUS_SESSION_BUS_ADDRESS: env.DBUS_SESSION_BUS_ADDRESS || null,
    },
    processes: {
      kwin_wayland: procs('kwin_wayland'),
      kwin_x11: procs('kwin_x11'),
      plasmashell: procs('plasmashell'),
    },
    plasmaVersion: plasmaVersion ? Number(plasmaVersion[1]) : null,
    osIsBazzite: /bazzite/i.test(osRelease) || /bazzite/i.test(rpmStatus.stdout || ''),
    osName: /^PRETTY_NAME="?([^"\n]+)"?/m.exec(osRelease)?.[1] || null,
    glRenderer: renderer ? renderer[1].trim() : null,
    glSource: rendererSource ? (eglinfo.ok ? 'eglinfo' : 'glxinfo') : null,
  };
}

/** Classifies a renderer string. Informational only. */
export function classifyAcceleration(renderer) {
  if (!renderer) return { status: 'unknown', detail: 'no renderer string was reported (install mesa-utils or eglinfo to check)' };
  if (/llvmpipe|softpipe|swrast|software/i.test(renderer)) {
    return { status: 'software', detail: `software rasterizer (${renderer}); not hardware-accelerated` };
  }
  if (/virgl/i.test(renderer)) {
    return { status: 'host-3d', detail: `virtio-gpu 3D through the host (${renderer}); host GPU use must be verified on the host` };
  }
  if (/Mesa|Intel|AMD|NVIDIA|Radeon|Adreno|Apple/i.test(renderer)) {
    return { status: 'hardware', detail: `hardware driver (${renderer})` };
  }
  return { status: 'unknown', detail: `unrecognised renderer (${renderer})` };
}

/** Turns facts into checks. Returns { overall, checks, acceleration }. */
export function evaluate(facts) {
  const checks = [];
  const add = (id, status, detail) => checks.push({ id, status, detail });

  const session = facts.env.XDG_SESSION_TYPE;
  if (session === 'wayland') add('session-wayland', 'pass', 'XDG_SESSION_TYPE=wayland');
  else add('session-wayland', 'fail', session ? `session type is "${session}", Banana OS needs wayland` : 'no XDG_SESSION_TYPE: not a graphical login session');

  if (facts.processes.kwin_wayland) add('kwin-wayland', 'pass', 'kwin_wayland is running');
  else if (facts.processes.kwin_x11) add('kwin-wayland', 'fail', 'kwin_x11 is running, not kwin_wayland');
  else add('kwin-wayland', 'fail', 'kwin_wayland is not running');

  if (facts.processes.plasmashell) add('plasmashell', 'pass', 'plasmashell is running');
  else add('plasmashell', 'fail', 'plasmashell is not running');

  if (/KDE/i.test(facts.env.XDG_CURRENT_DESKTOP || '')) add('kde-desktop', 'pass', `XDG_CURRENT_DESKTOP=${facts.env.XDG_CURRENT_DESKTOP}`);
  else add('kde-desktop', 'fail', `XDG_CURRENT_DESKTOP is "${facts.env.XDG_CURRENT_DESKTOP || 'unset'}"`);

  if (facts.plasmaVersion === null) add('plasma-6', 'not-verified', 'plasmashell --version did not report a version');
  else if (facts.plasmaVersion >= 6) add('plasma-6', 'pass', `Plasma major version ${facts.plasmaVersion}`);
  else add('plasma-6', 'fail', `Plasma major version ${facts.plasmaVersion}; Banana OS targets Plasma 6`);

  if (facts.env.WAYLAND_DISPLAY) add('wayland-display', 'pass', `WAYLAND_DISPLAY=${facts.env.WAYLAND_DISPLAY}`);
  else add('wayland-display', 'fail', 'WAYLAND_DISPLAY is not set');

  if (facts.env.DBUS_SESSION_BUS_ADDRESS) add('dbus-session', 'pass', 'session D-Bus address is set');
  else add('dbus-session', 'fail', 'DBUS_SESSION_BUS_ADDRESS is not set');

  if (facts.osIsBazzite) add('bazzite-os', 'pass', facts.osName || 'Bazzite detected');
  else add('bazzite-os', 'fail', `not a Bazzite system (${facts.osName || 'unknown OS'})`);

  const acceleration = classifyAcceleration(facts.glRenderer);
  const failing = checks.filter((c) => c.status === 'fail').length;
  const unverified = checks.filter((c) => c.status === 'not-verified').length;
  const overall = failing ? 'fail' : unverified ? 'incomplete' : 'pass';
  return { overall, checks, acceleration: { ...acceleration, source: facts.glSource } };
}

function main() {
  const facts = collectFacts();
  const report = { generatedAt: new Date().toISOString(), facts, ...evaluate(facts) };
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  process.exit(report.overall === 'pass' ? 0 : 1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
