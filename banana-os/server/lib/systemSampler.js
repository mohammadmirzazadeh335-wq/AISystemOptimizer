// Real system metrics. Values come from the kernel (/proc, /sys), Node's os
// module, and the NVIDIA driver tool when it is installed. Anything the
// machine cannot report is returned as null - never simulated.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';

export function parseMeminfo(text) {
  const kb = (key) => {
    const m = text.match(new RegExp(`^${key}:\\s+(\\d+)\\s+kB`, 'm'));
    return m ? Number(m[1]) * 1024 : null;
  };
  const total = kb('MemTotal');
  if (total == null) return null;
  const available = kb('MemAvailable') ?? kb('MemFree') ?? 0;
  return { total, available, used: total - available };
}

/** Sums received/transmitted bytes over non-loopback interfaces. */
export function parseProcNetDev(text) {
  let rx = 0;
  let tx = 0;
  for (const line of text.split('\n').slice(2)) {
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    if (line.slice(0, idx).trim() === 'lo') continue;
    const cols = line.slice(idx + 1).trim().split(/\s+/).map(Number);
    if (cols.length >= 9) {
      rx += cols[0];
      tx += cols[8];
    }
  }
  return { rx, tx };
}

/** Highest reported thermal-zone temperature in degrees C, or null. */
export function parseThermalZones(temps) {
  const values = temps.map((t) => Number(t)).filter((t) => Number.isFinite(t) && t > 0).map((t) => t / 1000);
  return values.length ? Math.max(...values) : null;
}

export function parseNvidiaSmi(stdout) {
  const line = String(stdout).trim().split('\n')[0];
  if (!line) return null;
  const [util, temp, memUsed, memTotal] = line.split(',').map((s) => Number(s.trim()));
  if (![util, temp, memUsed, memTotal].every(Number.isFinite)) return null;
  return {
    name: 'NVIDIA GPU',
    usage: util,
    temperature: temp,
    memoryUsed: memUsed * 1024 * 1024,
    memoryTotal: memTotal * 1024 * 1024,
  };
}

function readFileSafe(p) {
  try {
    return fs.readFileSync(p, 'utf8');
  } catch {
    return null;
  }
}

function readCpuTotals() {
  return os.cpus().map((c) => {
    const t = c.times;
    return { idle: t.idle, total: t.user + t.nice + t.sys + t.idle + t.irq };
  });
}

function runNvidiaSmi() {
  return new Promise((resolve) => {
    execFile(
      'nvidia-smi',
      ['--query-gpu=utilization.gpu,temperature.gpu,memory.used,memory.total', '--format=csv,noheader,nounits'],
      { timeout: 1500 },
      (err, stdout) => resolve(err ? null : parseNvidiaSmi(stdout)),
    );
  });
}

export function createSystemSampler({ diskPath = os.homedir(), gpuIntervalMs = 5000 } = {}) {
  let prevCpu = readCpuTotals();
  let prevNet = null;
  let gpuCache = { value: null, at: 0, pending: false };

  function gpu() {
    const now = Date.now();
    if (!gpuCache.pending && now - gpuCache.at > gpuIntervalMs) {
      gpuCache = { ...gpuCache, pending: true, at: now };
      runNvidiaSmi().then((value) => {
        gpuCache = { value, at: Date.now(), pending: false };
      });
    }
    return gpuCache.value;
  }

  function cpuUsage() {
    const cur = readCpuTotals();
    let idle = 0;
    let total = 0;
    cur.forEach((c, i) => {
      const p = prevCpu[i] || c;
      idle += c.idle - p.idle;
      total += c.total - p.total;
    });
    prevCpu = cur;
    return total > 0 ? Math.round(((total - idle) / total) * 1000) / 10 : 0;
  }

  function memory() {
    const info = parseMeminfo(readFileSafe('/proc/meminfo') || '');
    if (info) return info;
    const total = os.totalmem();
    const available = os.freemem();
    return { total, available, used: total - available };
  }

  function cpuTemperature() {
    const dir = '/sys/class/thermal';
    let zones;
    try {
      zones = fs.readdirSync(dir).filter((n) => n.startsWith('thermal_zone'));
    } catch {
      return null;
    }
    return parseThermalZones(zones.map((z) => readFileSafe(path.join(dir, z, 'temp')) ?? 0));
  }

  function network() {
    const text = readFileSafe('/proc/net/dev');
    if (text == null) return null;
    const now = Date.now();
    const cur = parseProcNetDev(text);
    const prev = prevNet;
    prevNet = { ...cur, at: now };
    const dt = prev ? (now - prev.at) / 1000 : 0;
    return {
      rxTotal: cur.rx,
      txTotal: cur.tx,
      rxRate: prev && dt > 0 ? (cur.rx - prev.rx) / dt : 0,
      txRate: prev && dt > 0 ? (cur.tx - prev.tx) / dt : 0,
    };
  }

  function disk() {
    try {
      const st = fs.statfsSync(diskPath);
      const total = st.blocks * st.bsize;
      const free = st.bavail * st.bsize;
      return { path: diskPath, total, free, used: total - free };
    } catch {
      return null;
    }
  }

  return {
    async sample() {
      const cpus = os.cpus();
      return {
        timestamp: Date.now(),
        platform: os.platform(),
        arch: os.arch(),
        hostname: os.hostname(),
        release: os.release(),
        uptimeSeconds: os.uptime(),
        loadAverage: os.loadavg(),
        cpu: {
          model: cpus[0]?.model?.trim() || 'unknown',
          cores: cpus.length,
          usage: cpuUsage(),
          temperature: cpuTemperature(),
        },
        memory: memory(),
        gpu: gpu(),
        disk: disk(),
        network: network(),
      };
    },
  };
}
