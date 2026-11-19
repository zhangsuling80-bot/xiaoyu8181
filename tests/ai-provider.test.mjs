import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { after, before, test } from 'node:test';

// 用一个本地假模型服务验证大模型调用链路：请求格式、JSON 解析、错误映射。
/** @type {'ok' | 'unauthorized' | 'quota' | 'bad-json' | 'incomplete'} */
let mode = 'ok';
/** @type {any} */
let lastRequest = null;

const stub = createServer((req, res) => {
  let raw = '';
  req.on('data', (chunk) => { raw += chunk; });
  req.on('end', () => {
    lastRequest = { url: req.url, auth: req.headers.authorization, body: JSON.parse(raw || '{}') };

    if (mode === 'unauthorized') {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'invalid api key' } }));
      return;
    }
    if (mode === 'quota') {
      res.writeHead(429, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'rate limited' } }));
      return;
    }

    const payload = mode === 'bad-json'
      ? '这不是 JSON'
      : JSON.stringify(mode === 'incomplete' ? { titles: ['只有一个标题'] } : {
        titles: ['标题一', '标题二', '标题三', '标题四', '标题五'],
        sellingPoints: ['卖点一', '卖点二', '卖点三', '卖点四', '卖点五'],
        detail: {
          intro: '这是简介。',
          sections: [{ heading: '适用场景', body: '日常使用。' }],
          note: '备注。',
        },
        social: [{ channel: '小红书', text: '短文案。' }],
        faqs: [{ question: '什么时候发货？', answer: '以商品页为准。' }, { question: '能退换吗？', answer: '以售后政策为准。' }],
      });

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: payload } }] }));
  });
});

await new Promise((resolve) => stub.listen(0, '127.0.0.1', () => resolve(undefined)));
const address = stub.address();
assert.ok(address && typeof address === 'object');

process.env.AI_BASE_URL = `http://127.0.0.1:${address.port}/v1`;
process.env.AI_API_KEY = 'test-key-123';
process.env.AI_MODEL = 'stub-model';
delete process.env.AI_PROVIDER;

const { generateCopy, AiError } = await import('../server/services/ai.mjs');
const { config } = await import('../server/lib/config.mjs');

const input = {
  name: '轻行帆布袋',
  audience: '通勤人群',
  sellingPoints: '纯色帆布设计；内置小口袋。',
  platform: '淘宝 / 天猫',
  tone: '专业可信',
};

before(() => {
  assert.equal(config.ai.provider, 'openai', '设置密钥后应切换为大模型模式');
  assert.equal(config.ai.model, 'stub-model');
});

after(async () => {
  stub.close();
  await once(stub, 'close').catch(() => undefined);
});

test('调用大模型时带上鉴权、模型与系统提示', async () => {
  mode = 'ok';
  const result = await generateCopy(input);
  assert.equal(result.provider, 'openai');
  assert.equal(result.copy.titles.length, 5);

  assert.equal(lastRequest.url, '/v1/chat/completions');
  assert.equal(lastRequest.auth, 'Bearer test-key-123');
  assert.equal(lastRequest.body.model, 'stub-model');
  assert.equal(lastRequest.body.response_format.type, 'json_object');
  assert.equal(lastRequest.body.messages[0].role, 'system');
  assert.ok(lastRequest.body.messages[0].content.includes('不得编造'), '系统提示需包含禁止编造规则');

  const userMessage = lastRequest.body.messages[1].content;
  assert.ok(userMessage.includes('<product>'), '商品信息需包在定界标签内');
  assert.ok(userMessage.includes('轻行帆布袋'), '商品信息应完整传入');
});

test('返回内容被清洗为固定结构', async () => {
  mode = 'ok';
  const { copy } = await generateCopy(input);
  assert.equal(copy.titles.length, 5);
  assert.equal(copy.sellingPoints.length, 5);
  assert.ok(copy.detail.intro.length > 0);
  assert.equal(copy.faqs.length, 2);
  assert.equal(typeof copy.detail.note, 'string');
});

test('密钥无效映射为 AI_AUTH', async () => {
  mode = 'unauthorized';
  await assert.rejects(() => generateCopy(input), (error) => {
    assert.ok(error instanceof AiError);
    assert.equal(error.code, 'AI_AUTH');
    assert.equal(error.status, 503);
    assert.equal(String(error.message).includes('test-key-123'), false, '错误信息不能泄露密钥');
    return true;
  });
});

test('限流映射为 AI_QUOTA', async () => {
  mode = 'quota';
  await assert.rejects(() => generateCopy(input), (error) => {
    const e = /** @type {any} */ (error);
    assert.equal(e.code, 'AI_QUOTA');
    assert.equal(e.status, 429);
    return true;
  });
});

test('非 JSON 输出映射为 AI_BAD_OUTPUT', async () => {
  mode = 'bad-json';
  await assert.rejects(() => generateCopy(input), (error) => {
    assert.equal(/** @type {any} */ (error).code, 'AI_BAD_OUTPUT');
    return true;
  });
});

test('结构不完整映射为 AI_INCOMPLETE', async () => {
  mode = 'incomplete';
  await assert.rejects(() => generateCopy(input), (error) => {
    assert.equal(/** @type {any} */ (error).code, 'AI_INCOMPLETE');
    return true;
  });
});
