import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateProduct, PLATFORMS, TONES } from '../server/domain/product.mjs';
import { ORDER_STATUS, canTransition, PRODUCT_PRICE_CENTS, CURRENCY } from '../server/domain/order.mjs';

const valid = { name: '商品', audience: '用户', sellingPoints: '这是十个字的真实卖点', platform: PLATFORMS[0], tone: TONES[0] };

test('商品文本字段最短最长边界有效，越界与错误类型无效', () => {
  const fields = /** @type {const} */ ([['name', 2, 60], ['audience', 2, 100], ['sellingPoints', 10, 600]]);
  for (const [key, min, max] of fields) {
    for (const length of [min, max]) assert.equal(validateProduct({ ...valid, [key]: '字'.repeat(length) }), null);
    for (const value of ['字'.repeat(min - 1), '字'.repeat(max + 1), '   ', 123, null, [], {}]) {
      assert.equal(typeof validateProduct({ ...valid, [key]: value }), 'string');
    }
  }
  assert.equal(validateProduct({ ...valid, name: ' 商品 ' }), null);
});

test('支持全部平台和风格组合，拒绝未知枚举与额外字段', () => {
  for (const platform of PLATFORMS) for (const tone of TONES) assert.equal(validateProduct({ ...valid, platform, tone }), null);
  for (const input of [null, [], '商品', 123, {}, { ...valid, platform: '未知' }, { ...valid, tone: '未知' }, { ...valid, priceCents: 1 }, { ...valid, status: 'paid' }, JSON.parse('{"__proto__":{}}')]) {
    assert.equal(typeof validateProduct(input), 'string');
  }
});

test('订单状态完整转换矩阵及非法状态均符合领域约束', () => {
  const allowed = new Set(['pending_payment:paid', 'pending_payment:closed', 'paid:generating', 'paid:refunded', 'generating:completed', 'generating:failed', 'completed:refunded', 'failed:generating', 'failed:refunded']);
  const states = [...Object.values(ORDER_STATUS), 'unknown', '__proto__', 'constructor', 'toString', ''];
  for (const from of states) for (const to of states) {
    assert.equal(canTransition(from, to), allowed.has(`${from}:${to}`), `${from} -> ${to}`);
  }
  assert.equal(Object.isFrozen(ORDER_STATUS), true);
  assert.equal(PRODUCT_PRICE_CENTS, 300);
  assert.equal(CURRENCY, 'CNY');
});
