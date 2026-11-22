import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkCompliance } from '../server/domain/compliance.mjs';

const input = {
  name: '轻行帆布袋',
  audience: '通勤人群',
  sellingPoints: '纯色帆布设计；内置小口袋。',
  platform: '淘宝 / 天猫',
  tone: '专业可信',
};

function copyWith(overrides = {}) {
  return {
    titles: ['轻行帆布袋｜纯色帆布设计', '轻行帆布袋 可折叠', '通勤帆布袋'],
    sellingPoints: ['纯色帆布设计，容量 12L', '内置小口袋，便于收纳', '可折叠携带', '肩带可调节', '日常易打理'],
    detail: {
      intro: '面向通勤人群的帆布袋。',
      sections: [
        { heading: '适用人群与场景', body: '适合日常通勤使用。' },
        { heading: '规格与包装说明', body: '规格、材质、数量以商品页参数为准。' },
        { heading: '售后说明', body: '退换规则以店铺售后政策为准。' },
        { heading: '发货说明', body: '发货时效以商品页标注为准。' },
      ],
      note: '规则模板生成。',
    },
    social: [{ channel: '小红书', text: '通勤帆布袋，简洁好用。' }],
    faqs: [
      { question: '什么时候发货？', answer: '以商品页标注为准。' },
      { question: '支持退换吗？', answer: '以店铺售后政策为准。' },
    ],
    ...overrides,
  };
}

test('干净文案不产生风险项', () => {
  const result = checkCompliance(copyWith(), input, true);
  assert.equal(result.scope, 'full');
  assert.equal(result.stats.high, 0);
  assert.equal(result.stats.medium, 0);
  assert.equal(result.stats.low, 0);
  assert.equal(result.issues.length, 0);
});

test('绝对化用语与百分比承诺被识别为高风险', () => {
  const result = checkCompliance(copyWith({ titles: ['全网最低价帆布袋', '100%纯棉帆布', '通勤帆布袋'] }), input, true);
  assert.ok(result.stats.high >= 2);
  assert.ok(result.issues.some((issue) => issue.id === 'absolute' && issue.level === 'high'));
  assert.ok(result.issues.some((issue) => issue.id === 'percent' && issue.level === 'high'));
  const first = result.issues[0];
  assert.equal(first.level, 'high', '高风险应排在前面');
});

test('医疗功效与虚假促销被识别', () => {
  const result = checkCompliance(copyWith({
    sellingPoints: ['可治疗颈椎不适', '永久有效不褪色', '仅此一天特价', '可折叠携带', '日常易打理'],
  }), input, true);
  const ids = result.issues.map((issue) => issue.id);
  assert.ok(ids.includes('efficacy'));
  assert.ok(ids.includes('fake-promo'));
});

test('未解锁时只检查用户输入，不检查完整文案', () => {
  const riskyCopy = copyWith({ titles: ['史上最强帆布袋'] });
  const preview = checkCompliance(riskyCopy, { ...input, sellingPoints: '最好的帆布材质' }, false);
  assert.equal(preview.scope, 'preview');
  assert.ok(preview.issues.length > 0);
  assert.ok(preview.issues.every((issue) => issue.field.includes('输入') || issue.field === '商品名称'));
});

test('缺失规格、售后、发货信息各提示一条建议', () => {
  const copy = copyWith({
    detail: {
      intro: '面向通勤人群。',
      sections: [{ heading: '适用人群', body: '适合日常通勤。' }],
      note: '',
    },
  });
  const ids = checkCompliance(copy, input, true).issues.map((issue) => issue.id);
  assert.ok(ids.includes('missing-spec'));
  assert.ok(ids.includes('missing-aftercare'));
  assert.ok(ids.includes('missing-shipping'));
});

test('同一规则在同一字段重复出现只报一次', () => {
  const result = checkCompliance(copyWith({ titles: ['最佳帆布袋', '最佳帆布袋', '最佳帆布袋'] }), input, true);
  const matched = result.issues.filter((issue) => issue.id === 'absolute' && issue.field === '标题');
  assert.equal(matched.length, 1);
});

test('返回结构包含截取片段与建议', () => {
  const result = checkCompliance(copyWith({ titles: ['顶级帆布袋'] }), input, true);
  const issue = result.issues.find((item) => item.id === 'absolute');
  assert.ok(issue);
  assert.match(issue.excerpt, /顶级/);
  assert.ok(issue.advice.length > 10);
  assert.ok(issue.label.length > 0);
});
