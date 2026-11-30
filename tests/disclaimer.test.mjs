import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.AI_PROVIDER = 'template';
const { limitDisclaimer } = await import('../server/services/ai.mjs');

test('标题里的免责语一律去掉', () => {
  const copy = limitDisclaimer({
    titles: ['纯色帆布袋 内置小口袋', '帆布袋 可折叠 以商品页参数为准'],
    sellingPoints: [],
  });
  assert.deepEqual(copy.titles, ['纯色帆布袋 内置小口袋', '帆布袋 可折叠']);
});

test('卖点里只保留第一处免责语', () => {
  const copy = limitDisclaimer({
    titles: [],
    sellingPoints: [
      '内置小口袋，钥匙耳机分开放',
      '肩带长度以商品页参数为准',
      '容量以商品页参数为准',
      '可折叠收起',
    ],
  });
  // 「容量以商品页参数为准」去掉免责语后只剩「容量」两个字，太单薄，直接丢弃。
  assert.equal(copy.sellingPoints.length, 3);
  assert.equal(copy.sellingPoints.filter((/** @type {string} */ p) => p.includes('以商品页参数为准')).length, 1);
  assert.ok(copy.sellingPoints.includes('可折叠收起'));
});

test('去掉免责语后过短的卖点直接丢弃，但不低于 3 条', () => {
  const copy = limitDisclaimer({
    titles: [],
    sellingPoints: [
      '纯色帆布，通勤好搭',
      '内置小口袋，钥匙耳机分开收',
      '可折叠收起不占地',
      '以商品页参数为准',
      '以商品页参数为准',
    ],
  });
  assert.ok(copy.sellingPoints.length >= 3);
  assert.equal(copy.sellingPoints.filter((/** @type {string} */ p) => p.includes('以商品页参数为准')).length, 1);
});

test('详情页与卖点合计只保留一处免责语', () => {
  const copy = limitDisclaimer({
    titles: [],
    sellingPoints: ['内置小口袋，钥匙耳机分开放', '肩带长度可调节，以商品页参数为准'],
    detail: {
      sections: [
        { heading: '材质', body: '纯色帆布，通勤好搭。' },
        { heading: '容量', body: '能放下随身物品，具体以商品页参数为准。' },
      ],
    },
  });
  const all = [
    ...copy.sellingPoints,
    ...copy.detail.sections.map((/** @type {any} */ s) => s.body),
  ].join('|');
  assert.equal(all.split('以商品页参数为准').length - 1, 1, '整篇只应出现一次');
});
