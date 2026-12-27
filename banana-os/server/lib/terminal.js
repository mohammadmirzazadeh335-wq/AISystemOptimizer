// Banana Terminal back end: a fixed set of built-in commands that work only
// inside the sandboxed file roots. It does NOT start processes or run a shell;
// anything outside this command table is reported as unknown. Each command
// returns plain text lines so the front end can show them verbatim.
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { FsError } from './fsService.js';

const MAX_LINES = 400;

export const COMMANDS = {
  help: 'List the built-in commands.',
  pwd: 'Print the current folder.',
  ls: 'ls [-a] [folder] - list a folder (-a shows hidden files).',
  cd: 'cd [folder] - change folder. "cd" alone goes home; "cd .." goes up.',
  cat: 'cat <file> - print a text file (first 512 KB).',
  echo: 'echo <text> - print text.',
  whoami: 'Print the current user name.',
  hostname: 'Print the host name.',
  uname: 'uname [-a] - print operating system details.',
  uptime: 'Print how long the machine has been running.',
  date: 'Print the current date and time.',
  df: 'Print disk space for the home folder.',
  free: 'Print memory usage.',
  clear: 'Clear the screen.',
};

const fmtBytes = (n) => {
  if (n == null) return '-';
  const units = ['B', 'K', 'M', 'G', 'T'];
  let v = n;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v >= 10 || i === 0 ? Math.round(v) : v.toFixed(1)}${units[i]}`;
}

/** Splits a command line honouring simple "quoted strings". */
export function tokenize(line) {
  const out = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(line))) out.push(m[1] ?? m[2] ?? m[3]);
  return out;
}

export function createTerminal({ fsService, homeDir = () => fsService.roots()[0]?.path || os.homedir() }) {
  const resolveIn = (cwd, arg) => {
    if (!arg || arg === '~') return homeDir();
    if (arg.startsWith('~/')) return path.join(homeDir(), arg.slice(2));
    return path.resolve(cwd, arg);
  };

  const commands = {
    help: () => [
      'Banana Terminal - built-in commands. This is not a system shell:',
      'it cannot start programs. Available commands:',
      ...Object.entries(COMMANDS).map(([k, v]) => `  ${k.padEnd(9)} ${v}`),
    ],
    pwd: (_args, ctx) => [ctx.cwd],
    echo: (args) => [args.join(' ')],
    whoami: () => [os.userInfo().username],
    hostname: () => [os.hostname()],
    uname: (args) => (args.includes('-a')
      ? [`${os.type()} ${os.hostname()} ${os.release()} ${os.arch()}`]
      : [os.type()]),
    uptime: () => {
      const s = Math.floor(os.uptime());
      const d = Math.floor(s / 86400);
      const h = Math.floor((s % 86400) / 3600);
      const m = Math.floor((s % 3600) / 60);
      return [`up ${d ? `${d}d ` : ''}${h}h ${m}m`];
    },
    date: () => [new Date().toString()],
    free: () => {
      const total = os.totalmem();
      const free = os.freemem();
      return [`total ${fmtBytes(total)}   used ${fmtBytes(total - free)}   free ${fmtBytes(free)}`];
    },
    df: (_args, ctx) => {
      try {
        const st = fs.statfsSync(ctx.cwd);
        const total = st.blocks * st.bsize;
        const avail = st.bavail * st.bsize;
        return [`${fmtBytes(total)} total   ${fmtBytes(total - avail)} used   ${fmtBytes(avail)} available   ${ctx.cwd}`];
      } catch {
        return ['df: could not read disk information for this folder'];
      }
    },
    ls: (args, ctx) => {
      const showHidden = args.includes('-a');
      const target = args.filter((a) => a !== '-a')[0];
      const res = fsService.list(resolveIn(ctx.cwd, target), { showHidden });
      if (!res.entries.length) return ['(empty)'];
      return res.entries.map((e) => (e.type === 'dir' ? `${e.name}/` : e.name));
    },
    cd: (args, ctx) => {
      const target = resolveIn(ctx.cwd, args[0]);
      const st = fsService.stat(target);
      if (st.type !== 'dir') throw new FsError(400, `cd: not a folder: ${args[0]}`);
      return { cwd: st.path, lines: [] };
    },
    cat: (args, ctx) => {
      if (!args[0]) throw new FsError(400, 'cat: missing file name');
      const res = fsService.readText(resolveIn(ctx.cwd, args[0]));
      if (res.binary) return [`cat: ${args[0]}: binary file`];
      const lines = res.text.split('\n');
      if (res.truncated) lines.push('… (truncated at 512 KB)');
      return lines;
    },
    clear: () => ({ clear: true, lines: [] }),
  };

  return {
    /** Runs one command line. Returns { lines, cwd, clear? } or throws FsError. */
    run(line, cwd) {
      const tokens = tokenize(String(line || '').trim());
      const home = homeDir();
      let here = cwd && path.isAbsolute(cwd) ? cwd : home;
      if (!tokens.length) return { lines: [], cwd: here };
      const [name, ...args] = tokens;
      const fn = commands[name];
      if (!fn) return { lines: [`${name}: command not found. Type "help" for the list.`], cwd: here, error: true };
      const out = fn(args, { cwd: here });
      if (out && !Array.isArray(out) && out.cwd) return { lines: out.lines, cwd: out.cwd };
      if (out && !Array.isArray(out) && out.clear) return { lines: [], cwd: here, clear: true };
      const lines = (Array.isArray(out) ? out : []).slice(0, MAX_LINES);
      return { lines, cwd: here };
    },
    home: homeDir,
  };
}
