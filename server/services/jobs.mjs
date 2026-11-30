import { randomToken } from '../lib/crypto.mjs';
import { mutate, snapshot } from '../lib/store.mjs';
import { buildPreview } from '../domain/copy.mjs';

/**
 * @param {string} userId
 * @param {any} input
 * @param {any} copy
 * @param {string} provider
 */
export async function createJob(userId, input, copy, provider, extra = {}) {
  return mutate((state) => {
    const job = {
      id: `j_${randomToken(9)}`,
      userId,
      input,
      provider,
      preview: buildPreview(copy),
      copy: null,
      status: 'preview',
      generationError: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...extra,
    };
    state.jobs.push(job);
    return job;
  });
}

/** 一次多平台生成共用的批次号。 */
export function newBatchId() {
  return `b_${randomToken(8)}`;
}

/**
 * 取某批次下当前用户的全部作品，按提交顺序排列。
 * @param {string} userId @param {string} batchId
 */
export function listBatchJobs(userId, batchId) {
  return snapshot().jobs
    .filter((job) => job.userId === userId && job.batchId === batchId)
    .sort((a, b) => (a.batchIndex ?? 0) - (b.batchIndex ?? 0));
}

/** @param {string} userId @param {string} jobId */
export function findJob(userId, jobId) {
  const job = snapshot().jobs.find((item) => item.id === jobId);
  return job && job.userId === userId ? job : null;
}

/** @param {string} userId */
export function listJobs(userId) {
  return snapshot().jobs
    .filter((job) => job.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 50)
    .map((job) => ({
      id: job.id,
      input: job.input,
      provider: job.provider,
      status: job.status,
      preview: job.preview,
      createdAt: job.createdAt,
    }));
}

/** @param {string} jobId @param {any} copy @param {string} provider */
export async function saveFullCopy(jobId, copy, provider) {
  return mutate((state) => {
    const job = state.jobs.find((item) => item.id === jobId);
    if (!job) return null;
    job.copy = copy;
    job.provider = provider;
    job.status = 'unlocked';
    job.generationError = null;
    job.updatedAt = new Date().toISOString();
    return job;
  });
}

/** @param {string} jobId @param {string} message */
export async function recordGenerationError(jobId, message) {
  return mutate((state) => {
    const job = state.jobs.find((item) => item.id === jobId);
    if (job) {
      job.generationError = message;
      job.updatedAt = new Date().toISOString();
    }
    return job ?? null;
  });
}

/**
 * 保存用户编辑后的文案。首次编辑前留一份原始版本，便于追溯。
 * @param {string} jobId
 * @param {any} copy
 */
export async function updateCopy(jobId, copy) {
  return mutate((state) => {
    const job = state.jobs.find((item) => item.id === jobId);
    if (!job) return null;
    if (!job.originalCopy && job.copy) {
      job.originalCopy = JSON.parse(JSON.stringify(job.copy));
      job.originalCopySavedAt = new Date().toISOString();
    }
    job.copy = copy;
    job.updatedAt = new Date().toISOString();
    return job;
  });
}
