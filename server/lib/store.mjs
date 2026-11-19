import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

/**
 * @typedef {{ id: string, email: string, name: string | null, salt: string, hash: string, createdAt: string }} UserRow
 * @typedef {{ tokenHash: string, userId: string, createdAt: string, expiresAt: string }} SessionRow
 * @typedef {any} JobRow
 * @typedef {any} OrderRow
 * @typedef {{ id: string, orderId: string, at: string }} NotifyRow
 * @typedef {{ userId: string, kind: string, day: string, at: string }} UsageRow
 * @typedef {{ token: string, jobId: string, userId: string, createdAt: string, revokedAt: string | null, views: number }} ShareRow
 * @typedef {{ users: UserRow[], sessions: SessionRow[], jobs: JobRow[], orders: OrderRow[], notifications: NotifyRow[], usage: UsageRow[], shares: ShareRow[] }} State
 */

/** @returns {State} */
const empty = () => ({ users: [], sessions: [], jobs: [], orders: [], notifications: [], usage: [], shares: [] });

let filePath = resolve(process.cwd(), 'data', 'app-data.json');
/** @type {State | null} */
let state = null;
/** @type {Promise<unknown>} */
let queue = Promise.resolve();

/** @param {string} file */
export async function initStore(file) {
  filePath = file;
  await mkdir(dirname(filePath), { recursive: true });
  try {
    const raw = JSON.parse(await readFile(filePath, 'utf8'));
    state = { ...empty(), ...raw };
  } catch {
    state = empty();
    await persist();
  }
  return state;
}

async function persist() {
  const temp = `${filePath}.tmp`;
  await writeFile(temp, JSON.stringify(state, null, 2), 'utf8');
  await rename(temp, filePath);
}

export function snapshot() {
  if (!state) throw new Error('数据存储尚未初始化');
  return state;
}

/**
 * @template T
 * @param {(state: State) => T | Promise<T>} handler
 * @returns {Promise<T>}
 */
export function mutate(handler) {
  const run = queue.then(async () => {
    const result = await handler(snapshot());
    await persist();
    return result;
  });
  queue = run.then(() => undefined, () => undefined);
  return run;
}
