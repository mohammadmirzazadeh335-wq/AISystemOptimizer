// Sandboxed host-filesystem service used by the File Manager.
// Every path is resolved with realpath and must live inside one of the
// configured roots. Roots are the user's home directory plus mounted
// removable media (USB) when present. Nothing outside those roots is reachable.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export class FsError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const MEDIA_TYPES = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.opus': 'audio/ogg; codecs=opus',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.ogv': 'video/ogg',
  '.mov': 'video/quicktime',
};

export const IMAGE_TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp',
};

/** Detects the default roots: $HOME plus mounted USB/removable media. */
export function detectRoots(env = process.env) {
  if (env.BANANA_FS_ROOTS) {
    return env.BANANA_FS_ROOTS.split(path.delimiter).filter(Boolean);
  }
  const roots = [os.homedir()];
  const user = os.userInfo().username;
  const mountDirs = [`/media/${user}`, `/run/media/${user}`, '/media', '/mnt'];
  for (const dir of mountDirs) {
    try {
      for (const name of fs.readdirSync(dir)) {
        const full = path.join(dir, name);
        if (fs.statSync(full).isDirectory()) roots.push(full);
      }
    } catch {
      /* directory absent or unreadable: not a root */
    }
  }
  return roots;
}

function realRoots(roots) {
  const out = [];
  for (const r of roots) {
    try {
      out.push({ label: path.basename(r) || r, path: fs.realpathSync(r) });
    } catch {
      /* skip roots that vanished */
    }
  }
  return out;
}

function validateName(name) {
  if (typeof name !== 'string' || name.trim() === '') throw new FsError(400, 'name is required');
  if (name.includes('/') || name.includes('\\') || name === '.' || name === '..' || name.includes('\0')) {
    throw new FsError(400, 'invalid name');
  }
  if (name.length > 255) throw new FsError(400, 'name too long');
}

export function createFsService({ roots = detectRoots() } = {}) {
  const rootList = realRoots(roots);
  if (rootList.length === 0) throw new Error('No readable file-system roots configured');
  const rootPaths = rootList.map((r) => r.path);

  const isInsideRoot = (p) => rootPaths.some((r) => p === r || p.startsWith(r + path.sep));
  const isRootPath = (p) => rootPaths.includes(p);

  /** Resolves an existing path to its real location and checks the sandbox. */
  function resolveExisting(input) {
    if (typeof input !== 'string' || input.length === 0) throw new FsError(400, 'path is required');
    // Relative paths would depend on the server's working directory, so refuse them.
    if (!path.isAbsolute(input) || input.includes('\0')) throw new FsError(400, 'path must be absolute');
    let real;
    try {
      real = fs.realpathSync(input);
    } catch {
      throw new FsError(404, 'path does not exist');
    }
    if (!isInsideRoot(real)) throw new FsError(403, 'path is outside the allowed roots');
    return real;
  }

  /** Builds the path for a child named `name` inside an existing directory. */
  function childOf(parentReal, name) {
    validateName(name);
    const target = path.join(parentReal, name);
    if (!isInsideRoot(target)) throw new FsError(403, 'path is outside the allowed roots');
    return target;
  }

  /** True when something is at `p`, including a dangling symlink (lstat does not follow links). */
  function occupied(p) {
    try {
      fs.lstatSync(p);
      return true;
    } catch {
      return false;
    }
  }

  function uniqueName(dir, base) {
    let candidate = base;
    let i = 2;
    const ext = path.extname(base);
    const stem = ext ? base.slice(0, -ext.length) : base;
    while (occupied(path.join(dir, candidate))) {
      candidate = `${stem} ${i}${ext}`;
      i += 1;
    }
    return candidate;
  }

  function assertDirectory(p, message = 'destination is not a directory') {
    if (!fs.statSync(p).isDirectory()) throw new FsError(400, message);
  }

  function assertNotIntoItself(from, destDir, verb) {
    if (fs.statSync(from).isDirectory() && (destDir === from || destDir.startsWith(from + path.sep))) {
      throw new FsError(400, `cannot ${verb} a folder into itself`);
    }
  }

  function entryFor(full, name) {
    let st;
    let isLink = false;
    try {
      isLink = fs.lstatSync(full).isSymbolicLink();
      st = fs.statSync(full);
    } catch {
      return { name, path: full, type: 'file', link: isLink, size: 0, mtime: null, hidden: name.startsWith('.'), broken: true };
    }
    return {
      name,
      path: full,
      type: st.isDirectory() ? 'dir' : 'file',
      link: isLink,
      size: st.isDirectory() ? null : st.size,
      mtime: st.mtime.toISOString(),
      hidden: name.startsWith('.'),
    };
  }

  return {
    roots() {
      return rootList.map((r) => ({ ...r }));
    },

    list(input, { showHidden = false } = {}) {
      const dir = resolveExisting(input);
      if (!fs.statSync(dir).isDirectory()) throw new FsError(400, 'not a directory');
      const entries = fs
        .readdirSync(dir)
        .map((name) => entryFor(path.join(dir, name), name))
        .filter((e) => showHidden || !e.hidden)
        .sort((a, b) =>
          a.type === b.type
            ? a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true })
            : a.type === 'dir' ? -1 : 1,
        );
      const parent = path.dirname(dir);
      return {
        path: dir,
        parent: isRootPath(dir) || !isInsideRoot(parent) ? null : parent,
        isRoot: isRootPath(dir),
        entries,
      };
    },

    stat(input) {
      const real = resolveExisting(input);
      return { ...entryFor(real, path.basename(real)), isRoot: isRootPath(real) };
    },

    mkdir(parentInput, name) {
      validateName(name);
      const parent = resolveExisting(parentInput);
      assertDirectory(parent, 'parent is not a directory');
      const target = childOf(parent, uniqueName(parent, name));
      fs.mkdirSync(target);
      return { path: target };
    },

    rename(input, newName) {
      const from = resolveExisting(input);
      if (isRootPath(from)) throw new FsError(403, 'a root location cannot be renamed');
      const to = childOf(path.dirname(from), newName);
      if (occupied(to)) throw new FsError(409, 'an item with that name already exists');
      fs.renameSync(from, to);
      return { path: to };
    },

    copy(sourceInput, destDirInput) {
      const from = resolveExisting(sourceInput);
      if (isRootPath(from)) throw new FsError(403, 'a root location cannot be copied');
      const destDir = resolveExisting(destDirInput);
      assertDirectory(destDir);
      assertNotIntoItself(from, destDir, 'copy');
      const to = path.join(destDir, uniqueName(destDir, path.basename(from)));
      fs.cpSync(from, to, { recursive: true, errorOnExist: true, force: false });
      return { path: to };
    },

    move(sourceInput, destDirInput) {
      const from = resolveExisting(sourceInput);
      if (isRootPath(from)) throw new FsError(403, 'a root location cannot be moved');
      const destDir = resolveExisting(destDirInput);
      assertDirectory(destDir);
      assertNotIntoItself(from, destDir, 'move');
      const to = path.join(destDir, uniqueName(destDir, path.basename(from)));
      try {
        fs.renameSync(from, to);
      } catch (err) {
        if (err.code !== 'EXDEV') throw err;
        fs.cpSync(from, to, { recursive: true, errorOnExist: true });
        fs.rmSync(from, { recursive: true, force: true });
      }
      return { path: to };
    },

    remove(input, { recursive = false } = {}) {
      const target = resolveExisting(input);
      if (isRootPath(target)) throw new FsError(403, 'a root location cannot be deleted');
      if (fs.statSync(target).isDirectory()) {
        if (!recursive && fs.readdirSync(target).length > 0) throw new FsError(409, 'folder is not empty');
        fs.rmSync(target, { recursive: true, force: true });
      } else {
        fs.unlinkSync(target);
      }
      return { removed: target };
    },

    readText(input, maxBytes = 512 * 1024) {
      const real = resolveExisting(input);
      const st = fs.statSync(real);
      if (st.isDirectory()) throw new FsError(400, 'is a directory');
      const fd = fs.openSync(real, 'r');
      try {
        const len = Math.min(st.size, maxBytes);
        const buf = Buffer.alloc(len);
        fs.readSync(fd, buf, 0, len, 0);
        const sample = buf.subarray(0, Math.min(len, 8000));
        if (sample.includes(0)) return { binary: true, size: st.size };
        return { binary: false, size: st.size, truncated: st.size > maxBytes, text: buf.toString('utf8') };
      } finally {
        fs.closeSync(fd);
      }
    },

    /** Real path, MIME type and size of an audio or video file for the media player. */
    mediaPath(input) {
      const real = resolveExisting(input);
      const mime = MEDIA_TYPES[path.extname(real).toLowerCase()];
      const st = fs.statSync(real);
      if (!mime || st.isDirectory()) throw new FsError(415, 'not an audio or video file');
      return { path: real, mime, size: st.size };
    },

    /** Returns the real path and MIME type of a previewable image, or throws. */
    imagePath(input) {
      const real = resolveExisting(input);
      const mime = IMAGE_TYPES[path.extname(real).toLowerCase()];
      if (!mime || fs.statSync(real).isDirectory()) throw new FsError(415, 'not a previewable image');
      return { path: real, mime };
    },
  };
}
