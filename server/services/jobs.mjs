import { randomToken } from '../lib/crypto.mjs';
import { mutate, snapshot } from '../lib/store.mjs';
import { buildPreview } from '../domain/copy.mjs';

/**
 * @param {string} userId
 * @param {any} input
 * @param {any} copy
 * @param {string} provider
 */
export async function createJob(userId, input, copy, provider) {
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
    };
    state.jobs.push(job);
    return job;
  });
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
