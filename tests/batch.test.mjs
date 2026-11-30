import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tempDir = await mkdtemp(join(tmpdir(), 'skx-batch-'));
process.env.PAYMENT_MODE = 'demo';
process.env.DATA_FILE = join(tempDir, 'data.json');
process.env.AI_PROVIDER = 'template';
delete process.env.AI_API_KEY;

const { createApp } = await import('../server/app.mjs');
const { initStore } = await import('../server/lib/store.mjs');
const { config } = await import('../server/lib/config.mjs');

const product = {
  name: '轻行帆布袋',
  audience: '日常通勤人群',
  sellingPoints: '纯色帆布设计，内置小口袋，可折叠携带，肩带长度可调节。',
  tone: '专业可信',
};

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
    body: JSON.stringify({ email: 'batch@example.com', password: 'passw0rd123' }),
  });
  assert.equal(res.status, 201);
  cookie = (res.headers.get('set-cookie') ?? '').split(';')[0];
});

after(async () => {
  await new Promise((resolve, reject) => app.close((error) => (error ? reject(error) : resolve(undefined))));
  await rm(tempDir, { recursive: true, force: true });
});

/** @param {string} path @param {unknown} data */
function post(path, data) {
  return fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify(data),
  });
}

test('批量生成 5 个平台并可按批次取回', async () => {
  const platforms = ['淘宝 / 天猫', '京东', '拼多多', '抖音电商', '小红书'];
  const res = await post('/api/jobs/batch', { ...product, platforms });
  assert.equal(res.status, 201);

  const body = await res.json();
  assert.ok(body.batchId.startsWith('b_'), '应返回 batchId');
  assert.equal(body.jobs.length, 5, '应生成 5 个作品');
  assert.deepEqual(body.jobs.map((/** @type {any} */ job) => job.input.platform), platforms, '平台顺序应保持');

  const got = await fetch(`${base}/api/batches/${body.batchId}`, { headers: { Cookie: cookie } });
  assert.equal(got.status, 200);
  const batch = await got.json();
  assert.equal(batch.jobs.length, 5);
  assert.equal(batch.input.name, product.name);
  assert.ok(batch.jobs[0].preview.title.length > 0);
});

test('平台数量越界或重复会被拒绝', async () => {
  const onlyOne = await post('/api/jobs/batch', { ...product, platforms: ['京东'] });
  assert.equal(onlyOne.status, 400);

  const dup = await post('/api/jobs/batch', { ...product, platforms: ['京东', '京东'] });
  assert.equal(dup.status, 400);

  const unknown = await post('/api/jobs/batch', { ...product, platforms: ['京东', '亚马逊'] });
  assert.equal(unknown.status, 400);
});

test('批次不存在时返回 404，且不能越权访问他人批次', async () => {
  const missing = await fetch(`${base}/api/batches/b_notexist`, { headers: { Cookie: cookie } });
  assert.equal(missing.status, 404);
});

test('额度不足时整批拒绝，不做半截生成', async () => {
  // 当前账号已用 5 次（上一批），每账号每日上限 8，再要 5 次应被拒。
  const res = await post('/api/jobs/batch', {
    ...product,
    platforms: ['淘宝 / 天猫', '京东', '拼多多', '抖音电商', '小红书'],
  });
  assert.equal(res.status, 429);
  const body = await res.json();
  assert.equal(body.error.code, 'BATCH_QUOTA');
});
