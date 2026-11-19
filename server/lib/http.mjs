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
 * 所以先把剩余数据放掉（设一个上限防止被超大头请求拖住）。
 * @param {import('node:http').IncomingMessage} req
 */
function drainRemaining(req) {
  let drained = 0;
  req.on('data', (chunk) => {
    drained += /** @type {Buffer} */ (chunk).length;
    if (drained > 16 * 1024 * 1024) req.destroy();
  });
  req.on('error', () => undefined);
  req.resume();
}

/**
 * 读取并限制请求体大小；超过上限抛出带 code 的错误。
 * @param {import('node:http').IncomingMessage} req
 * @param {number} limit
 */
export async function readBody(req, limit) {
  const declared = Number(req.headers['content-length'] ?? 0);
  if (declared > limit) {
    drainRemaining(req);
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
      drainRemaining(req);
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

/** @param {import('node:http').IncomingMessage} req */
export function clientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) return forwarded.split(',')[0].trim();
  return req.socket.remoteAddress ?? 'unknown';
}
