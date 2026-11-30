import { config } from './config.mjs';

/**
 * @param {import('node:http').ServerResponse} res
 * @param {number} status
 * @param {unknown} body
 * @param {import('node:http').OutgoingHttpHeaders} [extraHeaders]
 */
export function sendJson(res, status, body, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(JSON.stringify(body));
}

/**
 * @param {import('node:http').ServerResponse} res
 * @param {number} status
 * @param {string} code
 * @param {string} message
 * @param {import('node:http').OutgoingHttpHeaders} [extraHeaders]
 */
export function sendError(res, status, code, message, extraHeaders = {}) {
  sendJson(res, status, { error: { code, message } }, extraHeaders);
}

/**
 * @param {import('node:http').ServerResponse} res
 * @param {string} location
 * @param {import('node:http').OutgoingHttpHeaders} [extraHeaders]
 */
export function redirect(res, location, extraHeaders = {}) {
  res.writeHead(302, { Location: location, 'Cache-Control': 'no-store', ...extraHeaders });
  res.end();
}

/**
 * 请求体超限时，客户端通常还在发送。直接断开会让对方收到 ECONNRESET 而不是 413，
 * 所以先等它把剩余数据写完（最多等 2 秒，超过 16MB 直接断），再返回 413。
 * @param {import('node:http').IncomingMessage} req
 * @param {number} [timeoutMs]
 */
function drainRemaining(req, timeoutMs = 2000) {
  return new Promise((resolve) => {
    let drained = 0;
    /** @type {NodeJS.Timeout} */
    let timer;

    const cleanup = () => {
      clearTimeout(timer);
      req.off('data', onData);
      req.off('end', finish);
      req.off('close', finish);
      req.off('error', finish);
    };
    const finish = () => {
      cleanup();
      resolve(undefined);
    };
    /** @param {Buffer} chunk */
    const onData = (chunk) => {
      drained += chunk.length;
      if (drained > 16 * 1024 * 1024) {
        req.destroy();
        finish();
      }
    };

    timer = setTimeout(finish, timeoutMs);
    req.on('data', onData);
    req.on('end', finish);
    req.on('close', finish);
    req.on('error', finish);
    req.resume();
  });
}

/**
 * 读取并限制请求体大小；超过上限抛出带 code 的错误。
 * @param {import('node:http').IncomingMessage} req
 * @param {number} limit
 */
export async function readBody(req, limit) {
  const declared = Number(req.headers['content-length'] ?? 0);
  if (declared > limit) {
    await drainRemaining(req);
    const error = new Error('请求体过大');
    /** @type {any} */ (error).code = 'BODY_TOO_LARGE';
    throw error;
  }
  let size = 0;
  /** @type {Buffer[]} */
  const chunks = [];
  for await (const chunk of req) {
    const buffer = /** @type {Buffer} */ (chunk);
    size += buffer.length;
    if (size > limit) {
      await drainRemaining(req);
      const error = new Error('请求体过大');
      /** @type {any} */ (error).code = 'BODY_TOO_LARGE';
      throw error;
    }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/** @param {string} raw */
export function parseJson(raw) {
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    const error = new Error('请求不是有效 JSON');
    /** @type {any} */ (error).code = 'INVALID_JSON';
    throw error;
  }
}

/** @param {import('node:http').IncomingMessage} req */
export function cookies(req) {
  /** @type {Record<string, string>} */
  const result = {};
  const header = req.headers.cookie;
  if (!header) return result;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key) result[key] = decodeURIComponent(value);
  }
  return result;
}

/**
 * @param {string} name
 * @param {string} value
 * @param {{ maxAge?: number }} [options]
 */
export function sessionCookie(name, value, options = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (config.cookieSecure) parts.push('Secure');
  if (options.maxAge !== undefined) parts.push(`Max-Age=${options.maxAge}`);
  return parts.join('; ');
}

/** @param {import('node:http').IncomingMessage} req */
export function isJsonRequest(req) {
  const type = req.headers['content-type'];
  return typeof type === 'string' && type.split(';')[0].trim().toLowerCase() === 'application/json';
}

/**
 * 取客户端真实 IP。
 * Nginx 会把 X-Real-IP 覆盖成 $remote_addr，最可信，优先用它；
 * X-Forwarded-For 由客户端传入的部分可伪造，因此只取最后一段（Nginx 追加的那一跳）。
 * @param {import('node:http').IncomingMessage} req
 */
export function clientIp(req) {
  const real = req.headers['x-real-ip'];
  if (typeof real === 'string' && real.trim()) return real.trim();

  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    const parts = forwarded.split(',').map((part) => part.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return req.socket.remoteAddress ?? 'unknown';
}
