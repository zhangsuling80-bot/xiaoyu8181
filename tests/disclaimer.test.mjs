import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.AI_PROVIDER = 'template';
const { limitDisclaimer } = await import('../server/services/ai.mjs');

const DISCLAIMERS = /商品(详情)?页(参数)?为准/;

test('标题里的免责语（含变体）一律去掉', () => {
  const copy = limitDisclaimer({
    titles: [
      '帆布袋 纯色 通勤',
      '帆布袋 可折叠 以商品页参数为准',
      '帆布袋 内置小口袋 具体以商品页为准',
    ],
    sellingPoints: [],
  });
  assert.deepEqual(copy.titles, ['帆布袋 纯色 通勤', '帆布袋 可折叠', '帆布袋 内置小口袋']);
});

test('卖点按分句截断，不产生残句', () => {
  const copy = limitDisclaimer({
    titles: [],
    sellingPoints: [
      '内置小口袋，钥匙耳机分开放',
      '肩带长度可调节，具体以商品页参数为准',
      '承重 15 公斤，可折叠以商品页参数为准',
      '容量请以商品页为准',
      '可折叠收起，通勤随手塞进包里',
    ],
  });

  assert.equal(copy.sellingPoints.filter((/** @type {string} */ p) => DISCLAIMERS.test(p)).length, 1);
  const truncated = copy.sellingPoints.find((/** @type {string} */ p) => p.startsWith('承重'));
  // 免责语和「可折叠」在同一分句里，只能整句丢弃——宁可少一个词，也不要留下
  // 「可折叠以商品页参数为准」或「可折叠，」这种残句。
  assert.equal(truncated, '承重 15 公斤', '应整句截断，不留半截子句');
  assert.ok(
    copy.sellingPoints.every((/** @type {string} */ p) => !p.endsWith('请') && !p.endsWith('具体')),
    '不应出现「容量请」这类残句',
  );
});

test('整句只有免责语的卖点直接丢弃，但不少于 3 条', () => {
  const copy = limitDisclaimer({
    titles: [],
    sellingPoints: [
      '纯色帆布，通勤好搭',
      '内置小口袋，钥匙耳机分开收',
      '可折叠收起不占地',
      '以商品页参数为准',
      '具体请以商品详情页参数为准',
    ],
  });
  assert.ok(copy.sellingPoints.length >= 3);
  assert.equal(copy.sellingPoints.filter((/** @type {string} */ p) => DISCLAIMERS.test(p)).length, 1);
});

test('没有免责语时原样返回', () => {
  const points = ['纯色帆布，通勤好搭', '内置小口袋，钥匙耳机分开收', '可折叠收起不占地'];
  const copy = limitDisclaimer({ titles: ['帆布袋 纯色 通勤'], sellingPoints: [...points] });
  assert.deepEqual(copy.sellingPoints, points);
  assert.deepEqual(copy.titles, ['帆布袋 纯色 通勤']);
});
