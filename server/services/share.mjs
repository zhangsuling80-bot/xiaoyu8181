import { randomBytes } from 'node:crypto';
import { mutate, snapshot } from '../lib/store.mjs';

/** 12 位 base64url ≈ 72 bit 熵，无法枚举。 */
function newToken() {
  return randomBytes(9).toString('base64url');
}

/**
 * 为作品创建（或复用）一个分享标记。
 * 已存在的有效分享直接复用，避免同一作品产生多条链接。
 * @param {string} jobId
 * @param {string} userId
 */
export function createShare(jobId, userId) {
  return mutate((state) => {
    const existing = state.shares.find((item) => item.jobId === jobId && item.userId === userId && !item.revokedAt);
    if (existing) return existing;
    const row = {
      token: newToken(),
      jobId,
      userId,
      createdAt: new Date().toISOString(),
      revokedAt: null,
      views: 0,
    };
    state.shares.push(row);
    return row;
  });
}

/**
 * 查找有效分享（未撤销）。
 * @param {string} token
 */
export function findActiveShare(token) {
  if (typeof token !== 'string' || token.length < 8 || token.length > 40) return null;
  return snapshot().shares.find((item) => item.token === token && !item.revokedAt) ?? null;
}

/**
 * 撤销某个作品的分享链接。
 * @param {string} jobId
 * @param {string} userId
 */
export function revokeShare(jobId, userId) {
  return mutate((state) => {
    let revoked = 0;
    for (const item of state.shares) {
      if (item.jobId === jobId && item.userId === userId && !item.revokedAt) {
        item.revokedAt = new Date().toISOString();
        revoked += 1;
      }
    }
    return revoked;
  });
}

/**
 * 记录一次访问。失败不影响页面展示。
 * @param {string} token
 */
export async function bumpViews(token) {
  try {
    await mutate((state) => {
      const row = state.shares.find((item) => item.token === token);
      if (row) row.views += 1;
    });
  } catch {
    // 统计失败不应阻塞公开页面。
  }
}
