import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tempDir = await mkdtemp(join(tmpdir(), 'skx-image-'));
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
    body: JSON.stringify({ email: 'image@example.com', password: 'passw0rd123' }),
  });
  assert.equal(res.status, 201);
  cookie = (res.headers.get('set-cookie') ?? '').split(';')[0];
});

after(async () => {
  await new Promise((resolve, reject) => app.close((error) => (error ? reject(error) : resolve(undefined))));
  await rm(tempDir, { recursive: true, force: true });
});

/**
 * 带图提交时，受众与卖点是可选的，客户端可能整个字段都不传。
 * 这里验证的是「不再报字段缺失」——模板模式不支持图片，所以最终应停在 AI_IMAGE_UNSUPPORTED。
 * @param {Record<string, unknown>} body
 */
function postJob(body) {
  return fetch(`${base}/api/jobs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify(body),
  });
}

test('带图时省略受众与卖点字段，不应报字段缺失', async () => {
  const res = await postJob({
    name: '纯色帆布托特包',
    platform: '淘宝 / 天猫',
    tone: '专业可信',
    image: 'data:image/png;base64,AAAA',
  });
  const body = await res.json();
  assert.notEqual(body.error?.code, 'INVALID_PRODUCT', '不应再因缺少 audience/sellingPoints 被判非法');
  assert.equal(body.error?.code, 'AI_IMAGE_UNSUPPORTED', '应停在模板模式不支持图片');
});

test('不带图时受众与卖点仍然必填', async () => {
  const res = await postJob({ name: '纯色帆布托特包', platform: '淘宝 / 天猫', tone: '专业可信' });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error.code, 'INVALID_PRODUCT');
  assert.match(body.error.message, /audience|受众/);
});

test('批量生成同样接受省略的可选字段', async () => {
  const res = await fetch(`${base}/api/jobs/batch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({
      name: '纯色帆布托特包',
      tone: '专业可信',
      image: 'data:image/png;base64,AAAA',
      platforms: ['淘宝 / 天猫', '京东'],
    }),
  });
  const body = await res.json();
  assert.notEqual(body.error?.code, 'INVALID_PRODUCT');
});
