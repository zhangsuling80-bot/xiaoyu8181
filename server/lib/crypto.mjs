import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
const KEY_LENGTH = 64;

/** @param {string} password */
export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const derived = /** @type {Buffer} */ (await scrypt(password, salt, KEY_LENGTH));
  return { salt, hash: derived.toString('hex') };
}

/** @param {string} password @param {{salt: string, hash: string}} record */
export async function verifyPassword(password, record) {
  if (!record?.salt || !record?.hash) return false;
  const derived = /** @type {Buffer} */ (await scrypt(password, record.salt, KEY_LENGTH));
  const expected = Buffer.from(record.hash, 'hex');
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

export function randomToken(bytes = 32) {
  return randomBytes(bytes).toString('base64url');
}

/** 会话 token 只存摘要，数据库泄露也无法直接复用。 */
/** @param {string} token */
export function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}
