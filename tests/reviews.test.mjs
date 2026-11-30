import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tempDir = await mkdtemp(join(tmpdir(), 'skx-reviews-'));
process.env.PAYMENT_MODE = 'demo';
process.env.DATA_FILE = join(tempDir, 'data.json');
process.env.AI_PROVIDER = 'template';
delete process.env.AI_API_KEY;

const { createApp } = await import('../server/app.mjs');
const { initStore } = await import('../server/lib/store.mjs');
const { config } = await import('../server/lib/config.mjs');

const app = createApp();
let base = '';
/** @type {string} */ let cookie = '';

before(async () => {
  await initStore(config.dataFile);
  await new Promise((resolve) => app.listen(0, '127.0.0.1', () => resolve(undefined)));
  const address = app.address();
  assert.ok(address && typeof address === 'object');
  base = `http://127.0.0.1:${address.port}`;

  const res = await fetch(`${base}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'reviews@example.com', password: 'passw0rd123' }),
  });
  assert.equal(res.status, 201);
  cookie = (res.headers.get('set-cookie') ?? '').split(';')[0];
});

after(async () => {
  await new Promise((resolve, reject) => app.close((error) => (error ? reject(error) : resolve(undefined))));
  await rm(tempDir, { recursive: true, force: true });
});

/** @param {string} reviews @param {string} [session] */
function extract(reviews, session = cookie) {
  return fetch(`${base}/api/reviews/extract`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(session ? { Cookie: session } : {}) },
    body: JSON.stringify({ reviews }),
  });
}

const sample = '帆布很厚实，装电脑也不塌。内置的小口袋放钥匙刚好，不用再翻包。肩带调短一点背起来更舒服。';

test('未登录不能提炼评价', async () => {
  const res = await extract(sample, '');
  assert.equal(res.status, 401);
});

test('评价太短返回 400', async () => {
  const res = await extract('很好');
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error.code, 'REVIEWS_TOO_SHORT');
});

test('规则模板模式下明确提示需要大模型', async () => {
  const res = await extract(sample);
  assert.equal(res.status, 503);
  const body = await res.json();
  assert.equal(body.error.code, 'AI_REQUIRED');
});

test('超长评价返回 400 而不是交给模型', async () => {
  const res = await extract('好'.repeat(8001));
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error.code, 'REVIEWS_TOO_LONG');
});
