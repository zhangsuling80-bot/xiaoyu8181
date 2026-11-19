import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';

/** @type {Record<string, string>} */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

/**
 * 托管构建后的前端；仅在 SERVE_STATIC=1 / NODE_ENV=production 时启用。
 * 返回 false 表示未命中，由调用方决定 404。
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {string} rootDir
 */
export async function serveStatic(req, res, rootDir) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  } catch {
    return false;
  }

  // 拒绝空字节与任何以点开头的路径段（.env、.git 等）。
  if (pathname.includes('\0')) return false;
  if (pathname.split('/').some((part) => part.startsWith('.'))) return false;

  const root = resolve(rootDir);
  let target = resolve(join(root, pathname));
  if (target !== root && !target.startsWith(root + sep)) return false;

  let info = await stat(target).catch(() => null);
  if (info?.isDirectory()) {
    target = join(target, 'index.html');
    info = await stat(target).catch(() => null);
  }

  if (!info?.isFile()) {
    // 前端路由（无扩展名）回退到 index.html；带扩展名的静态资源缺失则视为 404。
    if (extname(pathname)) return false;
    target = join(root, 'index.html');
    info = await stat(target).catch(() => null);
    if (!info?.isFile()) return false;
  }

  const extension = extname(target).toLowerCase();
  const immutable = target.includes(`${sep}assets${sep}`);
  res.writeHead(200, {
    'Content-Type': MIME[extension] ?? 'application/octet-stream',
    'Content-Length': String(info.size),
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  if (req.method === 'HEAD') {
    res.end();
    return true;
  }
  createReadStream(target).pipe(res);
  return true;
}
