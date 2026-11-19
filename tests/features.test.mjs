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
let shareToken = '';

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

test('未解锁不能创建分享链接', async () => {
  const response = await send(`/api/jobs/${jobId}/share`, {});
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

test('解锁后可以创建分享链接，重复创建复用同一个 token', async () => {
  const first = await send(`/api/jobs/${jobId}/share`, {});
  assert.equal(first.status, 200);
  const created = await first.json();
  assert.match(created.token, /^[A-Za-z0-9_-]{8,}$/);
  assert.equal(created.path, `/s/${created.token}`);

  const again = await (await send(`/api/jobs/${jobId}/share`, {})).json();
  assert.equal(again.token, created.token, '同一作品不应产生多条链接');

  shareToken = created.token;
});

test('分享页公开可访问，且不泄露完整文案与作者信息', async () => {
  const response = await fetch(`${base}/api/share/${shareToken}`);
  assert.equal(response.status, 200);
  const body = await response.json();

  assert.equal(body.product.name.length > 0, true);
  assert.equal(typeof body.title, 'string');
  assert.ok(Array.isArray(body.points));
  assert.ok(body.points.length <= 2, '只应给出两条卖点');

  const raw = JSON.stringify(body);
  assert.equal('copy' in body, false, '不能下发完整文案');
  assert.equal(raw.includes('@example.com'), false, '不能下发作者邮箱');
  assert.equal('userId' in body || 'jobId' in body, false, '不应暴露内部 id');
  assert.equal(raw.includes('faqs') || raw.includes('detail'), false, '不能含详情与问答');
});

test('伪造的分享 token 返回 404', async () => {
  const response = await fetch(`${base}/api/share/not-a-real-token`);
  assert.equal(response.status, 404);
});

test('他人不能撤销分享链接', async () => {
  const other = await send('/api/auth/register', { email: 'share-other@example.com', password: 'passw0rd123' }, '');
  const otherCookie = sessionOf(other);
  const response = await send(`/api/jobs/${jobId}/share`, {}, otherCookie, 'DELETE');
  assert.equal(response.status, 404);

  const stillThere = await fetch(`${base}/api/share/${shareToken}`);
  assert.equal(stillThere.status, 200, '他人撤销不应生效');
});

test('作者撤销后链接立即失效', async () => {
  const response = await send(`/api/jobs/${jobId}/share`, {}, cookie, 'DELETE');
  assert.equal(response.status, 200);
  assert.equal((await response.json()).revoked, 1);

  const gone = await fetch(`${base}/api/share/${shareToken}`);
  assert.equal(gone.status, 404);
});
