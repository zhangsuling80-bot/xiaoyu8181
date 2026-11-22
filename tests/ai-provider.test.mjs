import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { after, before, test } from 'node:test';

// 用一个本地假模型服务验证大模型调用链路：请求格式、JSON 解析、错误映射。
/** @type {'ok' | 'rewrite' | 'unauthorized' | 'quota' | 'bad-json' | 'incomplete'} */
let mode = 'ok';
/** @type {any} */
let lastRequest = null;
/** @type {any[]} */
const requests = [];

const stub = createServer((req, res) => {
  let raw = '';
  req.on('data', (chunk) => { raw += chunk; });
  req.on('end', () => {
    lastRequest = { url: req.url, auth: req.headers.authorization, body: JSON.parse(raw || '{}') };
    requests.push(lastRequest);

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
      : JSON.stringify(mode === 'rewrite'
        ? { text: '通勤路上，这条帆布袋刚好装下今天的琐碎', style: '场景式' }
        : mode === 'incomplete'
          ? { titles: ['只有一个标题'] }
          : {
            titles: ['标题一', '标题二', '标题三', '标题四', '标题五'],
            titleStyles: ['场景式', '痛点式', '参数式', '情绪式', '对比式'],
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

const { generateCopy, rewriteItem, warmUp, AiError } = await import('../server/services/ai.mjs');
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
  assert.deepEqual(copy.titleStyles, ['场景式', '痛点式', '参数式', '情绪式', '对比式'], '标题结构需与标题一一对应');
});

test('提示词要求五种标题结构且禁止结构雷同', async () => {
  mode = 'ok';
  requests.length = 0;
  await generateCopy(input);

  const coreRequest = requests.find((item) => String(item.body.messages[1].content).includes('titleStyles'));
  assert.ok(coreRequest, '应有一批请求负责标题字段');

  const system = coreRequest.body.messages[0].content;
  for (const style of ['场景式', '痛点式', '参数式', '情绪式', '对比式']) {
    assert.ok(system.includes(style), `系统提示需包含 ${style}`);
  }
  assert.ok(system.includes('最多 1 条以商品名开头'), '需限制标题开头重复');

  const user = String(coreRequest.body.messages[1].content);
  assert.ok(user.includes('<output>'), '需用 <output> 声明本批字段');
  assert.ok(user.includes('不要输出 detail'), '需明确本批不含详情');
});

test('一次生成拆成两批并发请求', async () => {
  mode = 'ok';
  requests.length = 0;
  await generateCopy(input);
  assert.equal(requests.length, 2, '应为两批请求');

  const core = requests.find((item) => String(item.body.messages[1].content).includes('titleStyles'));
  const detail = requests.find((item) => String(item.body.messages[1].content).includes('sections:'));
  assert.ok(core && detail, '两批字段应互补');
  assert.equal(core.body.messages[1].content.includes('不要输出 detail'), true, '标题批不应重复生成详情');
  assert.equal(detail.body.messages[1].content.includes('不要输出 titles'), true, '详情批不应重复生成标题');
});

test('带图片时以多模态内容提交，图片先于文字', async () => {
  mode = 'ok';
  const image = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQ==';
  await generateCopy(input, image);

  const content = lastRequest.body.messages[1].content;
  assert.ok(Array.isArray(content), '带图时应使用内容数组');
  assert.equal(content.length, 2);
  assert.equal(content[0].type, 'image_url');
  assert.equal(content[0].image_url.url, image);
  assert.equal(content[1].type, 'text');
  assert.ok(content[1].text.includes('<product>'));
  assert.ok(content[1].text.includes('图片'), '文字部分需说明图片用途');
});

test('不带图片时仍使用纯文本内容', async () => {
  mode = 'ok';
  await generateCopy(input);
  assert.equal(typeof lastRequest.body.messages[1].content, 'string');
});

test('单条重写返回新内容并保留结构', async () => {
  mode = 'rewrite';
  const copy = {
    titles: ['标题一', '标题二', '标题三', '标题四', '标题五'],
    titleStyles: ['场景式', '痛点式', '参数式', '情绪式', '对比式'],
    sellingPoints: ['卖点一', '卖点二', '卖点三'],
  };
  const result = await rewriteItem({ input, copy, kind: 'title', index: 0 });
  assert.equal(result.text, '通勤路上，这条帆布袋刚好装下今天的琐碎');
  assert.equal(result.style, '场景式');

  const prompt = lastRequest.body.messages[1].content;
  assert.ok(prompt.includes('需要重写的标题：标题一'), '需把待重写内容传给模型');
  assert.ok(prompt.includes('1. 标题一') && prompt.includes('5. 标题五'), '需列出已有标题避免重复');
  assert.ok(prompt.includes('场景式'), '需保持原有结构');
});

test('单条重写缺少目标时抛 ITEM_NOT_FOUND', async () => {
  const copy = { titles: ['标题一'], titleStyles: ['场景式'], sellingPoints: [] };
  await assert.rejects(() => rewriteItem({ input, copy, kind: 'title', index: 3 }), (error) => {
    assert.equal(/** @type {any} */ (error).code, 'ITEM_NOT_FOUND');
    return true;
  });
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

test('预热只发一次极小请求', async () => {
  mode = 'ok';
  requests.length = 0;
  const elapsed = await warmUp();
  assert.equal(requests.length, 1, '预热只应发一次');
  assert.equal(requests[0].body.max_tokens, 64, '预热请求要尽量小');
  assert.equal(typeof elapsed, 'number');
  assert.ok(elapsed >= 0);
});
