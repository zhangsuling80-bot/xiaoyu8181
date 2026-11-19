import assert from 'node:assert/strict';
import { test } from 'node:test';
import { platformSpec, charCount, fitToLimit, platformBrief } from '../server/domain/platforms.mjs';
import { checkCompliance } from '../server/domain/compliance.mjs';

const baseInput = {
  name: '轻行帆布袋',
  audience: '通勤人群',
  sellingPoints: '纯色帆布设计；内置小口袋。',
  platform: '小红书',
  tone: '温暖自然',
};

function copyWith(overrides = {}) {
  return {
    titles: ['通勤路上的一只帆布袋', '包里乱成一团？', '纯色帆布 内置小口袋', '背它上班心情会好一点', '比拎零散小包更省手'],
    titleStyles: ['场景式', '痛点式', '参数式', '情绪式', '对比式'],
    sellingPoints: ['纯色帆布，日常好搭', '内置小口袋', '可折叠', '肩带可调', '易打理'],
    detail: {
      intro: '面向通勤人群。',
      sections: [
        { heading: '规格与包装', body: '规格、材质以商品页参数为准。' },
        { heading: '售后说明', body: '退换以店铺售后政策为准。' },
        { heading: '发货说明', body: '发货时效以商品页标注为准。' },
      ],
      note: '',
    },
    social: [{ channel: '小红书笔记', text: '通勤带上它很方便。 #帆布袋 #通勤好物 #日常穿搭' }],
    faqs: [
      { question: '什么时候发货？', answer: '以商品页为准。' },
      { question: '支持退换吗？', answer: '以售后政策为准。' },
    ],
    ...overrides,
  };
}

test('各平台标题上限符合公开规则', () => {
  assert.equal(platformSpec('小红书').titleMax, 20);
  assert.equal(platformSpec('京东').titleMax, 30);
  assert.equal(platformSpec('淘宝 / 天猫').titleMax, 30);
  assert.equal(platformSpec('抖音电商').titleMax, 25);
  assert.equal(platformSpec('不存在的平台').titleMax, 30, '未知平台回退到默认');
});

test('字符计数把 emoji 记为 1 个', () => {
  assert.equal(charCount('帆布袋'), 3);
  assert.equal(charCount('帆布袋🧺'), 4);
});

test('fitToLimit 优先在分隔符处截断', () => {
  assert.equal(fitToLimit('纯色帆布｜内置小口袋｜可折叠', 8), '纯色帆布');
  assert.equal(fitToLimit('短标题', 20), '短标题');
  assert.ok(charCount(fitToLimit('一个需要被硬截断的很长的标题文本', 6)) <= 6);
});

test('平台提示词包含标题上限与平台专属要求', () => {
  const brief = platformBrief('小红书');
  assert.ok(brief.includes('20'));
  assert.ok(brief.includes('小红书笔记'));
  assert.ok(brief.includes('话题'));
  const douyin = platformBrief('抖音电商');
  assert.ok(douyin.includes('口播'));
  assert.ok(douyin.includes('钩子'));
});

test('小红书标题超过 20 字会被体检标出', () => {
  const long = '通勤路上随手一拎就能出门的一只很实用的帆布袋';
  const result = checkCompliance(copyWith({ titles: [long, ...copyWith().titles.slice(1)] }), baseInput, true);
  const issue = result.issues.find((item) => item.id === 'platform-title-length');
  assert.ok(issue, '应命中标题超长');
  assert.match(issue.excerpt, /上限 20 字/);
  assert.equal(issue.level, 'medium');
});

test('未解锁时只检查预览标题长度', () => {
  const long = '通勤路上随手一拎就能出门的一只很实用的帆布袋';
  const preview = checkCompliance(copyWith({ titles: [long] }), baseInput, false);
  const issues = preview.issues.filter((item) => item.id === 'platform-title-length');
  assert.equal(issues.length, 1);
  assert.equal(issues[0].field, '预览标题');
});

test('小红书站外引流词会被标出', () => {
  const result = checkCompliance(copyWith({
    social: [{ channel: '小红书笔记', text: '想要同款加微信，私信我发链接。 #帆布袋' }],
  }), baseInput, true);
  const issue = result.issues.find((item) => item.id === 'platform-banned-word');
  assert.ok(issue);
  assert.match(issue.excerpt, /微信|私信我|链接/);
});

test('小红书话题标签数量异常会提示', () => {
  const none = checkCompliance(copyWith({ social: [{ channel: '小红书笔记', text: '通勤带上它很方便。' }] }), baseInput, true);
  assert.ok(none.issues.some((item) => item.id === 'platform-topics'));

  const tooMany = checkCompliance(copyWith({
    social: [{ channel: '小红书笔记', text: '好用 #a #b #c #d #e #f #g' }],
  }), baseInput, true);
  assert.ok(tooMany.issues.some((item) => item.id === 'platform-topics'));
});

test('抖音口播超过 80 字会被标出', () => {
  const long = '你是不是也遇到过出门东西太多手忙脚乱的情况'.repeat(4);
  const result = checkCompliance(copyWith({
    social: [{ channel: '抖音口播 15 秒', text: long }],
  }), { ...baseInput, platform: '抖音电商' }, true);
  assert.ok(result.issues.some((item) => item.id === 'platform-voice-length'));
});

test('返回结果带上平台名，便于前端展示', () => {
  const result = checkCompliance(copyWith(), baseInput, true);
  assert.equal(result.platform, '小红书');
});
