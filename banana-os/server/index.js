// Banana OS backend: serves the shell and exposes real system services over a
// small JSON API. No external dependencies - Node.js >= 18.15 only.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createFsService, FsError } from './lib/fsService.js';
import { createSystemSampler } from './lib/systemSampler.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(here, '..', 'public');
const VERSION = JSON.parse(fs.readFileSync(path.join(here, '..', 'package.json'), 'utf8')).version;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

export function createServer({ fsService = createFsService(), sampler = createSystemSampler() } = {}) {
  const sendJson = (res, status, body) => {
    const data = JSON.stringify(body);
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(data),
      'Cache-Control': 'no-store',
    });
    res.end(data);
  };

  const readBody = (req) =>
    new Promise((resolve, reject) => {
      let size = 0;
      const chunks = [];
      req.on('data', (c) => {
        size += c.length;
        if (size > 64 * 1024) {
          reject(new FsError(413, 'request too large'));
          req.destroy();
          return;
        }
        chunks.push(c);
      });
      req.on('end', () => {
        try {
          resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
        } catch {
          reject(new FsError(400, 'invalid JSON'));
        }
      });
      req.on('error', reject);
    });

  const POST_ROUTES = {
    '/api/fs/mkdir': (b) => [201, fsService.mkdir(b.parent, b.name)],
    '/api/fs/rename': (b) => [200, fsService.rename(b.path, b.name)],
    '/api/fs/copy': (b) => [201, fsService.copy(b.path, b.destination)],
    '/api/fs/move': (b) => [200, fsService.move(b.path, b.destination)],
    '/api/fs/delete': (b) => [200, fsService.remove(b.path, { recursive: b.recursive === true })],
  };

  async function handleApi(req, res, url) {
    const q = url.searchParams;
    const route = url.pathname;
    const isGet = req.method === 'GET';

    if (isGet && route === '/api/health') {
      return sendJson(res, 200, { ok: true, name: 'Banana OS', version: VERSION, time: new Date().toISOString() });
    }
    if (isGet && route === '/api/system') {
      return sendJson(res, 200, await sampler.sample());
    }
    if (isGet && route === '/api/fs/roots') {
      return sendJson(res, 200, { roots: fsService.roots() });
    }
    if (isGet && route === '/api/fs/list') {
      return sendJson(res, 200, fsService.list(q.get('path'), { showHidden: q.get('hidden') === '1' }));
    }
    if (isGet && route === '/api/fs/stat') {
      return sendJson(res, 200, fsService.stat(q.get('path')));
    }
    if (isGet && route === '/api/fs/text') {
      return sendJson(res, 200, fsService.readText(q.get('path')));
    }
    if (isGet && route === '/api/fs/raw') {
      const { path: file, mime } = fsService.imagePath(q.get('path'));
      res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-store' });
      return fs.createReadStream(file).pipe(res);
    }
    if (req.method === 'POST' && POST_ROUTES[route]) {
      const body = await readBody(req);
      const [status, result] = POST_ROUTES[route](body);
      return sendJson(res, status, result);
    }
    return sendJson(res, 404, { error: 'unknown API route' });
  }

  function serveStatic(req, res, url) {
    let rel = decodeURIComponent(url.pathname);
    if (rel.endsWith('/')) rel += 'index.html';
    const file = path.normalize(path.join(PUBLIC_DIR, rel));
    if (!file.startsWith(PUBLIC_DIR + path.sep)) {
      res.writeHead(403).end('Forbidden');
      return;
    }
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
        return;
      }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
        'Content-Length': st.size,
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(file).pipe(res);
    });
  }

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname.startsWith('/api/')) {
        await handleApi(req, res, url);
      } else if (req.method === 'GET' || req.method === 'HEAD') {
        serveStatic(req, res, url);
      } else {
        res.writeHead(405).end();
      }
    } catch (err) {
      if (err instanceof FsError) return sendJson(res, err.status, { error: err.message });
      console.error(err);
      if (!res.headersSent) sendJson(res, 500, { error: 'internal error' });
    }
  });
}

// Listen only when executed directly, so tests can import createServer.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 8080);
  const host = process.env.HOST || '0.0.0.0';
  createServer().listen(port, host, () => {
    console.log(`Banana OS ${VERSION} running at http://${host}:${port}`);
  });
}
