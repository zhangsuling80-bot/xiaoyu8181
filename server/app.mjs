import { createServer } from 'node:http';
import { routeApi } from './routes/api.mjs';
import { serveStatic } from './lib/static.mjs';
import { config } from './lib/config.mjs';

export function createApp() {
  const server = createServer((req, res) => {
    const path = (req.url ?? '/').split('?')[0];
    const isApi = path === '/api' || path.startsWith('/api/');

    const work = isApi
      ? routeApi(req, res)
      : config.serveStatic
        ? serveStatic(req, res, config.staticDir).then((handled) => {
          if (handled || res.headersSent) return;
          res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ error: { code: 'NOT_FOUND', message: '资源不存在。' } }));
        })
        : Promise.resolve().then(() => {
          res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ error: { code: 'NOT_FOUND', message: '接口不存在。' } }));
        });

    Promise.resolve(work).catch(() => {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      }
      res.end(JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: '服务处理失败，请稍后重试。' } }));
    });
  });
  server.requestTimeout = 30_000;
  server.headersTimeout = 30_000;
  return server;
}
