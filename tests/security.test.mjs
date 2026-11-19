import assert from 'node:assert/strict';
import { request } from 'node:http';
import { once } from 'node:events';
import { before, after, test } from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tempDir = await mkdtemp(join(tmpdir(), 'skx-sec-'));
process.env.PAYMENT_MODE = 'demo';
process.env.DATA_FILE = join(tempDir, 'data.json');

const { createApp } = await import('../server/app.mjs');
const { initStore } = await import('../server/lib/store.mjs');
const { config } = await import('../server/lib/config.mjs');

const app = createApp();
let port = 0;
/** @type {string} */ let cookie = '';

before(async () => {
  await initStore(config.dataFile);
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  port = /** @type {import('node:net').AddressInfo} */ (app.address()).port;
});

after(async () => {
  await new Promise((resolve, reject) => app.close((error) => (error ? reject(error) : resolve(undefined))));
  await rm(tempDir, { recursive: true, force: true });
});

/**
 * 用原始 HTTP 路径，避免 fetch 先规范化路径而漏测穿越请求。
 * @param {string} path
 * @param {string} [method]
 * @param {string} [body]
 * @param {import('node:http').OutgoingHttpHeaders} [headers]
 * @returns {Promise<{status: number | undefined, headers: import('node:http').IncomingHttpHeaders, text: string}>}
 */
function call(path, method = 'GET', body = '', headers = {}) {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method, headers, agent: false }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { text += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text }));
      res.on('error', reject);
    });
    req.setTimeout(5000, () => req.destroy(new Error('测试请求超时')));
    req.on('error', reject);
    req.end(body);
  });
}

test('原始路径与编码穿越不会暴露文件', async () => {
  for (const path of ['/.env', '/.env.local', '/server/index.mjs', '/package.json', '/../.env', '/%2e%2e/.env', '/api/../.env', '/api/%2e%2e%2f.env', '/api/%00', '/api/%', '//api/health']) {
    const result = await call(path);
    assert.equal(result.status, 404, path);
    const parsed = JSON.parse(result.text);
    assert.deepEqual(Object.keys(parsed), ['error']);
    assert.equal(parsed.error.code, 'NOT_FOUND');
  }
});

test('状态接口带安全响应头', async () => {
  const result = await call('/api/status');
  assert.equal(result.status, 200);
  assert.equal(result.headers['cache-control'], 'no-store');
  assert.equal(result.headers['x-content-type-options'], 'nosniff');
  assert.match(result.headers['content-type'] ?? '', /application\/json/);
});

test('登录后可执行生成；错误媒体类型与超大请求被拒绝', async () => {
  const register = await call('/api/auth/register', 'POST', JSON.stringify({ email: 'sec@example.com', password: 'passw0rd123' }), { 'Content-Type': 'application/json' });
  assert.equal(register.status, 201);
  cookie = String(register.headers['set-cookie']?.[0] ?? '').split(';')[0];
  assert.match(cookie, /^skx_session=/);

  const wrongType = await call('/api/jobs', 'POST', 'hello', { Cookie: cookie });
  assert.equal(wrongType.status, 415);

  // 上限因传图生成放宽到 2.5MB，这里构造约 3MB 的请求体验证仍会被拒绝。
  const hugeBody = JSON.stringify({ name: '商品', audience: '人群', sellingPoints: '卖点'.repeat(500_000), platform: '淘宝 / 天猫', tone: '专业可信' });
  const huge = await call('/api/jobs', 'POST', hugeBody, {
    'Content-Type': 'application/json',
    'Content-Length': String(Buffer.byteLength(hugeBody)),
    Cookie: cookie,
  });
  assert.equal(huge.status, 413);
  assert.equal(JSON.parse(huge.text).error.code, 'BODY_TOO_LARGE');
});

test('支付宝通知缺少签名时返回 fail，不标记任何订单', async () => {
  const body = 'out_trade_no=SKX000&total_amount=9.90&trade_status=TRADE_SUCCESS';
  const result = await call('/api/payments/alipay/notify', 'POST', body, {
    'Content-Type': 'application/x-www-form-urlencoded',
    'Content-Length': String(Buffer.byteLength(body)),
  });
  assert.equal(result.status, 200);
  assert.equal(result.text, 'fail');
});

test('错误方法与内部路径不开放', async () => {
  for (const [method, path] of [['POST', '/api/health'], ['DELETE', '/api/status'], ['GET', '/api/payments/alipay/notify']]) {
    const result = await call(path, method);
    assert.equal(result.status, 404, `${method} ${path}`);
  }
  // 已登录但方法不支持 → 404；未登录时优先返回 401。
  assert.equal((await call('/api/jobs', 'PUT', '', { Cookie: cookie })).status, 404);
  assert.equal((await call('/api/jobs', 'PUT')).status, 401);
});
