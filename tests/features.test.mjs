import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tempDir = await mkdtemp(join(tmpdir(), 'skx-feat-'));
process.env.PAYMENT_MODE = 'demo';
process.env.DATA_FILE = join(tempDir, 'data.json');
delete process.env.AI_API_KEY;

const { createApp } = await import('../server/app.mjs');
const { initStore } = await import('../server/lib/store.mjs');
const { config } = await import('../server/lib/config.mjs');

const app = createApp();
let base = '';
let cookie = '';
let jobId = '';
let orderId = '';

before(async () => {
  await initStore(config.dataFile);
  await new Promise((resolve) => app.listen(0, '127.0.0.1', () => resolve(undefined)));
  const address = app.address();
  assert.ok(address && typeof address === 'object');
  base = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise((resolve, reject) => app.close((error) => (error ? reject(error) : resolve(undefined))));
  await rm(tempDir, { recursive: true, force: true });
});

/** @param {Response} response */
function sessionOf(response) {
  const raw = response.headers.getSetCookie?.()[0] ?? response.headers.get('set-cookie') ?? '';
  return raw.split(';')[0];
}

/**
 * @param {string} path
 * @param {unknown} [data]
 * @param {string} [session]
 */
function send(path, data, session = cookie, method = 'POST') {
  return fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(session ? { Cookie: session } : {}) },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
}

/** @param {string} path @param {string} [session] */
function get(path, session = cookie) {
  return fetch(base + path, { headers: session ? { Cookie: session } : {} });
}

test('注册并生成带风险词的作品', async () => {
  const response = await send('/api/auth/register', { email: 'feat@example.com', password: 'passw0rd123' }, '');
  assert.equal(response.status, 201);
  cookie = sessionOf(response);

  const job = await send('/api/jobs', {
    name: '全网最低价帆布袋',
    audience: '通勤人群',
    sellingPoints: '最好的帆布材质；100%纯棉；可折叠。',
    platform: '淘宝 / 天猫',
    tone: '简洁直接',
  });
  assert.equal(job.status, 201);
  const body = await job.json();
  jobId = body.job.id;
  assert.equal(body.job.copy, null);
});

test('未解锁时体检只覆盖用户输入', async () => {
  const response = await send(`/api/jobs/${jobId}/check`, {});
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.scope, 'preview');
  assert.ok(result.stats.high >= 2);
  assert.ok(result.issues.every((/** @type {any} */ issue) => issue.field === '商品名称' || issue.field.includes('输入')));
});

test('未解锁不能保存文案修改', async () => {
  const response = await send(`/api/jobs/${jobId}/copy`, { copy: {} }, cookie, 'PATCH');
  assert.equal(response.status, 402);
  assert.equal((await response.json()).error.code, 'PAYMENT_REQUIRED');
});

test('未解锁不能单条重写', async () => {
  const response = await send(`/api/jobs/${jobId}/rewrite`, { kind: 'title', index: 0 });
  assert.equal(response.status, 402);
  assert.equal((await response.json()).error.code, 'PAYMENT_REQUIRED');
});

test('支付后体检覆盖完整文案', async () => {
  const order = await send('/api/orders', { jobId });
  assert.equal(order.status, 201);
  orderId = (await order.json()).order.id;
  const paid = await send(`/api/orders/${orderId}/demo-pay`, {});
  assert.equal(paid.status, 200);

  const response = await send(`/api/jobs/${jobId}/check`, {});
  const result = await response.json();
  assert.equal(result.scope, 'full');
  assert.ok(result.issues.some((/** @type {any} */ issue) => issue.field === '标题'));
});

test('结构不完整的修改被拒绝', async () => {
  const response = await send(`/api/jobs/${jobId}/copy`, { copy: { titles: ['只有一条'] } }, cookie, 'PATCH');
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error.code, 'INVALID_COPY');
});

test('规则模板模式下单条重写明确返回不可用', async () => {
  const response = await send(`/api/jobs/${jobId}/rewrite`, { kind: 'title', index: 0 });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error.code, 'AI_NOT_CONFIGURED');
});

test('重写参数非法时返回 400', async () => {
  const wrongKind = await send(`/api/jobs/${jobId}/rewrite`, { kind: 'intro', index: 0 });
  assert.equal(wrongKind.status, 400);
  const wrongIndex = await send(`/api/jobs/${jobId}/rewrite`, { kind: 'title', index: -1 });
  assert.equal(wrongIndex.status, 400);
});

test('合法修改被保存并可读回', async () => {
  const detail = await get(`/api/jobs/${jobId}`);
  const { job } = await detail.json();
  const edited = JSON.parse(JSON.stringify(job.copy));
  edited.titles[0] = '轻行帆布袋｜改过的标题';

  const response = await send(`/api/jobs/${jobId}/copy`, { copy: edited }, cookie, 'PATCH');
  assert.equal(response.status, 200);
  const saved = await response.json();
  assert.equal(saved.job.copy.titles[0], '轻行帆布袋｜改过的标题');

  const reread = await (await get(`/api/jobs/${jobId}`)).json();
  assert.equal(reread.job.copy.titles[0], '轻行帆布袋｜改过的标题');
  assert.equal(reread.job.copy.titles.length, job.copy.titles.length, '编辑不应改变条目数量');
});

test('其他账号不能体检或修改他人作品', async () => {
  const other = await send('/api/auth/register', { email: 'feat-other@example.com', password: 'passw0rd123' }, '');
  const otherCookie = sessionOf(other);
  assert.equal((await send(`/api/jobs/${jobId}/check`, {}, otherCookie)).status, 404);
  assert.equal((await send(`/api/jobs/${jobId}/copy`, { copy: {} }, otherCookie, 'PATCH')).status, 404);
});

test('未登录不能体检', async () => {
  assert.equal((await send(`/api/jobs/${jobId}/check`, {}, '')).status, 401);
});
