import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tempDir = await mkdtemp(join(tmpdir(), 'skx-api-'));
process.env.PAYMENT_MODE = 'demo';
process.env.DATA_FILE = join(tempDir, 'data.json');
delete process.env.AI_API_KEY;

const { createApp } = await import('../server/app.mjs');
const { initStore } = await import('../server/lib/store.mjs');
const { config } = await import('../server/lib/config.mjs');

const valid = {
  name: '轻行帆布袋',
  audience: '日常通勤人群',
  sellingPoints: '纯色帆布设计，内置小口袋，可折叠携带。',
  platform: '淘宝 / 天猫',
  tone: '专业可信',
};

const app = createApp();
let base = '';
/** @type {string} */ let cookie = '';
/** @type {string} */ let jobId = '';
/** @type {string} */ let orderId = '';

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

/**
 * @param {string} path
 * @param {unknown} data
 * @param {string} [session]
 */
function post(path, data, session = cookie) {
  return fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(session ? { Cookie: session } : {}) },
    body: JSON.stringify(data),
  });
}

/** @param {string} path @param {string} [session] */
function get(path, session = cookie) {
  return fetch(base + path, { headers: session ? { Cookie: session } : {} });
}

/** @param {Response} response */
function sessionCookieOf(response) {
  const raw = response.headers.getSetCookie?.()[0] ?? response.headers.get('set-cookie') ?? '';
  return raw.split(';')[0];
}

test('健康检查与公开状态可用，且不泄露密钥', async () => {
  const health = await get('/api/health', '');
  assert.equal(health.status, 200);
  assert.equal(health.headers.get('cache-control'), 'no-store');
  const status = await (await get('/api/status', '')).json();
  assert.equal(status.product.priceCents, 300);
  assert.equal(status.product.currency, 'CNY');
  assert.equal(status.services.ai.provider, 'template');
  assert.equal(status.services.payment.mode, 'demo');
  const text = JSON.stringify(status);
  assert.equal(text.includes('AI_API_KEY'), false);
  assert.equal(text.includes('ALIPAY_PRIVATE_KEY'), false);
});

test('未登录不能生成、下单或查看作品', async () => {
  assert.equal((await get('/api/jobs', '')).status, 401);
  assert.equal((await get('/api/orders', '')).status, 401);
  assert.equal((await post('/api/jobs', valid, '')).status, 401);
  assert.equal((await post('/api/orders', { jobId: 'x' }, '')).status, 401);
});

test('注册后立即获得会话', async () => {
  const response = await post('/api/auth/register', { email: 'seller@example.com', password: 'passw0rd123', name: '小店' }, '');
  assert.equal(response.status, 201);
  cookie = sessionCookieOf(response);
  assert.match(cookie, /^skx_session=/);
  const body = await response.json();
  assert.equal(body.user.email, 'seller@example.com');
  assert.equal(body.user.password, undefined);
  assert.equal(body.user.hash, undefined);
  const meResponse = await get('/api/auth/me');
  assert.equal((await meResponse.json()).user.email, 'seller@example.com');
});

test('重复邮箱注册返回冲突而非覆盖账号', async () => {
  const response = await post('/api/auth/register', { email: 'seller@example.com', password: 'another123' }, '');
  assert.equal(response.status, 409);
  assert.equal((await response.json()).error.code, 'EMAIL_TAKEN');
});

test('生成返回免费预览，完整内容不下发', async () => {
  const response = await post('/api/jobs', valid);
  assert.equal(response.status, 201);
  const { job } = await response.json();
  jobId = job.id;
  assert.ok(job.preview.title.length > 0);
  assert.equal(job.preview.points.length, 2);
  assert.equal(job.copy, null);
  assert.equal(job.provider, 'template');
  assert.equal(job.status, 'preview');
});

test('商品字段非法的请求被拒绝', async () => {
  for (const data of [null, [], {}, { ...valid, name: ' ' }, { ...valid, sellingPoints: '太短' }, { ...valid, platform: '未知' }, { ...valid, priceCents: 1 }]) {
    const response = await post('/api/jobs', data);
    assert.equal(response.status, 400, JSON.stringify(data));
  }
});

test('下单金额由服务端决定，客户端传值无效', async () => {
  const response = await post('/api/orders', { jobId, amountCents: 1 });
  assert.equal(response.status, 201);
  const body = await response.json();
  orderId = body.order.id;
  assert.equal(body.order.amountCents, 300);
  assert.equal(body.order.status, 'pending_payment');
  assert.equal(body.demo, true);
  assert.equal(body.payUrl, null);
});

test('支付前无法拿到完整文案', async () => {
  const { job } = await (await get(`/api/jobs/${jobId}`)).json();
  assert.equal(job.copy, null);
  assert.equal(job.status, 'preview');
});

test('演示支付后解锁完整文案，且金额未被篡改', async () => {
  const response = await post(`/api/orders/${orderId}/demo-pay`, {});
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.order.status, 'paid');
  assert.equal(body.order.amountCents, 300);
  assert.equal(body.notice.includes('未发生真实扣款'), true);
  assert.ok(body.job.copy);
  assert.ok(body.job.copy.titles.length >= 3);
  assert.ok(body.job.copy.faqs.length >= 2);
});

test('重复支付通知不会重复交付，订单保持一条', async () => {
  const again = await post(`/api/orders/${orderId}/demo-pay`, {});
  assert.equal(again.status, 200);
  const { orders } = await (await get('/api/orders')).json();
  assert.equal(orders.length, 1);
  assert.equal(orders[0].status, 'paid');
});

test('已购买的作品不能重复下单', async () => {
  const response = await post('/api/orders', { jobId });
  assert.equal(response.status, 409);
  assert.equal((await response.json()).error.code, 'ALREADY_PAID');
});

test('其他账号无法读取他人的作品', async () => {
  const other = await post('/api/auth/register', { email: 'other@example.com', password: 'passw0rd123' }, '');
  const otherCookie = sessionCookieOf(other);
  assert.equal((await get(`/api/jobs/${jobId}`, otherCookie)).status, 404);
  assert.equal((await get('/api/jobs', otherCookie)).status, 200);
  const { jobs } = await (await get('/api/jobs', otherCookie)).json();
  assert.equal(jobs.length, 0);
});

test('退出登录后会话立即失效', async () => {
  const response = await post('/api/auth/logout', {});
  assert.equal(response.status, 200);
  assert.equal((await get('/api/auth/me')).status, 200);
  assert.equal((await (await get('/api/auth/me')).json()).user, null);
  assert.equal((await get('/api/jobs')).status, 401);
  cookie = '';
});

test('未知路径返回 404', async () => {
  assert.equal((await get('/api/unknown')).status, 404);
  assert.equal((await get('/api/payments/alipay/notify')).status, 404);
});

test('同一 IP 一小时内最多注册 3 个账号', async () => {
  const ip = '203.0.113.77';
  /** @param {string} email */
  const call = (email) => fetch(`${base}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip },
    body: JSON.stringify({ email, password: 'passw0rd123' }),
  });

  for (let i = 0; i < 3; i += 1) {
    const res = await call(`limit-${i}@example.com`);
    assert.equal(res.status, 201, `第 ${i + 1} 个应注册成功`);
  }

  const blocked = await call('limit-4@example.com');
  assert.equal(blocked.status, 429, '第 4 个应被限流');
  const body = await blocked.json();
  assert.equal(body.error.code, 'TOO_MANY_REGISTRATIONS');
});

test('邮箱已存在不消耗注册额度', async () => {
  const ip = '203.0.113.88';
  /** @param {string} email */
  const call = (email) => fetch(`${base}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip },
    body: JSON.stringify({ email, password: 'passw0rd123' }),
  });

  assert.equal((await call('dup-a@example.com')).status, 201);
  for (let i = 0; i < 5; i += 1) {
    assert.equal((await call('dup-a@example.com')).status, 409, '重复邮箱应返回 409');
  }
  assert.equal((await call('dup-b@example.com')).status, 201, '重复提交不应占额度');
});

test('伪造 X-Forwarded-For 首段无法绕过注册限流', async () => {
  /** @param {string} email @param {string} spoofed */
  const call = (email, spoofed) => fetch(`${base}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': spoofed },
    body: JSON.stringify({ email, password: 'passw0rd123' }),
  });

  // 同一个真实来源（XFF 最后一段相同），但每次伪造首段
  for (let i = 0; i < 3; i += 1) {
    const res = await call(`spoof-${i}@example.com`, `10.0.0.${i}, 198.51.100.9`);
    assert.equal(res.status, 201, `第 ${i + 1} 个应成功`);
  }
  const blocked = await call('spoof-4@example.com', '10.0.0.99, 198.51.100.9');
  assert.equal(blocked.status, 429, '伪造首段不应绕过限流');
});
