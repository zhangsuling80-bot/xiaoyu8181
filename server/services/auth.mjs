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
 * 注册限流：同一 IP 每小时最多创建 N 个账号。
 * 只统计成功注册，避免误伤"邮箱已存在"这类正常重试。
 * @type {Map<string, number[]>}
 */
const registerHistory = new Map();

/** @param {string} ip */
export function registerAllowed(ip) {
  const now = Date.now();
  const windowStart = now - 60 * 60 * 1000;
  const list = (registerHistory.get(ip) ?? []).filter((time) => time > windowStart);
  if (list.length === 0) registerHistory.delete(ip);
  else registerHistory.set(ip, list);
  return list.length < config.registerPerIpPerHour;
}

/** @param {string} ip */
export function recordRegistration(ip) {
  const list = registerHistory.get(ip) ?? [];
  list.push(Date.now());
  registerHistory.set(ip, list);
  if (registerHistory.size > 5000) registerHistory.clear();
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
 * 额度检查（只读，不消耗）：先判断是否超限，生成成功后再记账。
 * 这样生成失败不会白白占用用户的次数。
 * @param {string} userId
 * @param {string} kind
 * @param {number} perUserLimit
 * @param {number} globalLimit 全站每日上限，用于防止注册小号刷额度
 * @returns {'user' | 'global' | null}
 */
export function quotaExceeded(userId, kind, perUserLimit, globalLimit) {
  const today = new Date().toISOString().slice(0, 10);
  const todayUsage = snapshot().usage.filter((item) => item.kind === kind && item.day === today);
  if (todayUsage.length >= globalLimit) return 'global';
  if (todayUsage.filter((item) => item.userId === userId).length >= perUserLimit) return 'user';
  return null;
}

/**
 * 当日剩余可用次数：取「个人剩余」与「全站剩余」的较小值。
 * 批量生成需要一次确认够不够扣。
 * @param {string} userId @param {string} kind @param {number} perUserLimit @param {number} globalLimit
 */
export function quotaRemaining(userId, kind, perUserLimit, globalLimit) {
  const today = new Date().toISOString().slice(0, 10);
  const todayUsage = snapshot().usage.filter((item) => item.kind === kind && item.day === today);
  const globalLeft = globalLimit - todayUsage.length;
  const userLeft = perUserLimit - todayUsage.filter((item) => item.userId === userId).length;
  return Math.max(0, Math.min(globalLeft, userLeft));
}

/**
 * 生成成功后记录一次用量。
 * @param {string} userId
 * @param {string} kind
 */
export async function consumeQuota(userId, kind) {
  const today = new Date().toISOString().slice(0, 10);
  await mutate((draft) => {
    draft.usage.push({ userId, kind, day: today, at: new Date().toISOString() });
  });
}

/**
 * 当日全站已用量，用于状态展示与运维观察。
 * @param {string} kind
 */
export function usedToday(kind) {
  const today = new Date().toISOString().slice(0, 10);
  return snapshot().usage.filter((item) => item.kind === kind && item.day === today).length;
}
