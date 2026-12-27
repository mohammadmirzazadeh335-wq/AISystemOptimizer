// Launches host applications that are really installed on this machine. The
// backend looks each binary up on PATH; nothing is downloaded or simulated. A
// launcher only starts a fixed binary (never a shell), and URLs are limited to
// http(s) and passed as a single argument.
import fs from 'node:fs';
import path from 'node:path';
import { spawn as nodeSpawn } from 'node:child_process';

export const LAUNCHERS = {
  chrome: {
    id: 'chrome',
    name: 'Google Chrome',
    binaries: ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'],
    package: 'Install google-chrome or chromium with your Linux package manager.',
    acceptsUrl: true,
  },
};

/** Full path of the first executable found on PATH, or null. */
export function findExecutable(names, env = process.env) {
  const dirs = String(env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const name of names) {
    for (const dir of dirs) {
      const full = path.join(dir, name);
      try {
        fs.accessSync(full, fs.constants.X_OK);
        if (fs.statSync(full).isFile()) return full;
      } catch {
        /* not here */
      }
    }
  }
  return null;
}

export function validateUrl(value) {
  if (value == null || value === '') return null;
  let u;
  try {
    u = new URL(String(value));
  } catch {
    throw new Error('the address is not a valid URL');
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('only http and https addresses can be opened');
  return u.toString();
}

export function createLauncher({ env = process.env, spawn = nodeSpawn } = {}) {
  const get = (id) => {
    const def = LAUNCHERS[id];
    if (!def) throw Object.assign(new Error('unknown application'), { status: 404 });
    return def;
  };
  return {
    status(id) {
      const def = get(id);
      const binary = findExecutable(def.binaries, env);
      return { id, name: def.name, installed: !!binary, path: binary, hint: binary ? null : def.package };
    },
    async launch(id, { url } = {}) {
      const def = get(id);
      const binary = findExecutable(def.binaries, env);
      if (!binary) throw Object.assign(new Error(`${def.name} is not installed on this machine`), { status: 409 });
      const args = [];
      const safeUrl = def.acceptsUrl ? validateUrl(url) : null;
      if (safeUrl) args.push(safeUrl);
      return new Promise((resolve, reject) => {
        const child = spawn(binary, args, { detached: true, stdio: 'ignore' });
        child.once('error', (err) => reject(err));
        // Give the process a moment to fail fast (missing libraries, etc.).
        setTimeout(() => {
          child.unref();
          resolve({ started: true, pid: child.pid, path: binary });
        }, 250);
      });
    },
  };
}
