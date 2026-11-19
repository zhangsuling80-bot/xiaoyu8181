import { config } from '../lib/config.mjs';
import { hashPassword, verifyPassword, randomToken, hashToken } from '../lib/crypto.mjs';
import { mutate, snapshot } from '../lib/store.mjs';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** @typedef {{ id: string, email: string, name: string | null }} PublicUser */

/** @param {string} value */
export function normalizeEmail(value) {
  return value.trim().toLowerCase();
}

/**
 * @param {string} email
 * @param {string} password
 * @returns {string | null}
 */
export function validateCredentials(email, password) {
  if (!EMAIL.test(email)) return '请输入有效的邮箱地址。';
  if (typeof password !== 'string' || password.length < 8) return '密码至少需要 8 位。';
  if (password.length > 128) return '密码不能超过 128 位。';
  return null;
}

/**
 * @param {any} user
 * @returns {PublicUser}
 */
export function publicUser(user) {
  return { id: String(user.id), email: String(user.email), name: user.name ?? null };
}

/** @type {Map<string, number[]>} */
const loginAttempts = new Map();

/** @param {string} key */
export function loginAllowed(key) {
  const now = Date.now();
  const windowStart = now - 10 * 60 * 1000;
  const list = (loginAttempts.get(key) ?? []).filter((time) => time > windowStart);
  loginAttempts.set(key, list);
  return list.length < 10;
}

/** @param {string} key */
export function recordLoginFailure(key) {
  const list = loginAttempts.get(key) ?? [];
  list.push(Date.now());
  loginAttempts.set(key, list);
  if (loginAttempts.size > 5000) loginAttempts.clear();
}

/** @param {string} key */
export function clearLoginFailures(key) {
  loginAttempts.delete(key);
}

/**
 * @param {string} email
 * @param {string} password
 * @param {string} name
 * @returns {Promise<PublicUser | null>}
 */
export async function createUser(email, password, name) {
  const hashed = await hashPassword(password);
  return mutate((state) => {
    if (state.users.some((user) => user.email === email)) return null;
    const user = {
      id: `u_${randomToken(9)}`,
      email,
      name: name.trim() || null,
      salt: hashed.salt,
      hash: hashed.hash,
      createdAt: new Date().toISOString(),
    };
    state.users.push(user);
    return publicUser(user);
  });
}

/**
 * @param {string} email
 * @param {string} password
 * @returns {Promise<PublicUser | null>}
 */
export async function authenticate(email, password) {
  const user = snapshot().users.find((item) => item.email === email);
  if (!user) {
    // 账号不存在时也执行一次哈希，避免用响应时间枚举账号。
    await hashPassword(password);
    return null;
  }
  const ok = await verifyPassword(password, { salt: user.salt, hash: user.hash });
  return ok ? publicUser(user) : null;
}

/**
 * @param {string} userId
 * @returns {Promise<{ token: string, maxAge: number }>}
 */
export async function issueSession(userId) {
  const token = randomToken();
  const maxAge = config.sessionDays * 86400;
  const expiresAt = new Date(Date.now() + maxAge * 1000).toISOString();
  await mutate((state) => {
    const now = new Date().toISOString();
    state.sessions = state.sessions.filter((session) => session.expiresAt > now);
    state.sessions.push({ tokenHash: hashToken(token), userId, createdAt: now, expiresAt });
  });
  return { token, maxAge };
}

/**
 * @param {import('node:http').IncomingMessage} req
 * @returns {PublicUser | null}
 */
export function currentUser(req) {
  const token = currentSessionToken(req);
  if (!token) return null;
  const tokenHash = hashToken(token);
  const state = snapshot();
  const session = state.sessions.find((item) => item.tokenHash === tokenHash);
  if (!session || session.expiresAt <= new Date().toISOString()) return null;
  const user = state.users.find((item) => item.id === session.userId);
  return user ? publicUser(user) : null;
}

/**
 * @param {import('node:http').IncomingMessage} req
 * @returns {string | null}
 */
export function currentSessionToken(req) {
  const raw = req.headers.cookie ?? '';
  const prefix = `${config.sessionCookie}=`;
  const match = raw.split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix));
  return match ? decodeURIComponent(match.slice(prefix.length)) : null;
}

/** @param {string | null} token */
export async function revokeSession(token) {
  if (!token) return;
  const tokenHash = hashToken(token);
  await mutate((state) => {
    state.sessions = state.sessions.filter((item) => item.tokenHash !== tokenHash);
  });
}

/**
 * 每日生成次数配额，用于控制大模型成本。
 * @param {string} userId
 * @param {string} kind
 * @param {number} limit
 */
export function takeQuota(userId, kind, limit) {
  const today = new Date().toISOString().slice(0, 10);
  const used = snapshot().usage.filter((item) => item.userId === userId && item.kind === kind && item.day === today).length;
  if (used >= limit) return false;
  void mutate((draft) => {
    draft.usage.push({ userId, kind, day: today, at: new Date().toISOString() });
  });
  return true;
}
