// Dev-only Vite middleware that serves local Thorlabs .optomech models without bundling them.
// GET /__optomech/catalog       -> [{ code, title, category }] per .optomech file in the models directory
// GET /__optomech/model?code=X  -> gzip mesh bytes, preferring a current local display cache
import { categorize } from '../src/bench/categories.js';
import { constants } from 'node:fs';
import { lstat, open, readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';

const EXT = '.optomech';
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

// Lists regular files only: readdir's Dirent does not follow symlinks, so links are skipped.
export async function indexModels(dir) {
  const files = new Map();
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return files;
  }
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(EXT)) continue;
    try {
      const code = decodeURIComponent(entry.name.slice(0, -EXT.length));
      if (code && !files.has(code)) files.set(code, path.join(dir, entry.name));
    } catch {}
  }
  return files;
}

let infoCache = { file: '', mtime: 0, info: new Map() };

// Reads { title, path } per part number from catalog.jsonl; path is the Thorlabs category trail.
export async function loadInfo(file) {
  let mtime;
  try {
    mtime = (await stat(file)).mtimeMs;
  } catch {
    return new Map();
  }
  if (infoCache.file === file && infoCache.mtime === mtime) return infoCache.info;
  const info = new Map();
  for (const line of (await readFile(file, 'utf8')).split('\n')) {
    try {
      const { code, title, path } = JSON.parse(line);
      if (typeof code !== 'string' || typeof title !== 'string') continue;
      const trail = Array.isArray(path) ? path.filter((s) => typeof s === 'string') : [];
      info.set(code, { title, path: trail });
    } catch {}
  }
  infoCache = { file, mtime, info };
  return info;
}

export async function catalog(dir, files) {
  const info = await loadInfo(path.join(dir, '..', 'catalog.jsonl'));
  return [...files.keys()].sort().map((code) => {
    const { title = '', path: trail = [] } = info.get(code.replace(/~\d+$/, '')) ?? {};
    return { code, title, category: categorize(code, { title, path: trail }) };
  });
}

// Loopback peer, localhost Host (DNS rebinding), and no cross-origin browser caller.
export function allowed(req) {
  if (!LOOPBACK.has(req.socket.remoteAddress)) return false;
  let host;
  try {
    host = new URL('http://' + req.headers.host);
  } catch {
    return false;
  }
  if (!HOSTS.has(host.hostname)) return false;
  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') return false;
  const origin = req.headers.origin;
  if (origin) {
    try {
      if (new URL(origin).host !== host.host) return false;
    } catch {
      return false;
    }
  }
  return true;
}

function send(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(JSON.stringify(body));
}

export function middleware(dir) {
  let index;
  return async (req, res, next) => {
    const url = new URL(req.url, 'http://localhost');
    if (!url.pathname.startsWith('/__optomech/')) return next();
    if (!allowed(req)) return send(res, 403, { error: 'Forbidden' });
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Method not allowed' });
    try {
      if (url.pathname === '/__optomech/catalog') {
        if (!dir) return send(res, 200, []);
        index = indexModels(dir);
        return send(res, 200, await catalog(dir, await index));
      }
      if (url.pathname === '/__optomech/model') {
        const code = url.searchParams.get('code');
        if (!dir || !code) return send(res, 404, { error: 'Not found' });
        index ??= indexModels(dir);
        let file = (await index).get(code);
        if (!file) {
          index = indexModels(dir);
          file = (await index).get(code);
        }
        if (!file) return send(res, 404, { error: 'Not found' });
        const display = await lstat(file + '.display').catch(() => null);
        if (display?.isFile() && display.mtimeMs >= (await lstat(file)).mtimeMs)
          file += '.display';
        const handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
        const info = await handle.stat();
        if (!info.isFile()) {
          await handle.close();
          return send(res, 404, { error: 'Not found' });
        }
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Length': info.size,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        if (req.method === 'HEAD') {
          await handle.close();
          return res.end();
        }
        return pipeline(handle.createReadStream(), res).catch(() => {});
      }
      send(res, 404, { error: 'Not found' });
    } catch {
      if (res.headersSent) res.destroy();
      else send(res, 500, { error: 'Could not read models' });
    }
  };
}

// Applies to `vite` dev only, so `vite build` and `vite preview` never see the models.
export function optomech(dir) {
  return {
    name: 'optomech-models',
    apply: 'serve',
    configureServer(server) {
      if (!dir) server.config.logger.info('THORLABS_MODELS is unset; /__optomech/catalog returns [].');
      server.middlewares.use(middleware(dir));
    },
  };
}
